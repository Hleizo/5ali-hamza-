-- Only the existing owner JWT can reach history. Quota survives thread deletion.
create table daftari_private.assistant_turns (
 owner_id uuid not null references daftari_private.owner_registry(owner_id),
 id uuid not null, thread uuid not null, created timestamptz not null default clock_timestamp(),
 question text not null check (length(question) between 1 and 1500),
 scope text not null, response jsonb, primary key(owner_id,id)
);
create index assistant_thread on daftari_private.assistant_turns(owner_id,thread,created desc);
create table daftari_private.assistant_usage (
 day date primary key, reserved int not null check(reserved between 0 and 9000),
 calls int not null, tokens bigint not null default 0
);
alter table daftari_private.assistant_turns enable row level security;
alter table daftari_private.assistant_usage enable row level security;
revoke all on daftari_private.assistant_turns,daftari_private.assistant_usage from public,anon,authenticated,service_role;

create function public.assistant_history(op text, payload jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 u uuid:=auth.uid(); t uuid:=(payload->>'thread')::uuid; k uuid:=(payload->>'id')::uuid;
 d date:=(now() at time zone 'UTC')::date;
 units int:=(payload->>'units')::int;
 a daftari_private.assistant_turns; result jsonb; i int; draft jsonb;
begin
 if not daftari_private.allowed() then raise insufficient_privilege; end if;
 if op='list' then
  select jsonb_agg(x order by created desc) into result from (
   select * from (select distinct on (thread) thread, left(question,90) as title,created
    from daftari_private.assistant_turns where owner_id=u and response is not null
    order by thread,created desc) recent order by created desc limit 40 offset coalesce((payload->>'offset')::int,0)
  ) x;
  return coalesce(result,'[]');
 elsif op='read' then
  select jsonb_agg(x order by created) into result from (
   select id,thread,question,scope,response,created from daftari_private.assistant_turns
    where owner_id=u and thread=t and response is not null
    order by created desc limit least(20,coalesce((payload->>'limit')::int,20)) offset coalesce((payload->>'offset')::int,0)
  ) x;
  return coalesce(result,'[]');
 elsif op='delete' then
  delete from daftari_private.assistant_turns where owner_id=u and thread=t;
  return '{}';
 elsif op='start' then
  if units is null or units<1 or units>9000 then raise exception 'Invalid budget'; end if;
  insert into daftari_private.assistant_turns(owner_id,id,thread,question,scope)
   values(u,k,t,payload->>'question',payload->>'scope') on conflict do nothing;
  if not found then
   select * into a from daftari_private.assistant_turns where owner_id=u and id=k;
   if a.thread<>t or a.question<>payload->>'question' or a.scope<>payload->>'scope' then raise exception 'Conflicting request'; end if;
   return jsonb_build_object('cached',a.response);
  end if;
  insert into daftari_private.assistant_usage as usage(day,reserved,calls) values(d,units,1)
   on conflict(day) do update set reserved=usage.reserved+units,calls=usage.calls+1 where usage.reserved+units<=9000;
  if not found then
   delete from daftari_private.assistant_turns where owner_id=u and id=k;
   return '{"quota":true}';
  end if;
  return '{"started":true}';
 end if;
 select * into a from daftari_private.assistant_turns where owner_id=u and id=k and thread=t for update;
 if not found then raise exception 'Missing turn'; end if;
 if op='get' then return a.response; end if;
 if op='finish' and a.response is null then
  result:=payload->'response';
  if result is null or jsonb_typeof(result)<>'object' or octet_length(result::text)>500000 then raise exception 'Invalid response'; end if;
  update daftari_private.assistant_usage set tokens=tokens+greatest(0,(payload->>'tokens')::int) where day=(a.created at time zone 'UTC')::date;
 elsif op='abort' and a.response is null then
  delete from daftari_private.assistant_turns where owner_id=u and id=k;
  return '{}';
 elsif op in ('confirm','cancel') then
  i:=(payload->>'index')::int;
  draft:=a.response->'parts'->i->'draft';
  if i is null or i<0 or draft->>'key' is distinct from payload->>'key' or draft is null then raise exception 'Missing draft'; end if;
  if draft->>'state'=op then return a.response; end if;
  if draft->>'state' is distinct from 'pending' then raise exception 'Conflicting request'; end if;
  if op='confirm' then
   perform public.commit_book((payload->>'rev')::bigint,(draft->>'key')::uuid,payload->'changes');
  end if;
  result:=jsonb_set(a.response,array['parts',i::text,'draft','state'],to_jsonb(op));
 else raise exception 'Invalid action'; end if;
 update daftari_private.assistant_turns set response=result where owner_id=u and id=k;
 return result;
end $$;
revoke all on function public.assistant_history(text,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.assistant_history(text,jsonb) to authenticated;

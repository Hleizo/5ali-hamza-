-- This smoke test never persists a fixture. Run before the first setup only.
do $verify$
declare
 actor_id uuid; w uuid:=gen_random_uuid(); acc uuid:=gen_random_uuid();
 operation uuid:=gen_random_uuid(); data jsonb; output jsonb; version bigint;
begin
 select owner_id into strict actor_id from daftari_private.owner_registry where revision=0 for update;
 if exists(select from public.company_profile) then raise exception 'Expected empty installation';end if;
 begin
  perform set_config('request.jwt.claim.sub',actor_id::text,true);
  perform set_config('request.jwt.claims',jsonb_build_object('role','authenticated','sub',actor_id)::text,true);
  set local role authenticated;
  data:=jsonb_build_object(
    'meta',jsonb_build_object('action','Smoke check'),
    'profile',jsonb_build_object('id',gen_random_uuid(),'owner','Verification','name','Test','title','Temporary','next',2,'prefix','TEST','alerts',false,'suggest',false,'arabic',false,'footer',''),
    'warehouses',jsonb_build_array(jsonb_build_object('id',w,'name','Test','activity','Test','location','','units','piece','categories','Rent','track',true)),
    'accounts',jsonb_build_array(jsonb_build_object('id',acc,'name','Test','w',w,'bank',false)),
    'tasks',jsonb_build_array(jsonb_build_object('id',gen_random_uuid(),'w',w,'date','2025-01-01','title','Test','type','Meeting','priority','normal','done',false,'estimate',25001)),
    'postings',jsonb_build_array(jsonb_build_object('kind','open','date','2025-01-01','w',w,'account',acc,'amount','25.001')),
    'balances',jsonb_build_object('cash',jsonb_build_object(acc::text,25001),'stock','{}'::jsonb,'debts','{}'::jsonb));
  version:=public.commit_book(0,operation,data);
  if public.commit_book(0,operation,data) is distinct from version then raise exception 'Retry mismatch';end if;
  output:=public.read_book();
  if (output->'balances') is distinct from data->'balances' or (output#>>'{tasks,0,estimate}')::numeric is distinct from 25001 or jsonb_array_length(output->'audit')<>1 then
    raise exception 'Unexpected state';
  end if;
  begin
   perform public.commit_book(0,gen_random_uuid(),data);
   raise exception 'Stale request accepted';
  exception when raise_exception then if sqlerrm<>'Stale revision' then raise;end if;end;
  raise exception using errcode='ZX002',message='Revert fixtures';
 exception when sqlstate 'ZX002' then null;end;
 if exists(select from public.warehouses where id=w) or exists(select from daftari_private.requests where request_key=operation)
   or exists(select from daftari_private.owner_registry where revision<>0) then raise exception 'Rollback failed';end if;
end $verify$;
select true as sync_checks_passed;

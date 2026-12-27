-- A consistent owner read and one optimistic transaction per UI operation.
-- Preserve identifiers of initial payments (including during approved imports).
create function daftari_private.initial_identity() returns trigger language plpgsql set search_path='' as $$
declare child jsonb:=nullif(current_setting('daftari.child',true),'')::jsonb;
begin
 if new.kind in ('in','out') and new.parent_id=(child->>'parent')::uuid then
   new.id:=(child->>'id')::uuid;
   new.ref:=child->>'ref';
 end if;
 return new;
end $$;
revoke all on function daftari_private.initial_identity() from public,anon,authenticated,service_role;
create trigger initial_payment_identity before insert on public.entries for each row execute function daftari_private.initial_identity();

create function daftari_private.balances() returns jsonb language sql stable set search_path='' as $$
 select jsonb_build_object(
 'cash',coalesce((select jsonb_object_agg(account_id,balance*1000) from public.account_balances where balance<>0),'{}'),
 'debts',coalesce((select jsonb_object_agg(id,jsonb_build_array(outstanding*1000,paid*1000,returned*1000)) from public.open_balances),'{}'),
 'stock',coalesce((select jsonb_object_agg(product_id,jsonb_build_array(trim_scale(quantity)::text,worth*1000)) from public.inventory_balances),'{}'))
$$;
revoke all on function daftari_private.balances() from public,anon,authenticated,service_role;

create function public.read_book(known_revision bigint default -1) returns jsonb
 language plpgsql stable security definer set search_path='' as $$
declare rev bigint; result jsonb;
begin
 select revision into rev from daftari_private.owner_registry where owner_id=auth.uid();
 if not found then raise insufficient_privilege;end if;
 if rev=known_revision then return jsonb_build_object('rev',rev);end if;
 select jsonb_build_object('rev',rev,'balances',daftari_private.balances(),
 'profile',(select jsonb_build_object('id',p.templates->>'profile_id','owner',owner_name,'name',name,'title',title,
 'company',company,'phone',phone,'notes',notes,'terms',terms,'logo',logo_id,'color',color,'prefix',invoice_prefix,'next',next_number,
 'tax',trim_scale(tax_rate)::text,'locked',locked_through,'alerts',alerts,'suggest',suggest,'arabic',arabic_digits,'footer',footer) from public.company_profile p),
 'warehouses',(select jsonb_agg(jsonb_build_object('id',id,'name',name,'activity',activity,'location',location,'track',track_inventory,
 'units',array_to_string(unit_options,'، '),'fields',custom_fields->>'fields','categories',custom_fields->>'categories','archived',archived) order by name,id) from public.warehouses),
 'accounts',(select jsonb_agg(jsonb_build_object('id',id,'w',warehouse_id,'name',name,'bank',bank,'archived',archived) order by name,id) from public.accounts),
 'contacts',(select jsonb_agg(jsonb_build_object('id',id,'name',name,'company',company,'phone',phone,'notes',notes,'terms',terms,'logo',logo_id,'color',color,'archived',archived) order by name,id) from public.contacts),
 'products',(select jsonb_agg(jsonb_build_object('id',id,'w',warehouse_id,'name',name,'unit',unit,'sku',sku,'price',trim_scale(price)::text,
 'cost',trim_scale(cost)::text,'low',trim_scale(low_threshold)::text,'attrs',attributes->>'attrs','archived',archived) order by name,id) from public.products),
 'files',(select jsonb_agg(jsonb_build_object('id',id,'name',original_name,'type',mime_type,'hash',sha256,'text',extracted_text,'w',warehouse_id) order by created_at) from public.attachments),
 'tasks',(select jsonb_agg(jsonb_build_object('id',id,'title',title,'w',warehouse_id,'invoice',invoice_id,'contact',contact_id,
 'type',kind,'date',task_date,'time',left(task_time::text,5),'priority',priority,'notes',notes,'repeat',repeat_rule,
 'lead',lead_minutes::text,'estimate',estimate*1000,'done',done,'archived',archived) order by task_date,id) from public.tasks where not archived),
 'seen',(select jsonb_agg(alert_key order by seen_at) from public.reminder_receipts),
 'docs',(select jsonb_agg(jsonb_build_object('id',id,'w',warehouse_id,'title',title,'kind',kind,'version',version,'entry',entry_id,
 'recipient',recipient_id,'brand',brand_id,'logo',logo_id,'image',image_id,'language',language,'description',description,
 'rows',rows,'product',product,'sections',sections,'footer',footer,'notes',notes,'from',from_date,'to',to_date,
 'created',created_at::date,'snapshot',snapshot::text,'archived',archived) order by created_at,id) from public.documents),
 'audit',(select jsonb_agg(jsonb_build_object('at',at,'actor',after_data->>'actor','action',action,'reason',reason,
 'before',before_data::text,'after',(after_data->'value')::text,'key',request_key) order by at) from public.audit_log where entity='book'),
 'drafts',(select jsonb_agg(data order by updated_at) from public.entry_drafts),
 'entries',(select jsonb_agg(jsonb_build_object('id',e.id,'w',warehouse_id,'kind',kind,'date',business_date,'ref',ref,
 'contact',contact_id,'account',account_id,'dest',coalesce(destination_account_id,destination_product_id),
 'amount',amount*1000,'notes',notes,'category',category,'initial',initial*1000,'discount',discount*1000,'tax',trim_scale(tax_rate)::text,
 'method',method,'file',attachment_id,'external',external_ref,'parent',parent_id,'draft',false,'reversed',reversed_at,'reason',reason,
 'due',(select due_date from public.obligations where entry_id=e.id),
 'lines',coalesce((select jsonb_agg(jsonb_build_object('name',label,'unit',unit,'product',product_id,'qty',trim_scale(quantity)::text,
 'price',trim_scale(unit_price)::text,'cost',trim_scale(unit_cost)::text,'service',service) order by position) from public.invoice_items where entry_id=e.id),'[]'),
 'installments',coalesce((select jsonb_agg(jsonb_build_object('date',due_date,'amount',i.amount*1000) order by position) from public.installments i where entry_id=e.id),'[]'),
 'alloc',case when kind in ('in','out') then coalesce((select jsonb_agg(jsonb_build_object('id',bill_id,'amount',a.amount*1000) order by bill_id) from public.payment_allocations a where payment_id=e.id),'[]') else '[]'::jsonb end)
 order by seq) from public.entries e)) into result;
 return result;
end $$;
revoke all on function public.read_book(bigint) from public,anon,authenticated,service_role;
grant execute on function public.read_book(bigint) to authenticated;

create function public.commit_book(expected bigint, operation uuid, changes jsonb) returns bigint
 language plpgsql security definer set search_path='' as $$
declare rev bigint; old jsonb; x jsonb; p jsonb:=changes->'profile'; meta jsonb:=changes->'meta';
 sig jsonb:=jsonb_build_object('batch',encode(sha256(convert_to(changes::text,'UTF8')),'hex'));
begin
 select revision into rev from daftari_private.owner_registry where owner_id=auth.uid() for update;
 if not found then raise insufficient_privilege;end if;
 select payload into old from daftari_private.requests where request_key=operation;
 if found then
   if old<>sig then raise exception 'Conflicting request';end if;
   return rev;
 end if;
 if rev is distinct from expected then raise exception 'Stale revision';end if;
 if changes->>'importing'='true' and rev<>0 then raise exception 'Import requires empty book'; end if;
 perform set_config('daftari.request_key',operation::text,true);
 for x in select value from jsonb_array_elements(changes->'warehouses') loop
  insert into public.warehouses(id,name,activity,location,track_inventory,unit_options,custom_fields,archived)
  values((x->>'id')::uuid,x->>'name',x->>'activity',x->>'location',(x->>'track')::boolean,
    regexp_split_to_array(x->>'units','[،,\n]\s*'),jsonb_build_object('fields',x->>'fields','categories',x->>'categories'),coalesce((x->>'archived')::boolean,false))
  on conflict(id) do update set name=excluded.name,activity=excluded.activity,location=excluded.location,track_inventory=excluded.track_inventory,
    unit_options=excluded.unit_options,custom_fields=excluded.custom_fields,archived=excluded.archived;
  update public.categories set archived=true where warehouse_id=(x->>'id')::uuid and kind='expense';
  insert into public.categories(warehouse_id,name,kind)
   select distinct (x->>'id')::uuid,btrim(c),'expense' from regexp_split_to_table(x->>'categories','[،,\n]') as c where btrim(c)<>''
   on conflict(warehouse_id,kind,name) do update set archived=false;
 end loop;
 for x in select value from jsonb_array_elements(changes->'files') loop
  if x ? 'size' then
   insert into public.attachments(id,warehouse_id,original_name,mime_type,size_bytes,sha256,extracted_text,object_path)
   values((x->>'id')::uuid,nullif(x->>'w','')::uuid,x->>'name',x->>'type',(x->>'size')::int,x->>'hash',x->>'text',auth.uid()::text||'/'||(x->>'hash'));
  else
   update public.attachments set extracted_text=x->>'text' where id=(x->>'id')::uuid;
   if not found then raise exception 'Missing file';end if;
  end if;
 end loop;
 if p is not null then
  insert into public.company_profile(owner_name,name,title,company,phone,notes,terms,logo_id,color,invoice_prefix,next_number,tax_rate,alerts,suggest,arabic_digits,footer,templates)
  values(p->>'owner',p->>'name',p->>'title',p->>'company',p->>'phone',p->>'notes',p->>'terms',nullif(p->>'logo','')::uuid,p->>'color',p->>'prefix',
    (p->>'next')::bigint,coalesce(nullif(p->>'tax','')::numeric,0),(p->>'alerts')::boolean,(p->>'suggest')::boolean,(p->>'arabic')::boolean,p->>'footer',jsonb_build_object('profile_id',p->>'id'))
  on conflict(id) do update set owner_name=excluded.owner_name,name=excluded.name,title=excluded.title,company=excluded.company,phone=excluded.phone,
    notes=excluded.notes,terms=excluded.terms,logo_id=excluded.logo_id,color=excluded.color,invoice_prefix=excluded.invoice_prefix,tax_rate=excluded.tax_rate,
    alerts=excluded.alerts,suggest=excluded.suggest,arabic_digits=excluded.arabic_digits,footer=excluded.footer;
 end if;
 for x in select value from jsonb_array_elements(changes->'contacts') loop
  insert into public.contacts(id,name,company,phone,notes,terms,logo_id,color,archived)
  values((x->>'id')::uuid,x->>'name',x->>'company',x->>'phone',x->>'notes',x->>'terms',nullif(x->>'logo','')::uuid,x->>'color',coalesce((x->>'archived')::boolean,false))
  on conflict(id) do update set name=excluded.name,company=excluded.company,phone=excluded.phone,notes=excluded.notes,terms=excluded.terms,
   logo_id=excluded.logo_id,color=excluded.color,archived=excluded.archived;
 end loop;
 for x in select value from jsonb_array_elements(changes->'accounts') loop
  insert into public.accounts(id,name,warehouse_id,bank,archived) values((x->>'id')::uuid,x->>'name',nullif(x->>'w','')::uuid,(x->>'bank')::boolean,coalesce((x->>'archived')::boolean,false))
   on conflict(id) do update set name=excluded.name,bank=excluded.bank,archived=excluded.archived;
 end loop;
 for x in select value from jsonb_array_elements(changes->'products') loop
  insert into public.products(id,name,warehouse_id,sku,unit,price,cost,low_threshold,attributes,archived)
   values((x->>'id')::uuid,x->>'name',(x->>'w')::uuid,x->>'sku',x->>'unit',nullif(x->>'price','')::numeric,nullif(x->>'cost','')::numeric,
    nullif(x->>'low','')::numeric,jsonb_build_object('attrs',x->>'attrs'),coalesce((x->>'archived')::boolean,false))
  on conflict(id) do update set name=excluded.name,sku=excluded.sku,unit=excluded.unit,price=excluded.price,cost=excluded.cost,
    low_threshold=excluded.low_threshold,attributes=excluded.attributes,archived=excluded.archived;
 end loop;
 for x in select value from jsonb_array_elements(changes->'drafts') loop
  insert into public.entry_drafts(id,warehouse_id,ref,kind,data,attachment_id)
  values((x->>'id')::uuid,(x->>'w')::uuid,x->>'ref',x->>'kind',x,nullif(x->>'file','')::uuid)
  on conflict(id) do update set data=x,ref=excluded.ref,warehouse_id=excluded.warehouse_id,updated_at=now(),attachment_id=excluded.attachment_id;
 end loop;
 for x in select value from jsonb_array_elements(changes->'postings') loop
  perform set_config('daftari.child',coalesce((x->'child')::text,''),true);
  perform public.post_entry(gen_random_uuid(),x);
  perform set_config('daftari.request_key',operation::text,true);
 end loop;
 perform set_config('daftari.child','',true);
 for x in select value from jsonb_array_elements(changes->'links') loop
   update public.entries set attachment_id=nullif(x->>'file','')::uuid where id=(x->>'id')::uuid;
   if not found then raise exception 'Missing entry';end if;
 end loop;
 if p is not null then
   update public.company_profile set locked_through=nullif(p->>'locked','')::date,next_number=(p->>'next')::bigint where id;
 end if;

update public.tasks set archived=true where id in (select value::uuid from jsonb_array_elements_text(changes->'retire'));
 for x in select value from jsonb_array_elements(changes->'tasks') order by (value->>'done')::boolean desc loop
   insert into public.tasks(id,title,warehouse_id,contact_id,invoice_id,kind,priority,task_date,task_time,notes,repeat_rule,lead_minutes,estimate,done)
   values((x->>'id')::uuid,x->>'title',nullif(x->>'w','')::uuid,nullif(x->>'contact','')::uuid,nullif(x->>'invoice','')::uuid,x->>'type',x->>'priority',
    (x->>'date')::date,nullif(x->>'time','')::time,x->>'notes',x->>'repeat',nullif(x->>'lead','')::int,(x->>'estimate')::numeric/1000,(x->>'done')::boolean)
   on conflict(id) do update set title=excluded.title,warehouse_id=excluded.warehouse_id,contact_id=excluded.contact_id,invoice_id=excluded.invoice_id,
    kind=excluded.kind,priority=excluded.priority,task_date=excluded.task_date,task_time=excluded.task_time,notes=excluded.notes,repeat_rule=excluded.repeat_rule,
    lead_minutes=excluded.lead_minutes,estimate=excluded.estimate,done=excluded.done,archived=false;
 end loop;
 insert into public.reminder_receipts(alert_key) select value from jsonb_array_elements_text(changes->'seen') on conflict do nothing;
 for x in select value from jsonb_array_elements(changes->'docs') loop
  insert into public.documents(id,warehouse_id,entry_id,title,version,kind,recipient_id,brand_id,logo_id,image_id,language,description,rows,sections,footer,notes,product,from_date,to_date,snapshot,created_at)
  values((x->>'id')::uuid,nullif(x->>'w','')::uuid,nullif(x->>'entry','')::uuid,x->>'title',(x->>'version')::int,x->>'kind',nullif(x->>'recipient','')::uuid,
    nullif(x->>'brand','')::uuid,nullif(x->>'logo','')::uuid,nullif(x->>'image','')::uuid,x->>'language',x->>'description',x->'rows',x->>'sections',x->>'footer',
    x->>'notes',x->>'product',nullif(x->>'from','')::date,nullif(x->>'to','')::date,(x->>'snapshot')::jsonb,(x->>'created')::date);
  insert into public.document_files(document_id,attachment_id)
    select distinct (x->>'id')::uuid,f::uuid from unnest(array[x->>'logo',x->>'image']) f where nullif(f,'') is not null;
 end loop;
 if changes ? 'balances' and changes->'balances' is distinct from daftari_private.balances() then raise exception 'Reconciliation failed';end if;
 if changes->>'importing'='true' then
  insert into public.audit_log(actor,entity,action,at,reason,request_key,before_data,after_data)
   select auth.uid(),'book','استيراد · '||(a->>'action'),(a->>'at')::timestamptz,a->>'reason',(a->>'key')::uuid,(a->>'before')::jsonb,
      jsonb_build_object('actor',a->>'actor','value',(a->>'after')::jsonb)
   from jsonb_array_elements(changes->'history') a;
 end if;
 insert into public.audit_log(actor,entity,action,reason,request_key,before_data,after_data)
 values(auth.uid(),'book',meta->>'action',meta->>'reason',operation,meta->'before',
 jsonb_build_object('actor',(select owner_name from public.company_profile where id),'value',meta->'after'));
 insert into daftari_private.requests(request_key,payload) values(operation,sig);
 update daftari_private.owner_registry set revision=revision+1 where owner_id=auth.uid() returning revision into rev;
 perform set_config('daftari.request_key','',true);
 return rev;
end $$;
revoke all on function public.commit_book(bigint,uuid,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.commit_book(bigint,uuid,jsonb) to authenticated;


-- Daftari. Apply as a single Supabase CLI migration. No owner can self-enroll.
create schema daftari_private;
revoke all on schema daftari_private from public, anon, authenticated, service_role;

create table daftari_private.owner_registry (
 singleton boolean primary key default true check(singleton),
 owner_id uuid not null unique references auth.users(id) on delete restrict,
 revision bigint not null default 0
);
alter table daftari_private.owner_registry enable row level security;
revoke all on daftari_private.owner_registry from public, anon, authenticated, service_role;

create function daftari_private.allowed() returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select 1 from daftari_private.owner_registry where owner_id=auth.uid())
$$;

-- Exact dinars. Line prices and quantities retain precision until extension.
create domain daftari_private.jod as numeric(18,3)
 check(value between -9007199254740.991 and 9007199254740.991);
create domain daftari_private.units as numeric(26,12)
 check(value >= 0 and value <> 'NaN'::numeric);

create table public.warehouses (
 id uuid primary key default gen_random_uuid(),
 name text not null check(btrim(name)<>''), activity text not null check(btrim(activity)<>''),
 location text not null default '', track_inventory boolean not null default true,
 custom_fields jsonb not null default '[]', unit_options text[] not null default '{}',
 archived boolean not null default false
);
create table public.categories (
 id uuid primary key default gen_random_uuid(), warehouse_id uuid not null references public.warehouses,
 kind text not null check(kind in ('expense','product')), name text not null check(btrim(name)<>''),
 archived boolean not null default false, unique(warehouse_id,kind,name), unique(warehouse_id,id,kind)
);
create table public.attachments (
 id uuid primary key default gen_random_uuid(), warehouse_id uuid references public.warehouses,
 original_name text not null, mime_type text not null check(mime_type in ('image/png','image/jpeg','image/webp','application/pdf')),
 size_bytes integer not null check(size_bytes between 1 and 15728640),
 sha256 text not null unique check(sha256 ~ '^[a-f0-9]{64}$'), extracted_text text not null default '',
 object_path text not null unique, created_at timestamptz not null default now()
);
create table public.company_profile (
 id boolean primary key default true check(id),
 owner_name text not null, name text not null, title text not null default 'دفتري',
 company text,phone text,notes text,terms text,logo_id uuid references public.attachments,color text,
 invoice_prefix text not null default 'INV',next_number bigint not null default 1 check(next_number>0),
 tax_rate daftari_private.units not null default 0, locked_through date,
 alerts boolean not null default true,suggest boolean not null default true,
 arabic_digits boolean not null default false,footer text not null default '', templates jsonb not null default '{}'
);
create table public.contacts (
 id uuid primary key default gen_random_uuid(), name text not null check(btrim(name)<>''),company text,
 role text not null default 'both' check(role in ('customer','supplier','both','other')),
 phone text,notes text,terms text,logo_id uuid references public.attachments,color text,
 archived boolean not null default false
);
create table public.accounts (
 id uuid primary key default gen_random_uuid(), warehouse_id uuid references public.warehouses,
 name text not null check(btrim(name)<>''), bank boolean not null default false,archived boolean not null default false
);
create table public.products (
 id uuid primary key default gen_random_uuid(), warehouse_id uuid not null references public.warehouses,
 category_id uuid, category_kind text generated always as ('product') stored,
 name text not null check(btrim(name)<>''),sku text,unit text not null check(btrim(unit)<>''),
 price daftari_private.units,cost daftari_private.units,low_threshold daftari_private.units,
 attributes jsonb not null default '{}',archived boolean not null default false,
 foreign key(warehouse_id,category_id,category_kind) references public.categories(warehouse_id,id,kind),
 unique(warehouse_id,id,unit)
);
create index product_lookup on public.products(warehouse_id,sku);
create index contacts_lookup on public.contacts(name);
create index account_scope on public.accounts(warehouse_id);

-- Draft records deliberately have no effect on ledgers or stock.
create table public.entry_drafts (
 id uuid primary key default gen_random_uuid(), warehouse_id uuid not null references public.warehouses,
 ref text not null unique, kind text not null, data jsonb not null check(jsonb_typeof(data)='object'),
 attachment_id uuid references public.attachments, updated_at timestamptz not null default now()
);
create table public.entries (
 id uuid primary key default gen_random_uuid(),seq bigint generated always as identity unique,
 warehouse_id uuid not null references public.warehouses, business_date date not null,
 ref text not null unique check(btrim(ref)<>''), kind text not null check(kind in
 ('open','ar','ap','sale','buy','expense','in','out','deposit','withdraw','transfer','count','stock','move','returnSale','returnBuy')),
 contact_id uuid references public.contacts,account_id uuid references public.accounts,
 destination_account_id uuid references public.accounts,destination_product_id uuid references public.products,
 parent_id uuid references public.entries,corrects_id uuid unique references public.entries,
 category_id uuid,category_kind text generated always as ('expense') stored,category text,
 foreign key(warehouse_id,category_id,category_kind) references public.categories(warehouse_id,id,kind),
 amount daftari_private.jod not null, initial daftari_private.jod not null default 0,
 discount daftari_private.jod not null default 0 check(discount>=0),
 tax_rate daftari_private.units not null default 0,tax_amount daftari_private.jod not null default 0 check(tax_amount>=0),
 external_ref text,method text,notes text,attachment_id uuid references public.attachments,
 created_at timestamptz not null default clock_timestamp(), reversed_at timestamptz,reason text,
 check(amount>0 or kind in ('open','count') or (kind in ('move','stock') and amount=0)),
 check(initial>=0 and initial<=greatest(0,amount)),
 check(kind not in ('ar','ap','sale','buy','returnSale','returnBuy') or contact_id is not null),
 check(kind<>'expense' or nullif(btrim(category),'') is not null),
 check((kind='transfer')=(destination_account_id is not null)),
 check((kind='move')=(destination_product_id is not null)),
 check(account_id<>destination_account_id),
 check(reversed_at is null or nullif(btrim(reason),'') is not null),
 unique(warehouse_id,id)
);
create unique index external_invoice_unique on public.entries(coalesce(contact_id::text,''),external_ref)
 where external_ref is not null and reversed_at is null;
create unique index one_initial_payment on public.entries(parent_id) where kind in ('in','out') and reversed_at is null;
create index entry_scope on public.entries(warehouse_id,business_date,seq);
create index entry_contact on public.entries(contact_id,business_date);
create index entry_parent on public.entries(parent_id);

create table public.invoice_items (
 entry_id uuid not null references public.entries, position integer not null check(position>0),
 warehouse_id uuid not null, product_id uuid, label text not null check(btrim(label)<>''),
 unit text not null check(btrim(unit)<>''), quantity daftari_private.units not null check(quantity>0),
 unit_price daftari_private.units not null, unit_cost daftari_private.units, service boolean not null default false,
 line_total numeric(18,3) generated always as (round(quantity*unit_price,3)) stored,
 primary key(entry_id,position),
 foreign key(warehouse_id,entry_id) references public.entries(warehouse_id,id),
 foreign key(warehouse_id,product_id,unit) references public.products(warehouse_id,id,unit)
);
create index item_lookup on public.invoice_items(product_id,entry_id);
create table public.obligations (
 entry_id uuid primary key references public.entries, direction text not null check(direction in ('receivable','payable')),
 due_date date
);
create index outstanding_dates on public.obligations(direction,due_date);
create table public.installments (
 entry_id uuid not null references public.obligations, position integer not null check(position>0),
 due_date date not null,amount daftari_private.jod not null check(amount>0), primary key(entry_id,position)
);
create table public.payment_allocations (
 payment_id uuid not null references public.entries, bill_id uuid not null references public.obligations,
 amount daftari_private.jod not null check(amount>0), primary key(payment_id,bill_id),check(payment_id<>bill_id)
);
create index allocation_target on public.payment_allocations(bill_id);
create table public.journal_lines (
 id uuid primary key default gen_random_uuid(), entry_id uuid not null references public.entries,
 code text not null check(code in ('cash','inventory','ar','ap','equity','sales','goods','expense','tax','variance','cogs')),
 account_id uuid references public.accounts,product_id uuid references public.products,
 amount daftari_private.jod not null check(amount<>0),
 check((code='cash')=(account_id is not null)),check((code='inventory')=(product_id is not null))
);
create index journal_entry on public.journal_lines(entry_id);
create index journal_cash on public.journal_lines(account_id,entry_id);
create table public.stock_movements (
 id uuid primary key default gen_random_uuid(),entry_id uuid not null references public.entries,
 product_id uuid not null references public.products, quantity numeric(26,12) not null check(quantity<>0),
 carrying_value daftari_private.jod not null
);
create index movement_item on public.stock_movements(product_id,entry_id);
create index movement_entry on public.stock_movements(entry_id);

create table public.documents (
 id uuid primary key default gen_random_uuid(),series_id uuid not null default gen_random_uuid(),
 version integer not null default 1 check(version>0), unique(series_id,version),
 kind text not null check(kind in ('invoice','quote','receipt','statement','sheet')),
 warehouse_id uuid references public.warehouses,entry_id uuid references public.entries,
 title text not null,recipient_id uuid references public.contacts,brand_id uuid references public.contacts,
 logo_id uuid references public.attachments,image_id uuid references public.attachments,
 language text not null, description text, product text, sections text,footer text,notes text,
 rows jsonb not null default '[]' check(jsonb_typeof(rows)='array'),from_date date,to_date date,
 snapshot jsonb not null check(jsonb_typeof(snapshot)='object'),created_at timestamptz not null default now(),
 archived boolean not null default false,check(from_date<=to_date)
);
create index document_scope on public.documents(warehouse_id,kind,created_at);
create index document_recipient on public.documents(recipient_id);
create table public.document_files(
 document_id uuid references public.documents,attachment_id uuid references public.attachments,primary key(document_id,attachment_id)
);
create table public.tasks (
 id uuid primary key default gen_random_uuid(),warehouse_id uuid references public.warehouses,
 contact_id uuid references public.contacts,invoice_id uuid references public.obligations,
 title text not null check(btrim(title)<>''),kind text not null,priority text not null default 'عادية',
 task_date date not null,task_time time,notes text,repeat_rule text,lead_minutes integer check(lead_minutes>=0),
 estimate daftari_private.jod not null default 0 check(estimate>=0),done boolean not null default false,
 archived boolean not null default false,foreign key(warehouse_id,invoice_id) references public.entries(warehouse_id,id)
);
create unique index one_active_followup on public.tasks(invoice_id) where not done and not archived;
create index task_agenda on public.tasks(warehouse_id,task_date,task_time);
create table public.reminder_receipts (
 alert_key text primary key, task_id uuid references public.tasks,invoice_id uuid references public.obligations,
 seen_at timestamptz not null default now()
);
create table public.audit_log (
 id uuid primary key default gen_random_uuid(),actor uuid not null,at timestamptz not null default clock_timestamp(),
 entity text not null,action text not null, before_data jsonb,after_data jsonb,reason text,request_key uuid
);
create index audit_timeline on public.audit_log(at desc);
create table daftari_private.requests(
 request_key uuid primary key, payload jsonb not null, entry_id uuid references public.entries
);
alter table daftari_private.requests enable row level security;
revoke all on daftari_private.requests from public,anon,authenticated,service_role;

-- Private bucket. The path starts with the authenticated owner's UUID.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
 values('daftari-private','daftari-private',false,15728640,
 array['image/jpeg','image/png','image/webp','application/pdf']);
create policy daftari_anon_boundary on storage.objects as restrictive for all to anon
 using(bucket_id<>'daftari-private') with check(bucket_id<>'daftari-private');
create policy daftari_boundary on storage.objects as restrictive for all to authenticated
 using(bucket_id<>'daftari-private' or (daftari_private.allowed() and split_part(name,'/',1)=auth.uid()::text))
 with check(bucket_id<>'daftari-private' or (daftari_private.allowed() and split_part(name,'/',1)=auth.uid()::text));
create policy daftari_read on storage.objects for select to authenticated
 using(bucket_id='daftari-private' and daftari_private.allowed() and split_part(name,'/',1)=auth.uid()::text);
create policy daftari_upload on storage.objects for insert to authenticated
 with check(bucket_id='daftari-private' and daftari_private.allowed() and split_part(name,'/',1)=auth.uid()::text);

create function daftari_private.audit_row() returns trigger language plpgsql security definer set search_path='' as $$
begin
 insert into public.audit_log(actor,entity,action,before_data,after_data,reason,request_key)
 values(auth.uid(),tg_table_name,tg_op,to_jsonb(old),to_jsonb(new),to_jsonb(new)->>'reason',
 nullif(current_setting('daftari.request_key',true),'')::uuid);
 return null;
end $$;

-- One registered owner across the entire installation. No authenticated account
-- has permission to register itself or replace the owner with another user.
do $$
declare t text;
begin
 foreach t in array array['warehouses','categories','accounts','products','contacts','company_profile','attachments',
 'entry_drafts','entries','invoice_items','obligations','installments','payment_allocations','journal_lines',
 'stock_movements','documents','document_files','tasks','reminder_receipts','audit_log'] loop
   execute format('alter table public.%I add column owner_id uuid not null default auth.uid() references daftari_private.owner_registry(owner_id)',t);
   execute format('alter table public.%I enable row level security',t);
   execute format('revoke all on public.%I from public,anon,authenticated,service_role',t);
   execute format('grant select on public.%I to authenticated',t);
   execute format('create policy registered_owner on public.%I for all to authenticated
    using(owner_id=(select auth.uid()) and (select daftari_private.allowed()))
    with check(owner_id=(select auth.uid()) and (select daftari_private.allowed()))',t);
   if t not in ('audit_log','journal_lines','stock_movements','payment_allocations','obligations','installments','invoice_items') then
     execute format('create trigger record_change after insert or update or delete on public.%I for each row execute function daftari_private.audit_row()',t);
   end if;
 end loop;
end $$;
alter table public.attachments add constraint owned_path check(split_part(object_path,'/',1)=owner_id::text and split_part(object_path,'/',2)<>'');
revoke all on sequence public.entries_seq_seq from public,anon,authenticated,service_role;
grant usage on schema public to authenticated;
grant insert on public.warehouses,public.accounts,public.categories,public.contacts,public.company_profile,public.products,
 public.documents,public.document_files,public.tasks,public.reminder_receipts,public.entry_drafts,public.attachments to authenticated;
grant update(name,activity,location,track_inventory,unit_options,custom_fields,archived) on public.warehouses to authenticated;
grant update(name,bank,archived) on public.accounts to authenticated;
grant update(name,archived) on public.categories to authenticated;
grant update(name,company,role,phone,notes,terms,logo_id,color,archived) on public.contacts to authenticated;
grant update(owner_name,name,title,company,phone,notes,terms,logo_id,color,invoice_prefix,next_number,tax_rate,
 locked_through,alerts,suggest,arabic_digits,footer,templates) on public.company_profile to authenticated;
grant update(category_id,name,sku,price,cost,low_threshold,attributes,archived) on public.products to authenticated;
grant update(archived) on public.documents to authenticated;
grant update(extracted_text) on public.attachments to authenticated;
grant update(title,kind,priority,warehouse_id,invoice_id,contact_id,task_date,task_time,notes,repeat_rule,lead_minutes,estimate,done,archived)
 on public.tasks to authenticated;
grant update(warehouse_id,ref,kind,data,attachment_id,updated_at),delete on public.entry_drafts to authenticated;

-- These views honor the caller's RLS. Reversed entries keep the original
-- journal for audit but do not affect current balances.
create view public.open_balances with (security_invoker=true) as
 select e.id,e.warehouse_id,e.contact_id,e.business_date,o.direction,o.due_date,e.amount,e.initial,
 coalesce(p.paid,0) paid,coalesce(p.returned,0) returned,
 e.amount-coalesce(p.paid,0)-coalesce(p.returned,0) outstanding
 from public.obligations o join public.entries e on e.id=o.entry_id
 left join lateral (
   select sum(a.amount) filter(where x.kind in ('in','out')) paid,
          sum(a.amount) filter(where x.kind in ('returnSale','returnBuy')) returned
   from public.payment_allocations a join public.entries x on x.id=a.payment_id
   where a.bill_id=e.id and x.reversed_at is null
 ) p on true where e.reversed_at is null;

create view public.due_schedule with (security_invoker=true) as
 select b.id,b.warehouse_id,b.contact_id,b.direction,i.due_date,
 least(i.amount,greatest(0,sum(i.amount) over(partition by b.id order by i.position)
   -b.paid-b.returned+b.initial)) outstanding
 from public.open_balances b join public.installments i on i.entry_id=b.id
 union all
 select b.id,b.warehouse_id,b.contact_id,b.direction,b.due_date,b.outstanding
 from public.open_balances b where not exists(select from public.installments i where i.entry_id=b.id);
create view public.inventory_balances with (security_invoker=true) as
 select m.product_id,sum(m.quantity) quantity,sum(m.carrying_value) worth
 from public.stock_movements m join public.entries e on e.id=m.entry_id
 where e.reversed_at is null group by m.product_id;
create view public.account_balances with (security_invoker=true) as
 select j.account_id,sum(j.amount) balance from public.journal_lines j join public.entries e on e.id=j.entry_id
 where e.reversed_at is null and j.code='cash' group by j.account_id;
revoke all on public.open_balances,public.due_schedule,public.inventory_balances,public.account_balances from public,anon,authenticated,service_role;
grant select on public.open_balances,public.due_schedule,public.inventory_balances,public.account_balances to authenticated;

create function daftari_private.money(v text) returns numeric language plpgsql immutable set search_path='' as $$
begin
 if v is null or v !~ '^-?[0-9]{1,13}([.][0-9]{1,3})?$' then raise exception 'Expected exact JOD amount'; end if;
 return v::daftari_private.jod;
end $$;

create function daftari_private.line(eid uuid,account_code text,n numeric,account uuid default null,product uuid default null)
 returns void language plpgsql set search_path='' as $$
begin
 if n<>0 then
 insert into public.journal_lines(entry_id,code,amount,account_id,product_id)
 values(eid,account_code,n,account,product);
 end if;
end $$;

create function daftari_private.stock(eid uuid,pid uuid,q numeric,v numeric)
 returns numeric language plpgsql set search_path='' as $$
declare qty numeric; worth numeric;
begin
 -- Never silently change the cost basis of already posted sales.
 if exists(select from public.stock_movements m join public.entries e on m.entry_id=e.id
  where m.product_id=pid and e.reversed_at is null and e.business_date>(select business_date from public.entries where id=eid))
 then raise exception 'Reverse later inventory movements first'; end if;
 select b.quantity,b.worth into qty,worth from public.inventory_balances b where b.product_id=pid;
 qty:=coalesce(qty,0); worth:=coalesce(worth,0);
 if q=0 or qty+q<0 then raise exception 'Insufficient quantity'; end if;
 if v is null then v:=round(q*worth/qty,3); end if;
 if worth+v<0 or (qty+q=0 and worth+v<>0) then raise exception 'Invalid carrying value'; end if;
 insert into public.stock_movements(entry_id,product_id,quantity,carrying_value) values(eid,pid,q,v);
 perform daftari_private.line(eid,'inventory',v,null,pid);
 return v;
end $$;

create function daftari_private.allocate(pay public.entries,target uuid,n numeric) returns void
 language plpgsql set search_path='' as $$
declare debt record;
begin
 select * into debt from public.open_balances where id=target;
 if not found or debt.warehouse_id<>pay.warehouse_id or debt.contact_id is distinct from pay.contact_id
 or debt.business_date>pay.business_date or (debt.direction='receivable')<>(pay.kind in ('in','returnSale'))
 or n>debt.outstanding or n<=0 then raise exception 'Invalid or excessive allocation'; end if;
 insert into public.payment_allocations(payment_id,bill_id,amount) values(pay.id,target,n);
end $$;

create function daftari_private.invoice(e public.entries, payload jsonb) returns void
 language plpgsql set search_path='' as $$
declare
 sale boolean:=e.kind in ('sale','returnSale'); ret boolean:=e.kind in ('returnSale','returnBuy');
 s integer:=case when ret then -1 else 1 end;
 item public.invoice_items; gross numeric; net numeric; rest numeric; part numeric; val numeric;
 n integer; offset_value numeric; dest uuid;
begin
 insert into public.invoice_items(entry_id,warehouse_id,position,product_id,label,unit,quantity,unit_price,unit_cost,service)
 select e.id,e.warehouse_id,i,nullif(x->>'product','')::uuid,x->>'name',x->>'unit',
  (x->>'qty')::numeric,(x->>'price')::numeric,nullif(x->>'cost','')::numeric,coalesce((x->>'service')::boolean,false)
 from jsonb_array_elements(payload->'lines') with ordinality as items(x,i);
 select count(*),sum(line_total) into n,gross from public.invoice_items where entry_id=e.id;
 net:=gross-e.discount;
 if n=0 or net<0 or net+round(net*e.tax_rate/100,3)<>e.amount then raise exception 'Invoice totals disagree';end if;
 update public.entries set tax_amount=e.amount-net where id=e.id and e.amount<>net;
 if e.kind in ('stock','move') and (n<>1 or e.tax_rate<>0 or e.discount<>0)
 then raise exception 'Invalid inventory entry';end if;
 if ret then
   select least(b.outstanding,e.amount) into offset_value from public.open_balances b
   join public.entries orig on orig.id=b.id
   where b.id=e.parent_id and b.warehouse_id=e.warehouse_id and b.contact_id=e.contact_id
   and b.business_date<=e.business_date and orig.kind=case when sale then 'sale' else 'buy' end
   and b.amount>=(select sum(amount) from public.entries where parent_id=b.id and kind=e.kind and reversed_at is null);
   if not found then raise exception 'Invalid return'; end if;
   if exists(
    select from public.invoice_items i join public.entries x on x.id=i.entry_id
    where x.parent_id=e.parent_id and x.kind=e.kind and x.reversed_at is null
    group by i.product_id,i.label,i.unit
    having sum(i.quantity)>coalesce((select sum(orig.quantity) from public.invoice_items orig
      where orig.entry_id=e.parent_id and orig.product_id is not distinct from i.product_id
      and orig.label=i.label and orig.unit=i.unit),0))
   then raise exception 'Excess return quantity';end if;
   if offset_value>0 then perform daftari_private.allocate(e,e.parent_id,offset_value); end if;
   perform daftari_private.line(e.id,case when sale then 'ar' else 'ap' end,case when sale then -offset_value else offset_value end);
   perform daftari_private.line(e.id,'cash',(e.amount-offset_value)*case when sale then -1 else 1 end,e.account_id);
 end if;
 if sale then perform daftari_private.line(e.id,'sales',-s*net);end if;
 perform daftari_private.line(e.id,'tax',(e.amount-net)*s*case when sale then -1 else 1 end);
 rest:=net;
 for item in select * from public.invoice_items where entry_id=e.id order by position loop
   part:=case when item.position=n then rest else least(rest,round(item.line_total*net/greatest(0.001,gross),3)) end;
   rest:=rest-part;
   if item.product_id is not null then
     if e.kind='move' then
       select id into dest from public.products where id=e.destination_product_id and warehouse_id<>e.warehouse_id and unit=item.unit;
       if not found then raise exception 'Incompatible inventory transfer';end if;
       val:=-daftari_private.stock(e.id,item.product_id,-item.quantity,null);
       perform daftari_private.stock(e.id,dest,item.quantity,val);
     elsif sale then
       val:=null;
       if ret then
         select round(item.quantity*sum(carrying_value)/sum(quantity),3) into val
         from public.stock_movements where entry_id=e.parent_id and product_id=item.product_id;
         if val is null then raise exception 'Missing original cost';end if;
       end if;
       val:=daftari_private.stock(e.id,item.product_id,-s*item.quantity,val);
       perform daftari_private.line(e.id,'cogs',-val);
     elsif ret then
       val:=-daftari_private.stock(e.id,item.product_id,-item.quantity,null);
       perform daftari_private.line(e.id,'cogs',val-part);
     else perform daftari_private.stock(e.id,item.product_id,item.quantity,part);
     end if;
   elsif e.kind in ('stock','move') then raise exception 'Product required';
   elsif not sale then perform daftari_private.line(e.id,'goods',part*s);
   elsif not item.service then
     -- NULL cost remains distinguishable from explicit zero for profit suppression.
     val:=s*round(coalesce(item.unit_cost,0)*item.quantity,3);
     perform daftari_private.line(e.id,'cogs',val);
     perform daftari_private.line(e.id,'goods',-val);
   end if;
 end loop;
 if e.kind='stock' then perform daftari_private.line(e.id,'equity',-net);end if;
end $$;

create function daftari_private.post(p jsonb,initial_for uuid default null,corrects uuid default null) returns uuid
 language plpgsql set search_path='' as $$
declare
 e public.entries; x jsonb; total numeric:=0; n numeric; pos integer:=0; d date; previous_date date;
 k text:=p->>'kind'; bill boolean:=k in ('ar','ap','sale','buy','expense');
 inv boolean:=k in ('sale','buy','returnSale','returnBuy','stock','move');
 receivable boolean:=k in ('ar','sale'); profile public.company_profile;
begin
 select * into strict profile from public.company_profile where id;
 if not isfinite((p->>'date')::date) or (p->>'date')::date<=profile.locked_through or (p->>'date')::date>(now() at time zone 'Asia/Amman')::date
 then raise exception 'Closed or future date';end if;
 if not inv and (coalesce(jsonb_array_length(p->'lines'),0)>0 or coalesce((p->>'discount')::numeric,0)<>0 or coalesce(nullif(p->>'tax','')::numeric,0)<>0)
 then raise exception 'Unexpected invoice data';end if;
 if k not in ('in','out') and coalesce(jsonb_array_length(p->'alloc'),0)>0 then raise exception 'Unexpected payment allocation';end if;
 if not bill and (coalesce(jsonb_array_length(p->'installments'),0)>0 or coalesce((p->>'initial')::numeric,0)<>0)
 then raise exception 'Unexpected terms';end if;
 if k in ('in','out') and initial_for is null and nullif(p->>'parent','') is not null then raise exception 'Reserved initial payment';end if;
 insert into public.entries(id,warehouse_id,kind,business_date,ref,amount,contact_id,account_id,destination_account_id,
 destination_product_id,parent_id,corrects_id,category_id,category,initial,discount,tax_rate,method,external_ref,notes,attachment_id,reason)
 values(coalesce(nullif(p->>'id','')::uuid,gen_random_uuid()),(p->>'w')::uuid,k,(p->>'date')::date,
 coalesce(nullif(btrim(p->>'ref'),''),(case k when 'sale' then profile.invoice_prefix when 'buy' then 'PUR'
 when 'in' then 'RC' when 'out' then 'PV' else 'J' end)||'-'||profile.next_number),
 daftari_private.money(p->>'amount'),nullif(p->>'contact','')::uuid,nullif(p->>'account','')::uuid,
 case when k='transfer' then (p->>'dest')::uuid end,case when k='move' then (p->>'dest')::uuid end,
 case when k in ('returnSale','returnBuy') then (p->>'parent')::uuid else initial_for end,corrects,
 nullif(p->>'category_id','')::uuid,p->>'category',daftari_private.money(coalesce(p->>'initial','0')),
 daftari_private.money(coalesce(p->>'discount','0')),coalesce(nullif(p->>'tax','')::numeric,0),
 p->>'method',nullif(btrim(p->>'external'),''),p->>'notes',nullif(p->>'file','')::uuid,p->>'reason')
 returning * into e;
 update public.company_profile set next_number=next_number+1 where id;
 if e.account_id is not null and not exists(select from public.accounts where id=e.account_id and (warehouse_id is null or warehouse_id=e.warehouse_id))
 then raise exception 'Wrong account scope';end if;
 if k in ('open','deposit','withdraw','transfer','count','in','out') and e.account_id is null then raise exception 'Account required';end if;
 if bill then
   d:=nullif(p->>'due','')::date;
   if d<e.business_date and k not in ('ar','ap') then raise exception 'Invalid due date';end if;
   if k='expense' and e.initial<e.amount and e.contact_id is null then raise exception 'Supplier required';end if;
   insert into public.obligations(entry_id,direction,due_date) values(e.id,case when receivable then 'receivable' else 'payable' end,d);
   perform daftari_private.line(e.id,case when receivable then 'ar' else 'ap' end,case when receivable then e.amount else -e.amount end);
   previous_date:=e.business_date;
   for x in select value from jsonb_array_elements(p->'installments') loop
    n:=daftari_private.money(x->>'amount');d:=(x->>'date')::date;
    if d<previous_date then raise exception 'Invalid installment date';end if;
    pos:=pos+1;total:=total+n;previous_date:=d;
    insert into public.installments(entry_id,position,amount,due_date) values(e.id,pos,n,d);
   end loop;
   if pos>0 and total<>e.amount-e.initial then raise exception 'Installments do not reconcile';end if;
 end if;
 if inv then perform daftari_private.invoice(e,p);
 elsif k='expense' then perform daftari_private.line(e.id,'expense',e.amount);
 elsif k in ('ar','ap') then perform daftari_private.line(e.id,'equity',case when receivable then -e.amount else e.amount end);
 elsif k in ('in','out') then
   for x in select value from jsonb_array_elements(p->'alloc') loop
     n:=daftari_private.money(x->>'amount');
     perform daftari_private.allocate(e,(x->>'id')::uuid,n);
     total:=total+n;
   end loop;
   if total<>e.amount then raise exception 'Payment not fully allocated';end if;
   n:=case when k='in' then e.amount else -e.amount end;
   perform daftari_private.line(e.id,'cash',n,e.account_id);
   perform daftari_private.line(e.id,case when k='in' then 'ar' else 'ap' end,-n);
 elsif k='transfer' then
   perform daftari_private.line(e.id,'cash',-e.amount,e.account_id);
   perform daftari_private.line(e.id,'cash',e.amount,e.destination_account_id);
 else
   n:=case when k='withdraw' then -e.amount else e.amount end;
   perform daftari_private.line(e.id,'cash',n,e.account_id);
   perform daftari_private.line(e.id,case when k='count' then 'variance' else 'equity' end,-n);
 end if;
 if (select coalesce(sum(amount),0) from public.journal_lines where entry_id=e.id)<>0 then raise exception 'Unbalanced entry';end if;
 if e.initial>0 then
  perform daftari_private.post(jsonb_build_object('w',e.warehouse_id,'date',e.business_date,'kind',case when receivable then 'in' else 'out' end,
  'contact',e.contact_id,'account',e.account_id,'method',e.method,'amount',e.initial,
  'alloc',jsonb_build_array(jsonb_build_object('id',e.id,'amount',e.initial))),e.id);
 end if;
 return e.id;
end $$;

create function daftari_private.reverse_entry(target uuid,why text) returns void
 language plpgsql set search_path='' as $$
declare original public.entries;
begin
 select * into strict original from public.entries where id=target and reversed_at is null;
 if nullif(btrim(why),'') is null or original.business_date<=(select locked_through from public.company_profile where id)
 then raise exception 'Reason required or period locked';end if;
 if original.kind in ('out','in') and original.parent_id is not null then
   raise exception 'Reverse the parent of an initial payment';
 end if;
 if exists(select from public.entries e left join public.payment_allocations a on a.payment_id=e.id
    where e.reversed_at is null and (e.parent_id=target or a.bill_id=target)
    and not (e.parent_id is not distinct from target and e.kind in ('in','out')))
 then raise exception 'Reverse dependent entries first';end if;
 if exists(select from public.stock_movements m join public.stock_movements later using(product_id)
    join public.entries e on e.id=later.entry_id where m.entry_id=target and e.reversed_at is null
    and (e.business_date,e.seq)>(original.business_date,original.seq))
 then raise exception 'Reverse later stock changes first';end if;
 update public.entries set reversed_at=clock_timestamp(),reason=why
 where id=target or (parent_id=target and kind in ('out','in') and reversed_at is null);
end $$;

-- Sole write path for posted business entries. The private registry row
-- serializes writes, including simultaneous attempts to pay one invoice.
create function public.post_entry(request_key uuid,payload jsonb) returns uuid
 language plpgsql security definer set search_path='' as $$
declare prev daftari_private.requests; result uuid; old_id uuid; draft_id uuid;
begin
 if not daftari_private.allowed() then raise exception 'Owner required' using errcode='42501';end if;
 if request_key is null or jsonb_typeof(payload) is distinct from 'object' then raise exception 'Invalid request';end if;
 update daftari_private.owner_registry set revision=revision+1 where owner_id=auth.uid();
 select * into prev from daftari_private.requests r where r.request_key=$1;
 if found then
  if prev.payload<>payload then raise exception 'Request key reused with different data';end if;
  return prev.entry_id;
 end if;
 perform set_config('daftari.request_key',request_key::text,true);
 perform 1 from public.company_profile where id for update;
 if not found then raise exception 'Create company profile first';end if;
 if coalesce((payload->>'draft')::boolean,false) then raise exception 'Use entry_drafts'; end if;
 old_id:=nullif(payload->>'reverse_id','')::uuid;
 draft_id:=nullif(payload->>'draft_id','')::uuid;
 if old_id is not null then
   if payload->>'kind'<>'reverse' and not exists(
     select from public.entries where id=old_id and warehouse_id=(payload->>'w')::uuid
   ) then raise exception 'Wrong correction scope';end if;
   perform daftari_private.reverse_entry(old_id,payload->>'reason');
 end if;
 if payload->>'kind'='reverse' and old_id is not null then result:=old_id;
 else
   result:=daftari_private.post(payload,null,old_id);
   if old_id is not null then
     update public.tasks set invoice_id=result,warehouse_id=(payload->>'w')::uuid,contact_id=nullif(payload->>'contact','')::uuid
      where invoice_id=old_id;
   end if;
   if draft_id is not null then
     delete from public.entry_drafts where id=draft_id and warehouse_id=(payload->>'w')::uuid;
     if not found then raise exception 'Draft already posted or missing';end if;
   end if;
 end if;
 insert into daftari_private.requests(request_key,payload,entry_id) values($1,$2,result);
 perform set_config('daftari.request_key','',true);
 return result;
end $$;
revoke all on all functions in schema daftari_private from public,anon,authenticated,service_role;
grant execute on function daftari_private.allowed() to authenticated;
revoke all on function public.post_entry(uuid,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.post_entry(uuid,jsonb) to authenticated;



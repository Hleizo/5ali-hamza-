-- Administrator smoke test for a newly enrolled, empty installation.
-- All fixture writes occur inside a subtransaction that always rolls back.
-- Identity sequences can advance even on rollback.
do $test$
declare
  owner_uid uuid;
  wh uuid := gen_random_uuid();
  branch uuid := gen_random_uuid();
  cash uuid := gen_random_uuid();
  party uuid := gen_random_uuid();
  item uuid := gen_random_uuid();
  request_id uuid := gen_random_uuid();
  bill uuid;
  receipt uuid;
  base jsonb := jsonb_build_object('w',wh,'date','2025-01-01');
  payment jsonb;
begin
  select owner_id into strict owner_uid from daftari_private.owner_registry;
  if exists (select from public.company_profile) then
    raise exception 'Smoke test requires an empty installation';
  end if;
  begin
    perform set_config('request.jwt.claim.sub',owner_uid::text,true);
    perform set_config('request.jwt.claims',jsonb_build_object('sub',owner_uid,'role','authenticated')::text,true);
    set local role authenticated;
    insert into public.company_profile(owner_name,name) values ('Fixture','Fixture');
    insert into public.warehouses(id,name,activity) values (wh,'A','Trade'),(branch,'B','Trade');
    insert into public.contacts(id,name) values (party,'Fixture');
    insert into public.accounts(id,name,warehouse_id) values (cash,'Fixture',wh);
    insert into public.products(id,warehouse_id,name,unit) values (item,wh,'Item','pc');
    perform public.post_entry(gen_random_uuid(),base || jsonb_build_object(
      'kind','buy','contact',party,'amount',300,'lines',jsonb_build_array(
      jsonb_build_object('product',item,'name','Item','unit','pc','qty',10,'price',30))));
    bill := public.post_entry(gen_random_uuid(),base || jsonb_build_object(
      'kind','sale','contact',party,'amount',200,'lines',jsonb_build_array(
      jsonb_build_object('product',item,'name','Item','unit','pc','qty',3,'price','66.666667'))));
    payment := base || jsonb_build_object('kind','in','contact',party,'amount','80.001','account',cash,
       'alloc',jsonb_build_array(jsonb_build_object('id',bill,'amount','80.001')));
    receipt := public.post_entry(request_id,payment);
    if receipt is null or public.post_entry(request_id,payment) is distinct from receipt then
      raise exception 'Idempotency failed';
    end if;
    begin
      perform public.post_entry(request_id,payment || '{"notes":"changed"}');
      raise exception 'Conflicting retry accepted';
    exception when raise_exception then
      if sqlerrm <> 'Request key reused with different data' then raise; end if;
    end;
    begin
      perform public.post_entry(gen_random_uuid(),payment || jsonb_build_object(
        'amount',120,'alloc',jsonb_build_array(jsonb_build_object('id',bill,'amount',120))));
      raise exception 'Overpayment allowed';
    exception when raise_exception then
      if sqlerrm <> 'Invalid or excessive allocation' then raise; end if;
    end;
    begin
      perform public.post_entry(gen_random_uuid(),payment || jsonb_build_object('w',branch));
      raise exception 'Cross-warehouse payment allowed';
    exception when raise_exception then
      if sqlerrm <> 'Wrong account scope' then raise; end if;
    end;
    if (select count(*) from public.entries)<>3
       or not exists(select from public.open_balances where id=bill and outstanding=119.999)
       or not exists(select from public.inventory_balances where product_id=item and quantity=7 and worth=210)
       or not exists(select from public.account_balances where account_id=cash and balance=80.001)
       or exists(select from public.journal_lines group by entry_id having sum(amount)<>0)
       or not exists(select from public.audit_log where request_key=request_id) then
      raise exception 'Ledger or rollback verification failed';
    end if;
    begin
      insert into public.entries default values;
      raise exception 'Direct ledger insert granted';
    exception when insufficient_privilege then null; end;
    perform set_config('request.jwt.claim.sub',party::text,true);
    perform set_config('request.jwt.claims',jsonb_build_object('sub',party,'role','authenticated')::text,true);
    if exists(select from public.warehouses) or exists(select from public.open_balances)
       or exists(select from public.entries) then raise exception 'Non-owner read allowed'; end if;
    begin
      insert into public.contacts(name) values ('Denied');
      raise exception 'Non-owner insert allowed';
    exception when insufficient_privilege then null; end;
    begin
      perform public.post_entry(request_id,payment);
      raise exception 'Non-owner posting allowed';
    exception when insufficient_privilege then null; end;
    set local role anon;
    begin
      perform 1 from public.entries;
      raise exception 'Anonymous access allowed';
    exception when insufficient_privilege then null; end;
    raise exception using errcode='ZX001',message='Discard test records';
  exception when sqlstate 'ZX001' then null;
  end;
  if exists(select from public.warehouses where id in (wh,branch))
     or exists(select from daftari_private.requests where request_key=request_id)
     or exists(select from public.company_profile) then
    raise exception 'Fixture rollback failed';
  end if;
end $test$;
select true as rollback_checks_passed;

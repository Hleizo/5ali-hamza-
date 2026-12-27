-- Compare application objects and effective grants with a clean installation.
with app as (
  select c.*,n.nspname from pg_class c join pg_namespace n on n.oid=c.relnamespace
  where n.nspname in ('public','daftari_private') and c.relkind in ('r','v')
), routines as (
  select p.* from pg_proc p join pg_namespace n on n.oid=p.pronamespace
  where n.nspname='daftari_private' or (n.nspname='public' and p.proname in ('post_entry','commit_book','read_book','assistant_history'))
), roles as (
  select unnest(array['anon','authenticated','service_role']) as r
)
select
 array(select concat_ws(':',nspname,relname,relrowsecurity) from app where relkind='r' order by 1) tables,
 array(select concat_ws(':',relname,reloptions,pg_get_viewdef(oid)) from app where relkind='v' order by 1) views,
 array(select concat_ws(':',relname,attname,format_type(atttypid,atttypmod),attnotnull,attidentity,attgenerated)
   from app join pg_attribute on attrelid=app.oid where attnum>0 and not attisdropped order by 1) columns,
 array(select concat_ws(':',relname,conname,convalidated,pg_get_constraintdef(c.oid))
   from app join pg_constraint c on conrelid=app.oid where contype='f' order by 1) foreign_keys,
 array(select concat_ws(':',relname,conname,convalidated,pg_get_constraintdef(c.oid))
   from app join pg_constraint c on conrelid=app.oid where contype in ('p','u','c') order by 1) constraints,
 array(select concat_ws(':',indisvalid,indisready,pg_get_indexdef(indexrelid))
   from app join pg_index on indrelid=app.oid order by 1) indexes,
 array(select concat_ws(':',relname,tgname,tgenabled) from app join pg_trigger on tgrelid=app.oid where not tgisinternal order by 1) triggers,
 array(select concat_ws(':',proname,prosecdef,proconfig,replace(prosrc,chr(13),'')) from routines order by 1) functions,
 array(select concat_ws(':',tablename,policyname,permissive,roles,cmd,qual,with_check)
   from pg_policies where schemaname in ('public','daftari_private') order by 1) policies,
 array(select concat_ws(':',policyname,permissive,roles,cmd,qual,with_check)
   from pg_policies where schemaname='storage' and tablename='objects' order by 1) storage_policies,
 array(select concat_ws(':',id,name,public,file_size_limit,allowed_mime_types)
   from storage.buckets where id='daftari-private') buckets,
 array(select concat_ws(':',r,relname,pr) from roles cross join app
   cross join unnest(array['SELECT','INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER']) pr
   where has_table_privilege(r,app.oid,pr) order by 1) table_grants,
 array(select concat_ws(':',r,relname,attname,pr) from roles cross join app join pg_attribute a on a.attrelid=app.oid
   cross join unnest(array['SELECT','UPDATE','INSERT','REFERENCES']) pr
   where a.attnum>0 and not a.attisdropped and not has_table_privilege(r,app.oid,pr)
     and has_column_privilege(r,app.oid,attnum,pr) order by 1) column_grants,
 array(select concat_ws(':',r,proname) from roles cross join routines where has_function_privilege(r,oid,'EXECUTE') order by 1) function_grants,
 array(select r from roles where has_sequence_privilege(r,'public.entries_seq_seq','USAGE,SELECT,UPDATE')) sequence_grants;

import { readFileSync } from "node:fs";
export async function installFixture(exec) {
  await exec(
    `create role service_role;create role anon;create role authenticated;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;grant usage on schema auth to authenticated,anon; create schema storage;create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);create table storage.objects(bucket_id text,name text);alter table storage.objects enable row level security;grant usage on schema storage to authenticated,anon;grant select,insert on storage.objects to authenticated,anon;`,
  );
  await exec(
    readFileSync(
      new URL(
        "../supabase/migrations/20261227161636_initial_schema.sql",
        import.meta.url,
      ),
      "utf8",
    ),
  );
  await exec(
    readFileSync(
      new URL(
        "../supabase/migrations/20261227170000_repository_transactions.sql",
        import.meta.url,
      ),
      "utf8",
    ),
  );
  await exec(readFileSync(new URL("../supabase/migrations/20261227220000_assistant.sql",import.meta.url),"utf8"));
}

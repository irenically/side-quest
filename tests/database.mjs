import { PGlite } from '@electric-sql/pglite'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const p = new PGlite()
await p.exec(`
create role anon;
create role authenticated;
create schema auth;
create table auth.users(id uuid primary key);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.subject',true),'')::uuid $$;
grant usage on schema auth to authenticated;
create publication supabase_realtime;
`)
await p.exec(readFileSync(new URL('../supabase/migrations/20261210173526_core.sql', import.meta.url), 'utf8'))
const nova = 'a0000000-0000-4000-8000-000000000001'
const jax = 'a0000000-0000-4000-8000-000000000002'
const third = 'a0000000-0000-4000-8000-000000000003'
await p.exec(`insert into auth.users values ('${nova}'),('${jax}'),('${third}');
insert into public.profiles values ('${nova}','Nova'),('${jax}','Jax'),('${third}','Other');`)
const as = async (uid) => p.exec(`set role authenticated; select set_config('test.subject','${uid}',false)`)
const scalar = async (sql, params = []) => Object.values((await p.query(sql, params)).rows[0])[0]
await as(nova)
const crew = await scalar("select public.create_crew('Vice District')")
const code = await scalar('select public.make_invite($1)', [crew])
const secret = await scalar(
  "select public.create_mission($1,'Secret','', 'self',40,array[$2::uuid],restricted=>true)",
  [crew, nova],
)
await as(jax)
assert.equal(await scalar('select public.join_crew($1)', [code]), crew)
assert.equal(await scalar('select count(*) from public.mission_instances where id=$1', [secret]), 0)
await assert.rejects(scalar("select public.mission_action($1,'complete')", [secret]))
await as(third)
assert.equal(await scalar('select count(*) from public.crews'), 0)
await assert.rejects(scalar('select public.join_crew($1)', [code]))
await assert.rejects(
  scalar("select public.create_mission($1,'Bad','', 'crew',150,array[$2::uuid])", [crew, third]),
)
await as(nova)
const co = await scalar(
  "select public.create_mission($1,'Night drive','', 'crew',150,array[$2::uuid,$3::uuid],require_all=>true)",
  [crew, nova, jax],
)
assert.equal(await scalar("select public.mission_action($1,'complete')", [co]), 'active')
assert.equal(await scalar('select count(*) from public.xp_transactions'), 0)
await as(jax)
assert.equal(await scalar("select public.mission_action($1,'complete')", [co]), 'completed')
assert.equal(await scalar("select public.mission_action($1,'complete')", [co]), 'completed')
assert.equal(await scalar('select count(*) from public.xp_transactions'), 1)
await assert.rejects(p.exec(`insert into public.xp_transactions values ('${co}','${third}',500,'crew')`))
await p.exec('reset role')
assert.equal(await scalar('select count(*) from public.xp_transactions'), 2)
await as(nova)
const notice = await scalar(
  "select public.create_mission($1,'A coffee','', 'relationship',80,array[$2::uuid],starts=>now()+interval '1 hour')",
  [crew, jax],
)
await p.exec('reset role')
assert.equal(await scalar('select private.enqueue_releases()'), 0)
assert.equal(await scalar("select private.enqueue_releases(now()+interval '2 hours')"), 1)
assert.equal(await scalar("select private.enqueue_releases(now()+interval '2 hours')"), 0)
await as(jax)
assert.equal(await scalar('select count(*) from public.notifications where mission_id=$1', [notice]), 1)
await as(third)
assert.equal(await scalar('select count(*) from public.notifications'), 0)
console.log(
  'Migration verified: crew isolation, private visibility, invite redemption, unauthorized write denial, scheduled notification deduplication, and idempotent co-op XP.',
)
await p.close()

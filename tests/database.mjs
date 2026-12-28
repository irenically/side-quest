import { PGlite } from '@electric-sql/pglite'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const p = new PGlite()
await p.exec(`
create role anon;
create role authenticated;
create role service_role;
create schema auth;
create table auth.users(id uuid primary key, email text, raw_app_meta_data jsonb);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.subject',true),'')::uuid $$;
grant usage on schema auth to authenticated;
create publication supabase_realtime;
create schema storage;
create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
create table storage.objects(bucket_id text,name text,owner uuid,owner_id text,primary key(bucket_id,name));
alter table storage.objects enable row level security;
create function storage.foldername(path text) returns text[] language sql immutable as $$ select string_to_array(path,'/') $$;
grant usage on schema storage to authenticated;
grant select,insert,delete on storage.objects to authenticated;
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
await p.exec('reset role')
await p.exec(
  readFileSync(new URL('../supabase/migrations/20261211035324_live_world.sql', import.meta.url), 'utf8'),
)
await p.exec(
  readFileSync(
    new URL('../supabase/migrations/20261211040423_auth_metadata_provisioning.sql', import.meta.url),
    'utf8',
  ),
)
const first = 'a0000000-0000-4000-8000-000000000011'
const second = 'a0000000-0000-4000-8000-000000000012'
await p.query(
  "insert into auth.users values ($1,'fixture-one@sidequest.example',null),($2,'fixture-two@sidequest.example',$3)",
  [first, second, { side_quest_nickname: 'второй' }],
)
await p.query('update auth.users set raw_app_meta_data=$2 where id=$1', [
  first,
  { side_quest_nickname: 'первый' },
])
await p.query('update auth.users set raw_app_meta_data=$2 where id=$1', [
  first,
  { side_quest_nickname: 'первый', provider: 'email' },
])
await p.exec('set role service_role')
assert.equal(await scalar('select public.sq_lookup_login($1)', ['первый']), 'fixture-one@sidequest.example')
for (let i = 0; i < 8; i++) assert.equal(await scalar("select public.sq_allow_auth('fixture',true)"), true)
assert.equal(await scalar("select public.sq_allow_auth('fixture',true)"), false)
await as(first)
await assert.rejects(scalar('select public.sq_lookup_login($1)', ['второй']))
const household = await scalar("select public.create_crew('Fixture Family')")
await assert.rejects(scalar("select public.create_crew('Second household')"))
const invite = await scalar('select public.make_invite($1)', [household])
await as(second)
assert.equal(await scalar('select public.join_crew($1)', [invite]), household)
await as(first)
const objectiveMission = await scalar(
  `select public.sq_create_mission($1,'Fixture quest','', 'crew',75,array[$2::uuid,$3::uuid],
  'anywhere',false,true,null,null,null,null,null,null,array['First','Second'],true,false,false)`,
  [household, first, second],
)
await assert.rejects(scalar("select public.mission_action($1,'complete')", [objectiveMission]))
await assert.rejects(scalar('select public.sq_set_objective($1,2,true)', [objectiveMission]))
await scalar('select public.sq_set_objective($1,1,true)', [objectiveMission])
await as(third)
await assert.rejects(scalar('select public.sq_set_objective($1,2,true)', [objectiveMission]))
assert.equal(await scalar('select count(*) from public.mission_instances where id=$1', [objectiveMission]), 0)
await as(second)
await scalar('select public.sq_set_objective($1,2,true)', [objectiveMission])
assert.equal(await scalar("select public.mission_action($1,'complete')", [objectiveMission]), 'active')
await as(first)
assert.equal(await scalar("select public.mission_action($1,'complete')", [objectiveMission]), 'completed')
await scalar('select public.sq_archive($1)', [objectiveMission])
assert.equal(
  await scalar('select count(*) from public.xp_transactions where mission_id=$1', [objectiveMission]),
  1,
)
console.log(
  'Live migration verified: auth provisioning, login isolation, rate limiting, one household per account, and cross-player objectives and XP.',
)
await p.exec('reset role')
await p.exec(
  readFileSync(new URL('../supabase/migrations/20261211042454_crew_profiles.sql', import.meta.url), 'utf8'),
)
const avatarPath = first + '/a0000000-0000-4000-8000-000000000099.jpg'
await as(first)
await p.query("insert into storage.objects(bucket_id,name) values('side-quest-avatars',$1)", [avatarPath])
await p.query("update public.profiles set display_name='Штурман',avatar_path=$2 where id=$1", [
  first,
  avatarPath,
])
assert.equal(await scalar('select display_name from public.profiles where id=$1', [first]), 'Штурман')
await assert.rejects(p.query("update public.profiles set nickname='changed_login' where id=$1", [first]))
await as(second)
assert.equal(await scalar('select display_name from public.profiles where id=$1', [first]), 'Штурман')
assert.equal(await scalar('select count(*) from storage.objects where name=$1', [avatarPath]), 1)
await p.query("update public.profiles set display_name='Hacked' where id=$1", [first])
assert.equal(await scalar('select display_name from public.profiles where id=$1', [first]), 'Штурман')
await assert.rejects(p.query('update public.profiles set avatar_path=$2 where id=$1', [second, avatarPath]))
await assert.rejects(
  p.query("insert into storage.objects(bucket_id,name) values('side-quest-avatars',$1)", [
    first + '/a0000000-0000-4000-8000-000000000098.jpg',
  ]),
)
await p.query('delete from storage.objects where name=$1', [avatarPath])
assert.equal(await scalar('select count(*) from storage.objects where name=$1', [avatarPath]), 1)
await as(third)
assert.equal(await scalar('select count(*) from public.profiles where id=$1', [first]), 0)
assert.equal(await scalar('select count(*) from storage.objects where name=$1', [avatarPath]), 0)
await as(first)
await p.query('delete from storage.objects where name=$1', [avatarPath])
assert.equal(await scalar('select count(*) from storage.objects where name=$1', [avatarPath]), 0)
console.log(
  'Profile migration verified: display nickname is separate from login; avatars are only accessible within the crew and only owners can write.',
)
await p.exec('reset role')
await p.exec(
  readFileSync(
    new URL('../supabase/migrations/20261211050351_crew_pet_contacts.sql', import.meta.url),
    'utf8',
  ),
)
await as(nova)
const cat = await scalar(
  "insert into public.pets(crew_id,name,species) values($1,'Miso','cat') returning id",
  [crew],
)
await as(jax)
assert.equal(await scalar('select name from public.pets where id=$1', [cat]), 'Miso')
assert.ok(
  await scalar("insert into public.pets(crew_id,name,species) values($1,'Nori','cat') returning id", [crew]),
)
const createPetMission = `select public.sq_create_mission(
  $1,'Feed Miso','',$4::text,60,array[$2::uuid],'home',false,false,null,null,null,null,null,null,
  array['Fill food bowl']::text[],false,false,false,$3)`
const petMission = await scalar(createPetMission, [crew, jax, cat, 'pet'])
assert.equal(await scalar('select pet_id from public.mission_instances where id=$1', [petMission]), cat)
assert.equal(
  await scalar('select title from public.mission_objectives where mission_id=$1', [petMission]),
  'Fill food bowl',
)
await assert.rejects(scalar(createPetMission, [crew, jax, cat, 'self']))
await as(third)
assert.equal(await scalar('select count(*) from public.pets where id=$1', [cat]), 0)
await assert.rejects(
  scalar("insert into public.pets(crew_id,name,species) values($1,'Stray','cat') returning id", [crew]),
)
await assert.rejects(scalar(createPetMission, [crew, third, cat, 'pet']))
const otherCrew = await scalar("select public.create_crew('Independent household')")
await assert.rejects(scalar(createPetMission, [otherCrew, third, cat, 'pet']))
console.log('Pet profiles and mission links verified for crew members and outsiders.')
await p.exec('reset role')
for (const migration of ['20261211051026_crew_home_base.sql', '20261211051238_npc_pet_portraits.sql']) {
  await p.exec(readFileSync(new URL('../supabase/migrations/' + migration, import.meta.url), 'utf8'))
}

await as(nova)
const saveBase = 'select public.sq_save_home_base($1,$2,$3)'
await scalar(saveBase, [crew, 48.85, 2.35])
await as(jax)
assert.equal(
  await scalar('select longitude from public.saved_locations where home_base and crew_id=$1', [crew]),
  2.35,
)
await scalar(saveBase, [crew, 40.71, -74])
assert.equal(
  await scalar('select count(*) from public.saved_locations where home_base and crew_id=$1', [crew]),
  1,
)
const portrait = crew + '/' + cat + '/a0000000-0000-4000-8000-000000000012.jpg'
const addPortrait = "insert into storage.objects(bucket_id,name) values('side-quest-pet-portraits',$1)"
await p.query(addPortrait, [portrait])
await p.query("update public.pets set npc_role='The Inspector',avatar_path=$2 where id=$1", [cat, portrait])
await scalar('select public.sq_set_objective($1,1,true)', [petMission])
assert.equal(await scalar("select public.mission_action($1,'complete')", [petMission]), 'completed')
await as(third)
await assert.rejects(scalar(saveBase, [crew, 20, 20]))
assert.equal(
  await scalar('select count(*) from public.saved_locations where home_base and crew_id=$1', [crew]),
  0,
)
await scalar(saveBase, [otherCrew, 20, 20])
assert.equal(await scalar('select count(*) from storage.objects where name=$1', [portrait]), 0)
await assert.rejects(p.query(addPortrait, [portrait]))
await p.query('delete from public.pets where id=$1', [cat])
await as(nova)
assert.equal(
  await scalar('select latitude from public.saved_locations where home_base and crew_id=$1', [crew]),
  40.71,
)
assert.equal(await scalar('select count(*) from storage.objects where name=$1', [portrait]), 1)
assert.equal(await scalar('select npc_role from public.pets where id=$1', [cat]), 'The Inspector')
await p.query('delete from public.pets where id=$1', [cat])
await p.query('delete from storage.objects where name=$1', [portrait])
await as(jax)
assert.equal(await scalar('select count(*) from public.pets where id=$1', [cat]), 0)
assert.equal(await scalar('select pet_id from public.mission_instances where id=$1', [petMission]), null)
assert.equal(
  await scalar('select state from public.mission_instances where id=$1', [petMission]),
  'completed',
)
assert.equal(
  await scalar('select amount from public.xp_transactions where mission_id=$1 and player_id=$2', [
    petMission,
    jax,
  ]),
  60,
)
console.log(
  'Crew-wide Home Base, private portraits, and pet deletion with preserved mission history verified.',
)
await p.exec('reset role')
await p.exec(
  readFileSync(new URL('../supabase/migrations/20261211140020_live_recurrence.sql', import.meta.url), 'utf8'),
)
assert.equal(
  await scalar("select private.sq_repeat_instant('2026-03-08 02:30','America/New_York')::text"),
  '2026-03-08 07:30:00+00',
)
assert.equal(
  await scalar("select private.sq_repeat_instant('2026-11-01 01:30','America/New_York')::text"),
  '2026-11-01 05:30:00+00',
)
assert.equal(
  await scalar(
    "select private.sq_repeat_next('2026-12-11T23:00Z','2026-12-11','custom',array[1,3],'08:00','UTC')::text",
  ),
  '2026-12-14 08:00:00+00',
)
assert.equal(
  await scalar(
    "select private.sq_repeat_next('2026-12-11T23:00Z','2026-12-11','weekly','{}','20:00','UTC')::text",
  ),
  '2026-12-18 20:00:00+00',
)
assert.equal(
  await scalar(
    "select private.sq_repeat_end('2026-12-11T23:00Z','2026-12-12T23:00Z','23:00','01:00','UTC')::text",
  ),
  '2026-12-12 01:00:00+00',
)

const repeat = `select public.sq_create_recurring(
  $1,'Shared daily','', 'pet',50,$2::uuid[],'home',$3,false,current_date+1,
  null,null,null,array['Refill water'],false,false,false,null,'daily','{}','19:00',null,'UTC')`
await as(nova)
const occurrence = await scalar(repeat, [crew, [nova, jax], false])
const series = await scalar('select template_id from public.mission_instances where id=$1', [occurrence])
await assert.rejects(scalar(repeat, [crew, [nova, third], false]))
const privateOccurrence = await scalar(repeat, [crew, [nova], true])
const privateSeries = await scalar('select template_id from public.mission_instances where id=$1', [
  privateOccurrence,
])
await p.exec('reset role')
const release = await scalar('select release_at::text from public.mission_instances where id=$1', [
  occurrence,
])
assert.equal(await scalar('select private.sq_generate_repeats($1)', [release]), 2)
assert.equal(await scalar('select private.sq_generate_repeats($1)', [release]), 0)
const next = await scalar('select id from public.mission_instances where template_id=$1 and id<>$2', [
  series,
  occurrence,
])
assert.equal(await scalar('select count(*) from public.mission_objectives where mission_id=$1', [next]), 1)
assert.equal(await scalar('select count(*) from public.mission_participants where mission_id=$1', [next]), 2)

await as(jax)
assert.equal(await scalar('select count(*) from public.mission_instances where template_id=$1', [series]), 2)
assert.equal(await scalar('select count(*) from public.mission_templates where id=$1', [privateSeries]), 0)
assert.equal(
  await scalar('select count(*) from public.mission_instances where template_id=$1', [privateSeries]),
  0,
)
await assert.rejects(scalar('select private.sq_generate_repeats(now())'))
await assert.rejects(scalar('select public.sq_stop_repeat($1)', [series]))
await as(third)
assert.equal(await scalar('select count(*) from public.mission_templates where id=$1', [series]), 0)
await assert.rejects(scalar('select public.sq_stop_repeat($1)', [series]))
await assert.rejects(scalar(repeat, [crew, [third], true]))

// Use a synthetic past release to exercise completion without waiting until tomorrow.
await p.exec('reset role')
await p.query("update public.mission_instances set release_at=now()-interval '1 minute' where id=$1", [
  occurrence,
])
await as(jax)
await scalar('select public.sq_set_objective($1,1,true)', [occurrence])
assert.equal(await scalar("select public.mission_action($1,'complete')", [occurrence]), 'completed')
assert.equal(await scalar("select public.mission_action($1,'complete')", [occurrence]), 'completed')
assert.equal(await scalar('select count(*) from public.xp_transactions where mission_id=$1', [occurrence]), 1)
await as(nova)
await scalar('select public.sq_stop_repeat($1)', [series])
assert.equal(
  await scalar('select state from public.mission_instances where id=$1', [occurrence]),
  'completed',
)
assert.equal(await scalar('select state from public.mission_instances where id=$1', [next]), 'cancelled')
assert.equal(await scalar('select next_release from public.mission_templates where id=$1', [series]), null)
console.log(
  'Live recurrence verified: local weekdays and DST, idempotent generation, shared XP, privacy, and stopping future repeats.',
)
await p.exec('reset role')
await p.exec(
  readFileSync(new URL('../supabase/migrations/20261211141200_web_push.sql', import.meta.url), 'utf8'),
)
const endpoint = 'https://fcm.googleapis.com/fcm/send/fixture-jax'
const addDevice = `insert into public.sq_push_devices(endpoint,p256dh,auth,timezone,quiet_from,quiet_to)
  values($1,$2,$3,'UTC','23:00','07:00') returning id`
await as(jax)
const device = await scalar(addDevice, [endpoint, 'A'.repeat(87), 'B'.repeat(22)])
await assert.rejects(
  scalar(addDevice, ['https://fcm.googleapis.com@elsewhere.invalid/send', 'A'.repeat(87), 'B'.repeat(22)]),
)
await assert.rejects(scalar('select count(*) from public.sq_claim_push()'))
await as(nova)
assert.equal(await scalar('select count(*) from public.sq_push_devices where id=$1', [device]), 0)
await p.query('delete from public.sq_push_devices where id=$1', [device])
await as(third)
assert.equal(await scalar('select count(*) from public.sq_push_devices where id=$1', [device]), 0)
await as(nova)
const requestPush = await scalar(
  "select public.create_mission($1,'Push request','', 'relationship',40,array[$2::uuid],starts=>'2030-01-01T23:05Z')",
  [crew, jax],
)
const sharedPush = await scalar(
  `select public.sq_create_mission($1,'Scheduled push','', 'pet',40,array[$2::uuid,$3::uuid],
    'home',false,false,'2030-01-01T23:05Z',null,null,null,null,null,'{}',false,true,false)`,
  [crew, nova, jax],
)
await p.exec('reset role')
assert.equal(await scalar("select count(*) from private.sq_claim_push('2030-01-02T00:30Z')"), 0)
await p.query("update public.mission_instances set state='completed' where id=$1", [sharedPush])
const result = await p.query("select mission_id,kind from private.sq_claim_push('2030-01-02T07:00Z')")
assert.deepEqual(result.rows, [{ mission_id: requestPush, kind: 'request' }])
assert.equal(await scalar("select count(*) from private.sq_claim_push('2030-01-02T07:00Z')"), 0)
await scalar("select private.sq_finish_push($1,$2,1,'sent')", [device, requestPush])
assert.equal(await scalar("select count(*) from private.sq_claim_push('2030-01-02T07:03Z')"), 0)
console.log(
  'Web Push verified: owner-only subscriptions, provider restrictions, quiet hours, completed mission suppression and idempotent delivery claims.',
)

await p.exec('reset role')
await p.exec(
  readFileSync(
    new URL('../supabase/migrations/20261211143445_account_and_mission_edit.sql', import.meta.url),
    'utf8',
  ),
)
await scalar('select public.sq_store_recovery($1,$2)', [first, 'a'.repeat(64)])
assert.equal(
  await scalar(
    'select public.sq_use_recovery((select nickname from private.sq_accounts where user_id=$1),$2)',
    [first, 'b'.repeat(64)],
  ),
  null,
)
assert.equal(
  await scalar(
    'select public.sq_use_recovery((select nickname from private.sq_accounts where user_id=$1),$2)',
    [first, 'a'.repeat(64)],
  ),
  first,
)
assert.equal(
  await scalar(
    'select public.sq_use_recovery((select nickname from private.sq_accounts where user_id=$1),$2)',
    [first, 'a'.repeat(64)],
  ),
  null,
)
await as(nova)
await assert.rejects(scalar('select public.sq_store_recovery($1,$2)', [first, 'a'.repeat(64)]))
const edit = 'select public.sq_edit_mission($1,$2::jsonb,$3)'
const changed = {
  title: 'Refill the bowl',
  description: 'Use fresh water',
  xp: 70,
  objectives: ['Wash the bowl'],
}
const editable = await scalar(
  "select public.create_mission($1,'Fresh','', 'pet',5,array[$2::uuid,$3::uuid])",
  [crew, nova, jax],
)
assert.equal(await scalar(edit, [editable, JSON.stringify(changed), false]), editable)
assert.equal(await scalar('select xp from public.mission_instances where id=$1', [editable]), 70)
assert.equal(
  await scalar('select title from public.mission_objectives where mission_id=$1', [editable]),
  'Wash the bowl',
)
await as(jax)
await assert.rejects(scalar(edit, [editable, JSON.stringify(changed), false]))
await scalar('select public.sq_set_objective($1,1,true)', [editable])
await as(nova)
await assert.rejects(scalar(edit, [editable, JSON.stringify(changed), false]))
const revision = {
  ...changed,
  cadence: 'weekly',
  startDay: '2030-01-04',
  clock: '17:00',
  close: null,
  weekdays: [],
  timezone: 'UTC',
}
const seededRepeat = await scalar(repeat, [crew, [nova, jax], false])
const editedSeries = await scalar('select template_id from public.mission_instances where id=$1', [
  seededRepeat,
])
await as(third)
await assert.rejects(scalar(edit, [editedSeries, JSON.stringify(revision), true]))
await as(nova)
const replacement = await scalar(edit, [editedSeries, JSON.stringify(revision), true])
assert.notEqual(replacement, seededRepeat)
assert.equal(
  await scalar('select template_id from public.mission_instances where id=$1', [replacement]),
  editedSeries,
)
assert.equal(
  await scalar('select release_at::text from public.mission_instances where id=$1', [replacement]),
  '2030-01-04 17:00:00+00',
)
const historic = await scalar(repeat, [crew, [nova, jax], false])
const historicSeries = await scalar('select template_id from public.mission_instances where id=$1', [
  historic,
])
await p.exec('reset role')
await p.query("update public.mission_instances set release_at=now()-interval '1 minute' where id=$1", [
  historic,
])
await as(jax)
await scalar('select public.sq_set_objective($1,1,true)', [historic])
assert.equal(await scalar("select public.mission_action($1,'complete')", [historic]), 'completed')
await as(nova)
await scalar(edit, [historicSeries, JSON.stringify(revision), true])
assert.equal(await scalar('select state from public.mission_instances where id=$1', [historic]), 'completed')
assert.equal(
  await scalar('select title from public.mission_instances where id=$1', [historic]),
  'Shared daily',
)
await as(jax)
assert.equal(await scalar('select amount from public.xp_transactions where mission_id=$1', [historic]), 50)
await as(jax)
await assert.rejects(scalar('select public.sq_prepare_account_deletion($1)', [nova]))
await as(nova)
await scalar('select public.sq_leave_crew()')
assert.equal(await scalar('select count(*) from public.crews where id=$1', [crew]), 0)
await as(jax)
assert.equal(await scalar('select count(*) from public.crews where id=$1', [crew]), 1)
assert.equal(await scalar('select owner_id from public.mission_instances where id=$1', [editable]), jax)
assert.equal(
  await scalar('select next_release from public.mission_templates where id=$1', [editedSeries]),
  null,
)
await p.exec('reset role')
await p.query("insert into private.sq_accounts(nickname,user_id) values('fixture_jax',$1)", [jax])
await scalar('select public.sq_prepare_account_deletion($1)', [jax])
await p.query('delete from auth.users where id=$1', [jax])
assert.equal(await scalar('select count(*) from public.crews where id=$1', [crew]), 0)
console.log(
  'Account and mission changes verified: one-time recovery, owner-only edits, frozen progress and equal crew exit.',
)

await p.exec('reset role')
await p.exec(
  readFileSync(new URL('../supabase/migrations/20261211145805_crew_birthdays.sql', import.meta.url), 'utf8'),
)
await as(first)
const crewBirthday = await scalar(
  'insert into public.sq_birthdays(crew_id,member_id,birth_month,birth_day) values($1,$2,2,29) returning id',
  [household, first],
)
const lovedBirthday = await scalar(
  "insert into public.sq_birthdays(crew_id,contact_name,birth_month,birth_day,remind_days) values($1,'Aunt May',1,2,7) returning id",
  [household],
)
await assert.rejects(
  scalar(
    "insert into public.sq_birthdays(crew_id,contact_name,birth_month,birth_day) values($1,'Invalid',2,30) returning id",
    [household],
  ),
)
const birthdayDevice = `insert into public.sq_push_devices(endpoint,p256dh,auth,timezone,quiet_from,quiet_to,birthdays)
  values($1,$2,$3,$4,$5,$6,true) returning id`
const firstDevice = await scalar(birthdayDevice, [
  'https://fcm.googleapis.com/fcm/send/first-birthdays',
  'A'.repeat(87),
  'B'.repeat(22),
  'UTC',
  '00:00',
  '00:00',
])
await as(second)
assert.equal(await scalar('select count(*) from public.sq_birthdays where crew_id=$1', [household]), 2)
assert.equal(
  (await p.query('update public.sq_birthdays set birth_day=28 where id=$1 returning id', [crewBirthday])).rows
    .length,
  0,
)
assert.equal(
  (
    await p.query("update public.sq_birthdays set contact_name='May' where id=$1 returning id", [
      lovedBirthday,
    ])
  ).rows.length,
  1,
)
await assert.rejects(scalar('select count(*) from public.sq_claim_birthday_push()'))
const secondDevice = await scalar(birthdayDevice, [
  'https://fcm.googleapis.com/fcm/send/second-birthdays',
  'A'.repeat(87),
  'B'.repeat(22),
  'America/New_York',
  '08:00',
  '10:00',
])
await as(third)
assert.equal(await scalar('select count(*) from public.sq_birthdays where crew_id=$1', [household]), 0)
await assert.rejects(
  scalar(
    "insert into public.sq_birthdays(crew_id,contact_name,birth_month,birth_day) values($1,'Outsider',1,2) returning id",
    [household],
  ),
)
await p.exec('reset role')
assert.equal(await scalar('select private.sq_birthday_on(2031,2,29)::text'), '2031-02-28')
assert.equal(await scalar('select private.sq_birthday_on(2032,2,29)::text'), '2032-02-29')
const claimBirthday =
  'select device_id,birthday_id,occurrence::text as occurrence from private.sq_claim_birthday_push($1)'
assert.deepEqual((await p.query(claimBirthday, ['2030-12-26T08:59Z'])).rows, [])
assert.deepEqual((await p.query(claimBirthday, ['2030-12-26T09:00Z'])).rows, [
  { device_id: firstDevice, birthday_id: lovedBirthday, occurrence: '2031-01-02' },
])
await scalar("select private.sq_finish_birthday_push($1,$2,'2031-01-02',1,'sent')", [
  firstDevice,
  lovedBirthday,
])
assert.deepEqual((await p.query(claimBirthday, ['2030-12-26T14:30Z'])).rows, [])
assert.deepEqual((await p.query(claimBirthday, ['2030-12-26T15:00Z'])).rows, [
  { device_id: secondDevice, birthday_id: lovedBirthday, occurrence: '2031-01-02' },
])
assert.deepEqual((await p.query(claimBirthday, ['2030-12-26T15:00Z'])).rows, [])
assert.deepEqual((await p.query(claimBirthday, ['2031-02-21T15:00Z'])).rows, [
  { device_id: secondDevice, birthday_id: crewBirthday, occurrence: '2031-02-28' },
])
await as(second)
await p.query('update public.sq_push_devices set birthdays=false where id=$1', [secondDevice])
await p.exec('reset role')
assert.deepEqual((await p.query(claimBirthday, ['2032-02-22T15:00Z'])).rows, [])
console.log(
  'Birthday dates and reminders verified: crew privacy, personal date ownership, year boundaries, leap days, quiet hours, per-device opt-in and deduplication.',
)

await p.exec('reset role')
await p.exec(
  readFileSync(new URL('../supabase/migrations/20261211155711_crew_occasions.sql', import.meta.url), 'utf8'),
)
await as(first)
const lithuania = await p.query('select code,holiday_date::text from public.sq_lithuanian_days(2026)')
const year2026 = lithuania.rows.filter((row) => row.holiday_date.startsWith('2026'))
const year2027 = lithuania.rows.filter((row) => row.holiday_date.startsWith('2027'))
assert.equal(year2026.length, 16)
assert.equal(year2026.find((r) => r.code === 'easter-monday').holiday_date, '2026-04-06')
assert.equal(year2027.find((r) => r.code === 'easter-monday').holiday_date, '2027-03-29')
assert.equal(year2026.find((r) => r.code === 'mothers-day').holiday_date, '2026-05-03')
assert.equal(year2026.find((r) => r.code === 'fathers-day').holiday_date, '2026-06-07')
assert.equal(year2026.find((r) => r.code === 'all-souls').holiday_date, '2026-11-02')
await assert.rejects(scalar('select count(*) from public.sq_lithuanian_days(0)'))
const anniversary = await scalar(
  "insert into public.sq_birthdays(crew_id,contact_name,birth_month,birth_day,remind_days,occasion_kind,occasion_year) values($1,'Wedding',7,7,7,'anniversary',2020) returning id",
  [household],
)
const easter = await scalar(
  "insert into public.sq_birthdays(crew_id,contact_name,birth_month,birth_day,remind_days,occasion_kind,holiday_code) values($1,'Easter',4,6,7,'holiday','easter-monday') returning id",
  [household],
)
await assert.rejects(
  scalar(
    "insert into public.sq_birthdays(crew_id,contact_name,birth_month,birth_day,occasion_kind,holiday_code) values($1,'Duplicate',4,6,'holiday','easter-monday') returning id",
    [household],
  ),
)
await as(third)
assert.equal(await scalar('select count(*) from public.sq_birthdays where id=$1', [anniversary]), 0)
await assert.rejects(scalar('select count(*) from public.sq_claim_occasion_push()'))
await p.exec('reset role')
assert.deepEqual((await p.query(claimBirthday, ['2027-03-22T10:00Z'])).rows, [])
await as(first)
await p.query('update public.sq_push_devices set occasions=true where id=$1', [firstDevice])
await p.exec('reset role')
assert.deepEqual((await p.query(claimBirthday, ['2027-03-22T10:00Z'])).rows, [
  { device_id: firstDevice, birthday_id: easter, occurrence: '2027-03-29' },
])
assert.deepEqual((await p.query(claimBirthday, ['2031-06-30T10:00Z'])).rows, [
  { device_id: firstDevice, birthday_id: anniversary, occurrence: '2031-07-07' },
])
console.log(
  'Lithuanian holidays and occasions verified: 16 statutory dates, moveable Easter, yearly anniversaries and separate notification opt-in.',
)

await p.exec('reset role')
await p.exec(
  readFileSync(new URL('../supabase/migrations/20261212120000_rapport.sql', import.meta.url), 'utf8'),
)
const consent = 'select public.sq_set_rapport_consent($1,$2,$3)'
const request =
  "select public.create_mission($1,'Rapport fixture','', 'relationship',40,array[$2::uuid],closes=>now()+interval '1 hour')"
const missionAction = 'select public.mission_action($1,$2)'
const eventKinds = async (mission) =>
  (
    await p.query('select kind from public.sq_rapport_events where mission_id=$1 order by kind', [mission])
  ).rows.map((row) => row.kind)
await as(first)
const unilateral = await scalar(request, [household, second])
await scalar(consent, [household, second, true])
await as(second)
await scalar(missionAction, [unilateral, 'decline'])
assert.deepEqual(await eventKinds(unilateral), [])
await scalar(consent, [household, first, true])
await as(first)
const accepted = await scalar(request, [household, second])
const cancelled = await scalar(request, [household, second])
const declined = await scalar(request, [household, second])
const optingOut = await scalar(request, [household, second])
const privateWork = await scalar(
  "select public.create_mission($1,'Private prep','','relationship',40,array[$2::uuid],restricted=>true)",
  [household, first],
)
await scalar(missionAction, [privateWork, 'complete'])
assert.deepEqual(await eventKinds(privateWork), [])
await as(second)
await scalar(missionAction, [accepted, 'accept'])
await scalar(missionAction, [cancelled, 'accept'])
await scalar(missionAction, [optingOut, 'accept'])
await scalar(missionAction, [declined, 'decline'])
assert.deepEqual(await eventKinds(accepted), ['missed'])
assert.equal(
  await scalar(
    'select at=deadline_at and at>now() from public.sq_rapport_events join public.mission_instances on mission_id=id where id=$1',
    [accepted],
  ),
  true,
)
await scalar(missionAction, [accepted, 'complete'])
await scalar(missionAction, [accepted, 'complete'])
assert.deepEqual(await eventKinds(accepted), ['completed'])
assert.deepEqual(await eventKinds(declined), ['declined'])
assert.equal(await scalar('select count(*) from public.xp_transactions where mission_id=$1', [declined]), 0)
assert.equal(
  await scalar('select from_id=$2 and toward_id=$3 from public.sq_rapport_events where mission_id=$1', [
    accepted,
    first,
    second,
  ]),
  true,
)
await as(first)
await scalar(missionAction, [cancelled, 'cancel'])
assert.deepEqual(await eventKinds(cancelled), [])
await scalar(consent, [household, second, false])
assert.deepEqual(await eventKinds(optingOut), [])
await as(third)
assert.equal(await scalar('select count(*) from public.sq_rapport_events'), 0)
assert.equal(await scalar('select count(*) from public.sq_rapport_consent'), 0)
await assert.rejects(scalar(consent, [household, first, true]))
await assert.rejects(p.exec('delete from public.sq_rapport_events'))
console.log(
  'Game affinity verified: pair consent, reserved deadlines, cancellation, opt-out, private quests, no XP deductions, and outsider isolation.',
)

await p.exec('reset role')
for (const migration of ['20261212130000_organizing.sql', '20261212140000_memories.sql']) {
  await p.exec(readFileSync(new URL('../supabase/migrations/' + migration, import.meta.url), 'utf8'))
}
await as(first)
const bowling = await scalar(
  "select public.sq_create_organized($1,'Bowling','Private until disclosed','crew',75,array[$2::uuid,$3::uuid],'anywhere',null,null,null,null,null,null,'{}',false,true,true,false,null)",
  [household, first, second],
)
const organize = 'select public.sq_organizer_action($1,$2)'
const stash = 'insert into public.sq_mission_memories(mission_id,note,photo) values($1,$2,$3)'
const xpFor = 'select count(*) from public.xp_transactions where mission_id=$1 and award_kind=$2'
await scalar(organize, [bowling, 'organize'])
await scalar(organize, [bowling, 'organize'])
assert.equal(await scalar(xpFor, [bowling, 'organization']), 1)
await assert.rejects(scalar(missionAction, [bowling, 'complete']))
await assert.rejects(p.query(stash, [bowling, 'Too early', null]))
await as(second)
assert.equal(await scalar('select count(*) from public.mission_instances where id=$1', [bowling]), 0)
assert.equal(
  await scalar('select count(*) from public.mission_participants where mission_id=$1', [bowling]),
  0,
)
await assert.rejects(scalar(organize, [bowling, 'reveal']))
await assert.rejects(scalar(missionAction, [bowling, 'complete']))
await p.exec('reset role')
await scalar('select private.enqueue_releases()')
assert.equal(
  await scalar('select count(*) from public.notifications where mission_id=$1 and player_id=$2', [
    bowling,
    second,
  ]),
  0,
)
await as(first)
await scalar(organize, [bowling, 'reveal'])
await p.exec('reset role')
await scalar('select private.enqueue_releases()')
assert.equal(
  await scalar('select count(*) from public.notifications where mission_id=$1 and player_id=$2', [
    bowling,
    second,
  ]),
  1,
)
await as(first)
assert.equal(await scalar(missionAction, [bowling, 'complete']), 'active')
await as(second)
assert.equal(await scalar(missionAction, [bowling, 'complete']), 'completed')
assert.equal(await scalar(xpFor, [bowling, 'completion']), 1)
assert.equal(await scalar(xpFor, [bowling, 'organization']), 0)
await p.query(stash, [bowling, 'First strike!', null])
await assert.rejects(p.query(stash, [bowling, 'Duplicate', null]))
await as(first)
assert.equal(
  await scalar('select note from public.sq_mission_memories where mission_id=$1', [bowling]),
  'First strike!',
)
const partnerEdit = await p.query(
  "update public.sq_mission_memories set note='Tampered' where mission_id=$1 returning note",
  [bowling],
)
assert.equal(partnerEdit.rows.length, 0)
await p.query(stash, [bowling, 'Good evening', 'data:image/jpeg;base64,AAAA'])
await assert.rejects(p.query(stash, [privateWork, 'Bad photo', 'data:text/html;base64,AAAA']))
await p.query(stash, [privateWork, 'Personal memory', null])
assert.equal(await scalar(xpFor, [bowling, 'completion']), 1)
assert.equal(await scalar(xpFor, [bowling, 'organization']), 1)
await as(second)
assert.equal(
  await scalar('select count(*) from public.sq_mission_memories where mission_id=$1', [privateWork]),
  0,
)
await as(third)
assert.equal(
  await scalar('select count(*) from public.sq_mission_memories where mission_id=$1', [bowling]),
  0,
)
await assert.rejects(p.query(stash, [bowling, 'Outsider', null]))
await assert.rejects(scalar(organize, [bowling, 'organize']))
console.log(
  'Organizing and memories verified: surprise and push privacy, separate idempotent XP, participant-only writes, author ownership and crew isolation.',
)

await p.exec('reset role')
await p.exec(
  readFileSync(new URL('../supabase/migrations/20261212150000_surprise_quests.sql', import.meta.url), 'utf8'),
)
const generateSurprises = 'select private.sq_generate_surprises($1)'
const setSurprises = async (player, random, paused) =>
  p.query(
    'insert into public.user_preferences(player_id,settings) values($1,$2) on conflict(player_id) do update set settings=excluded.settings',
    [player, { settings: { random, paused }, surpriseTimezone: 'UTC' }],
  )
await as(first)
await setSurprises(first, true, false)
await assert.rejects(scalar(generateSurprises, ['2027-02-01T12:00Z']))
await as(second)
await setSurprises(second, true, true)
await p.exec('reset role')
const surprises = 'select id from public.mission_instances where surprise_slot is not null'
const slotTimes = ['2027-02-01T20:00Z', '2027-02-02T20:00Z', '2027-02-03T20:00Z']
let generated = 0
for (const time of slotTimes) {
  const count = await scalar(generateSurprises, [time])
  generated += count
  assert.equal(await scalar(generateSurprises, [time]), 0)
}
assert.equal(generated, 1)
const worldOffer = await scalar(surprises)
await as(second)
assert.equal((await p.query(surprises)).rows.length, 0)
await assert.rejects(scalar(missionAction, [worldOffer, 'complete']))
await as(third)
assert.equal((await p.query(surprises)).rows.length, 0)
await as(first)
assert.equal(await scalar(surprises), worldOffer)
await assert.rejects(
  scalar('select public.sq_edit_mission($1,$2,false)', [worldOffer, { title: 'Tampered', xp: 500 }]),
)
await p.exec('reset role')
assert.equal(await scalar('select notify from public.mission_instances where id=$1', [worldOffer]), false)
assert.equal(
  await scalar('select count(*) from public.mission_participants where mission_id=$1', [worldOffer]),
  1,
)
console.log(
  'Surprise quests verified: schedule deduplication, per-player opt-in, pause, private visibility and fixed rewards.',
)

await p.exec('reset role')
await p.exec(
  readFileSync(
    new URL('../supabase/migrations/20261212160000_shared_locations.sql', import.meta.url),
    'utf8',
  ),
)
const sharePoint = 'select public.sq_share_location($1,$2,$3)'
const points = 'select count(*) from public.sq_shared_locations where crew_id=$1'
await as(first)
await scalar(sharePoint, [household, 25.25, 54.7])
await scalar(sharePoint, [household, 25.26, 54.71])
assert.equal(await scalar(points, [household]), 1)
await assert.rejects(scalar(sharePoint, [household, 181, 54.7]))
await assert.rejects(p.query('update public.sq_shared_locations set longitude=10'))
await as(second)
assert.equal(
  await scalar('select longitude from public.sq_shared_locations where player_id=$1', [first]),
  25.26,
)
await scalar(sharePoint, [household, null, null])
assert.equal(await scalar(points, [household]), 1)
await scalar(sharePoint, [household, 25.28, 54.72])
assert.equal(await scalar(points, [household]), 2)
await as(third)
assert.equal(await scalar(points, [household]), 0)
await assert.rejects(scalar(sharePoint, [household, 25.1, 54.1]))
await as(first)
await scalar(sharePoint, [household, null, null])
assert.equal(await scalar(points, [household]), 1)
await p.exec('reset role')
await p.query("update public.sq_shared_locations set shared_at=now()-interval '24 hours' where crew_id=$1", [
  household,
])
await as(first)
assert.equal(await scalar(points, [household]), 0)
console.log(
  'Last shared locations verified: one point per player, crew isolation, owner-only updates and deletion, coordinate validation and expiry.',
)

await p.exec('reset role')
await p.exec(
  readFileSync(
    new URL('../supabase/migrations/20261213210000_personal_affinity.sql', import.meta.url),
    'utf8',
  ),
)
const createPersonal = 'select public.sq_create_personal_with_affinity($1)'
const draftPersonal = {
  crew: household,
  label: 'Cooking ahead',
  details: '',
  kind: 'self',
  reward: 45,
  recipients: [first],
  scope: 'home',
  restricted: false,
  objectives: [],
  sequential: false,
  notify: false,
  save_location: false,
  affects_affinity: true,
}
await as(first)
const helpful = await scalar(createPersonal, [draftPersonal])
await scalar(missionAction, [helpful, 'complete'])
assert.deepEqual(await eventKinds(helpful), ['completed'])
assert.equal(
  await scalar('select category from public.xp_transactions where mission_id=$1', [helpful]),
  'self',
)
const privatePrep = await scalar(createPersonal, [{ ...draftPersonal, restricted: true }])
await scalar(missionAction, [privatePrep, 'complete'])
assert.deepEqual(await eventKinds(privatePrep), [])
const ordinaryPrep = await scalar(createPersonal, [{ ...draftPersonal, affects_affinity: false }])
await scalar(missionAction, [ordinaryPrep, 'complete'])
assert.deepEqual(await eventKinds(ordinaryPrep), [])
await assert.rejects(scalar(createPersonal, [{ ...draftPersonal, recipients: [second] }]))
const repeatingPrep = await scalar(createPersonal, [
  { ...draftPersonal, cadence: 'daily', clock: '12:00', zone: 'UTC', weekdays: [] },
])
await as(second)
assert.equal(
  await scalar(
    'select towards from (select toward_id as towards from public.sq_rapport_events where mission_id=$1) a',
    [helpful],
  ),
  first,
)
assert.equal(await scalar('select count(*) from public.mission_instances where id=$1', [privatePrep]), 0)
await as(third)
assert.deepEqual(await eventKinds(helpful), [])
await assert.rejects(scalar(createPersonal, [{ ...draftPersonal, recipients: [third] }]))
await p.exec('reset role')
await scalar("select private.sq_generate_repeats(now()+interval '2 days')")
assert.ok(
  (await scalar(
    'select count(*) from public.mission_instances where template_id=(select template_id from public.mission_instances where id=$1) and id<>$1 and affects_affinity',
    [repeatingPrep],
  )) > 0,
)
console.log(
  'Personal affinity verified: opt-in, Personal XP, private and opt-out behavior, crew isolation, recurrence.',
)
const cartMigration = (name) => readFileSync(new URL(
  `../fellowship-of-the-cart/supabase/migrations/${name}`, import.meta.url,
), 'utf8')
await p.exec(cartMigration('202610150001_shopping_items.sql'))
await p.exec(cartMigration('202610150003_households.sql'))
const linkedCart = '202ae960-1a2a-487c-b59a-e7c942d1a97a'
const linkedCrew = 'ffa9906a-22e1-43c7-bf28-26342cec0b12'
const cartOne = 'b0000000-0000-4000-8000-000000000001'
const cartTwo = 'b0000000-0000-4000-8000-000000000002'
await p.exec(`
  insert into auth.users (id) values ('${cartOne}'), ('${cartTwo}');
  insert into public.profiles (id, display_name, nickname) values ('${cartOne}', 'Cart One', 'cartone'), ('${cartTwo}', 'Cart Two', 'carttwo');
  insert into public.crews (id, name) values ('${linkedCrew}', 'The Outlaws');
  insert into private.sq_accounts (user_id, nickname) values
    ('${cartOne}', 'formalumas'), ('${cartTwo}', 'zhoraliutyj');
  insert into public.crew_members (crew_id, player_id) values
    ('${linkedCrew}', '${cartOne}'), ('${linkedCrew}', '${cartTwo}');
  alter table cart_private.households add column slug text unique;
  insert into cart_private.households (id, name, slug, secret_hash)
    values ('${linkedCart}', 'Existing cart', 'the-order-of-the-empty-fridge', pg_catalog.sha256(pg_catalog.convert_to(repeat('a',64), 'UTF8')));
  insert into public.shopping_items (household_id, name) values
    ('${linkedCart}', 'Existing item'),
    ((select id from original_household), 'Unrelated item');
`)
await p.exec(readFileSync(new URL('../supabase/migrations/20261228000000_cart_crew_sign_in.sql', import.meta.url), 'utf8'))
await as(cartOne)
assert.equal(await scalar("select public.sq_cart_open()->>'id'"), linkedCart)
assert.equal(await scalar('select count(*) from public.shopping_items'), 1)
const cartItem = await scalar("insert into public.shopping_items(name) values ('Added by Nova') returning id")
await as(cartTwo)
assert.equal(await scalar("select public.sq_cart_open()->>'id'"), linkedCart)
assert.equal(await scalar('select count(*) from public.shopping_items'), 2)
assert.equal(await scalar('update public.shopping_items set is_purchased=true where id=$1 returning is_purchased', [cartItem]), true)
await assert.rejects(scalar("insert into public.shopping_items(name,household_id) values ('Denied',$1) returning id", [linkedCart]))
await as(third)
assert.equal(await scalar('select public.sq_cart_open()'), null)
assert.equal(await scalar('select count(*) from public.shopping_items'), 0)
await assert.rejects(scalar("insert into public.shopping_items(name) values ('Denied') returning id"))
assert.equal(await scalar('with changed as (delete from public.shopping_items where id=$1 returning id) select count(*) from changed', [cartItem]), 0)
await p.exec(`reset role;
  select set_config('test.subject','',false);
  select set_config('request.headers',json_build_object('x-household-key',repeat('a',64))::text,false);
  set role anon;`)
assert.equal(await scalar('select count(*) from public.shopping_items'), 2)
assert.ok(await scalar("insert into public.shopping_items(name) values ('Legacy login') returning id"))
await assert.rejects(scalar('select public.sq_cart_open()'))
await p.exec(`reset role; delete from public.crew_members where crew_id='${linkedCrew}' and player_id='${cartTwo}';`)
await as(cartTwo)
assert.equal(await scalar('select count(*) from public.shopping_items'), 0)
console.log('Cart sign-in verified: both crew members, outsider isolation, membership revocation, and legacy access.')
await p.exec(`reset role; insert into public.crew_members (crew_id, player_id) values ('${linkedCrew}', '${cartTwo}');`)
await p.exec(readFileSync(new URL('../supabase/migrations/20261228103858_crew_inventory.sql', import.meta.url), 'utf8'))
await as(cartOne)
const inventoryItem = await scalar(
  "insert into public.inventory_items(id,owner_id,crew_id,name,place) values(gen_random_uuid(),$1,$2,'Milk','fridge') returning id",
  [cartOne, linkedCrew],
)
await scalar("insert into public.saved_barcodes(owner_id,barcode,name) values($1,'12345678','Milk') returning barcode", [cartOne])
assert.equal(await scalar("insert into public.saved_barcodes(owner_id,barcode,name) values($1,'12345678','Oat milk') on conflict (owner_id,barcode) do update set name=excluded.name returning name", [cartOne]), 'Oat milk')
await as(cartTwo)
assert.equal(await scalar('select count(*) from public.inventory_items where id=$1', [inventoryItem]), 1)
assert.equal(await scalar("update public.inventory_items set name='Oat milk' where id=$1 returning name", [inventoryItem]), 'Oat milk')
assert.equal(await scalar('select count(*) from public.saved_barcodes'), 0)
await assert.rejects(scalar('update public.inventory_items set crew_id=$2 where id=$1 returning id', [inventoryItem, linkedCrew]))
await assert.rejects(scalar("insert into public.inventory_items(id,owner_id,crew_id,name,place) values(gen_random_uuid(),$1,$2,'Denied','fridge') returning id", [cartOne, linkedCrew]))
await as(third)
assert.equal(await scalar('select count(*) from public.inventory_items'), 0)
assert.equal(await scalar('select count(*) from public.saved_barcodes'), 0)
await assert.rejects(scalar("insert into public.inventory_items(id,owner_id,crew_id,name,place) values(gen_random_uuid(),$1,$2,'Denied','fridge') returning id", [third, linkedCrew]))
assert.equal(await scalar('with changed as (delete from public.inventory_items where id=$1 returning id) select count(*) from changed', [inventoryItem]), 0)
await p.exec(`reset role; delete from public.crew_members where crew_id='${linkedCrew}' and player_id='${cartTwo}';`)
await as(cartTwo)
assert.equal(await scalar('select count(*) from public.inventory_items'), 0)
console.log('Crew inventory verified: shared access, personal barcode privacy, outsider isolation, scoped writes, and membership revocation.')
await p.exec(`reset role; insert into public.crew_members (crew_id, player_id) values ('${linkedCrew}', '${cartTwo}');`)
await p.exec(readFileSync(new URL('../supabase/migrations/20261228151449_recipe_book.sql', import.meta.url), 'utf8'))
await p.exec(readFileSync(new URL('../supabase/migrations/20261228151918_recipe_source_authors.sql', import.meta.url), 'utf8'))
await p.exec(readFileSync(new URL('../supabase/migrations/20261228152054_recipe_atomic_save.sql', import.meta.url), 'utf8'))
await p.exec(readFileSync(new URL('../supabase/migrations/20261228152652_recipe_nutrition.sql', import.meta.url), 'utf8'))
await as(cartOne)
const recipe = await scalar(
  "insert into public.recipe_book_recipes(crew_id,author_id,title,servings) values($1,$2,'Soup',2) returning id",
  [linkedCrew, cartOne],
)
await scalar("insert into public.recipe_book_ingredients(recipe_id,crew_id,position,name,quantity,unit) values($1,$2,0,'Water',1,'l') returning id", [recipe, linkedCrew])
await scalar("insert into public.recipe_book_steps(recipe_id,crew_id,position,instruction) values($1,$2,0,'Boil water') returning id", [recipe, linkedCrew])
await scalar('insert into public.recipe_book_favorites(recipe_id,crew_id,player_id) values($1,$2,$3) returning recipe_id', [recipe, linkedCrew, cartOne])
const atomicRecipe = await scalar('select public.recipe_book_save($1,null,$2::jsonb)', [linkedCrew, JSON.stringify({ title: 'Bread', description: '', servings: 2, tags: [], ingredients: [{ name: 'Flour', quantity: 1, unit: 'kg' }], steps: [{ instruction: 'Mix' }] })])
assert.equal(await scalar('select count(*) from public.recipe_book_steps where recipe_id=$1', [atomicRecipe]), 1)
await assert.rejects(scalar('select public.recipe_book_save($1,$2,$3::jsonb)', [linkedCrew, atomicRecipe, JSON.stringify({ title: 'Broken', description: '', servings: 2, tags: [], ingredients: [{ name: 'Flour', quantity: 1, unit: 'kg' }], steps: [{ instruction: '' }] })]))
assert.equal(await scalar('select title from public.recipe_book_recipes where id=$1', [atomicRecipe]), 'Bread')
const photo = `${linkedCrew}/${recipe}/photo.jpg`
await p.query("insert into storage.objects(bucket_id,name) values('recipe-book',$1)", [photo])
await as(cartTwo)
assert.equal(await scalar('select count(*) from public.recipe_book_recipes'), 2)
assert.equal(await scalar('select count(*) from public.recipe_book_ingredients'), 2)
assert.equal(await scalar('select count(*) from public.recipe_book_steps'), 2)
assert.equal(await scalar('select count(*) from public.recipe_book_favorites'), 0)
assert.equal(await scalar("select count(*) from storage.objects where bucket_id='recipe-book'"), 1)
await assert.rejects(scalar('insert into public.recipe_book_favorites(recipe_id,crew_id,player_id) values($1,$2,$3) returning recipe_id', [recipe, linkedCrew, cartOne]))
await as(third)
assert.equal(await scalar('select count(*) from public.recipe_book_recipes'), 0)
assert.equal(await scalar('select count(*) from public.recipe_book_ingredients'), 0)
assert.equal(await scalar('select count(*) from public.recipe_book_steps'), 0)
assert.equal(await scalar("select count(*) from storage.objects where bucket_id='recipe-book'"), 0)
await assert.rejects(scalar("insert into public.recipe_book_recipes(crew_id,author_id,title,servings) values($1,$2,'Denied',2) returning id", [linkedCrew, third]))
await assert.rejects(scalar('select public.recipe_book_save($1,null,$2::jsonb)', [linkedCrew, JSON.stringify({ title: 'Denied', servings: 2, tags: [], ingredients: [{ name: 'Flour', quantity: 1, unit: 'kg' }], steps: [{ instruction: 'Mix' }] })]))
await assert.rejects(p.query("insert into storage.objects(bucket_id,name) values('recipe-book',$1)", [`${linkedCrew}/denied.jpg`]))
await p.exec(`reset role; delete from public.crew_members where crew_id='${linkedCrew}' and player_id='${cartTwo}';`)
await as(cartTwo)
assert.equal(await scalar('select count(*) from public.recipe_book_recipes'), 0)
console.log('Recipe book verified: crew read/write, personal favorites, outsider isolation, photo access, and membership revocation.')
await p.close()

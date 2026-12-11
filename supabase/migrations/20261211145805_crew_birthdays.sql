create table public.sq_birthdays (
  id uuid primary key default gen_random_uuid(),
  crew_id uuid not null references public.crews on delete cascade,
  member_id uuid,
  contact_name text,
  birth_month smallint not null check (birth_month between 1 and 12),
  birth_day smallint not null check (birth_day between 1 and 31),
  remind_days smallint default 7 check (remind_days between 1 and 30),
  unique (crew_id, member_id),
  foreign key (crew_id, member_id) references public.crew_members(crew_id, player_id) on delete cascade,
  check (make_date(2000,birth_month,birth_day) is not null),
  check (
    (member_id is not null and contact_name is null) or
    (member_id is null and contact_name is not null and char_length(btrim(contact_name)) between 1 and 80)
  )
);

alter table public.sq_birthdays enable row level security;
revoke all on public.sq_birthdays from public,anon,authenticated;
grant select,delete on public.sq_birthdays to authenticated;
grant insert(crew_id,member_id,contact_name,birth_month,birth_day,remind_days),
  update(crew_id,member_id,contact_name,birth_month,birth_day,remind_days)
  on public.sq_birthdays to authenticated;

create policy sq_birthdays_read on public.sq_birthdays for select to authenticated
  using (private.member(crew_id));
create policy sq_birthdays_write on public.sq_birthdays for all to authenticated
  using (private.member(crew_id) and (member_id is null or member_id=(select auth.uid())))
  with check (private.member(crew_id) and (member_id is null or member_id=(select auth.uid())));

alter publication supabase_realtime add table public.sq_birthdays;

alter table public.sq_push_devices add column birthdays boolean not null default false;
grant insert(birthdays), update(birthdays) on public.sq_push_devices to authenticated;

create table private.sq_birthday_push_jobs (
  device_id uuid references public.sq_push_devices on delete cascade,
  birthday_id uuid references public.sq_birthdays on delete cascade,
  occurrence date not null,
  attempts int not null default 0,
  lease_until timestamptz not null default now(),
  settled boolean not null default false,
  primary key(device_id,birthday_id,occurrence)
);
create index sq_birthday_jobs_due on private.sq_birthday_push_jobs(lease_until) where not settled;

-- Celebrate February 29 on February 28 in non-leap years.
create function private.sq_birthday_on(year_number int, month_number int, day_number int)
returns date language sql immutable set search_path='' as $$
  select make_date(year_number,month_number,1)+least(day_number-1,
    (make_date(year_number,month_number,1)+interval '1 month - 1 day')::date-make_date(year_number,month_number,1))
$$;

create function private.sq_birthday_candidates(at_time timestamptz)
returns table(device_id uuid,birthday_id uuid,occurrence date)
language sql stable set search_path='' as $$
  select d.id,b.id,expected.birthday
  from public.sq_birthdays b
  join public.crew_members cm on cm.crew_id=b.crew_id and cm.player_id is distinct from b.member_id
  join public.sq_push_devices d on d.player_id=cm.player_id and d.birthdays
  cross join lateral (
    select at_time at time zone coalesce((select name from pg_catalog.pg_timezone_names where name=d.timezone),'UTC') as wall
  ) as local
  cross join lateral (values (local.wall::date+b.remind_days), (local.wall::date+b.remind_days-1)) as expected(birthday)
  where b.remind_days is not null and local.wall::date<expected.birthday
    and expected.birthday=private.sq_birthday_on(extract(year from expected.birthday)::int,b.birth_month,b.birth_day)
    and local.wall between (expected.birthday-b.remind_days)+time '09:00'
      and (expected.birthday-b.remind_days)+time '09:00'+interval '1 day'
    and not case
      when d.quiet_from<d.quiet_to then local.wall::time>=d.quiet_from and local.wall::time<d.quiet_to
      when d.quiet_from>d.quiet_to then local.wall::time>=d.quiet_from or local.wall::time<d.quiet_to
      else false end
$$;

create function private.sq_claim_birthday_push(at_time timestamptz default now())
returns table(device_id uuid,birthday_id uuid,occurrence date,endpoint text,p256dh text,auth text,locale text,attempts int)
language plpgsql security definer set search_path='' as $$
begin
  insert into private.sq_birthday_push_jobs(device_id,birthday_id,occurrence,lease_until)
  select c.device_id,c.birthday_id,c.occurrence,at_time from private.sq_birthday_candidates(at_time) c
  on conflict on constraint sq_birthday_push_jobs_pkey do nothing;

  return query
    with due as (
      select j.device_id,j.birthday_id,j.occurrence from private.sq_birthday_push_jobs j
      join private.sq_birthday_candidates(at_time) c using(device_id,birthday_id,occurrence)
      where not j.settled and j.attempts<3 and j.lease_until<=at_time
      order by j.lease_until limit 20 for update of j skip locked
    ), claimed as (
      update private.sq_birthday_push_jobs j set attempts=j.attempts+1,lease_until=at_time+interval '2 minutes'
      from due
      where j.device_id=due.device_id and j.birthday_id=due.birthday_id and j.occurrence=due.occurrence
      returning j.device_id,j.birthday_id,j.occurrence,j.attempts
    )
    select c.device_id,c.birthday_id,c.occurrence,d.endpoint,d.p256dh,d.auth,d.locale,c.attempts
    from claimed c join public.sq_push_devices d on d.id=c.device_id;
end $$;

create function public.sq_claim_birthday_push()
returns table(device_id uuid,birthday_id uuid,occurrence date,endpoint text,p256dh text,auth text,locale text,attempts int)
language sql security invoker set search_path='' as $$
  select * from private.sq_claim_birthday_push()
$$;

create function private.sq_finish_birthday_push(device uuid,birthday uuid,day date,attempt int,outcome text)
returns void language sql security definer set search_path='' as $$
  update private.sq_birthday_push_jobs j
  set settled=outcome<>'retry' or j.attempts>=3
  where j.device_id=device and j.birthday_id=birthday and j.occurrence=day and j.attempts=attempt;

  delete from public.sq_push_devices d where d.id=device and outcome='gone'
    and exists(select 1 from private.sq_birthday_push_jobs j
      where j.device_id=device and j.birthday_id=birthday and j.occurrence=day and j.attempts=attempt);
$$;

create function public.sq_finish_birthday_push(device uuid,birthday uuid,day date,attempt int,outcome text)
returns void language sql security invoker set search_path='' as $$
  select private.sq_finish_birthday_push(device,birthday,day,attempt,outcome)
$$;

revoke all on function private.sq_birthday_candidates(timestamptz),private.sq_birthday_on(int,int,int),
  private.sq_claim_birthday_push(timestamptz),public.sq_claim_birthday_push(),
  private.sq_finish_birthday_push(uuid,uuid,date,int,text),public.sq_finish_birthday_push(uuid,uuid,date,int,text)
  from public,anon,authenticated;
grant execute on function private.sq_claim_birthday_push(timestamptz),public.sq_claim_birthday_push(),
  private.sq_finish_birthday_push(uuid,uuid,date,int,text),public.sq_finish_birthday_push(uuid,uuid,date,int,text)
  to service_role;

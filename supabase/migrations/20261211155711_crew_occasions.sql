-- Public holidays in Lithuanian Labour Code XII-2603, article 123.
create function private.sq_lt_easter(y int)
returns date language plpgsql immutable set search_path='' as $$
declare
  a int := y%19; b int := y/100; c int := y%100;
  d int := b/4; e int := b%4; f int := (b+8)/25;
  g int := (b-f+1)/3; h int := (19*a+b-d-g+15)%30;
  i int := c/4; k int := c%4; l int := (32+2*e+2*i-h-k)%7;
  m int := (a+11*h+22*l)/451; day_number int := h+l-7*m+114;
begin
  return make_date(y,day_number/31,day_number%31+1);
end $$;

create function private.sq_lt_days(y int)
returns table(code text, holiday_date date)
language sql immutable set search_path='' as $$
  select * from (values
    ('new-year',make_date(y,1,1)),
    ('state-restoration',make_date(y,2,16)),
    ('independence-restoration',make_date(y,3,11)),
    ('easter-sunday',private.sq_lt_easter(y)),
    ('easter-monday',private.sq_lt_easter(y)+1),
    ('labour-day',make_date(y,5,1)),
    ('mothers-day',make_date(y,5,1)+(7-extract(dow from make_date(y,5,1))::int)%7),
    ('fathers-day',make_date(y,6,1)+(7-extract(dow from make_date(y,6,1))::int)%7),
    ('midsummer',make_date(y,6,24)),
    ('statehood',make_date(y,7,6)),
    ('assumption',make_date(y,8,15)),
    ('all-saints',make_date(y,11,1)),
    ('all-souls',make_date(y,11,2)),
    ('christmas-eve',make_date(y,12,24)),
    ('christmas',make_date(y,12,25)),
    ('christmas-second',make_date(y,12,26))
  ) as holidays(code,holiday_date)
$$;

create function public.sq_lithuanian_days(first_year int)
returns table(code text, holiday_date date)
language plpgsql stable security invoker set search_path='' as $$
begin
  if first_year is null or first_year not between 1900 and 2200 then
    raise exception 'Invalid calendar year';
  end if;
  return query
    select d.code,d.holiday_date from generate_series(first_year,first_year+1) as y
    cross join lateral private.sq_lt_days(y) d order by d.holiday_date,d.code;
end $$;

alter table public.sq_birthdays
  add column occasion_kind text not null default 'birthday' check (occasion_kind in ('birthday','anniversary','holiday')),
  add column occasion_year smallint check (occasion_year between 1900 and 2200),
  add column holiday_code text check (holiday_code in (
    'new-year','state-restoration','independence-restoration','easter-sunday','easter-monday',
    'labour-day','mothers-day','fathers-day','midsummer','statehood','assumption','all-saints','all-souls',
    'christmas-eve','christmas','christmas-second'
  )),
  add constraint sq_occasion_kind_fields check (
    (occasion_kind='birthday' or member_id is null)
    and (occasion_year is null or occasion_kind='anniversary')
    and (holiday_code is null or occasion_kind='holiday')
  ),
  add unique (crew_id,holiday_code);

grant insert(occasion_kind,occasion_year,holiday_code), update(occasion_kind,occasion_year,holiday_code)
  on public.sq_birthdays to authenticated;

alter table public.sq_push_devices add column occasions boolean not null default false;
grant insert(occasions), update(occasions) on public.sq_push_devices to authenticated;

create or replace function private.sq_birthday_candidates(at_time timestamptz)
returns table(device_id uuid,birthday_id uuid,occurrence date)
language sql stable set search_path='' as $$
  select d.id,b.id,expected.occasion_date
  from public.sq_birthdays b
  join public.crew_members cm on cm.crew_id=b.crew_id and cm.player_id is distinct from b.member_id
  join public.sq_push_devices d on d.player_id=cm.player_id
    and case when b.occasion_kind='birthday' then d.birthdays else d.occasions end
  cross join lateral (
    select at_time at time zone coalesce((select name from pg_catalog.pg_timezone_names where name=d.timezone),'UTC') as wall
  ) as local
  cross join lateral (values (local.wall::date+b.remind_days), (local.wall::date+b.remind_days-1))
    as expected(occasion_date)
  cross join lateral (select extract(year from expected.occasion_date)::int as year_number) cal
  where b.remind_days is not null and local.wall::date<expected.occasion_date
    and (b.occasion_year is null or cal.year_number>=b.occasion_year)
    and expected.occasion_date=case when b.holiday_code is null
      then private.sq_birthday_on(cal.year_number,b.birth_month,b.birth_day)
      else (select holiday_date from private.sq_lt_days(cal.year_number) where code=b.holiday_code) end
    and local.wall between (expected.occasion_date-b.remind_days)+time '09:00'
      and (expected.occasion_date-b.remind_days)+time '09:00'+interval '1 day'
    and not case
      when d.quiet_from<d.quiet_to then local.wall::time>=d.quiet_from and local.wall::time<d.quiet_to
      when d.quiet_from>d.quiet_to then local.wall::time>=d.quiet_from or local.wall::time<d.quiet_to
      else false end
$$;

create function private.sq_claim_occasion_push()
returns table(device_id uuid,birthday_id uuid,occurrence date,endpoint text,p256dh text,auth text,locale text,attempts int,occasion_kind text)
language sql security definer set search_path='' as $$
  select claimed.*,record.occasion_kind from private.sq_claim_birthday_push() claimed
  join public.sq_birthdays record on record.id=claimed.birthday_id
$$;

create function public.sq_claim_occasion_push()
returns table(device_id uuid,birthday_id uuid,occurrence date,endpoint text,p256dh text,auth text,locale text,attempts int,occasion_kind text)
language sql security invoker set search_path='' as $$
  select * from private.sq_claim_occasion_push()
$$;

revoke all on function private.sq_lt_easter(int),private.sq_lt_days(int),public.sq_lithuanian_days(int),
  private.sq_claim_occasion_push(),public.sq_claim_occasion_push() from public,anon,authenticated;
grant execute on function private.sq_lt_easter(int),private.sq_lt_days(int),public.sq_lithuanian_days(int) to authenticated;
grant execute on function private.sq_claim_occasion_push(),public.sq_claim_occasion_push() to service_role;

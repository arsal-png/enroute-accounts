-- Enroute Consultants · Attendance. Run once, after schema.sql. Safe to run again.
begin;

-- ---------- team member role: attendance only, no access to the books ----------
alter table public.profiles drop constraint if exists profiles_role_check;
alter table public.profiles add constraint profiles_role_check
  check (role in ('pending','staff','viewer','accountant','admin','disabled'));
alter table public.profiles add column if not exists track_attendance boolean not null default true;

-- ---------- rules ----------
create table if not exists public.attendance_settings (
  id int primary key default 1 check (id = 1),
  start_time time not null default '10:00',
  grace_minutes int not null default 0 check (grace_minutes between 0 and 240),
  fine_amount numeric(14,2) not null default 0 check (fine_amount >= 0),
  off_days int[] not null default '{0}',            -- 0 = Sunday … 6 = Saturday
  timezone text not null default 'Asia/Karachi'
);
insert into public.attendance_settings (id) values (1) on conflict (id) do nothing;

-- ---------- log ----------
create table if not exists public.attendance (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles(id) on delete set null,
  member_name text not null,
  day date not null,
  check_in timestamptz not null,
  check_out timestamptz,
  late_minutes int not null default 0,
  fine numeric(14,2) not null default 0,
  fine_status text not null default 'none' check (fine_status in ('none','due','paid','deducted','waived')),
  fine_tx_id text references public.transactions(id) on delete set null,
  note text,
  edited boolean not null default false,
  unique (user_id, day),
  check (check_out is null or check_out >= check_in)
);
create index if not exists attendance_day_idx on public.attendance(day);

insert into public.accounts (id, code, name, type) values ('acc-4950', '4950', 'Late Fines Collected', 'income') on conflict do nothing;

-- ---------- helpers ----------
create or replace function public.is_active_member() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(public.my_role() in ('staff','viewer','accountant','admin'), false)
$$;
create or replace function public.require_admin() returns void
language plpgsql stable security definer set search_path = public as $$
begin
  if public.my_role() is distinct from 'admin' then raise exception 'Only an admin can do this.'; end if;
end $$;

-- Minutes late for an arrival (0 = on time). Arriving any time during the 10:00 minute is on time.
create or replace function public.late_minutes_for(p_in timestamptz) returns int
language sql stable security definer set search_path = public as $$
  select case
    when extract(dow from p_in at time zone s.timezone)::int = any (s.off_days) then 0
    when m.mins > m.start + s.grace_minutes then m.mins - m.start
    else 0 end
  from public.attendance_settings s,
  lateral (select (extract(hour from p_in at time zone s.timezone) * 60 + extract(minute from p_in at time zone s.timezone))::int as mins,
                  (extract(hour from s.start_time) * 60 + extract(minute from s.start_time))::int as start) m
  where s.id = 1
$$;

-- ---------- what team members can do ----------
create or replace function public.check_in() returns void
language plpgsql security definer set search_path = public as $$
declare v_late int := public.late_minutes_for(now()); v_fine numeric; v_tz text; v_name text;
begin
  if not public.is_active_member() then raise exception 'Your account is not active.'; end if;
  select coalesce(nullif(trim(full_name), ''), email) into v_name from public.profiles where id = auth.uid() and track_attendance;
  if v_name is null then raise exception 'Attendance is not switched on for your account.'; end if;
  select case when v_late > 0 then fine_amount else 0 end, timezone into v_fine, v_tz from public.attendance_settings where id = 1;
  insert into public.attendance (user_id, member_name, day, check_in, late_minutes, fine, fine_status)
  values (auth.uid(), v_name, (now() at time zone v_tz)::date, now(), v_late, v_fine, case when v_fine > 0 then 'due' else 'none' end)
  on conflict (user_id, day) do nothing;   -- the first check-in of the day always stands
end $$;

create or replace function public.check_out() returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_active_member() then raise exception 'Your account is not active.'; end if;
  update public.attendance set check_out = now()
   where user_id = auth.uid() and check_out is null
     and day = (now() at time zone (select timezone from public.attendance_settings where id = 1))::date;
  if not found then raise exception 'You have not checked in today, or have already checked out.'; end if;
end $$;

-- Everyone sees everyone's times. Fine amounts are visible to the person fined, admins and accountants.
create or replace function public.attendance_log(p_from date, p_to date)
returns table (id uuid, user_id uuid, member_name text, day date, check_in timestamptz, check_out timestamptz,
               late_minutes int, fine numeric, fine_status text, note text, edited boolean)
language sql stable security definer set search_path = public as $$
  select a.id, a.user_id, coalesce(nullif(trim(p.full_name), ''), a.member_name), a.day, a.check_in, a.check_out, a.late_minutes,
         case when v.ok then a.fine end, case when v.ok then a.fine_status end, case when v.ok then a.note end, a.edited
  from public.attendance a
  left join public.profiles p on p.id = a.user_id
  cross join lateral (select a.user_id is not distinct from auth.uid() or public.my_role() in ('admin','accountant') as ok) v
  where public.is_active_member() and a.day between p_from and p_to
  order by a.day desc, a.check_in
$$;

create or replace function public.team_members() returns table (id uuid, name text)
language sql stable security definer set search_path = public as $$
  select id, coalesce(nullif(trim(full_name), ''), email) from public.profiles
  where public.is_active_member() and track_attendance and role in ('staff','viewer','accountant','admin') order by 2
$$;

-- The server's idea of "today", so a wrong phone clock never matters.
create or replace function public.attendance_today() returns date
language sql stable security definer set search_path = public as $$
  select (now() at time zone timezone)::date from public.attendance_settings where id = 1
$$;

-- ---------- what admins can do ----------
create or replace function public.admin_save_attendance(p_user uuid, p_day date, p_in time, p_out time, p_note text) returns void
language plpgsql security definer set search_path = public as $$
declare v_tz text; v_amt numeric; v_in timestamptz; v_out timestamptz; v_late int; v_fine numeric; v_name text; v_old public.attendance;
begin
  perform public.require_admin();
  select timezone, fine_amount into v_tz, v_amt from public.attendance_settings where id = 1;
  select coalesce(nullif(trim(full_name), ''), email) into v_name from public.profiles where id = p_user;
  if v_name is null then raise exception 'Team member not found.'; end if;
  if p_day is null or p_in is null then raise exception 'Enter a date and a check-in time.'; end if;
  if p_day > public.attendance_today() then raise exception 'That date is in the future.'; end if;
  v_in := (p_day + p_in) at time zone v_tz;
  v_out := (p_day + p_out) at time zone v_tz;
  if v_out < v_in then raise exception 'Check-out must be after check-in.'; end if;
  select * into v_old from public.attendance where user_id = p_user and day = p_day;
  v_late := public.late_minutes_for(v_in);
  -- keep the amount that applied on the day; only a newly late record takes today's rate
  v_fine := case when v_late = 0 then 0 when v_old.fine > 0 then v_old.fine when v_old.late_minutes > 0 then 0 else v_amt end;
  if v_old.fine_status in ('paid','deducted') and v_fine is distinct from v_old.fine then
    raise exception 'This fine is already settled. Set it back to Due before changing the time.';
  end if;
  insert into public.attendance (user_id, member_name, day, check_in, check_out, late_minutes, fine, fine_status, note, edited)
  values (p_user, v_name, p_day, v_in, v_out, v_late, v_fine, case when v_fine > 0 then 'due' else 'none' end, nullif(trim(p_note), ''), true)
  on conflict (user_id, day) do update set check_in = excluded.check_in, check_out = excluded.check_out, late_minutes = excluded.late_minutes,
    fine = excluded.fine, note = excluded.note, edited = true,
    fine_status = case when excluded.fine = 0 then 'none' when attendance.fine_status = 'none' then 'due' else attendance.fine_status end;
end $$;

-- 'paid' also records Money In, so the cash/bank balance stays right.
create or replace function public.admin_set_fine(p_id uuid, p_status text, p_account text default null) returns void
language plpgsql security definer set search_path = public as $$
declare r public.attendance; v_tx text;
begin
  perform public.require_admin();
  if p_status is null or p_status not in ('due','paid','deducted','waived') then raise exception 'Unknown status.'; end if;
  select * into r from public.attendance where id = p_id for update;
  if r.id is null or r.fine = 0 then raise exception 'There is no fine on this record.'; end if;
  if r.fine_status = p_status then return; end if;
  if r.fine_tx_id is not null then delete from public.transactions where id = r.fine_tx_id; end if;
  if p_status = 'paid' then
    if not exists (select 1 from public.accounts where id = p_account and subtype in ('cash','bank')) then raise exception 'Choose where the money was received.'; end if;
    insert into public.transactions (date, type, amount, account_id, category_id, description, reference)
    values (public.attendance_today(), 'in', r.fine, p_account,
            (select id from public.accounts where id in ('acc-4950','acc-4900') order by id desc limit 1),
            'Late fine – ' || r.member_name || ' (' || to_char(r.day, 'DD Mon YYYY') || ')', 'Attendance') returning id into v_tx;
  end if;
  update public.attendance set fine_status = p_status, fine_tx_id = v_tx where id = p_id;
end $$;

create or replace function public.admin_delete_attendance(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public.require_admin();
  if exists (select 1 from public.attendance where id = p_id and fine_status in ('paid','deducted')) then
    raise exception 'This fine is already settled. Set it back to Due first.';
  end if;
  delete from public.attendance where id = p_id;
end $$;

-- Deleting the Money In entry of a paid fine makes the fine due again.
create or replace function public.fine_tx_deleted() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update public.attendance set fine_status = 'due', fine_tx_id = null where fine_tx_id = old.id;
  return old;
end $$;
drop trigger if exists fine_tx_deleted on public.transactions;
create trigger fine_tx_deleted before delete on public.transactions for each row execute function public.fine_tx_deleted();

-- ---------- audit + security ----------
drop trigger if exists audit_attendance on public.attendance;
create trigger audit_attendance after insert or update or delete on public.attendance for each row execute function public.audit();
drop trigger if exists audit_attendance_settings on public.attendance_settings;
create trigger audit_attendance_settings after insert or update or delete on public.attendance_settings for each row execute function public.audit();

alter table public.attendance enable row level security;            -- no policies: reached only through the functions above
alter table public.attendance_settings enable row level security;
drop policy if exists "members read rules" on public.attendance_settings;
create policy "members read rules" on public.attendance_settings for select using (public.is_active_member());
drop policy if exists "admin changes rules" on public.attendance_settings;
create policy "admin changes rules" on public.attendance_settings for update using (public.my_role() = 'admin') with check (public.my_role() = 'admin');

revoke all on public.attendance, public.attendance_settings from public, anon, authenticated;
grant select, update on public.attendance_settings to authenticated;
grant select, update on public.profiles to service_role;            -- used by the team-accounts function

do $$ declare f text; begin
  foreach f in array array['is_active_member()','check_in()','check_out()','attendance_log(date,date)','team_members()','attendance_today()',
    'admin_save_attendance(uuid,date,time,time,text)','admin_set_fine(uuid,text,text)','admin_delete_attendance(uuid)'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
  foreach f in array array['require_admin()','late_minutes_for(timestamptz)','fine_tx_deleted()'] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
  end loop;
end $$;

commit;

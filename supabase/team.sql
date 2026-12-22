-- Enroute Consultants · Commission, and the "student team" login (students + attendance, no money).
-- Run once, after students.sql. Safe to run again. Removes no data.
begin;

-- ---------- commission owed to whoever referred the student ----------
alter table public.contacts add column if not exists commission numeric(14,2) not null default 0 check (commission >= 0),
  add column if not exists commission_to text;

-- ---------- new role ----------
alter table public.profiles drop constraint if exists profiles_role_check;
alter table public.profiles add constraint profiles_role_check
  check (role in ('pending','staff','counsellor','viewer','accountant','admin','disabled'));

create or replace function public.is_active_member() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(public.my_role() in ('staff','counsellor','viewer','accountant','admin'), false)
$$;
create or replace function public.team_members() returns table (id uuid, name text)
language sql stable security definer set search_path = public as $$
  select id, coalesce(nullif(trim(full_name), ''), email) from public.profiles
  where public.is_active_member() and track_attendance and role in ('staff','counsellor','viewer','accountant','admin') order by 2
$$;
-- letterhead for the printed student profile
drop policy if exists "staff read" on public.settings;
create policy "staff read" on public.settings for select using (public.my_role() in ('counsellor','viewer','accountant','admin'));

-- ---------- what the student team can do ----------
-- They get no access to any table. These functions hand out and accept only the fields listed here,
-- so deal amounts, commission, payments and office notes never reach them.
create or replace function public.require_counsellor() returns void
language plpgsql stable security definer set search_path = public as $$
begin
  if public.my_role() is distinct from 'counsellor' then raise exception 'You do not have access to this.'; end if;
end $$;
create or replace function public.team_student_fields() returns text[] language sql immutable as $$
  select array['name','stage','deal_title','father_name','dob','cnic','passport_no','passport_expiry','phone','email','address',
    'qualification','grades','english_test','country','university','program','intake','counsellor','source','follow_up','documents']
$$;

create or replace function public.team_students() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  perform public.require_counsellor();
  return coalesce((select jsonb_agg((select jsonb_object_agg(e.key, e.value) from jsonb_each(to_jsonb(c)) e
      where e.key = any (public.team_student_fields() || array['id','kind','created_at'])) order by c.name)
    from public.contacts c where coalesce(c.kind, 'client') = 'client'), '[]');
end $$;

create or replace function public.team_student_notes() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  perform public.require_counsellor();
  return coalesce((select jsonb_agg(jsonb_build_object('id', n.id, 'contact_id', n.contact_id, 'body', n.body, 'author', n.author, 'created_at', n.created_at))
    from public.contact_notes n join public.contacts c on c.id = n.contact_id where coalesce(c.kind, 'client') = 'client'), '[]');
end $$;

-- p_id null adds a student; otherwise only the fields present in p_data change.
create or replace function public.team_save_student(p_id text, p_data jsonb) returns text
language plpgsql security definer set search_path = public as $$
declare r public.contacts; v jsonb;
begin
  perform public.require_counsellor();
  select coalesce(jsonb_object_agg(key, value), '{}') into v from jsonb_each(p_data) where key = any (public.team_student_fields());
  if p_id is null then
    insert into public.contacts (name, kind) values (coalesce(nullif(trim(v->>'name'), ''), '?'), 'client') returning * into r;
  else
    select * into r from public.contacts where id = p_id and coalesce(kind, 'client') = 'client' for update;
    if r.id is null then raise exception 'This student was not found.'; end if;
  end if;
  r := jsonb_populate_record(r, v);
  if coalesce(trim(r.name), '') = '' then raise exception 'Enter the student''s name.'; end if;
  if jsonb_typeof(r.documents) is distinct from 'array' then raise exception 'The documents list is not valid.'; end if;
  if v ? 'stage' and r.stage is not null then
    r.status := case when r.stage = 'approved' then 'completed' when r.stage in ('rejected','closed') then 'closed' else 'active' end;
  end if;
  update public.contacts set name = trim(r.name), stage = r.stage, status = r.status, deal_title = r.deal_title, father_name = r.father_name, dob = r.dob,
    cnic = r.cnic, passport_no = r.passport_no, passport_expiry = r.passport_expiry, phone = r.phone, email = r.email, address = r.address,
    qualification = r.qualification, grades = r.grades, english_test = r.english_test, country = r.country, university = r.university,
    program = r.program, intake = r.intake, counsellor = r.counsellor, source = r.source, follow_up = r.follow_up, documents = r.documents
  where id = r.id;
  return r.id;
end $$;

create or replace function public.team_add_note(p_id text, p_body text) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public.require_counsellor();
  if coalesce(trim(p_body), '') = '' then raise exception 'Write a note first.'; end if;
  insert into public.contact_notes (contact_id, body) select id, trim(p_body) from public.contacts where id = p_id and coalesce(kind, 'client') = 'client';
  if not found then raise exception 'This student was not found.'; end if;
end $$;

do $$ declare f text; begin
  foreach f in array array['team_students()','team_student_notes()','team_save_student(text,jsonb)','team_add_note(text,text)'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
  foreach f in array array['require_counsellor()','team_student_fields()'] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
  end loop;
end $$;

commit;

-- Enroute Consultants · Accounts — database schema for Supabase
-- Paste this whole file into Supabase → SQL Editor → New query → Run.

create extension if not exists pgcrypto;

-- ---------- users & roles ----------
create table if not exists public.profiles (
  id uuid primary key references auth.users on delete cascade,
  email text, full_name text,
  role text not null default 'pending' check (role in ('pending','viewer','accountant','admin','disabled')),
  created_at timestamptz default now()
);

-- The first person to sign up becomes admin; everyone after waits for approval.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email, full_name, role)
  values (new.id, new.email, coalesce(new.raw_user_meta_data->>'full_name', ''),
          case when exists (select 1 from public.profiles) then 'pending' else 'admin' end);
  return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

create or replace function public.my_role() returns text language sql stable security definer set search_path = public as $$
  select role from public.profiles where id = auth.uid()
$$;

-- ---------- books ----------
create table if not exists public.accounts (
  id text primary key default gen_random_uuid()::text,
  code text not null unique, name text not null,
  type text not null check (type in ('asset','liability','equity','income','expense')),
  subtype text, opening_balance numeric(14,2) not null default 0, archived boolean not null default false,
  created_at timestamptz default now()
);
create table if not exists public.contacts (
  id text primary key default gen_random_uuid()::text,
  name text not null, kind text default 'client', deal_title text, deal_value numeric(14,2) default 0,
  status text default 'active', phone text, email text, address text, notes text,
  created_by uuid default auth.uid(), created_at timestamptz default now()
);
create table if not exists public.transactions (
  id text primary key default gen_random_uuid()::text,
  date date not null, type text not null check (type in ('in','out','transfer')),
  amount numeric(14,2) not null check (amount > 0),
  account_id text not null references public.accounts(id),
  category_id text references public.accounts(id),
  to_account_id text references public.accounts(id),
  contact_id text references public.contacts(id) on delete set null,
  description text, reference text,
  created_by uuid default auth.uid(), created_at timestamptz default now()
);
create index if not exists transactions_date_idx on public.transactions(date);
create table if not exists public.journals (
  id text primary key default gen_random_uuid()::text,
  date date not null, description text, reference text, lines jsonb not null default '[]',
  created_by uuid default auth.uid(), created_at timestamptz default now()
);
create table if not exists public.settings (
  id int primary key default 1 check (id = 1),
  company_name text, currency text default 'PKR', address text, phone text, email text
);

-- ---------- audit trail: who changed what ----------
create table if not exists public.audit_log (
  id bigserial primary key, at timestamptz default now(), user_id uuid default auth.uid(),
  table_name text, action text, row_id text, old_row jsonb, new_row jsonb
);
create or replace function public.audit() returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.audit_log (table_name, action, row_id, old_row, new_row)
  values (tg_table_name, tg_op, coalesce(new.id::text, old.id::text),
          case when tg_op <> 'INSERT' then to_jsonb(old) end, case when tg_op <> 'DELETE' then to_jsonb(new) end);
  return coalesce(new, old);
end $$;
do $$ declare t text; begin
  foreach t in array array['accounts','contacts','transactions','journals','settings'] loop
    execute format('drop trigger if exists audit_%1$s on public.%1$s', t);
    execute format('create trigger audit_%1$s after insert or update or delete on public.%1$s for each row execute function public.audit()', t);
  end loop;
end $$;

-- ---------- security (row-level) ----------
alter table public.profiles enable row level security;
alter table public.audit_log enable row level security;
drop policy if exists "read own or admin" on public.profiles;
create policy "read own or admin" on public.profiles for select using (id = auth.uid() or public.my_role() = 'admin');
drop policy if exists "admin updates roles" on public.profiles;
create policy "admin updates roles" on public.profiles for update using (public.my_role() = 'admin');
drop policy if exists "admin reads audit" on public.audit_log;
create policy "admin reads audit" on public.audit_log for select using (public.my_role() = 'admin');

do $$ declare t text; begin
  foreach t in array array['accounts','contacts','transactions','journals'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "staff read" on public.%I', t);
    execute format('create policy "staff read" on public.%I for select using (public.my_role() in (''viewer'',''accountant'',''admin''))', t);
    execute format('drop policy if exists "editors write" on public.%I', t);
    execute format('create policy "editors write" on public.%I for all using (public.my_role() in (''accountant'',''admin'')) with check (public.my_role() in (''accountant'',''admin''))', t);
  end loop;
end $$;
alter table public.settings enable row level security;
drop policy if exists "staff read" on public.settings;
create policy "staff read" on public.settings for select using (public.my_role() in ('viewer','accountant','admin'));
drop policy if exists "admin write" on public.settings;
create policy "admin write" on public.settings for all using (public.my_role() = 'admin') with check (public.my_role() = 'admin');

-- ---------- starting data ----------
insert into public.settings (id, company_name, currency, address, phone, email)
values (1, 'Enroute Consultants', 'PKR', '1st Floor, Alif Tower, Bahadur Shah Zafar Road, Sargodha', '+92 328 0200042', 'enrouteconsultantspvt@gmail.com')
on conflict (id) do nothing;

insert into public.accounts (id, code, name, type, subtype) values
  ('acc-1000','1000','Cash in Hand','asset','cash'),
  ('acc-1010','1010','Bank Islami Account','asset','bank'),
  ('acc-1200','1200','Client Receivables','asset','ar'),
  ('acc-1500','1500','Office Equipment & Furniture','asset',null),
  ('acc-2000','2000','Accounts Payable','liability',null),
  ('acc-2100','2100','Arsal – Partner Account','liability','partner'),
  ('acc-2110','2110','Hamid – Partner Account','liability','partner'),
  ('acc-2200','2200','Sir Taufeeq Ahmed – Loan','liability','loan'),
  ('acc-3000','3000','Partners'' Capital','equity',null),
  ('acc-3100','3100','Partner Drawings','equity',null),
  ('acc-3900','3900','Opening Balance Equity','equity','equity_open'),
  ('acc-4000','4000','Study Abroad / Student Visa Fees','income',null),
  ('acc-4100','4100','Visit Visa Services','income',null),
  ('acc-4200','4200','Consultation & Other Services','income',null),
  ('acc-4900','4900','Other Income','income',null),
  ('acc-5000','5000','Staff Salaries','expense',null),
  ('acc-5010','5010','Partner Salaries','expense',null),
  ('acc-5100','5100','Office Rent','expense',null),
  ('acc-5200','5200','Electricity','expense',null),
  ('acc-5210','5210','Water','expense',null),
  ('acc-5300','5300','Internet & Mobile Packages','expense',null),
  ('acc-5400','5400','Advertising (Ads)','expense',null),
  ('acc-5500','5500','Tea, Refreshments & Guests','expense',null),
  ('acc-5600','5600','Office Expenses & Supplies','expense',null),
  ('acc-5650','5650','Petty Expenses','expense',null),
  ('acc-5700','5700','Repairs & Maintenance','expense',null),
  ('acc-5800','5800','Client Case Expenses (fees, appointments)','expense',null),
  ('acc-5820','5820','Referral Commissions','expense',null),
  ('acc-5850','5850','Registration, Taxes & Licenses','expense',null),
  ('acc-5900','5900','Bank Charges','expense',null),
  ('acc-5950','5950','Travel & Transport','expense',null),
  ('acc-5990','5990','Miscellaneous','expense',null)
on conflict (id) do nothing;

-- ---------- API access (signed-in users only; RLS above decides what each role may do) ----------
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on public.accounts, public.contacts, public.transactions, public.journals, public.settings to authenticated;
grant select, update on public.profiles to authenticated;
grant select on public.audit_log to authenticated;
revoke all on public.accounts, public.contacts, public.transactions, public.journals, public.settings, public.profiles, public.audit_log from anon;
grant execute on function public.my_role() to authenticated;

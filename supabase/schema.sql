-- Tabby Supabase PostgreSQL Schema
-- Run once inside Supabase SQL Editor (https://supabase.com/dashboard)
-- Supports Google Sign-In, Email + Password, Phone + Password, Cloud Sync, and E-Receipt Inbox.

create extension if not exists "pgcrypto";

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default 'You',
  checkout_email text unique,
  zelle_bank text not null default 'amex',
  zelle_handle text default '',
  venmo_handle text default '',
  apple_cash_handle text default '',
  cash_app_handle text default '',
  paypal_handle text default '',
  zelle_qr_url text default '',
  theme text not null default 'light',
  accent text not null default 'blue',
  created_at timestamptz not null default now()
);

-- Atomic workspace sync table (stores full client state per user across iPhone & Desktop)
create table if not exists public.user_workspaces (
  user_id uuid primary key references auth.users(id) on delete cascade,
  state_json jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

-- Incoming E-Receipts from Cloudflare Email Worker (*@r.tabby.app & receipts@tabby.app)
create table if not exists public.e_receipt_inbox (
  id uuid primary key default gen_random_uuid(),
  recipient_email text not null,
  sender_email text default '',
  merchant text not null,
  provider text default 'E-Receipt',
  items jsonb not null default '[]'::jsonb,
  tax numeric(10, 2) not null default 0,
  tip_pct numeric(5, 2) not null default 18,
  status text not null default 'waiting' check (status in ('waiting', 'split', 'solo')),
  received_at timestamptz not null default now()
);

-- Enable Row-Level Security
alter table public.profiles enable row level security;
alter table public.user_workspaces enable row level security;
alter table public.e_receipt_inbox enable row level security;

drop policy if exists "Own profile" on public.profiles;
create policy "Own profile" on public.profiles
  for all using (auth.uid() = id)
  with check (auth.uid() = id);

drop policy if exists "Own workspace" on public.user_workspaces;
create policy "Own workspace" on public.user_workspaces
  for all using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Own e-receipts by checkout email" on public.e_receipt_inbox;
create policy "Own e-receipts by checkout email" on public.e_receipt_inbox
  for all using (
    exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and lower(p.checkout_email) = lower(e_receipt_inbox.recipient_email)
    )
  );

-- Auto-create profile row when a user signs up via Google, Email, or Phone
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  base_name text;
begin
  base_name := coalesce(
    new.raw_user_meta_data ->> 'full_name',
    new.raw_user_meta_data ->> 'name',
    split_part(coalesce(new.email, ''), '@', 1),
    'You'
  );

  insert into public.profiles (id, display_name, zelle_handle, apple_cash_handle)
  values (
    new.id,
    nullif(trim(base_name), ''),
    coalesce(new.email, new.phone, ''),
    coalesce(new.phone, new.email, '')
  )
  on conflict (id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

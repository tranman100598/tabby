-- Optional Supabase PostgreSQL schema for Tabby multi-device sync
-- Run inside Supabase SQL Editor when you are ready to sync beyond localStorage.

create extension if not exists "pgcrypto";

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default 'Alex',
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

create table if not exists public.friends (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  name text not null,
  zelle_handle text default '',
  venmo_handle text default '',
  apple_cash_handle text default '',
  cash_app_handle text default '',
  paypal_handle text default '',
  created_at timestamptz not null default now()
);

create table if not exists public.groups (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  emoji text not null default '✨',
  name text not null,
  member_friend_ids uuid[] not null default '{}',
  created_at timestamptz not null default now()
);

create table if not exists public.receipts (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  group_id uuid references public.groups(id) on delete set null,
  merchant text not null,
  receipt_date timestamptz not null default now(),
  paid_by text not null default 'me',
  tax numeric(10, 2) not null default 0,
  tip_pct numeric(5, 2) not null default 18,
  source_url text default '',
  paid_by_status jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.receipt_items (
  id uuid primary key default gen_random_uuid(),
  receipt_id uuid not null references public.receipts(id) on delete cascade,
  name text not null,
  price numeric(10, 2) not null default 0,
  claimers text[] not null default '{}'
);

create table if not exists public.settlements (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  friend_id uuid references public.friends(id) on delete set null,
  direction text not null check (direction in ('paid', 'received')),
  amount numeric(10, 2) not null,
  method text not null default 'Zelle',
  note text default '',
  settled_at timestamptz not null default now()
);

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
alter table public.friends enable row level security;
alter table public.groups enable row level security;
alter table public.receipts enable row level security;
alter table public.receipt_items enable row level security;
alter table public.settlements enable row level security;
alter table public.e_receipt_inbox enable row level security;

create policy "Own profile" on public.profiles
  for all using (auth.uid() = id);

create policy "Own friends" on public.friends
  for all using (auth.uid() = owner_id);

create policy "Own groups" on public.groups
  for all using (auth.uid() = owner_id);

create policy "Own receipts" on public.receipts
  for all using (auth.uid() = owner_id);

create policy "Own receipt items" on public.receipt_items
  for all using (
    exists (
      select 1 from public.receipts r
      where r.id = receipt_items.receipt_id and r.owner_id = auth.uid()
    )
  );

create policy "Own settlements" on public.settlements
  for all using (auth.uid() = owner_id);

create policy "Own e-receipts by checkout email" on public.e_receipt_inbox
  for all using (
    exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and lower(p.checkout_email) = lower(e_receipt_inbox.recipient_email)
    )
  );

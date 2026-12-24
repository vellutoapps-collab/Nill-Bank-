-- nill bank — schema Supabase (banco fictício de roleplay)
-- Rode no SQL Editor do Supabase. Depois ligue o front nas tabelas
-- trocando o localStorage pelas chamadas da API (ver README.md).
-- Saldo NUNCA é editado pelo cliente: só a função pix_transfer mexe nele.

create extension if not exists pgcrypto;

create table if not exists public.accounts (
  id uuid primary key default gen_random_uuid(),
  auth_user_id uuid unique references auth.users (id) on delete cascade,
  kind text not null default 'pessoal' check (kind in ('pessoal','pj','kids')),
  name text not null,
  username text unique not null,
  email text unique not null,
  discord text,
  instagram text,
  income text,
  balance_cents bigint not null default 167800 check (balance_cents >= 0),
  referred_by uuid references public.accounts (id),
  created_at timestamptz not null default now()
);

create unique index if not exists accounts_discord_unique
  on public.accounts (lower(discord)) where discord is not null and discord <> '';
create unique index if not exists accounts_instagram_unique
  on public.accounts (lower(instagram)) where instagram is not null and instagram <> '';

create table if not exists public.pix_keys (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.accounts (id) on delete cascade,
  type text not null,
  value text not null,
  created_at timestamptz not null default now()
);
create unique index if not exists pix_keys_value_unique
  on public.pix_keys (lower(value));

create table if not exists public.transactions (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.accounts (id) on delete cascade,
  type text not null,
  description text,
  counterparty text,
  amount_cents bigint not null check (amount_cents > 0),
  direction text not null check (direction in ('in','out')),
  created_at timestamptz not null default now()
);
create index if not exists transactions_account_idx
  on public.transactions (account_id, created_at desc);

alter table public.accounts enable row level security;
alter table public.pix_keys enable row level security;
alter table public.transactions enable row level security;

-- Cada pessoa só vê a própria conta, chaves e extrato.
create policy "own account" on public.accounts
  for select using (auth.uid() = auth_user_id);
create policy "own keys" on public.pix_keys
  for all using (account_id in (select id from public.accounts where auth_user_id = auth.uid()))
  with check (account_id in (select id from public.accounts where auth_user_id = auth.uid()));
create policy "own transactions" on public.transactions
  for select using (account_id in (select id from public.accounts where auth_user_id = auth.uid()));

-- Pix atômico: debita, credita e registra os dois lados numa transação só.
-- Chamar via RPC: supabase.rpc('pix_transfer', { p_key: '...', p_amount_cents: 1000, p_description: '...' })
create or replace function public.pix_transfer(p_key text, p_amount_cents bigint, p_description text default '')
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_sender public.accounts;
  v_target public.accounts;
begin
  if p_amount_cents is null or p_amount_cents <= 0 then
    raise exception 'valor invalido';
  end if;

  select * into v_sender from public.accounts
   where auth_user_id = auth.uid() for update;
  if not found then raise exception 'conta nao encontrada'; end if;

  select a.* into v_target
    from public.accounts a
    left join public.pix_keys k on k.account_id = a.id
   where lower(a.email) = lower(trim(p_key))
      or lower(a.username) = lower(trim(p_key))
      or lower(k.value) = lower(trim(p_key))
   limit 1;
  if not found then raise exception 'chave nao encontrada'; end if;
  if v_target.id = v_sender.id then raise exception 'pix pra si mesmo nao pode'; end if;
  if v_sender.balance_cents < p_amount_cents then raise exception 'saldo insuficiente'; end if;

  update public.accounts set balance_cents = balance_cents - p_amount_cents where id = v_sender.id;
  update public.accounts set balance_cents = balance_cents + p_amount_cents where id = v_target.id;

  insert into public.transactions (account_id, type, description, counterparty, amount_cents, direction)
  values (v_sender.id, 'Pix enviado', p_description, p_key, p_amount_cents, 'out'),
         (v_target.id, 'Pix recebido', p_description, v_sender.email, p_amount_cents, 'in');

  return jsonb_build_object('ok', true, 'balance_cents', v_sender.balance_cents - p_amount_cents);
end;
$$;

revoke all on function public.pix_transfer(text, bigint, text) from public;
grant execute on function public.pix_transfer(text, bigint, text) to authenticated;

-- Backups da página /backup/ (cada pessoa só vê os próprios)
create table if not exists public.backups (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  email text,
  payload jsonb not null,
  created_at timestamptz not null default now()
);
create index if not exists backups_owner_idx
  on public.backups (owner_id, created_at desc);
alter table public.backups enable row level security;
create policy "own backups" on public.backups
  for all using (auth.uid() = owner_id)
  with check (auth.uid() = owner_id);
grant select, insert, update, delete on public.backups to authenticated;

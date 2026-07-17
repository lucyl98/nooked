-- ============================================================
-- Tackboard schema
-- Run this in the Supabase SQL editor (or `supabase db push`).
-- ============================================================

-- ---------- profiles ----------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null,
  color text not null default '#8FAE8B',
  created_at timestamptz not null default now()
);

-- auto-create a profile whenever a user signs up
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
declare
  palette text[] := array['#8FAE8B', '#6FA8C4', '#E8935C', '#E27D6B'];
begin
  insert into public.profiles (id, display_name, color)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'name', split_part(new.email, '@', 1)),
    palette[1 + (hashtext(new.id::text) & 2147483647) % 4]
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------- boards ----------
create table public.boards (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  created_by uuid not null references auth.users (id) on delete cascade,
  invite_token uuid not null default gen_random_uuid(),
  created_at timestamptz not null default now()
);

create table public.board_members (
  board_id uuid not null references public.boards (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role text not null default 'editor' check (role in ('owner', 'editor')),
  created_at timestamptz not null default now(),
  primary key (board_id, user_id)
);

-- auto-add the creator as owner
create or replace function public.handle_new_board()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  insert into public.board_members (board_id, user_id, role)
  values (new.id, new.created_by, 'owner');
  return new;
end;
$$;

create trigger on_board_created
  after insert on public.boards
  for each row execute function public.handle_new_board();

-- ---------- board items ----------
create table public.board_items (
  id uuid primary key default gen_random_uuid(),
  board_id uuid not null references public.boards (id) on delete cascade,
  type text not null check (type in ('image', 'note', 'swatch')),
  content jsonb not null default '{}',
  position_x double precision not null default 0,
  position_y double precision not null default 0,
  width double precision not null default 240,
  height double precision not null default 240,
  rotation double precision not null default 0,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);

create index board_items_board_id_idx on public.board_items (board_id);

-- ---------- reactions ----------
create table public.reactions (
  id uuid primary key default gen_random_uuid(),
  item_id uuid not null references public.board_items (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  emoji text not null,
  created_at timestamptz not null default now(),
  unique (item_id, user_id, emoji)
);

create index reactions_item_id_idx on public.reactions (item_id);

-- ---------- comments ----------
create table public.comments (
  id uuid primary key default gen_random_uuid(),
  item_id uuid not null references public.board_items (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  body text not null,
  created_at timestamptz not null default now()
);

create index comments_item_id_idx on public.comments (item_id);

-- ============================================================
-- Helpers (security definer so RLS policies don't recurse)
-- ============================================================

create or replace function public.is_board_member(b_id uuid)
returns boolean
language sql
security definer set search_path = public
stable
as $$
  select exists (
    select 1 from public.board_members
    where board_id = b_id and user_id = auth.uid()
  );
$$;

create or replace function public.is_item_board_member(i_id uuid)
returns boolean
language sql
security definer set search_path = public
stable
as $$
  select public.is_board_member(board_id)
  from public.board_items where id = i_id;
$$;

-- join a board via its invite link
create or replace function public.join_board_via_token(token uuid)
returns uuid
language plpgsql
security definer set search_path = public
as $$
declare
  b_id uuid;
begin
  select id into b_id from public.boards where invite_token = token;
  if b_id is null then
    return null;
  end if;
  insert into public.board_members (board_id, user_id, role)
  values (b_id, auth.uid(), 'editor')
  on conflict (board_id, user_id) do nothing;
  return b_id;
end;
$$;

-- ============================================================
-- Row level security
-- ============================================================

alter table public.profiles enable row level security;
alter table public.boards enable row level security;
alter table public.board_members enable row level security;
alter table public.board_items enable row level security;
alter table public.reactions enable row level security;
alter table public.comments enable row level security;

-- profiles: any signed-in user can read (needed to show collaborators)
create policy "profiles readable by authenticated"
  on public.profiles for select to authenticated using (true);
create policy "update own profile"
  on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

-- boards
create policy "members can view boards"
  on public.boards for select to authenticated
  using (public.is_board_member(id));
create policy "anyone signed in can create boards"
  on public.boards for insert to authenticated
  with check (created_by = auth.uid());
create policy "owner can update board"
  on public.boards for update to authenticated
  using (created_by = auth.uid());
create policy "owner can delete board"
  on public.boards for delete to authenticated
  using (created_by = auth.uid());

-- board_members
create policy "members can view membership"
  on public.board_members for select to authenticated
  using (public.is_board_member(board_id));

-- board_items: any member can add / move / edit / delete
create policy "members can view items"
  on public.board_items for select to authenticated
  using (public.is_board_member(board_id));
create policy "members can add items"
  on public.board_items for insert to authenticated
  with check (public.is_board_member(board_id) and created_by = auth.uid());
create policy "members can update items"
  on public.board_items for update to authenticated
  using (public.is_board_member(board_id));
create policy "members can delete items"
  on public.board_items for delete to authenticated
  using (public.is_board_member(board_id));

-- reactions
create policy "members can view reactions"
  on public.reactions for select to authenticated
  using (public.is_item_board_member(item_id));
create policy "members can react"
  on public.reactions for insert to authenticated
  with check (public.is_item_board_member(item_id) and user_id = auth.uid());
create policy "remove own reaction"
  on public.reactions for delete to authenticated
  using (user_id = auth.uid());

-- comments
create policy "members can view comments"
  on public.comments for select to authenticated
  using (public.is_item_board_member(item_id));
create policy "members can comment"
  on public.comments for insert to authenticated
  with check (public.is_item_board_member(item_id) and user_id = auth.uid());
create policy "delete own comment"
  on public.comments for delete to authenticated
  using (user_id = auth.uid());

-- ============================================================
-- Storage: public bucket for board images
-- ============================================================

insert into storage.buckets (id, name, public)
values ('board-images', 'board-images', true);

create policy "authenticated users can upload board images"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'board-images');

create policy "board images are publicly readable"
  on storage.objects for select
  using (bucket_id = 'board-images');

-- ============================================================
-- Anonymous sign-in support
-- Run this AFTER 0001_init.sql.
--
-- ALSO REQUIRED (dashboard, one-time):
--   Authentication → Sign In / Providers → enable "Allow anonymous sign-ins"
-- ============================================================

-- Anonymous users have no email, so the original profile trigger would try to
-- insert a NULL display_name (NOT NULL) and the sign-in would fail. This
-- version falls back to a cute generated guest name.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
declare
  palette text[] := array['#8FAE8B', '#6FA8C4', '#E8935C', '#E27D6B'];
  adjectives text[] := array[
    'cozy', 'sunny', 'peachy', 'minty', 'fuzzy', 'snug', 'merry', 'plucky'
  ];
  animals text[] := array[
    'otter', 'fox', 'bunny', 'cub', 'moth', 'finch', 'koala', 'newt'
  ];
begin
  insert into public.profiles (id, display_name, color)
  values (
    new.id,
    coalesce(
      nullif(new.raw_user_meta_data ->> 'name', ''),
      nullif(split_part(coalesce(new.email, ''), '@', 1), ''),
      adjectives[1 + floor(random() * array_length(adjectives, 1))::int]
        || ' '
        || animals[1 + floor(random() * array_length(animals, 1))::int]
    ),
    palette[1 + (hashtext(new.id::text) & 2147483647) % 4]
  );
  return new;
end;
$$;

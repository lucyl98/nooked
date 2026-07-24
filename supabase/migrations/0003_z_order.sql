-- Add z_order column to board_items for persistent layering.
-- Existing items are ordered by created_at (newest = highest z).

alter table public.board_items
add column z_order integer not null default 0;

-- backfill: assign z-order based on creation time (newest = highest)
with ranked as (
  select id, row_number() over (partition by board_id order by created_at asc) as rn
  from public.board_items
)
update public.board_items
set z_order = ranked.rn
from ranked
where public.board_items.id = ranked.id;

-- ensure z_order is always set on inserts
create or replace function public.update_item_z_order()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  if new.z_order = 0 then
    new.z_order := (
      select coalesce(max(z_order), 0) + 1
      from public.board_items
      where board_id = new.board_id
    );
  end if;
  return new;
end;
$$;

create trigger before_insert_item_z_order
  before insert on public.board_items
  for each row execute function public.update_item_z_order();

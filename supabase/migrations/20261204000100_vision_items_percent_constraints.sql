-- =============================================================================
-- Re-applies the defaults and constraints of 20261204000000_vision_items_percent_layout
-- (they were found missing in the database: only the conversion had run).
-- Idempotent: safe to run several times.
-- =============================================================================

-- Safety net: bring any out-of-range row back inside the canvas first,
-- so adding the constraints cannot fail.
update public.vision_items
set
  width  = least(100, greatest(10, width)),
  height = least(100, greatest(12, height))
where width < 10 or width > 100 or height < 12 or height > 100;

update public.vision_items
set
  pos_x = least(100 - width, greatest(0, pos_x)),
  pos_y = least(100 - height, greatest(0, pos_y))
where pos_x < 0 or pos_y < 0 or pos_x + width > 100.01 or pos_y + height > 100.01;

alter table public.vision_items
  alter column pos_x set default 0,
  alter column pos_y set default 0,
  alter column width set default 25,
  alter column height set default 30;

alter table public.vision_items drop constraint if exists vision_items_width_check;
alter table public.vision_items drop constraint if exists vision_items_height_check;
alter table public.vision_items drop constraint if exists vision_items_pos_x_pct;
alter table public.vision_items drop constraint if exists vision_items_pos_y_pct;
alter table public.vision_items drop constraint if exists vision_items_width_pct;
alter table public.vision_items drop constraint if exists vision_items_height_pct;
alter table public.vision_items drop constraint if exists vision_items_inside_x;
alter table public.vision_items drop constraint if exists vision_items_inside_y;

alter table public.vision_items
  add constraint vision_items_pos_x_pct check (pos_x between 0 and 100),
  add constraint vision_items_pos_y_pct check (pos_y between 0 and 100),
  add constraint vision_items_width_pct check (width between 10 and 100),
  add constraint vision_items_height_pct check (height between 12 and 100),
  add constraint vision_items_inside_x check (pos_x + width <= 100.01),
  add constraint vision_items_inside_y check (pos_y + height <= 100.01);

-- Check: should list the 6 constraints above.
select conname
from pg_constraint
where conrelid = 'public.vision_items'::regclass
  and (conname like 'vision_items_%_pct' or conname like 'vision_items_inside_%')
order by conname;

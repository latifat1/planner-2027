-- =============================================================================
-- vision_items layout in PERCENTAGES of the canvas (16:10), so a board keeps
-- the same composition on every screen size.
--   pos_x, pos_y : top-left corner, 0–100
--   width, height: 0–100, minimum 10 % × 12 % (stays readable)
--   the item never leaves the canvas: pos_x + width ≤ 100, pos_y + height ≤ 100
--   items MAY overlap (collage); z_index orders them.
-- =============================================================================

-- 1. Drop the old pixel defaults/checks.
alter table public.vision_items
  alter column pos_x drop default,
  alter column pos_y drop default,
  alter column width drop default,
  alter column height drop default;

alter table public.vision_items drop constraint if exists vision_items_width_check;
alter table public.vision_items drop constraint if exists vision_items_height_check;

-- 2. Convert existing rows (pixel defaults, never positioned) to a clean grid:
--    4 columns × 3 rows per user in z_index order; beyond 12 items, the extra
--    ones stack on the last row (overlap is allowed).
with ordered as (
  select
    id,
    row_number() over (partition by user_id order by z_index, created_at) - 1 as i
  from public.vision_items
)
update public.vision_items v
set
  pos_x  = (o.i % 4) * 25 + 0.5,
  pos_y  = least(o.i / 4, 2) * (100.0 / 3) + 0.5,
  width  = 24,
  height = 100.0 / 3 - 1
from ordered o
where o.id = v.id;

-- 3. New defaults and constraints (0.01 tolerance for float rounding).
alter table public.vision_items
  alter column pos_x set default 0,
  alter column pos_y set default 0,
  alter column width set default 25,
  alter column height set default 30;

alter table public.vision_items
  add constraint vision_items_pos_x_pct check (pos_x between 0 and 100),
  add constraint vision_items_pos_y_pct check (pos_y between 0 and 100),
  add constraint vision_items_width_pct check (width between 10 and 100),
  add constraint vision_items_height_pct check (height between 12 and 100),
  add constraint vision_items_inside_x check (pos_x + width <= 100.01),
  add constraint vision_items_inside_y check (pos_y + height <= 100.01);

comment on column public.vision_items.pos_x is 'Left edge, % of canvas width (0–100)';
comment on column public.vision_items.pos_y is 'Top edge, % of canvas height (0–100)';
comment on column public.vision_items.width is 'Width, % of canvas width (10–100)';
comment on column public.vision_items.height is 'Height, % of canvas height (12–100)';

-- =============================================================================
-- vision_items.color: background color of a tile (notes, links, videos
-- without thumbnail). Values are design token names, rendered by the app.
-- =============================================================================

alter table public.vision_items
  add column color text
    check (color in ('clay', 'sage', 'ocean', 'umber', 'taupe', 'moss', 'slate', 'ink'));

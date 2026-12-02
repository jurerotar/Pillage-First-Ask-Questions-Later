-- Tile-scoped cleanup and updates, including hero and troop effects.
CREATE INDEX idx_effects_tile_id ON effects(tile_id, source_id);

-- Covers tile-local reads and narrows building-effect updates to the field.
CREATE INDEX idx_effects_tile_effect_scope_spec
  ON effects(tile_id, effect_id, scope_id, source_specifier, source_id, type_id, value);

-- Scope IDs 1 (global) and 3 (server) are fixed by effectAttributeIdsSeeder.
CREATE INDEX idx_effects_nonlocal_scope_effect_tile
  ON effects(scope_id, effect_id, tile_id)
  WHERE scope_id IN (1, 3);

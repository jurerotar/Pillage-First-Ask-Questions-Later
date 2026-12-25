-- Each row holds one unit type assigned to a target, so a target always has troops.
CREATE TABLE farm_list_tiles
(
  farm_list_id INTEGER NOT NULL,
  tile_id INTEGER NOT NULL,
  unit_id INTEGER NOT NULL,
  amount INTEGER NOT NULL CHECK (amount > 0),

  PRIMARY KEY (farm_list_id, tile_id, unit_id),
  FOREIGN KEY (farm_list_id) REFERENCES farm_lists (id) ON DELETE CASCADE,
  FOREIGN KEY (tile_id) REFERENCES tiles (id),
  FOREIGN KEY (unit_id) REFERENCES unit_ids (id)
) STRICT, WITHOUT ROWID;

CREATE INDEX idx_farm_list_tiles_tile_id ON farm_list_tiles(tile_id);

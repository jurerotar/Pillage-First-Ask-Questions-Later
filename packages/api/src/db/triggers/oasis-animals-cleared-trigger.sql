CREATE TRIGGER oasis_animals_cleared
AFTER DELETE ON troops
WHEN OLD.tile_id = OLD.source_tile_id
  AND EXISTS (SELECT 1 FROM oasis_animal_clears WHERE tile_id = OLD.tile_id)
  AND NOT EXISTS (SELECT 1 FROM troops WHERE tile_id = OLD.tile_id AND source_tile_id = OLD.tile_id)
  AND NOT EXISTS (SELECT 1 FROM oasis WHERE tile_id = OLD.tile_id AND village_id IS NOT NULL)
BEGIN
  UPDATE oasis_animal_clears SET clear_count = clear_count + 1 WHERE tile_id = OLD.tile_id;

  INSERT INTO oasis_animal_returns (tile_id, returns_at)
  SELECT OLD.tile_id, CAST(unixepoch('subsec') * 1000 AS INTEGER) + 43200000 / speed FROM servers
  WHERE true
  ON CONFLICT (tile_id) DO UPDATE SET returns_at = excluded.returns_at;
END;

-- A dual-resource oasis is abandoned when its last bonus loses its owner.
CREATE TRIGGER oasis_animals_after_abandonment
AFTER UPDATE OF village_id ON oasis
WHEN OLD.village_id IS NOT NULL AND NEW.village_id IS NULL
  AND NOT EXISTS (SELECT 1 FROM oasis WHERE tile_id = NEW.tile_id AND village_id IS NOT NULL)
BEGIN
  INSERT INTO oasis_animal_returns (tile_id, returns_at)
  SELECT NEW.tile_id, CAST(unixepoch('subsec') * 1000 AS INTEGER) + 43200000 / speed FROM servers
  WHERE true
  ON CONFLICT (tile_id) DO UPDATE SET returns_at = excluded.returns_at;
END;

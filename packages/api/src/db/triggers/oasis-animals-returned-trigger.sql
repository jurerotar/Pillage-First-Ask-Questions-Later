CREATE TRIGGER oasis_animals_returned
AFTER DELETE ON oasis_animal_returns
WHEN NOT EXISTS (SELECT 1 FROM troops WHERE tile_id = OLD.tile_id AND source_tile_id = OLD.tile_id)
BEGIN
  INSERT INTO troops (tile_id, source_tile_id, unit_id, amount)
  SELECT c.tile_id, c.tile_id, CAST(animal.key AS INTEGER),
    CAST(round(animal.value * (1 + 0.1 * pow(c.clear_count, 0.8))) AS INTEGER)
  FROM oasis_animal_clears c, json_each(c.baseline) animal
  WHERE c.tile_id = OLD.tile_id;
END;

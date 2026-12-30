CREATE TABLE scheduled_building_upgrades
(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  building_id INTEGER NOT NULL,
  village_id INTEGER NOT NULL,
  building_field_id INTEGER NOT NULL CHECK (building_field_id BETWEEN 1 AND 40),
  level INTEGER NOT NULL CHECK (level >= 1),
  queue_position INTEGER NOT NULL DEFAULT 0 CHECK (queue_position >= 0),

  FOREIGN KEY (building_id) REFERENCES building_ids (id),
  FOREIGN KEY (village_id) REFERENCES villages (id)
    ON DELETE CASCADE
    ON UPDATE CASCADE
) STRICT;

CREATE INDEX idx_scheduled_building_upgrades_village_order
  ON scheduled_building_upgrades (village_id, queue_position);

CREATE INDEX idx_scheduled_building_upgrades_field_level
  ON scheduled_building_upgrades (village_id, building_field_id, level);

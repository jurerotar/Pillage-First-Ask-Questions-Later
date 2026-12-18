CREATE TABLE oasis_animal_returns
(
  tile_id INTEGER PRIMARY KEY REFERENCES oasis_animal_clears (tile_id) ON DELETE CASCADE,
  returns_at INTEGER NOT NULL
) STRICT;

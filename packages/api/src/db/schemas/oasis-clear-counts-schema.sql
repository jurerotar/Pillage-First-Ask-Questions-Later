CREATE TABLE oasis_clear_counts
(
  tile_id INTEGER PRIMARY KEY,
  clear_count INTEGER NOT NULL CHECK (clear_count > 0),

  FOREIGN KEY (tile_id) REFERENCES tiles (id) ON DELETE CASCADE
) STRICT;

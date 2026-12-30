CREATE INDEX idx_villages_player_id ON villages (player_id);
CREATE UNIQUE INDEX idx_villages_slug ON villages (slug) WHERE slug IS NOT NULL;

CREATE TABLE notification_preferences
(
  player_id INTEGER NOT NULL,
  notification_id TEXT NOT NULL CHECK (length(notification_id) > 0),

  -- NULL inherits the default for this delivery channel.
  is_browser_notification_enabled INTEGER CHECK (is_browser_notification_enabled IN (0, 1)),
  is_toast_enabled INTEGER CHECK (is_toast_enabled IN (0, 1)),

  PRIMARY KEY (player_id, notification_id),
  FOREIGN KEY (player_id) REFERENCES players (id) ON DELETE CASCADE
) STRICT, WITHOUT ROWID;

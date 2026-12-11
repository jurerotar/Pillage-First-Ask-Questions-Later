export const selectPreferencesQuery = `
  SELECT
    is_accessibility_mode_enabled,
    is_reduced_motion_mode_enabled,
    should_show_building_names,
    is_automatic_navigation_after_building_level_change_enabled,
    is_automatic_navigation_after_unit_research_enabled,
    is_automatic_navigation_after_unit_upgrade_enabled,
    is_automatic_navigation_after_send_units_enabled,
    is_developer_tools_console_enabled,
    village_sort
  FROM
    preferences
  WHERE player_id = $player_id;
`;

export const createUpdatePreferenceQuery = (column: string) => `
  UPDATE preferences
  SET
    ${column} = $value
  WHERE player_id = $player_id;
`;

export const selectNotificationPreferencesQuery = `
  SELECT notification_id, is_browser_notification_enabled, is_toast_enabled
  FROM notification_preferences
  WHERE player_id = $player_id;
`;

export const upsertNotificationPreferenceQuery = `
  INSERT INTO notification_preferences (
    player_id, notification_id, is_browser_notification_enabled, is_toast_enabled
  )
  VALUES ($player_id, $notification_id, $browser_enabled, $toast_enabled)
  ON CONFLICT (player_id, notification_id) DO UPDATE SET
    is_browser_notification_enabled = CASE
      WHEN $update_browser THEN excluded.is_browser_notification_enabled
      ELSE notification_preferences.is_browser_notification_enabled
    END,
    is_toast_enabled = CASE
      WHEN $update_toast THEN excluded.is_toast_enabled
      ELSE notification_preferences.is_toast_enabled
    END;
`;

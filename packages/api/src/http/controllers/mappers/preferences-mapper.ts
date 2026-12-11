import type { z } from 'zod';
import type { preferencesSchema } from '@pillage-first/types/models/preferences';
import type {
  getPreferencesSchema,
  notificationPreferencesListRowSchema,
} from '../schemas/preferences-schemas';

export const mapPreferences = (
  row: z.infer<typeof getPreferencesSchema>,
): z.infer<typeof preferencesSchema> => {
  return {
    isAccessibilityModeEnabled: Boolean(row.is_accessibility_mode_enabled),
    isReducedMotionModeEnabled: Boolean(row.is_reduced_motion_mode_enabled),
    shouldShowBuildingNames: Boolean(row.should_show_building_names),
    isAutomaticNavigationAfterBuildingLevelChangeEnabled: Boolean(
      row.is_automatic_navigation_after_building_level_change_enabled,
    ),
    isAutomaticNavigationAfterUnitResearchEnabled: Boolean(
      row.is_automatic_navigation_after_unit_research_enabled,
    ),
    isAutomaticNavigationAfterUnitUpgradeEnabled: Boolean(
      row.is_automatic_navigation_after_unit_upgrade_enabled,
    ),
    isAutomaticNavigationAfterSendUnitsEnabled: Boolean(
      row.is_automatic_navigation_after_send_units_enabled,
    ),
    isDeveloperToolsConsoleEnabled: Boolean(
      row.is_developer_tools_console_enabled,
    ),
    villageSort: row.village_sort,
  };
};

export const mapNotificationPreference = (
  row: z.infer<typeof notificationPreferencesListRowSchema>,
) => ({
  notificationId: row.notification_id,
  browserEnabled: row.is_browser_notification_enabled,
  toastEnabled: row.is_toast_enabled,
});

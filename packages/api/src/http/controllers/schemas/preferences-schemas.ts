import { z } from 'zod';
import { villageSortSchema } from '@pillage-first/types/models/preferences';
import { numberSchema } from '../../../utils/zod/primitive-schemas';

export const getPreferencesSchema = z.strictObject({
  is_accessibility_mode_enabled: numberSchema,
  is_reduced_motion_mode_enabled: numberSchema,
  should_show_building_names: numberSchema,
  is_automatic_navigation_after_building_level_change_enabled: numberSchema,
  is_automatic_navigation_after_unit_research_enabled: numberSchema,
  is_automatic_navigation_after_unit_upgrade_enabled: numberSchema,
  is_automatic_navigation_after_send_units_enabled: numberSchema,
  is_developer_tools_console_enabled: numberSchema,
  village_sort: villageSortSchema,
  should_show_notifications_on_building_upgrade_completion: numberSchema,
  should_show_notifications_on_unit_upgrade_completion: numberSchema,
  should_show_notifications_on_academy_research_completion: numberSchema,
});

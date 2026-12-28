import { z } from 'zod';
import { villageSortSchema } from '@pillage-first/types/models/preferences';
import {
  numberSchema,
  sqliteBooleanSchema,
} from '../../../utils/zod/primitive-schemas';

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
});

const notificationChannelColumnSchema = sqliteBooleanSchema
  .transform((value) => value === 1)
  .nullable();

export const notificationPreferencesListRowSchema = z.strictObject({
  notification_id: z.string(),
  is_browser_notification_enabled: notificationChannelColumnSchema,
  is_toast_enabled: notificationChannelColumnSchema,
});

export const notificationPreferencePathSchema = z.strictObject({
  notificationId: z
    .string()
    .transform(decodeURIComponent)
    .pipe(z.string().min(1)),
});

export const notificationPreferenceSchema = z.strictObject({
  browserEnabled: z.boolean().nullable(),
  toastEnabled: z.boolean().nullable(),
});

export const updateNotificationPreferenceSchema =
  notificationPreferenceSchema.partial();

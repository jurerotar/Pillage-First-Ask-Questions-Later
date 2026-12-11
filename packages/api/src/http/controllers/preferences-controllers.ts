import { snakeCase } from 'moderndash';
import { z } from 'zod';
import {
  preferencesSchema,
  villageSortSchema,
} from '@pillage-first/types/models/preferences';
import {
  createUpdatePreferenceQuery,
  selectNotificationPreferencesQuery,
  selectPreferencesQuery,
  upsertNotificationPreferenceQuery,
} from '../../queries/preferences-queries';
import { createController } from '../controller';
import {
  mapNotificationPreference,
  mapPreferences,
} from './mappers/preferences-mapper';
import {
  getPreferencesSchema,
  notificationPreferencePathSchema,
  notificationPreferenceSchema,
  notificationPreferencesListRowSchema,
  updateNotificationPreferenceSchema,
} from './schemas/preferences-schemas';

export const getPreferences = createController('/me/preferences', {
  summary: 'Get player preferences',
  response: preferencesSchema,
})(({ database, context: { playerId } }) => {
  const row = database.selectObject({
    sql: selectPreferencesQuery,
    bind: { $player_id: playerId },
    schema: getPreferencesSchema,
  })!;

  return mapPreferences(row);
});

export const updatePreference = createController(
  '/me/preferences/:preferenceName',
  'patch',
  {
    summary: 'Update player preference',
    requestParams: {
      path: z.strictObject({
        preferenceName: preferencesSchema.keyof(),
      }),
    },
    requestBody: z.strictObject({
      value: z.union([z.boolean(), villageSortSchema]),
    }),
  },
)(
  ({
    database,
    context: { playerId },
    path: { preferenceName },
    body: { value },
  }) => {
    const validatedValue = preferencesSchema.shape[preferenceName].parse(value);
    const column = snakeCase(preferenceName);

    database.exec({
      sql: createUpdatePreferenceQuery(column),
      bind: {
        $player_id: playerId,
        $value: validatedValue,
      },
    });
  },
);

export const getNotificationPreferences = createController(
  '/me/notification-preferences',
  {
    summary: 'Get saved notification delivery preferences',
    response: z.array(
      notificationPreferenceSchema.extend({ notificationId: z.string() }),
    ),
  },
)(({ database, context: { playerId } }) =>
  database
    .selectObjects({
      sql: selectNotificationPreferencesQuery,
      bind: { $player_id: playerId },
      schema: notificationPreferencesListRowSchema,
    })
    .map(mapNotificationPreference),
);

export const updateNotificationPreference = createController(
  '/me/notification-preferences/:notificationId',
  'patch',
  {
    summary: 'Update delivery preferences for a notification',
    requestParams: { path: notificationPreferencePathSchema },
    requestBody: updateNotificationPreferenceSchema,
  },
)(
  ({
    database,
    context: { playerId },
    path: { notificationId },
    body: { browserEnabled, toastEnabled },
  }) => {
    database.exec({
      sql: upsertNotificationPreferenceQuery,
      bind: {
        $player_id: playerId,
        $notification_id: notificationId,
        $browser_enabled: browserEnabled ?? null,
        $toast_enabled: toastEnabled ?? null,
        $update_browser: browserEnabled !== undefined,
        $update_toast: toastEnabled !== undefined,
      },
    });
  },
);

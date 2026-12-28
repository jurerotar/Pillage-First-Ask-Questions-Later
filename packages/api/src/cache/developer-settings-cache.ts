import { snakeCase } from 'moderndash';
import type { DeveloperSettings } from '@pillage-first/types/models/developer-settings';
import type { DbFacade } from '@pillage-first/utils/facades/database';
import { selectDeveloperSettingsQuery } from '../queries/developer-settings-queries';
import {
  developerSettingNameSchema,
  developerSettingsRowSchema,
} from '../utils/zod/developer-settings-schemas';
import { createDatabaseCache } from './create-database-cache';

const settingsCache = createDatabaseCache((database) => {
  const row = database.selectObject({
    sql: selectDeveloperSettingsQuery,
    schema: developerSettingsRowSchema,
  })!;

  return Object.freeze(row);
});

export const getDeveloperSettings = settingsCache.get;

export const setDeveloperSetting = (
  database: DbFacade,
  name: keyof DeveloperSettings,
  value: boolean,
) => {
  const column = snakeCase(developerSettingNameSchema.parse(name));

  database.exec({
    sql: `UPDATE developer_settings SET ${column} = $value;`,
    bind: { $value: Number(value) },
  });

  settingsCache.invalidate(database);
};

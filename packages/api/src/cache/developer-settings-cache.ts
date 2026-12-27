import { snakeCase } from 'moderndash';
import type { DeveloperSettings } from '@pillage-first/types/models/developer-settings';
import type { DbFacade } from '@pillage-first/utils/facades/database';
import { selectDeveloperSettingsQuery } from '../queries/developer-settings-queries';
import {
  developerSettingNameSchema,
  developerSettingsRowSchema,
} from '../utils/zod/developer-settings-schemas';

const settingsByDatabase = new WeakMap<DbFacade, Readonly<DeveloperSettings>>();

export const getDeveloperSettings = (database: DbFacade) => {
  const cached = settingsByDatabase.get(database);

  if (cached) {
    return cached;
  }

  const row = database.selectObject({
    sql: selectDeveloperSettingsQuery,
    schema: developerSettingsRowSchema,
  })!;

  const settings = Object.freeze(row);

  settingsByDatabase.set(database, settings);

  return settings;
};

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

  settingsByDatabase.delete(database);
};

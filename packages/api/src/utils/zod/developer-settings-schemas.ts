import { z } from 'zod';
import { developerSettingsSchema } from '@pillage-first/types/models/developer-settings';
import { coercedBooleanSchema } from './primitive-schemas';

export const developerSettingNameSchema = developerSettingsSchema.keyof();

export const developerSettingsRowSchema = z
  .partialRecord(developerSettingNameSchema, coercedBooleanSchema)
  .pipe(developerSettingsSchema);

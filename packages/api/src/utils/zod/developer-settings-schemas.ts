import { z } from 'zod';
import { developerSettingsSchema } from '@pillage-first/types/models/developer-settings';
import { coercedBooleanSchema } from './primitive-schemas';

export const developerSettingNameSchema = developerSettingsSchema.keyof();

export const developerSettingsRowSchema = z.strictObject({
  isInstantBuildingConstructionEnabled: coercedBooleanSchema,
  isInstantUnitTrainingEnabled: coercedBooleanSchema,
  isInstantUnitImprovementEnabled: coercedBooleanSchema,
  isInstantUnitResearchEnabled: coercedBooleanSchema,
  isInstantUnitTravelEnabled: coercedBooleanSchema,
  isFreeBuildingConstructionEnabled: coercedBooleanSchema,
  isFreeUnitTrainingEnabled: coercedBooleanSchema,
  isFreeUnitImprovementEnabled: coercedBooleanSchema,
  isFreeUnitResearchEnabled: coercedBooleanSchema,
  isFreeHuntingPartiesEnabled: coercedBooleanSchema,
  isInstantHeroReviveEnabled: coercedBooleanSchema,
  isFreeCelebrationsEnabled: coercedBooleanSchema,
  isInstantCelebrationsEnabled: coercedBooleanSchema,
  isFreeHeroReviveEnabled: coercedBooleanSchema,
});

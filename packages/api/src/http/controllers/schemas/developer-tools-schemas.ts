import { z } from 'zod';
import { numberSchema } from '../../../utils/zod/primitive-schemas';

export const getDeveloperSettingsRowSchema = z.strictObject({
  is_instant_building_construction_enabled: numberSchema,
  is_instant_unit_training_enabled: numberSchema,
  is_instant_unit_improvement_enabled: numberSchema,
  is_instant_unit_research_enabled: numberSchema,
  is_instant_unit_travel_enabled: numberSchema,
  is_free_building_construction_enabled: numberSchema,
  is_free_unit_training_enabled: numberSchema,
  is_free_unit_improvement_enabled: numberSchema,
  is_free_unit_research_enabled: numberSchema,
  is_free_hunting_parties_enabled: numberSchema,
  is_instant_hero_revive_enabled: numberSchema,
  is_free_celebrations_enabled: numberSchema,
  is_instant_celebrations_enabled: numberSchema,
  is_free_hero_revive_enabled: numberSchema,
});

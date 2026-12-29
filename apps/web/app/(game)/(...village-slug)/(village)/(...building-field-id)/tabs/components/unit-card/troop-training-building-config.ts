import type {
  Building,
  TroopTrainingBuildingId,
} from '@pillage-first/types/models/building';
import type { TroopTrainingDurationEffectId } from '@pillage-first/types/models/effect';
import type { Unit } from '@pillage-first/types/models/unit';

export const defaultTroopTrainingDurationEffect = 'barracksTrainingDuration';

export type TroopTrainingBuildingConfig = {
  buildingId: TroopTrainingBuildingId;
  durationEffect: TroopTrainingDurationEffectId;
  category: Unit['category'];
};

export const troopTrainingBuildingConfigMap = new Map<
  Building['id'],
  TroopTrainingBuildingConfig
>([
  [
    'BARRACKS',
    {
      buildingId: 'BARRACKS',
      durationEffect: 'barracksTrainingDuration',
      category: 'infantry',
    },
  ],
  [
    'STABLE',
    {
      buildingId: 'STABLE',
      durationEffect: 'stableTrainingDuration',
      category: 'cavalry',
    },
  ],
  [
    'WORKSHOP',
    {
      buildingId: 'WORKSHOP',
      durationEffect: 'workshopTrainingDuration',
      category: 'siege',
    },
  ],
  [
    'GREAT_BARRACKS',
    {
      buildingId: 'GREAT_BARRACKS',
      durationEffect: 'greatBarracksTrainingDuration',
      category: 'infantry',
    },
  ],
  [
    'GREAT_STABLE',
    {
      buildingId: 'GREAT_STABLE',
      durationEffect: 'greatStableTrainingDuration',
      category: 'cavalry',
    },
  ],
  [
    'RESIDENCE',
    {
      buildingId: 'RESIDENCE',
      durationEffect: 'residenceTrainingDuration',
      category: 'administration',
    },
  ],
]);

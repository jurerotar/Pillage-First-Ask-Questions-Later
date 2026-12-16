import {
  type TroopMovementCategory,
  troopMovementCategorySchema,
} from '@pillage-first/types/dtos/troop-movement';
import { useFilters } from 'app/hooks/use-filters';

const defaultFilters = troopMovementCategorySchema.options;

export const useTroopMovementFilters = () => {
  return useFilters<TroopMovementCategory>({
    paramName: 'filters',
    defaultFilters,
  });
};

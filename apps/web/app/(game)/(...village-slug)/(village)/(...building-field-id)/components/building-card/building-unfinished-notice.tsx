import { use } from 'react';
import { useTranslation } from 'react-i18next';
import type { Building } from '@pillage-first/types/models/building';
import { BuildingCardContext } from 'app/(game)/(...village-slug)/(village)/(...building-field-id)/components/building-card/building-card';
import { Alert } from 'app/components/ui/alert';

const unfinishedBuildings = new Set<Building['id']>([
  'HORSE_DRINKING_TROUGH',
  'RALLY_POINT',
  'EMBASSY',
  'COMMAND_CENTER',
  'MARKETPLACE',
]);

export const BuildingUnfinishedNotice = () => {
  const { t } = useTranslation();
  const { buildingId } = use(BuildingCardContext);

  if (!unfinishedBuildings.has(buildingId)) {
    return null;
  }

  return (
    <Alert variant="warning">
      {t(
        'Building is not fully implemented, some functionality may be missing.',
      )}
    </Alert>
  );
};

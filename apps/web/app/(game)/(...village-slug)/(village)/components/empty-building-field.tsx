import type { BuildingField as BuildingFieldType } from '@pillage-first/types/models/building-field';
import { BuildingFieldLink } from 'app/(game)/(...village-slug)/(village)/components/building-field-link';

type EmptyBuildingFieldProps = {
  buildingFieldId: BuildingFieldType['id'];
};

const emptyBuildingFieldClassName =
  'w-12 lg:w-20 h-8 lg:h-12 bg-green-900/50 hover:bg-green-800/70 transition-colors focus:ring-2 focus:ring-black/80 dark:focus:ring-ring cursor-pointer';

const emptyBuildingFieldStyle = {
  clipPath: 'ellipse(50% 50% at 50% 50%)',
};

export const EmptyBuildingField = ({
  buildingFieldId,
}: EmptyBuildingFieldProps) => {
  return (
    <BuildingFieldLink
      buildingFieldId={buildingFieldId}
      data-building-field-id={buildingFieldId}
      className={emptyBuildingFieldClassName}
      style={emptyBuildingFieldStyle}
    />
  );
};

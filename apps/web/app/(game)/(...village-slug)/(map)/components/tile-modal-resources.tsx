import type { OccupiableTile } from '@pillage-first/types/models/tile';
import { parseResourcesFromRFC } from '@pillage-first/utils/map';
import { Resources } from 'app/(game)/(...village-slug)/components/resources';

type TileModalResourcesProps = {
  tile: OccupiableTile;
};

export const TileModalResources = ({ tile }: TileModalResourcesProps) => {
  const resources = parseResourcesFromRFC(
    tile.attributes.resourceFieldComposition,
  );

  return (
    <div className="flex gap-2 justify-start text-sm">
      <Resources
        iconClassName="size-4"
        resources={resources}
      />
    </div>
  );
};

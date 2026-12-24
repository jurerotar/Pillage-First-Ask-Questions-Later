import type { z } from 'zod';
import type { battleCapturedAnimalSchema } from '@pillage-first/types/models/battle';
import { Icon } from 'app/components/icon';
import { unitIdToUnitIconMapper } from 'app/components/icons/icons';
import { useIntl } from 'app/hooks/use-intl';

type CapturedAnimalsProps = {
  animals: z.infer<typeof battleCapturedAnimalSchema>[];
};

export const CapturedAnimals = ({ animals }: CapturedAnimalsProps) => {
  const { formatNumber } = useIntl();

  return (
    <ul className="flex flex-wrap items-center gap-2">
      {animals.map(({ unitId, amount }) => (
        <li
          key={unitId}
          className="inline-flex items-center gap-1"
        >
          <Icon
            type={unitIdToUnitIconMapper(unitId)}
            className="size-5"
          />
          {formatNumber(amount)}
        </li>
      ))}
    </ul>
  );
};

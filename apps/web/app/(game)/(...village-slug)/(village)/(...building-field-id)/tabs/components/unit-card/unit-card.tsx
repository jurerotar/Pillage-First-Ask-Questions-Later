import { createContext, type PropsWithChildren, use, useMemo } from 'react';
import type { Unit } from '@pillage-first/types/models/unit';
import { BuildingFieldContext } from 'app/(game)/(...village-slug)/(village)/(...building-field-id)/providers/building-field-context';
import {
  type TroopTrainingBuildingConfig,
  troopTrainingBuildingConfigMap,
} from 'app/(game)/(...village-slug)/(village)/(...building-field-id)/tabs/components/unit-card/troop-training-building-config';

type UnitCardContextState = {
  unitId: Unit['id'];
  troopTrainingConfig: TroopTrainingBuildingConfig | null;
};

export const UnitCardContext = createContext<UnitCardContextState>(
  {} as UnitCardContextState,
);

type UnitCardProps = {
  unitId: Unit['id'];
};

export const UnitCard = (props: PropsWithChildren<UnitCardProps>) => {
  const { unitId, children } = props;

  const { buildingField } = use(BuildingFieldContext);
  const troopTrainingConfig =
    buildingField === null
      ? null
      : (troopTrainingBuildingConfigMap.get(buildingField.buildingId) ?? null);

  const value = useMemo(() => {
    return {
      unitId,
      troopTrainingConfig,
    };
  }, [unitId, troopTrainingConfig]);

  return (
    <UnitCardContext value={value}>
      <article className="flex flex-col gap-2 relative [&>section:nth-of-type(2)]:!pt-0 [&>section:nth-of-type(2)]:!border-t-0">
        {children}
      </article>
    </UnitCardContext>
  );
};

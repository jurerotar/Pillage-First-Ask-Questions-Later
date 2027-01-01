import { clsx } from 'clsx';
import { Fragment, use } from 'react';
import { useTranslation } from 'react-i18next';
import { VillageBuildingLink } from 'app/(game)/(...village-slug)/(village)/(...building-field-id)/components/village-building-link';
import { UnitCardContext } from 'app/(game)/(...village-slug)/(village)/(...building-field-id)/tabs/components/unit-card/unit-card';
import { assessUnitResearchReadiness } from 'app/(game)/(...village-slug)/(village)/(...building-field-id)/tabs/utils/unit-research-requirements';
import { useCurrentVillage } from 'app/(game)/(...village-slug)/hooks/current-village/use-current-village';
import { Text } from 'app/components/text';

export const UnitRequirements = () => {
  const { unitId } = use(UnitCardContext);
  const { t } = useTranslation();
  const { currentVillage } = useCurrentVillage();

  const { assessedRequirements } = assessUnitResearchReadiness(
    unitId,
    currentVillage,
  );

  if (assessedRequirements.every(({ fulfilled }) => fulfilled)) {
    return null;
  }

  return (
    <section className="flex flex-col gap-2">
      <Text as="h3">{t('Requirements')}</Text>
      <ul className="flex gap-2 flex-wrap">
        {assessedRequirements.map((assessedRequirement, index) => (
          <Fragment key={assessedRequirement.buildingId}>
            <li className="whitespace-nowrap">
              <Text>
                <VillageBuildingLink
                  buildingId={assessedRequirement.buildingId}
                  tab={clsx(
                    assessedRequirement.buildingId === 'ACADEMY' &&
                      'unit-research',
                  )}
                />{' '}
                <span
                  className={clsx(
                    !assessedRequirement.fulfilled && 'text-destructive',
                  )}
                >
                  {t('level {{level}}', { level: assessedRequirement.level })}
                </span>
                {index !== assessedRequirements.length - 1 && ','}
              </Text>
            </li>
          </Fragment>
        ))}
      </ul>
    </section>
  );
};

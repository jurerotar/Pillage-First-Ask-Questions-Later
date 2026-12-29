import { clsx } from 'clsx';
import { Fragment, use } from 'react';
import { useTranslation } from 'react-i18next';
import { getBuildingDefinition } from '@pillage-first/game-assets/utils/buildings';
import type { AssessedBuildingRequirement } from '@pillage-first/utils/game/building-requirements';
import { BuildingCardContext } from 'app/(game)/(...village-slug)/(village)/(...building-field-id)/components/building-card/building-card';
import { VillageBuildingLink } from 'app/(game)/(...village-slug)/(village)/(...building-field-id)/components/village-building-link';
import { useCurrentVillage } from 'app/(game)/(...village-slug)/hooks/current-village/use-current-village';
import { Text } from 'app/components/text';

export const BuildingRequirements = () => {
  const { t } = useTranslation();
  const { buildingId, buildingConstructionReadinessAssessment } =
    use(BuildingCardContext);
  const { currentVillage } = useCurrentVillage();

  const { canBuild, assessedRequirements } =
    buildingConstructionReadinessAssessment!;

  if (canBuild) {
    return null;
  }

  const { maxLevel } = getBuildingDefinition(buildingId);

  const sameBuildingInstances = currentVillage.buildingFields.filter(
    ({ buildingId: id }) => id === buildingId,
  );
  const instanceAlreadyExists = sameBuildingInstances.length > 0;

  // We don't show tribal requirements
  const requirementsToDisplay = assessedRequirements.filter(({ type }) => {
    if (type === 'amount') {
      return instanceAlreadyExists;
    }

    return ['building', 'amount', 'or'].includes(type);
  });

  return (
    <section className="flex flex-col gap-2">
      <Text as="h3">{t('Requirements')}</Text>
      <ul className="flex gap-x-2 flex-wrap">
        {requirementsToDisplay.map(
          (assessedRequirement: AssessedBuildingRequirement, index) => (
            <Fragment key={assessedRequirement.id}>
              <li
                className={clsx(
                  assessedRequirement.type !== 'or' && 'whitespace-nowrap',
                )}
              >
                <Text>
                  {assessedRequirement.type === 'or' &&
                    assessedRequirement.requirements.map(
                      (alternative, index) => (
                        <Fragment key={alternative.id}>
                          {index > 0 && <> {t('or')} </>}
                          <span className="inline-block whitespace-nowrap">
                            <VillageBuildingLink
                              buildingId={alternative.buildingId}
                            />{' '}
                            <span
                              className={clsx(
                                !assessedRequirement.fulfilled &&
                                  'text-destructive',
                              )}
                            >
                              {t('level {{level}}', {
                                level: alternative.level,
                              })}
                            </span>
                          </span>
                        </Fragment>
                      ),
                    )}
                  {assessedRequirement.type === 'amount' &&
                    instanceAlreadyExists && (
                      <>
                        <VillageBuildingLink buildingId={buildingId} />{' '}
                        <span
                          className={clsx(
                            !assessedRequirement.fulfilled &&
                              'text-destructive',
                          )}
                        >
                          {t('level {{level}}', { level: maxLevel })}
                        </span>
                      </>
                    )}
                  {assessedRequirement.type === 'building' && (
                    <>
                      <VillageBuildingLink
                        buildingId={assessedRequirement.buildingId}
                      />{' '}
                      <span
                        className={clsx(
                          !assessedRequirement.fulfilled && 'text-destructive',
                        )}
                      >
                        {t('level {{level}}', {
                          level: assessedRequirement.level,
                        })}
                      </span>
                    </>
                  )}
                  {index !== requirementsToDisplay.length - 1 && ','}
                </Text>
              </li>
            </Fragment>
          ),
        )}
      </ul>
    </section>
  );
};

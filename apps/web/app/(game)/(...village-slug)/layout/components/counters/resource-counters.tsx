import { Fragment, use } from 'react';
import { useTranslation } from 'react-i18next';
import type { Resource } from '@pillage-first/types/models/resource';
import { useMediaQuery } from 'app/(game)/(...village-slug)/hooks/dom/use-media-query';
import { ResourceCounter } from 'app/(game)/(...village-slug)/layout/components/counters/resource-counter';
import { GameLayoutContext } from 'app/(game)/(...village-slug)/providers/game-layout-context';

export const ResourceCounters = () => {
  const { t } = useTranslation();
  const isWiderThanLg = useMediaQuery('(min-width: 1024px)');
  const { areMobileDetailsVisible, setAreMobileDetailsVisible } =
    use(GameLayoutContext);
  const showDetails = isWiderThanLg || areMobileDetailsVisible;

  const counters = (
    <div className="flex w-full lg:border-none py-0.5 mx-auto gap-1 lg:gap-2">
      {(['wood', 'clay', 'iron', 'wheat'] satisfies Resource[]).map(
        (resource: Resource, index) => (
          <Fragment key={resource}>
            <ResourceCounter
              resource={resource}
              showDetails={showDetails}
            />
            {index !== 3 && <span className="w-0.5 h-full bg-border" />}
          </Fragment>
        ),
      )}
    </div>
  );

  if (isWiderThanLg) {
    return counters;
  }

  return (
    <button
      type="button"
      aria-label={t('Resources')}
      aria-expanded={areMobileDetailsVisible}
      className="flex w-full rounded-sm text-left"
      onClick={() => {
        setAreMobileDetailsVisible((value) => !value);
      }}
    >
      {counters}
    </button>
  );
};

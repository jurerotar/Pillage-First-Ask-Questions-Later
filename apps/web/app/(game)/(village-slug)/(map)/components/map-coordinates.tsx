import { useClickOutside } from '@mantine/hooks';
import { clsx } from 'clsx';
import { use, useLayoutEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { LuCornerDownLeft, LuLocateFixed, LuMapPin, LuX } from 'react-icons/lu';
import type { Coordinates } from '@pillage-first/types/models/coordinates';
import { Input } from 'app/components/ui/input';
import { MapContext } from '../providers/map-context';

const controlButtonClass =
  'inline-flex size-8 shrink-0 items-center justify-center rounded-md border border-border bg-background p-2 text-muted-foreground transition-colors hover:bg-accent';

type MapCoordinatesProps = {
  grid: HTMLDivElement | null;
  initialCenter: Coordinates;
  village: Coordinates;
  onJump: (target: Coordinates) => void;
};

export const MapCoordinates = ({
  grid,
  initialCenter,
  village,
  onJump,
}: MapCoordinatesProps) => {
  const { t } = useTranslation();
  const { gridSize, tileSize } = use(MapContext);
  const limit = Math.floor(gridSize / 2);
  const [center, setCenter] = useState(initialCenter);
  const [isExpanded, setIsExpanded] = useState(false);
  const containerRef = useClickOutside<HTMLFormElement>(() =>
    setIsExpanded(false),
  );
  const [draft, setDraft] = useState<Partial<Record<'x' | 'y', string>>>({});

  useLayoutEffect(() => {
    if (!grid) {
      return;
    }

    const updateCenter = () => {
      const x = Math.round(
        (grid.scrollLeft + grid.clientWidth / 2) / tileSize - gridSize / 2,
      );
      const y = Math.round(
        gridSize / 2 - (grid.scrollTop + grid.clientHeight / 2) / tileSize,
      );
      setCenter((previous) =>
        previous.x === x && previous.y === y ? previous : { x, y },
      );
    };
    updateCenter();
    grid.addEventListener('scroll', updateCenter);

    return () => grid.removeEventListener('scroll', updateCenter);
  }, [grid, gridSize, tileSize]);

  const coordinate = (axis: 'x' | 'y') => {
    const value = draft[axis];
    return value && value !== '-'
      ? Math.max(-limit, Math.min(limit, Number(value)))
      : center[axis];
  };

  const jump = (target: Coordinates) => {
    setIsExpanded(false);
    setDraft({});
    onJump(target);
  };

  return (
    <form
      ref={containerRef}
      className="absolute bottom-6 right-safe-or-2 md:right-safe-or-4 flex items-center rounded-md bg-background p-1 md:p-2"
      onSubmit={(event) => {
        event.preventDefault();
        jump({ x: coordinate('x'), y: coordinate('y') });
      }}
    >
      <div
        className={clsx(
          'grid overflow-hidden transition-[grid-template-columns] motion-reduce:transition-none lg:visible lg:grid-cols-[1fr]',
          isExpanded ? 'grid-cols-[1fr]' : 'invisible grid-cols-[0fr]',
        )}
      >
        <div className="flex min-w-0 items-center gap-1">
          {(['x', 'y'] as const).map((axis) => (
            <div
              key={axis}
              className="flex shrink-0 items-center gap-1 text-sm font-medium text-muted-foreground"
            >
              {axis === 'y' && <span aria-hidden="true">/</span>}
              <Input
                aria-label={
                  axis === 'x' ? t('X coordinate') : t('Y coordinate')
                }
                size="fit"
                className="w-12! border-border! bg-background! text-center text-sm! text-foreground tabular-nums hover:bg-accent"
                value={draft[axis] ?? center[axis]}
                onFocus={(event) => event.currentTarget.select()}
                onChange={(event) => {
                  const value = event.currentTarget.value;
                  if (/^-?\d*$/.test(value)) {
                    setDraft({ ...draft, [axis]: value });
                  }
                }}
              />
            </div>
          ))}
          <button
            type="submit"
            className={controlButtonClass}
            aria-label={t('Go to coordinates')}
            data-tooltip-id="general-tooltip"
            data-tooltip-content={t('Go to coordinates')}
          >
            <LuCornerDownLeft />
          </button>
          <button
            type="button"
            className={controlButtonClass}
            aria-label={t('Center on current village')}
            data-tooltip-id="general-tooltip"
            data-tooltip-content={t('Center on current village')}
            onClick={() => jump(village)}
          >
            <LuLocateFixed />
          </button>
        </div>
      </div>
      <button
        type="button"
        className={clsx(
          controlButtonClass,
          'lg:hidden',
          isExpanded && 'ml-1 bg-accent text-accent-foreground',
        )}
        aria-label={t('Map coordinates')}
        aria-expanded={isExpanded}
        onClick={() => setIsExpanded((previous) => !previous)}
      >
        {isExpanded ? <LuX /> : <LuMapPin />}
      </button>
    </form>
  );
};

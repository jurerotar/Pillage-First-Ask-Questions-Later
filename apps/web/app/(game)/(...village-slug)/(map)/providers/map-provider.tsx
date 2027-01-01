import { type PropsWithChildren, useCallback, useMemo, useState } from 'react';
import { calculateGridLayout } from '@pillage-first/utils/map';
import { useServer } from 'app/(game)/hooks/use-server';
import { useMediaQuery } from 'app/hooks/use-media-query';
import { MAGNIFICATION_LEVELS, MapContext } from './map-context';

const MAX_MAGNIFICATION = Math.max(...MAGNIFICATION_LEVELS);
const MIN_MAGNIFICATION = Math.min(...MAGNIFICATION_LEVELS);

export const MapProvider = ({ children }: PropsWithChildren) => {
  const { mapSize } = useServer();
  const isWiderThanLg = useMediaQuery('(min-width: 1024px)');

  const [magnification, setMagnification] = useState<number>(MAX_MAGNIFICATION);

  const { gridSize } = calculateGridLayout(mapSize);
  const tileBaseSize = isWiderThanLg ? 20 : 15;
  const tileSize = tileBaseSize * magnification;

  const increaseMagnification = useCallback(() => {
    setMagnification(
      (current) =>
        MAGNIFICATION_LEVELS.find((level) => level > current) ?? current,
    );
  }, []);

  const decreaseMagnification = useCallback(() => {
    setMagnification(
      (current) =>
        MAGNIFICATION_LEVELS.findLast((level) => level < current) ?? current,
    );
  }, []);

  const value = useMemo(
    () => ({
      magnification,
      increaseMagnification,
      decreaseMagnification,
      tileSize,
      gridSize,
      MAX_MAGNIFICATION,
      MIN_MAGNIFICATION,
    }),
    [
      magnification,
      tileSize,
      gridSize,
      increaseMagnification,
      decreaseMagnification,
    ],
  );

  return <MapContext value={value}>{children}</MapContext>;
};

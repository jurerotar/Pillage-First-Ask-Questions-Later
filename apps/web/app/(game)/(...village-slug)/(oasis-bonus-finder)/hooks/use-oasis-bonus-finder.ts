import { zodResolver } from '@hookform/resolvers/zod';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { use } from 'react';
import { useForm } from 'react-hook-form';
import { useSearchParams } from 'react-router';
import { z } from 'zod';
import {
  bonusSetSchema,
  extendedRFCSchema,
  NO_OASIS_BONUS_KEY,
  type OasisBonus,
  parseOasisBonus,
  type RFCFieldValues,
} from 'app/(game)/(...village-slug)/(oasis-bonus-finder)/utils/oasis-bonus';
import { useOasisSearchOrigin } from 'app/(game)/(...village-slug)/hooks/use-oasis-search-origin';
import { oasisBonusFinderCacheKey } from 'app/(game)/constants/query-keys';
import { ApiContext } from 'app/(game)/providers/api/api-context';

export const useOasisBonusFinder = () => {
  const { apiClient } = use(ApiContext);
  const [searchParams] = useSearchParams();

  const { halfSize, origin, originSchema } = useOasisSearchOrigin(searchParams);
  const { x, y } = origin;

  const bonusFinderFormSchema = z.strictObject({
    origin: originSchema,
    resourceFieldComposition: extendedRFCSchema,
    firstOasisBonus: bonusSetSchema,
    secondOasisBonus: bonusSetSchema,
    thirdOasisBonus: bonusSetSchema,
    showOccupiedTiles: z.boolean(),
    onlyUseUnoccupiedOases: z.boolean(),
  });

  const resourceFieldComposition = (searchParams.get('rfc') ??
    'any-cropper') as (typeof RFCFieldValues)[number];
  const firstOasisBonus = (searchParams.get('first-bonus') ??
    NO_OASIS_BONUS_KEY) as OasisBonus | typeof NO_OASIS_BONUS_KEY;
  const secondOasisBonus = (searchParams.get('second-bonus') ??
    NO_OASIS_BONUS_KEY) as OasisBonus | typeof NO_OASIS_BONUS_KEY;
  const thirdOasisBonus = (searchParams.get('third-bonus') ??
    NO_OASIS_BONUS_KEY) as OasisBonus | typeof NO_OASIS_BONUS_KEY;
  const showOccupiedTiles = searchParams.get('show-occupied-tiles') !== 'false';
  const onlyUseUnoccupiedOases =
    searchParams.get('only-unoccupied-oases') !== 'false';

  const form = useForm<z.infer<typeof bonusFinderFormSchema>>({
    resolver: zodResolver(bonusFinderFormSchema),
    defaultValues: {
      origin,
      resourceFieldComposition,
      firstOasisBonus,
      secondOasisBonus,
      thirdOasisBonus,
      showOccupiedTiles,
      onlyUseUnoccupiedOases,
    },
  });

  const {
    data = [],
    isFetching,
    refetch,
    isFetched,
  } = useQuery({
    queryKey: [
      oasisBonusFinderCacheKey,
      x,
      y,
      resourceFieldComposition,
      firstOasisBonus,
      secondOasisBonus,
      thirdOasisBonus,
      showOccupiedTiles,
      onlyUseUnoccupiedOases,
    ],
    queryFn: async () => {
      const values = form.getValues();

      const { data } = await apiClient.query('/search/oases/by-bonus', {
        body: {
          x: values.origin.x,
          y: values.origin.y,
          resourceFieldComposition: values.resourceFieldComposition,
          bonuses: {
            firstOasis: parseOasisBonus(values.firstOasisBonus),
            secondOasis: parseOasisBonus(values.secondOasisBonus),
            thirdOasis: parseOasisBonus(values.thirdOasisBonus),
          },
          showOccupiedTiles: values.showOccupiedTiles,
          onlyUseUnoccupiedOases: values.onlyUseUnoccupiedOases,
        },
      });

      return data;
    },
    staleTime: 2000,
    enabled: false,
    placeholderData: keepPreviousData,
  });

  const onSubmit = async () => {
    await refetch();
  };

  return { form, halfSize, onSubmit, isFetching, data, isFetched };
};

export type OasisBonusFinder = ReturnType<typeof useOasisBonusFinder>;

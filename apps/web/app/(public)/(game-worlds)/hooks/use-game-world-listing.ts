import { useQuery } from '@tanstack/react-query';
import { availableServerCacheKey } from 'app/constants/query-keys';
import { getGameWorldListing } from 'app/utils/game-world-listing';

export const useGameWorldListing = () => {
  const { data: gameWorldListing } = useQuery({
    queryKey: [availableServerCacheKey],
    queryFn: getGameWorldListing,
    initialData: [],
  });

  return {
    gameWorldListing,
  };
};

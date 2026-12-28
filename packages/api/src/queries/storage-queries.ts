export const selectVillageStorageDeliveriesQuery = `
  SELECT type, resolves_at AS resolvesAt, meta
  FROM events
  WHERE resolves_at > $now
    AND (
      (type = 'gatherersHutGatheringTrip' AND village_id = $village_id)
      OR (
        type IN ('resourceTransfer', 'troopMovementReturn')
        AND COALESCE(meta ->> '$.onArrival', '') NOT IN ('returnWithCargo', 'disband')
        AND JSON_EXTRACT(meta, '$.targetTileId') = $tile_id
      )
    );
`;

export const selectMarketplaceVillageByIdQuery = `
  SELECT tile_id AS tileId, player_id AS playerId
  FROM villages
  WHERE id = $village_id;
`;

const usedMerchantAmount = `
  COALESCE(
    (
      WITH transfers AS MATERIALIZED (
        SELECT village_id, meta FROM events WHERE type = 'resourceTransfer'
      )
      SELECT SUM(CAST(JSON_EXTRACT(meta, '$.merchantAmount') AS INTEGER))
      FROM transfers
      WHERE village_id = v.id
    ),
    0
  )
`;

const marketplaceLevel = `
  COALESCE(
    (
      SELECT MAX(bf.level)
      FROM
        building_fields bf
          CROSS JOIN building_ids bi ON bi.id = bf.building_id
      WHERE
        bf.village_id = v.id
        AND bi.building = 'MARKETPLACE'
        AND bf.level > 0
    ),
    0
  )
`;

const merchantCapacityEffects = `
  WITH relevant_effects AS NOT MATERIALIZED (
    SELECT * FROM effects
    WHERE tile_id = v.tile_id
      AND effect_id = $merchantCapacity
    UNION ALL
    SELECT * FROM effects
    WHERE effect_id = $merchantCapacity
      AND scope_id IN (1, 3)
      AND tile_id IS NOT v.tile_id
  )
  SELECT json_group_array(json_object(
    'id', 'merchantCapacity',
    'value', e.value,
    'type', et.type,
    'scope', es.scope,
    'source', eso.source,
    'tileId', e.tile_id,
    'sourceSpecifier', e.source_specifier
  ))
  FROM relevant_effects e
    JOIN effect_type_ids et ON et.id = e.type_id
    JOIN effect_scope_ids es ON es.id = e.scope_id
    JOIN effect_source_ids eso ON eso.id = e.source_id
`;

export const selectVillageMerchantStatsByVillageIdQuery = `
  SELECT
    v.tile_id AS tileId,
    v.player_id AS playerId,
    ${marketplaceLevel} AS marketplaceLevel,
    ${usedMerchantAmount} AS usedMerchantAmount,
    (${merchantCapacityEffects}) AS effects
  FROM villages v
  WHERE v.id = $village_id;
`;

export const selectVillageMerchantStatsWithTargetByTileIdQuery = `
  SELECT
    v.id AS villageId,
    v.player_id AS playerId,
    target.id AS targetVillageId,
    (${merchantCapacityEffects}) AS effects
  FROM villages v
  LEFT JOIN villages target ON target.tile_id = $target_tile_id
  WHERE v.tile_id = $tile_id;
`;

export const selectTradeRouteContextQuery = `
  SELECT
    v.id AS villageId,
    v.player_id AS playerId,
    target.id AS targetVillageId,
    target.player_id = v.player_id AS sameOwner,
    ${marketplaceLevel} AS marketplaceLevel,
    (${merchantCapacityEffects}) AS effects
  FROM villages v
  LEFT JOIN villages target ON target.tile_id = $target_tile_id
  WHERE v.tile_id = $tile_id;
`;

export const selectMerchantMovementStatsByVillageIdQuery = `
  SELECT
    ti.tribe,
    s.map_size AS mapSize,
    s.speed
  FROM
    villages v
      JOIN players p ON p.id = v.player_id
      JOIN tribe_ids ti ON ti.id = p.tribe_id
      CROSS JOIN servers s
  WHERE
    v.id = $village_id;
`;

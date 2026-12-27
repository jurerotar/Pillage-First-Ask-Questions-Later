export const occupyOasisQuery = `
  UPDATE oasis
  SET
    village_id = $village_id
  WHERE
    tile_id = $oasis_tile_id;
`;

export const selectOasisOccupationContextQuery = `
  WITH previous_owner AS (
    SELECT MAX(village_id) AS village_id
    FROM
      oasis
    WHERE
      tile_id = $oasis_tile_id
  )
  SELECT
    v.player_id,
    v.tile_id AS village_tile_id,
    po.village_id AS previous_owner_village_id,
    pv.tile_id AS previous_owner_tile_id
  FROM
    villages v
      CROSS JOIN previous_owner po
      LEFT JOIN villages pv ON pv.id = po.village_id
  WHERE
    v.id = $village_id
  LIMIT 1;
`;

export const insertOasisEffectsForVillageQuery = `
  WITH waterworks_bonus_multiplier(value) AS (
    SELECT
      -- Waterworks adds 5% of the oasis bonus per level. We store that
      -- adjusted value on the oasis effect so computed-effect math stays generic.
      1 + 0.05 * COALESCE(MAX(bf.level), 0)
    FROM
      building_fields bf
        JOIN building_ids bi ON bi.id = bf.building_id
    WHERE
      bf.village_id = (SELECT id FROM villages WHERE tile_id = $village_tile_id)
      AND bi.building = 'WATERWORKS'
  )

  INSERT INTO effects (effect_id, value, type_id, scope_id, source_id, tile_id, source_specifier)
  SELECT
    ei.id,
    1 + (o.bonus / 100.0) * wbm.value,
    (SELECT id FROM effect_type_ids WHERE type = 'bonus'),
    (SELECT id FROM effect_scope_ids WHERE scope = 'village'),
    (SELECT id FROM effect_source_ids WHERE source = 'oasis'),
    $village_tile_id,
    $oasis_tile_id
  FROM
    oasis o
      JOIN resource_ids ri ON ri.id = o.resource_id
      JOIN effect_ids ei ON ei.effect = ri.resource || 'Production'
      CROSS JOIN waterworks_bonus_multiplier wbm
  WHERE
    o.tile_id = $oasis_tile_id;
`;

export const updateOasisEffectsForVillageQuery = `
  WITH waterworks_bonus_multiplier(value) AS (
    SELECT
      -- Keep existing occupied oasis effects in sync with Waterworks. The
      -- multiplier lives here because Waterworks only affects oasis bonuses.
      1 + 0.05 * COALESCE(MAX(bf.level), 0)
    FROM
      building_fields bf
        CROSS JOIN building_ids bi ON bi.id = bf.building_id
    WHERE
      bf.village_id = $village_id
      AND bi.building = 'WATERWORKS'
  )

  UPDATE effects
  SET
    value = 1 + (o.bonus / 100.0) * wbm.value
  FROM
    oasis o
      JOIN resource_ids ri ON ri.id = o.resource_id
      JOIN effect_ids ei ON ei.effect = ri.resource || 'Production'
      CROSS JOIN waterworks_bonus_multiplier wbm
  WHERE
    effects.effect_id = ei.id
    AND effects.type_id = (SELECT id FROM effect_type_ids WHERE type = 'bonus')
    AND effects.scope_id = (SELECT id FROM effect_scope_ids WHERE scope = 'village')
    AND effects.source_id = (SELECT id FROM effect_source_ids WHERE source = 'oasis')
    AND effects.tile_id = (SELECT tile_id FROM villages WHERE id = $village_id)
    AND effects.source_specifier = o.tile_id;
`;

export const selectNpcOasisProductionBonusesQuery = `
  SELECT
    ei.id AS effect_id,
    1 + (o.bonus / 100.0) * (
      SELECT 1 + 0.05 * COALESCE(MAX(bf.level), 0)
      FROM building_fields bf
        JOIN building_ids bi ON bi.id = bf.building_id
      WHERE bf.village_id = v.id
        AND bi.building = 'WATERWORKS'
    ) AS value,
    et.id AS type_id,
    es.id AS scope_id,
    eso.id AS source_id,
    v.tile_id,
    o.tile_id AS source_specifier
  FROM oasis o
    JOIN villages v ON v.id = o.village_id
    JOIN resource_ids ri ON ri.id = o.resource_id
    JOIN effect_ids ei ON ei.effect = ri.resource || 'Production'
    JOIN effect_type_ids et ON et.type = 'bonus'
    JOIN effect_scope_ids es ON es.scope = 'village'
    JOIN effect_source_ids eso ON eso.source = 'oasis'
  WHERE v.player_id <> $player_id
    AND NOT EXISTS (
      SELECT 1 FROM effects e
      WHERE e.tile_id = v.tile_id
        AND e.effect_id = ei.id
        AND e.scope_id = es.id
        AND e.source_specifier = o.tile_id
        AND e.source_id = eso.id
        AND e.type_id = et.id
    );
`;

export const insertNpcOasisProductionBonusesQuery = `
  INSERT INTO effects (effect_id, value, type_id, scope_id, source_id, tile_id, source_specifier)
  ${selectNpcOasisProductionBonusesQuery}
`;

export const deleteOasisEffectsQuery = `
  DELETE
  FROM
    effects
  WHERE
    source_id = 3 /* oasis */
    AND tile_id = (SELECT tile_id FROM villages WHERE id = $village_id)
    AND source_specifier = $source_specifier;
`;

export const deleteOasisEffectsByTileIdQuery = `
  DELETE
  FROM
    effects
  WHERE
    source_id = (SELECT id FROM effect_source_ids WHERE source = 'oasis')
    AND tile_id = $tile_id
    AND source_specifier = $source_specifier;
`;

export const selectOasisReinforcementsToReturnQuery = `
  SELECT
    ui.unit AS unit_id,
    t.amount,
    t.source_tile_id,
    sv.id AS source_village_id
  FROM
    troops t
      JOIN unit_ids ui ON ui.id = t.unit_id
      LEFT JOIN villages sv ON sv.tile_id = t.source_tile_id
  WHERE
    t.tile_id = $oasis_tile_id
    AND t.source_tile_id != $oasis_tile_id
    AND EXISTS (
      SELECT 1
      FROM
        oasis o
      WHERE
        o.tile_id = t.tile_id
        AND o.village_id = $village_id
    )
  ORDER BY
    t.source_tile_id,
    ui.id;
`;

export const abandonOasisQuery = `
  UPDATE oasis
  SET
    village_id = NULL
  WHERE
    tile_id = $oasis_tile_id
    AND village_id = $village_id;
`;

const oasisRepopulationEligibility = `
  EXISTS (
    SELECT 1 FROM oasis
    WHERE tile_id = $tile AND bonus > 0 AND village_id IS NULL
  )
  AND NOT EXISTS (
    SELECT 1 FROM troops WHERE tile_id = $tile AND source_tile_id = $tile
  )
  AND NOT EXISTS (
    SELECT 1 FROM events WHERE type = 'oasisRepopulation' AND meta ->> '$.oasisTileId' = $tile
  )
`;

export const selectEligibleOasisForRepopulationQuery = `
  SELECT 1 WHERE ${oasisRepopulationEligibility};
`;

export const incrementEligibleOasisClearCountQuery = `
  INSERT INTO oasis_clear_counts (tile_id, clear_count)
  SELECT $tile, 1 WHERE ${oasisRepopulationEligibility}
  ON CONFLICT(tile_id) DO UPDATE SET clear_count = clear_count + 1
  RETURNING 1;
`;

export const selectOasisRepopulationContextQuery = `
  SELECT
    s.seed,
    COALESCE(c.clear_count, 0) AS clearCount,
    COALESCE(MAX(CASE WHEN r.resource <> 'wheat' THEN r.resource END), 'wheat') AS resource
  FROM oasis o
  JOIN resource_ids r ON r.id = o.resource_id
  CROSS JOIN servers s
  LEFT JOIN oasis_clear_counts c ON c.tile_id = o.tile_id
  WHERE o.tile_id = $tile
    AND o.bonus > 0
    AND NOT EXISTS (SELECT 1 FROM troops WHERE tile_id = $tile AND source_tile_id = $tile)
  GROUP BY o.tile_id
  HAVING MAX(o.village_id) IS NULL;
`;

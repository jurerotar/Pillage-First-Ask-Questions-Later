export const selectEventByIdQuery = `
  SELECT id, type, starts_at, duration, resolves_at, meta, village_id
  FROM events
  WHERE id = $event_id;
`;

export const selectNextEventQuery = `
  SELECT id, resolves_at AS resolvesAt
  FROM
    events
  WHERE
    resolves_at > $now
  ORDER BY
    resolves_at
  LIMIT 1;
`;

export const selectAllVillageEventsQuery = `
  SELECT id, type, starts_at, duration, resolves_at, meta, village_id
  FROM
    events
  WHERE
    village_id = $village_id
  ORDER BY
    resolves_at;
`;

export const selectAllVillageEventsByTypeQuery = `
  SELECT id, type, starts_at, duration, resolves_at, meta, village_id
  FROM events
  WHERE type = $type
    AND (
    village_id = $village_id
      OR village_id IS NULL
    )
  ORDER BY resolves_at;
`;

export const selectAllVillageResourceTransferEventsQuery = `
  SELECT id, type, starts_at, duration, resolves_at, meta, village_id
  FROM events
  WHERE type = 'resourceTransfer'
    AND (
      village_id = $village_id
      OR JSON_EXTRACT(meta, '$.targetVillageId') = $village_id
    )
  ORDER BY resolves_at;
`;

export const selectEventsByTypeQuery = `
  SELECT id, type, starts_at, duration, resolves_at, meta, village_id
  FROM
    events
  WHERE
    type = $type
  ORDER BY
    resolves_at;
`;

export const selectVillageEventExistsByTypeQuery = `
  SELECT
    EXISTS
    (
      SELECT 1
      FROM
        events
      WHERE
        type = $type
        AND village_id = $village_id
    ) AS event_exists;
`;

export const selectRelevantActiveBuildingConstructionExistsQuery = `
  SELECT EXISTS (
    SELECT 1
    FROM events e
    JOIN villages v ON v.id = e.village_id
    JOIN players p ON p.id = v.player_id
    JOIN tribe_ids ti ON ti.id = p.tribe_id
    WHERE e.village_id = $village_id
      AND (
        e.type = 'buildingConstruction'
        OR (
          e.type = 'buildingLevelChange'
          AND CAST(JSON_EXTRACT(e.meta, '$.level') AS INTEGER) >
              CAST(JSON_EXTRACT(e.meta, '$.previousLevel') AS INTEGER)
        )
      )
      AND (
        ti.tribe <> 'romans'
        OR (
          CAST(JSON_EXTRACT(e.meta, '$.buildingFieldId') AS INTEGER) <= 18
          AND $building_field_id <= 18
        )
        OR (
          CAST(JSON_EXTRACT(e.meta, '$.buildingFieldId') AS INTEGER) > 18
          AND $building_field_id > 18
        )
      )
  );
`;

export const selectTroopMovementEventsQuery = `
  SELECT id, type, starts_at, duration, resolves_at, meta, village_id
  FROM
    events
  WHERE
    (
      village_id = $village_id
      AND type IN (
        'troopMovementReinforcements',
        'troopMovementRelocation',
        'troopMovementReturn',
        'troopMovementFindNewVillage',
        'troopMovementAttack',
        'troopMovementRaid',
        'troopMovementOasisOccupation',
        'troopMovementAdventure'
      )
    )
    OR (
      type = 'troopMovementAdventure'
      AND village_id IN (
        SELECT id FROM villages
        WHERE player_id = (SELECT player_id FROM villages WHERE id = $village_id)
      )
    )
  ORDER BY
    resolves_at;
`;

export const selectTroopMovementsByTileIdQuery = `
  SELECT
    e.id,
    e.type,
    e.starts_at,
    e.duration,
    e.resolves_at,
    e.meta,
    v_origin.id AS originating_village_id,
    v_origin.name AS originating_village_name,
    t_orig.id AS originating_tile_id,
    p_orig.id AS player_id,
    p_orig.name AS player_name,
    ti_orig.tribe AS player_tribe,
    v_target.id AS target_village_id,
    v_target.name AS target_village_name,
    t_target.id AS target_tile_id
  FROM events e
  JOIN villages v_orig ON e.village_id = v_orig.id
  JOIN tiles t_orig ON JSON_EXTRACT(e.meta, '$.originTileId') = t_orig.id
  LEFT JOIN villages v_origin ON v_origin.tile_id = t_orig.id
  JOIN players p_orig ON v_orig.player_id = p_orig.id
  JOIN tribe_ids ti_orig ON p_orig.tribe_id = ti_orig.id
  JOIN tiles t_target ON JSON_EXTRACT(e.meta, '$.targetTileId') = t_target.id
  LEFT JOIN villages v_target ON t_target.id = v_target.tile_id
  WHERE
    e.type IN (
      'troopMovementReinforcements',
      'troopMovementRelocation',
      'troopMovementReturn',
      'troopMovementFindNewVillage',
      'troopMovementAttack',
      'troopMovementRaid',
      'troopMovementOasisOccupation',
      'troopMovementAdventure'
    )
    AND (
      v_orig.tile_id = $tile_id
      OR (
        JSON_EXTRACT(e.meta, '$.targetTileId') = $tile_id
      )
      OR (
        e.type = 'troopMovementAdventure'
        AND e.village_id IN (
          SELECT id FROM villages
          WHERE player_id = (SELECT player_id FROM villages WHERE tile_id = $tile_id)
        )
      )
    )
    AND (
      JSON_EXTRACT(e.meta, '$.scoutingTarget') IS NULL
      OR JSON_EXTRACT(e.meta, '$.targetTileId') <> $tile_id
    )
  ORDER BY e.resolves_at ASC;
`;

export const selectTileTroopMovementsQuery = `
  SELECT
    e.id, e.type, e.resolves_at AS resolvesAt,
    origin_v.name AS originName,
    JSON_OBJECT('x', origin.x, 'y', origin.y) AS originCoordinates,
    target.id AS targetTileId, target_v.name AS targetName,
    JSON_OBJECT('x', target.x, 'y', target.y) AS targetCoordinates
  FROM events e
  JOIN villages source_v ON source_v.id = e.village_id
  JOIN tiles origin ON origin.id = JSON_EXTRACT(e.meta, '$.originTileId')
  JOIN tiles target ON target.id = JSON_EXTRACT(e.meta, '$.targetTileId')
  LEFT JOIN villages origin_v ON origin_v.tile_id = origin.id
  LEFT JOIN villages target_v ON target_v.tile_id = target.id
  WHERE e.type IN (
    'troopMovementReinforcements', 'troopMovementRelocation',
    'troopMovementReturn', 'troopMovementFindNewVillage',
    'troopMovementAttack', 'troopMovementRaid', 'troopMovementOasisOccupation'
  )
    AND (origin.id = $tile_id OR target.id = $tile_id)
    AND e.starts_at <= $now AND e.resolves_at > $now
    AND (
      source_v.player_id = $player_id
      OR target_v.player_id = $player_id
      OR EXISTS (
        SELECT 1 FROM oasis o
        JOIN villages ov ON ov.id = o.village_id
        WHERE o.tile_id = target.id AND ov.player_id = $player_id
      )
    )
  ORDER BY e.resolves_at, e.id;
`;

export const selectTroopMovementStatsByTileIdQuery = `
  SELECT
    CASE
      WHEN e.type = 'troopMovementFindNewVillage' THEN 'findNewVillage'
      WHEN e.type = 'troopMovementAdventure' THEN 'adventure'
      WHEN e.type IN ('troopMovementReinforcements', 'troopMovementRelocation', 'troopMovementReturn') THEN
        CASE WHEN e.incoming THEN 'deploymentIncoming' ELSE 'deploymentOutgoing' END
      WHEN e.type IN ('troopMovementAttack', 'troopMovementRaid', 'troopMovementOasisOccupation') THEN
        CASE WHEN e.incoming THEN 'offensiveMovementIncoming' ELSE 'offensiveMovementOutgoing' END
    END AS movement_type,
    SUM(e.count) AS count,
    MIN(e.earliest_resolves_at) AS earliest_resolves_at
  FROM (
    -- Assign display categories to type/direction buckets, rather than every event.
    SELECT e.type,
      CASE WHEN e.type = 'troopMovementReturn'
        THEN JSON_EXTRACT(e.meta, '$.targetTileId') = $tile_id
        ELSE JSON_EXTRACT(e.meta, '$.originTileId') != $tile_id
      END AS incoming,
      COUNT(*) AS count,
      MIN(e.resolves_at) AS earliest_resolves_at
    FROM events e
    JOIN villages v_orig ON e.village_id = v_orig.id
    WHERE
      e.type IN (
        'troopMovementReinforcements',
        'troopMovementRelocation',
        'troopMovementReturn',
        'troopMovementFindNewVillage',
        'troopMovementAttack',
        'troopMovementRaid',
        'troopMovementOasisOccupation',
        'troopMovementAdventure'
      )
      AND (
        v_orig.tile_id = $tile_id
        OR (
          JSON_EXTRACT(e.meta, '$.targetTileId') = $tile_id
        )
        OR (
          e.type = 'troopMovementAdventure'
          AND e.village_id IN (
            SELECT id FROM villages
            WHERE player_id = (SELECT player_id FROM villages WHERE tile_id = $tile_id)
          )
        )
      )
      AND (
        JSON_EXTRACT(e.meta, '$.scoutingTarget') IS NULL
        OR JSON_EXTRACT(e.meta, '$.targetTileId') <> $tile_id
      )
    GROUP BY e.type, incoming
  ) e
  GROUP BY movement_type;
`;

export const deleteEventByIdQuery = `
  DELETE
  FROM
    events
  WHERE
    id = $event_id;
`;

export const deleteUnitImprovementEventsFromLevelQuery = `
  DELETE
  FROM
    events
  WHERE
    type = 'unitImprovement'
    AND JSON_EXTRACT(events.meta, '$.unitId') = $unit_id
    AND CAST(JSON_EXTRACT(events.meta, '$.level') AS INTEGER) >= $level
  RETURNING
    village_id AS villageId,
    JSON_EXTRACT(events.meta, '$.unitId') AS unitId,
    CAST(JSON_EXTRACT(events.meta, '$.level') AS INTEGER) AS level;
`;

export const deleteNextDemolitionEventQuery = `
  DELETE
  FROM
    events
  WHERE
    id = (
      SELECT id
      FROM
        events
      WHERE
        village_id = $village_id
        AND type IN ('buildingDestruction', 'buildingLevelChange')
        AND (
          type = 'buildingDestruction'
          OR (
            type = 'buildingLevelChange'
            AND CAST(JSON_EXTRACT(meta, '$.previousLevel') AS INTEGER) >
                CAST(JSON_EXTRACT(meta, '$.level') AS INTEGER)
          )
        )
      ORDER BY resolves_at, id
      LIMIT 1
    );
`;

export const selectCombatParticipantsQuery = `
  WITH participants(role, tile_id, unit_id, amount) AS (
    SELECT 'attacker', $origin_tile_id, u.id, a.value
    FROM jsonb_each($attackers) a
    JOIN unit_ids u ON u.unit = a.key
    UNION ALL
    SELECT 'defender', $target_tile_id, NULL, NULL
    UNION ALL
    SELECT
      CASE WHEN source_tile_id = $target_tile_id THEN 'defender' ELSE 'reinforcement' END,
      source_tile_id, unit_id, amount
    FROM troops
    WHERE tile_id = $target_tile_id
  )
  SELECT
    c.role, c.tile_id, c.amount, u.unit AS unit_id,
    p.id AS player_id, COALESCE(t.tribe, 'nature') AS tribe,
    COALESCE(i.level, 0) AS improvement
  FROM participants c
  LEFT JOIN villages v ON v.tile_id = c.tile_id
  LEFT JOIN players p ON p.id = COALESCE(
    v.player_id,
    (
      SELECT player_id
      FROM villages
      WHERE c.role = 'defender'
        AND id = (SELECT MAX(village_id) FROM oasis WHERE tile_id = $target_tile_id)
    )
  )
  LEFT JOIN tribe_ids t ON t.id = p.tribe_id
  LEFT JOIN unit_ids u ON u.id = c.unit_id
  LEFT JOIN unit_improvements i ON i.player_id = p.id AND i.unit_id = c.unit_id;
`;

// Drive the lookup from the casualties so SQLite seeks the unique troop index once per stack.
const defenderCasualtyLookup = `
  FROM jsonb_each($troops) c
  CROSS JOIN unit_ids u
  CROSS JOIN troops t
  WHERE u.unit = c.value ->> 'unitId'
    AND t.unit_id = u.id
    AND t.tile_id = $target
    AND t.source_tile_id = c.value ->> 'sourceTileId'
`;

export const deleteEliminatedDefendersQuery = `
  DELETE FROM troops
  WHERE id IN (SELECT t.id ${defenderCasualtyLookup})
`;

export const updateSurvivingDefendersQuery = `
  WITH losses AS MATERIALIZED (
    SELECT t.id, c.value ->> 'amount' AS remaining
    ${defenderCasualtyLookup}
  )
  UPDATE troops SET amount = losses.remaining
  FROM losses WHERE troops.id = losses.id
`;

export const selectCombatDefensesQuery = `
  SELECT
    (SELECT COUNT(*) FROM trapper_cages
     WHERE village_id = (SELECT id FROM villages WHERE tile_id = $tile_id)
       AND unit_id IS NULL) AS trapCount,
    COALESCE(MAX(bf.level) FILTER (WHERE bf.field_id = 40), 0) AS wallLevel,
    COALESCE(MAX(bf.level) FILTER (
      WHERE bi.building IN ('RESIDENCE', 'PALACE', 'COMMAND_CENTER')
    ), 0) AS residenceLevel,
    COALESCE(MAX(bf.level) FILTER (WHERE bi.building = 'STONEMASON'), 0) AS stonemasonLevel
  FROM villages v
  JOIN building_fields bf ON bf.village_id = v.id
  JOIN building_ids bi ON bi.id = bf.building_id
  WHERE v.tile_id = $tile_id AND bf.field_id >= 19 AND bf.level > 0
`;

export const selectRaidTargetQuery = `
  SELECT v.id AS villageId, 'village' AS kind, defenses.*
  FROM villages v CROSS JOIN (${selectCombatDefensesQuery}) defenses
  WHERE v.tile_id = $tile_id
  UNION ALL
  SELECT village_id, 'oasis', 0, 0, 0, 0 FROM oasis WHERE tile_id = $tile_id
  LIMIT 1;
`;

export const selectCombatHeroQuery = `
  SELECT
    heroes.id,
    health,
    next_health_regeneration_at AS nextHealthRegenerationAt,
    health_regeneration AS healthRegeneration,
    servers.speed,
    base_attack_power AS attackPower,
    damage_reduction AS damageReduction,
    experience_modifier AS experienceModifier,
    natarian_attack_bonus AS natarianAttackBonus,
    attack_bonus AS attackBonus,
    defence_bonus AS defenceBonus,
    EXISTS (
      SELECT 1 FROM hero_equipped_items
      WHERE hero_id = heroes.id AND slot = 'horse'
    ) AS mounted
  FROM heroes CROSS JOIN servers
  WHERE heroes.player_id = $player_id;
`;

export const selectHeroAdventureContextByVillageIdQuery = `
  SELECT
    h.id AS heroId,
    h.player_id AS playerId,
    h.damage_reduction AS damageReduction,
    ha.completed + 1 AS adventureId
  FROM
    heroes h
    JOIN hero_adventures ha ON h.id = ha.hero_id
  WHERE
    h.player_id = (
      SELECT player_id
      FROM villages
      WHERE id = $village_id
    );
`;

export const updateHeroAfterAdventureByHeroIdQuery = `
  UPDATE heroes
  SET
    health = $health,
    next_health_regeneration_at = $next_health_regeneration_at,
    experience =
      experience +
      CASE
        WHEN $health > 0
          THEN CAST(
            ROUND(
              (
                SELECT completed + 1
                FROM
                  hero_adventures
                WHERE
                  hero_id = heroes.id
              ) * 10 * (1 + experience_modifier / 100.0)
            ) AS INTEGER
          )
        ELSE 0
        END
  WHERE id = $hero_id
`;

export const updateCompletedHeroAdventuresByHeroIdQuery = `
  UPDATE hero_adventures
  SET completed = completed + 1
  WHERE hero_id = $hero_id;
`;

export const selectNewVillageFoundationTileByTileIdAndPlayerIdQuery = `
  SELECT
    rfc.resource_field_composition AS resourceFieldComposition,
    ti.tribe
  FROM
    tiles t
      JOIN resource_field_composition_ids rfc
           ON t.resource_field_composition_id = rfc.id
      CROSS JOIN players p
      JOIN tribe_ids ti
           ON p.tribe_id = ti.id
  WHERE
    t.id = $tile_id
    AND p.id = $player_id;
`;

export const insertVillageForPlayerQuery = `
  WITH
    next_slug AS (
      SELECT 'v-' || (COALESCE(MAX(CAST(substr(slug, 3) AS INTEGER)), 0) + 1) AS slug
      FROM
        villages
      WHERE
        player_id = $player_id
      )
  INSERT
  INTO
    villages (name, slug, tile_id, player_id)
  SELECT
    $name,
    (
      SELECT slug
      FROM
        next_slug
      ),
    $tile_id,
    $player_id
      RETURNING id;
`;

export const insertGatherersHutExpeditionByVillageIdQuery = `
  INSERT INTO gatherers_hut_expeditions (village_id, completed)
  VALUES ($village_id, 0)
  ON CONFLICT(village_id) DO NOTHING;
`;

export const selectBuildingIdsQuery = `
  SELECT id, building
  FROM building_ids
`;

export const insertBuildingFieldsQuery = `
  INSERT INTO building_fields (village_id, field_id, building_id, level)
  SELECT
    $village_id,
    json_extract(field.value, '$.fieldId'),
    json_extract(field.value, '$.buildingId'),
    json_extract(field.value, '$.level')
  FROM json_each($fields) AS field;
`;

export const insertBuildingEffectsQuery = `
  INSERT INTO effects (
    effect_id,
    value,
    type_id,
    scope_id,
    source_id,
    tile_id,
    source_specifier
  )
  SELECT
    effect_ids.id,
    json_extract(effect.value, '$.value'),
    effect_type_ids.id,
    effect_scope_ids.id,
    effect_source_ids.id,
    (SELECT tile_id FROM villages WHERE id = $village_id),
    json_extract(effect.value, '$.sourceSpecifier')
  FROM
    json_each($effects) AS effect
    JOIN effect_ids
      ON effect_ids.effect = json_extract(effect.value, '$.effectId')
    JOIN effect_type_ids
      ON effect_type_ids.type = json_extract(effect.value, '$.type')
    JOIN effect_scope_ids
      ON effect_scope_ids.scope = 'village'
    JOIN effect_source_ids
      ON effect_source_ids.source = 'building';
`;

export const insertResourceSiteByTileIdQuery = `
  INSERT INTO
    resource_sites (tile_id, wood, clay, iron, wheat, updated_at)
  VALUES
    ($tile_id, 750, 750, 750, 750, $updatedAt)
  ON CONFLICT(tile_id) DO NOTHING;
`;

export const insertNewVillageQuestsQuery = `
  INSERT INTO quests (quest_id, completed_at, collected_at, village_id, player_id)
  SELECT
    quest.value,
    CASE
      WHEN quest.value = 'oneOf-MAIN_BUILDING-1' THEN $resolves_at
      ELSE NULL
    END,
    NULL,
    $village_id,
    (SELECT player_id FROM villages WHERE id = $village_id)
  FROM json_each($quests) AS quest;
`;

export const selectMovementTargetVillageIdByTileIdQuery = `
  SELECT
    CASE
      WHEN t.type_id = 1 /* free */ THEN v.id
      WHEN t.type_id = 2 /* oasis */ THEN (
        SELECT MAX(o.village_id)
        FROM
          oasis o
        WHERE
          o.tile_id = t.id
      )
    END
  FROM
    tiles t
      LEFT JOIN villages v ON v.tile_id = t.id
  WHERE
    t.id = $tile_id;
`;

export const selectMovementTargetExistsQuery = `
  SELECT EXISTS (
    SELECT 1
    FROM
      tiles
    WHERE
      id = $target_tile_id
  ) AS tile_exists;
`;

export const selectMovementTargetIsVillageOrOasisQuery = `
  SELECT EXISTS (
    SELECT 1
    FROM
      tiles t
      LEFT JOIN villages v ON v.tile_id = t.id
      LEFT JOIN oasis o ON o.tile_id = t.id
    WHERE
      t.id = $target_tile_id
      AND (v.id IS NOT NULL OR o.id IS NOT NULL)
  ) AS is_village_or_oasis;
`;

export const selectFriendlyMovementTargetQuery = `
  SELECT
    tt.type AS tile_type,
    cv.tile_id AS current_village_tile_id,
    CASE
      WHEN tt.type = 'free' THEN v.id
      WHEN tt.type = 'oasis' THEN ov.id
    END AS owning_village_id,
    CASE
      WHEN tt.type = 'free' THEN v.player_id
      WHEN tt.type = 'oasis' THEN ov.player_id
    END = $player_id AS is_player_target
  FROM
    tiles t
    JOIN tile_type_ids tt ON tt.id = t.type_id
    JOIN villages cv ON cv.id = $village_id
    LEFT JOIN villages v ON v.tile_id = t.id
    LEFT JOIN villages ov ON ov.id = (
        SELECT MAX(o.village_id)
        FROM
          oasis o
        WHERE
          o.tile_id = t.id
    )
  WHERE
    t.id = $target_tile_id;
`;

export const selectFoundingTileIsUnoccupiedQuery = `
  SELECT EXISTS (
    SELECT 1
    FROM
      tiles t
      LEFT JOIN villages v ON v.tile_id = t.id
      LEFT JOIN oasis o ON o.tile_id = t.id
    WHERE
      t.id = $target_tile_id
      AND v.id IS NULL
      AND o.id IS NULL
  ) AS is_unoccupied;
`;

export const selectPendingFoundingMovementQuery = `
  SELECT EXISTS (
    SELECT 1
    FROM
      events
    WHERE
      type = 'troopMovementFindNewVillage'
      AND JSON_EXTRACT(meta, '$.targetTileId') = $target_tile_id
  ) AS is_already_on_the_way;
`;

export const selectOasisOccupationTargetQuery = `
  SELECT
    EXISTS (SELECT 1 FROM oasis WHERE tile_id = target.id) AS isOasis,
    owner.id AS ownerVillageId,
    owner.tile_id AS ownerTileId,
    origin.player_id AS playerId,
    owner.player_id IS origin.player_id AS isOwnOasis,
    origin.tile_id AS originTileId,
    ABS(target.x - home.x) <= 3 AND ABS(target.y - home.y) <= 3 AS inRange
  FROM tiles target
  JOIN villages origin ON origin.id = $village_id
  JOIN tiles home ON home.id = origin.tile_id
  LEFT JOIN villages owner ON owner.id = (
    SELECT MAX(village_id) FROM oasis WHERE tile_id = target.id
  )
  WHERE target.id = $target_tile_id;
`;

export const selectOasisOccupationSlotsQuery = `
  SELECT
    (SELECT COUNT(DISTINCT tile_id) FROM oasis WHERE village_id = $owner_id) AS ownerHoldings,
    (SELECT COUNT(DISTINCT tile_id) FROM oasis WHERE village_id = $village_id) AS occupiedOases,
    (
      SELECT
        CASE
          WHEN bf.level >= 20 THEN 3
          WHEN bf.level >= 15 THEN 2
          WHEN bf.level >= 10 THEN 1
          ELSE 0
        END
      FROM
        building_fields bf
        JOIN building_ids bi ON bi.id = bf.building_id
      WHERE
        bf.village_id = $village_id
        AND bi.building = 'HEROS_MANSION'
      LIMIT 1
    ) AS occupiedOasisSlots;
`;

export const selectAdventureHeroIsHomeQuery = `
  SELECT EXISTS (
    SELECT 1
    FROM
      heroes h
      JOIN villages v ON v.id = h.village_id
      JOIN troops t
        ON t.tile_id = v.tile_id
        AND t.source_tile_id = v.tile_id
      JOIN unit_ids ui ON ui.id = t.unit_id
    WHERE
      h.player_id = $player_id
      AND ui.unit = 'HERO'
      AND t.amount > 0
  ) AS is_hero_home;
`;

export const decrementHeroAdventurePointsQuery = `
  UPDATE hero_adventures
  SET
    available = available - 1,
    last_updated_at = $now
  WHERE
    hero_id = $hero_id;
`;

export const selectEquippedAnimalCagesQuery = `
  SELECT h.id, h.player_id AS playerId, e.amount
  FROM heroes h
  JOIN villages v ON v.player_id = h.player_id
  JOIN hero_equipped_items e ON e.hero_id = h.id
  WHERE v.id = $village
    AND e.slot = 'consumable'
    AND e.item_id = $item
`;

export const selectCapturableOasisAnimalsQuery = `
  SELECT u.unit, t.amount
  FROM troops t
  JOIN unit_ids u ON u.id = t.unit_id
  WHERE t.tile_id = $tile
    AND t.source_tile_id = $tile
    AND t.amount > 0
    AND EXISTS (
      SELECT 1 FROM oasis
      WHERE tile_id = $tile AND village_id IS NULL
    )
  ORDER BY u.id
`;

// An oasis may have multiple bonus rows. Its owner's buildings do not defend it.
const scoutedOasis = `
  SELECT MAX(village_id) AS villageId, 0 AS wallLevel, '[]' AS defensiveStructures
  FROM oasis
  WHERE tile_id = $tile_id
  GROUP BY tile_id
`;

export const selectResourceScoutingTargetQuery = `
  SELECT v.id AS villageId, COALESCE(w.level, 0) AS wallLevel, '[]' AS defensiveStructures
  FROM villages v
  LEFT JOIN building_fields w ON w.village_id = v.id AND w.field_id = 40
  WHERE v.tile_id = $tile_id
  UNION ALL
  ${scoutedOasis};
`;

export const selectDefenseScoutingTargetQuery = `
  SELECT
    v.id AS villageId,
    COALESCE(MAX(bf.level) FILTER (WHERE bf.field_id = 40), 0) AS wallLevel,
    json_group_array(
      json_object('buildingId', bi.building, 'level', bf.level) ORDER BY bf.field_id
    ) FILTER (
      WHERE bf.field_id = 40 OR bi.building IN ('RESIDENCE', 'PALACE', 'COMMAND_CENTER', 'STONEMASON')
    ) AS defensiveStructures
  FROM villages v
  LEFT JOIN building_fields bf ON bf.village_id = v.id AND bf.field_id >= 19 AND bf.level > 0
  LEFT JOIN building_ids bi ON bi.id = bf.building_id
  WHERE v.tile_id = $tile_id
  GROUP BY v.id
  UNION ALL
  ${scoutedOasis};
`;

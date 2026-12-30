const createInsertReportQuery = (
  additionalFilter = '',
  recipients = 'VALUES ($village_id, $outcome)',
) => `
  WITH recipients(village_id, outcome) AS (${recipients})
  INSERT INTO
    reports (village_id, timestamp, type_id, report_outcome_id)
  SELECT
    recipients.village_id,
    $timestamp,
    (
      SELECT
        id
      FROM
        report_type_ids
      WHERE
        report_type = $type
    ),
    (
      SELECT
        id
      FROM
        report_outcome_ids
      WHERE
        report_outcome = recipients.outcome
    )
  FROM recipients
  JOIN villages v ON v.id = recipients.village_id
  JOIN players p ON p.id = v.player_id
  JOIN faction_ids f ON f.id = p.faction_id AND f.faction = 'player'
  WHERE NOT EXISTS (
    SELECT 1 FROM report_generation_settings s
    WHERE s.player_id = v.player_id
      AND (
        s.filter = $type
        OR (
          s.filter = 'noLoss'
          AND recipients.outcome IN (
            'attackerNoLoss',
            'defenderNoLoss',
            'scoutAttackerNoLoss',
            'scoutDefenderNoLoss'
          )
        )
${additionalFilter}
      )
  )
  RETURNING id;
`;

export const insertReportQuery = createInsertReportQuery();

export const insertBattleReportRecipientsQuery = createInsertReportQuery(
  '',
  'VALUES ($village_id, $outcome), ($defender_village_id, $defender_outcome)',
);

export const insertTradeReportQuery = createInsertReportQuery(`
        OR (
          s.filter = 'ownTrades'
          AND $type = 'trade'
          AND EXISTS (
            SELECT 1 FROM villages origin
            JOIN villages target ON target.player_id = origin.player_id
            WHERE origin.tile_id = $origin_tile_id
              AND target.tile_id = $target_tile_id
          )
        )
`);

const reportFilterSource = `
  FROM reports r
  JOIN report_type_ids rty ON rty.id = r.type_id
  JOIN report_outcome_ids roi ON roi.id = r.report_outcome_id
  LEFT JOIN trade_reports tr ON tr.report_id = r.id
  LEFT JOIN tiles trade_origin_t ON trade_origin_t.id = tr.origin_tile_id
  LEFT JOIN villages trade_origin_v ON trade_origin_v.tile_id = trade_origin_t.id
  LEFT JOIN tiles trade_target_t ON trade_target_t.id = tr.target_tile_id
  LEFT JOIN villages trade_target_v ON trade_target_v.tile_id = trade_target_t.id
`;

const selectReportListingsBaseQuery = `
  SELECT
    r.id,
    r.village_id,
    r.timestamp,
    rty.report_type AS type,
    roi.report_outcome AS outcome,
    CASE rty.report_type
      WHEN 'battle' THEN json_object(
        'originName', origin_v.name,
        'originCoordinates', json_object('x', origin_t.x, 'y', origin_t.y),
        'targetName', CASE
          WHEN target_v.id IS NOT NULL THEN target_v.name
          WHEN target_o.tile_id IS NOT NULL AND target_o.village_id IS NOT NULL THEN 'Occupied oasis'
          WHEN target_o.tile_id IS NOT NULL THEN 'Unoccupied oasis'
          ELSE ''
        END,
        'targetCoordinates', json_object('x', target_t.x, 'y', target_t.y),
        'movementType', CASE WHEN b.is_raid = 1 THEN 'raid' ELSE 'attack' END
      )
      WHEN 'adventure' THEN json_object(
        'originPlayerName', adventure_p.name,
        'originPlayerSlug', adventure_p.slug,
        'originVillageName', adventure_v.name,
        'originCoordinates', json_object('x', adventure_t.x, 'y', adventure_t.y),
        'tribe', adventure_tribe.tribe
      )
      WHEN 'movement' THEN json_object(
        'originPlayerName', COALESCE(movement_origin_p.name, 'Nature'),
        'originPlayerSlug', movement_origin_p.slug,
        'originName', COALESCE(movement_origin_v.name, 'Oasis'),
        'originCoordinates', json_object('x', movement_origin_t.x, 'y', movement_origin_t.y),
        'targetPlayerName', movement_target_p.name,
        'targetPlayerSlug', movement_target_p.slug,
        'targetName', CASE
          WHEN movement_target_v.id IS NOT NULL THEN movement_target_v.name
          WHEN EXISTS (SELECT 1 FROM oasis WHERE tile_id = movement_target_t.id) THEN 'Oasis'
          ELSE NULL
        END,
        'targetCoordinates', json_object('x', movement_target_t.x, 'y', movement_target_t.y),
        'movementType', mr.movement_type
      )
      WHEN 'trade' THEN json_object(
        'originPlayerName', trade_origin_p.name,
        'originPlayerSlug', trade_origin_p.slug,
        'originName', trade_origin_v.name,
        'originCoordinates', json_object('x', trade_origin_t.x, 'y', trade_origin_t.y),
        'targetPlayerName', trade_target_p.name,
        'targetPlayerSlug', trade_target_p.slug,
        'targetName', trade_target_v.name,
        'targetCoordinates', json_object('x', trade_target_t.x, 'y', trade_target_t.y)
      )
      WHEN 'huntingParty' THEN json_object(
        'villageName', hunting_v.name,
        'villageCoordinates', json_object('x', hunting_t.x, 'y', hunting_t.y)
      )
      WHEN 'gatheringExpedition' THEN json_object(
        'villageName', gathering_v.name,
        'villageCoordinates', json_object('x', gathering_t.x, 'y', gathering_t.y)
      )
      WHEN 'scouting' THEN json_object(
        'originPlayerName', scouting_origin_p.name,
        'originPlayerSlug', scouting_origin_p.slug,
        'originName', scouting_origin_v.name,
        'originCoordinates', json_object('x', scouting_origin_t.x, 'y', scouting_origin_t.y),
        'targetPlayerName', COALESCE(scouting_target_p.name, 'Nature'),
        'targetPlayerSlug', COALESCE(scouting_target_p.slug, ''),
        'targetName', COALESCE(scouting_target_v.name, 'Oasis'),
        'targetCoordinates', json_object('x', scouting_target_t.x, 'y', scouting_target_t.y)
      )
      WHEN 'unitResearch' THEN json_object(
        'villageId', unit_research_v.id,
        'villageName', unit_research_v.name,
        'villageCoordinates', json_object('x', unit_research_t.x, 'y', unit_research_t.y),
        'unitId', unit_research_ui.unit
      )
      WHEN 'unitImprovement' THEN json_object(
        'villageId', unit_improvement_v.id,
        'villageName', unit_improvement_v.name,
        'villageCoordinates', json_object('x', unit_improvement_t.x, 'y', unit_improvement_t.y),
        'unitId', unit_improvement_ui.unit,
        'level', uir.level
      )
      WHEN 'villageFounded' THEN json_object(
        'originName', founding_origin_v.name,
        'originCoordinates', json_object('x', founding_origin_t.x, 'y', founding_origin_t.y),
        'targetName', founding_target_v.name,
        'targetCoordinates', json_object('x', founding_target_t.x, 'y', founding_target_t.y)
      )
      WHEN 'scheduledConstructionCancellation' THEN json_object(
        'villageId', scheduled_construction_v.id,
        'villageName', scheduled_construction_v.name,
        'villageCoordinates', json_object('x', scheduled_construction_t.x, 'y', scheduled_construction_t.y),
        'buildingId', scheduled_construction_bi.building,
        'buildingFieldId', sccr.field_id,
        'level', sccr.level,
        'reason', sccr.reason,
        'reasonDetail', json(sccr.reason_detail_json)
      )
    END AS summary_json,
    COALESCE((
      SELECT json_group_array(rti.tag)
      FROM report_tags rt
      JOIN report_tag_ids rti ON rti.id = rt.report_tag_id
      WHERE rt.report_id = r.id
    ), '[]') AS tags_json
  ${reportFilterSource}
  LEFT JOIN battle_reports b ON b.report_id = r.id
  LEFT JOIN tiles origin_t ON origin_t.id = b.origin_tile_id
  LEFT JOIN villages origin_v ON origin_v.tile_id = origin_t.id
  LEFT JOIN tiles target_t ON target_t.id = b.target_tile_id
  LEFT JOIN villages target_v ON target_v.tile_id = target_t.id
  LEFT JOIN oasis target_o ON target_o.id = (
    SELECT MIN(id) FROM oasis WHERE tile_id = target_t.id
  )
  LEFT JOIN villages adventure_v ON adventure_v.id = r.village_id
  LEFT JOIN players adventure_p ON adventure_p.id = adventure_v.player_id
  LEFT JOIN tiles adventure_t ON adventure_t.id = adventure_v.tile_id
  LEFT JOIN tribe_ids adventure_tribe ON adventure_tribe.id = adventure_p.tribe_id
  LEFT JOIN movement_reports mr ON mr.report_id = r.id
  LEFT JOIN tiles movement_origin_t ON movement_origin_t.id = mr.origin_tile_id
  LEFT JOIN villages movement_origin_v ON movement_origin_v.tile_id = movement_origin_t.id
  LEFT JOIN players movement_origin_p ON movement_origin_p.id = movement_origin_v.player_id
  LEFT JOIN tiles movement_target_t ON movement_target_t.id = mr.target_tile_id
  LEFT JOIN villages movement_target_v ON movement_target_v.tile_id = movement_target_t.id
  LEFT JOIN players movement_target_p ON movement_target_p.id = movement_target_v.player_id
  LEFT JOIN players trade_origin_p ON trade_origin_p.id = trade_origin_v.player_id
  LEFT JOIN players trade_target_p ON trade_target_p.id = trade_target_v.player_id
  LEFT JOIN hunting_party_reports hpr ON hpr.report_id = r.id
  LEFT JOIN tiles hunting_t ON hunting_t.id = hpr.village_tile_id
  LEFT JOIN villages hunting_v ON hunting_v.tile_id = hunting_t.id
  LEFT JOIN gathering_expedition_reports ger ON ger.report_id = r.id
  LEFT JOIN tiles gathering_t ON gathering_t.id = ger.village_tile_id
  LEFT JOIN villages gathering_v ON gathering_v.tile_id = gathering_t.id
  LEFT JOIN scouting_reports sr ON sr.report_id = r.id
  LEFT JOIN tiles scouting_origin_t ON scouting_origin_t.id = sr.origin_tile_id
  LEFT JOIN villages scouting_origin_v ON scouting_origin_v.tile_id = scouting_origin_t.id
  LEFT JOIN players scouting_origin_p ON scouting_origin_p.id = scouting_origin_v.player_id
  LEFT JOIN tiles scouting_target_t ON scouting_target_t.id = sr.target_tile_id
  LEFT JOIN villages scouting_target_v ON scouting_target_v.tile_id = scouting_target_t.id
  LEFT JOIN villages scouting_owner ON scouting_owner.id = (SELECT MAX(village_id) FROM oasis WHERE tile_id = sr.target_tile_id)
  LEFT JOIN players scouting_target_p ON scouting_target_p.id = COALESCE(scouting_target_v.player_id, scouting_owner.player_id)
  LEFT JOIN unit_research_reports urr ON urr.report_id = r.id
  LEFT JOIN unit_ids unit_research_ui ON unit_research_ui.id = urr.unit_id
  LEFT JOIN villages unit_research_v ON unit_research_v.id = r.village_id
  LEFT JOIN tiles unit_research_t ON unit_research_t.id = unit_research_v.tile_id
  LEFT JOIN unit_improvement_reports uir ON uir.report_id = r.id
  LEFT JOIN unit_ids unit_improvement_ui ON unit_improvement_ui.id = uir.unit_id
  LEFT JOIN villages unit_improvement_v ON unit_improvement_v.id = r.village_id
  LEFT JOIN tiles unit_improvement_t ON unit_improvement_t.id = unit_improvement_v.tile_id
  LEFT JOIN village_founding_reports vfr ON vfr.report_id = r.id
  LEFT JOIN tiles founding_origin_t ON founding_origin_t.id = vfr.origin_tile_id
  LEFT JOIN villages founding_origin_v ON founding_origin_v.tile_id = founding_origin_t.id
  LEFT JOIN tiles founding_target_t ON founding_target_t.id = vfr.target_tile_id
  LEFT JOIN villages founding_target_v ON founding_target_v.tile_id = founding_target_t.id
  LEFT JOIN scheduled_construction_cancellation_reports sccr ON sccr.report_id = r.id
  LEFT JOIN building_ids scheduled_construction_bi ON scheduled_construction_bi.id = sccr.building_id
  LEFT JOIN villages scheduled_construction_v ON scheduled_construction_v.id = sccr.village_id
  LEFT JOIN tiles scheduled_construction_t ON scheduled_construction_t.id = scheduled_construction_v.tile_id
`;

export const selectTileReportListingsQuery = `
  WITH tile_reports AS (
    SELECT r.id AS id, r.timestamp AS timestamp
    FROM battle_reports b
    JOIN reports r ON r.id = b.report_id
    JOIN villages v ON v.id = r.village_id
    WHERE b.target_tile_id = $tile_id AND v.player_id = $player_id
    UNION ALL
    SELECT r.id AS id, r.timestamp AS timestamp
    FROM scouting_reports sr
    JOIN reports r ON r.id = sr.report_id
    JOIN villages v ON v.id = r.village_id
    WHERE sr.target_tile_id = $tile_id AND v.player_id = $player_id
    ORDER BY timestamp DESC, id DESC
    LIMIT 10
  )
  ${selectReportListingsBaseQuery}
  JOIN tile_reports ON tile_reports.id = r.id
  ORDER BY r.timestamp DESC, r.id DESC;
`;

const reportListingFilters = `
  WHERE
    ($scope != 'village' OR r.village_id = $village_id)
    AND (
      $scope != 'unread'
      OR r.id NOT IN (
        SELECT report_id FROM report_tags
        WHERE report_tag_id = (SELECT id FROM report_tag_ids WHERE tag = 'read')
      )
    )
    AND (
      $scope != 'archived'
      OR r.id IN (
        SELECT report_id FROM report_tags
        WHERE report_tag_id = (SELECT id FROM report_tag_ids WHERE tag = 'archived')
      )
    )
    AND (
      r.type_id IN (
        SELECT rti.id FROM filters rf
        JOIN report_type_ids rti ON rti.report_type = rf.filter
        WHERE rf.player_id = $player_id AND rf.name = $filter_name
      )
    )
    AND (
      EXISTS (
        SELECT 1
        FROM filters rf
        WHERE rf.player_id = $player_id
          AND rf.name = $filter_name
          AND rf.filter = 'noLoss'
      )
      OR roi.report_outcome NOT IN (
        'attackerNoLoss',
        'defenderNoLoss',
        'scoutAttackerNoLoss',
        'scoutDefenderNoLoss'
      )
    )
    AND (
      EXISTS (
        SELECT 1
        FROM filters rf
        WHERE rf.player_id = $player_id
          AND rf.name = $filter_name
          AND rf.filter = 'ownTrades'
      )
      OR rty.report_type != 'trade'
      OR trade_origin_v.player_id != trade_target_v.player_id
    )
`;

export const selectReportListingsQuery = `
  ${selectReportListingsBaseQuery}
  ${reportListingFilters}
  ORDER BY r.timestamp DESC;
`;

export const selectUnreadReportCountQuery = `
  SELECT COUNT(*)
  ${reportFilterSource}
  ${reportListingFilters};
`;

export const selectReportTypeQuery = `
  SELECT
    rty.report_type AS type
  FROM reports r
  JOIN report_type_ids rty ON rty.id = r.type_id
  WHERE r.id = $report_id;
`;

const reportBody = `
  (
    SELECT
      r.id, r.village_id, r.timestamp,
      rty.report_type AS type,
      roi.report_outcome AS outcome,
      COALESCE((
        SELECT json_group_array(rti.tag)
        FROM report_tags rt
        JOIN report_tag_ids rti ON rti.id = rt.report_tag_id
        WHERE rt.report_id = r.id
      ), '[]') AS tags_json
    FROM reports r
    JOIN report_type_ids rty ON rty.id = r.type_id
    JOIN report_outcome_ids roi ON roi.id = r.report_outcome_id
    WHERE r.id = $report_id
  )
`;

const reportCte = `WITH report AS ${reportBody}`;

const reportColumns = `
  r.id, r.village_id, r.timestamp,
  r.type, r.outcome, r.tags_json
`;

// Materialize once for the many participant and unit rows in a battle.
export const selectBattleReportQuery = `
  WITH report AS MATERIALIZED ${reportBody}
  SELECT
    ${reportColumns},
    b.is_raid AS battle_is_raid,
    origin_v.name AS battle_origin_name,
    origin_t.x AS battle_origin_x,
    origin_t.y AS battle_origin_y,
    CASE
      WHEN target_v.id IS NOT NULL THEN target_v.name
      WHEN target_o.id IS NOT NULL AND target_o.village_id IS NOT NULL THEN 'Occupied oasis'
      WHEN target_o.id IS NOT NULL THEN 'Unoccupied oasis'
      ELSE ''
    END AS battle_target_name,
    target_t.x AS battle_target_x,
    target_t.y AS battle_target_y,
    b.id AS battle_id,
    b.origin_tile_id, b.target_tile_id,
    b.loot_wood, b.loot_clay, b.loot_iron, b.loot_wheat,
    b.attacker_points, b.defender_points,
    conquest.loyalty_before, conquest.loyalty_after, conquest.succeeded AS conquest_succeeded,
    conquest.target AS conquest_target,
    COALESCE(village_failure.reason, oasis_failure.reason) AS conquest_failure_reason,
    b.village_destroyed, COALESCE(rescue.traps_destroyed, 0) AS traps_destroyed,
    (SELECT json_group_array(json_object(
      'playerId', ru.player_id, 'homeTileId', ru.home_tile_id, 'unitId', ui.unit,
      'amountFreed', ru.amount_freed, 'amountDied', ru.amount_died
    )) FROM battle_report_rescued_units ru JOIN unit_ids ui ON ui.id = ru.unit_id WHERE ru.battle_id = b.id) AS rescued_units_json,
    (SELECT json_group_array(json_object('unitId', ui.unit, 'amount', ca.amount))
      FROM battle_report_captured_animals ca JOIN unit_ids ui ON ui.id = ca.unit_id
      WHERE ca.battle_id = b.id) AS captured_animals_json,
    (SELECT json_group_array(json_object('itemId', ca.item_id, 'amount', ca.amount))
      FROM battle_report_stolen_items ca WHERE ca.battle_id = b.id) AS stolen_items_json,
    (SELECT json_object('heroId', h.hero_id, 'healthBefore', h.health_before, 'healthAfter', h.health_after,
      'experienceGained', h.experience_gained, 'consumables', json((SELECT json_group_array(json_object('itemId', c.item_id, 'amount', c.amount))
        FROM battle_report_consumables c WHERE c.battle_participant_id = h.battle_participant_id)))
      FROM battle_report_heroes h WHERE h.battle_participant_id = bp.id) AS hero_json,
    bp.id AS participant_id,
    bp.player_id AS participant_player_id,
    bp.tile_id AS participant_tile_id,
    CASE WHEN bp.tile_id = b.origin_tile_id THEN 'attacker' ELSE 'defender' END AS participant_role,
    COALESCE(participant_tribe.tribe, 'nature') AS participant_tribe,
    CASE WHEN bp.tile_id NOT IN (b.origin_tile_id, b.target_tile_id) THEN 1 ELSE 0 END AS participant_is_reinforcement,
    COALESCE(participant_p.name, oasis_p.name, 'Nature') AS participant_player_name,
    COALESCE(participant_p.slug, oasis_p.slug) AS participant_player_slug,
    participant_v.id AS participant_village_id,
    CASE
      WHEN participant_v.id IS NOT NULL THEN participant_v.name
      WHEN participant_o.village_id IS NOT NULL THEN 'Occupied oasis'
      ELSE 'Unoccupied oasis'
    END AS participant_location_name,
    participant_t.x AS participant_x,
    participant_t.y AS participant_y,
    participant_ui.unit AS participant_unit_id,
    bru.amount_before AS participant_amount_before,
    bru.amount_after AS participant_amount_after,
    bru.amount_hospitalized AS participant_amount_hospitalized,
    bru.amount_bandaged AS participant_amount_bandaged,
    bru.amount_consumed AS participant_amount_consumed,
    bru.amount_imprisoned AS participant_amount_imprisoned
  FROM report r
  JOIN battle_reports b ON b.report_id = r.id
  LEFT JOIN battle_report_conquests conquest ON conquest.battle_id = b.id
  LEFT JOIN battle_report_rescues rescue ON rescue.battle_id = b.id
  LEFT JOIN village_conquest_failure_reason_ids village_failure ON village_failure.id = conquest.village_conquest_failure_reason_id
  LEFT JOIN oasis_capture_failure_reason_ids oasis_failure ON oasis_failure.id = conquest.oasis_capture_failure_reason_id
  JOIN tiles origin_t ON origin_t.id = b.origin_tile_id
  LEFT JOIN villages origin_v ON origin_v.tile_id = origin_t.id
  JOIN tiles target_t ON target_t.id = b.target_tile_id
  LEFT JOIN villages target_v ON target_v.tile_id = target_t.id
  LEFT JOIN oasis target_o ON target_o.id = (
    SELECT MIN(id) FROM oasis WHERE tile_id = target_t.id
  )
  JOIN battle_report_participants bp ON bp.battle_id = b.id
  JOIN tiles participant_t ON participant_t.id = bp.tile_id
  LEFT JOIN villages participant_v ON participant_v.tile_id = participant_t.id
  LEFT JOIN players participant_p ON participant_p.id = participant_v.player_id
  LEFT JOIN tribe_ids participant_tribe ON participant_tribe.id = participant_p.tribe_id
  LEFT JOIN oasis participant_o ON participant_o.id = (
    SELECT MIN(id) FROM oasis WHERE tile_id = participant_t.id
  )
  LEFT JOIN villages oasis_v ON oasis_v.id = participant_o.village_id
  LEFT JOIN players oasis_p ON oasis_p.id = oasis_v.player_id
  LEFT JOIN battle_report_units bru ON bru.battle_participant_id = bp.id
  LEFT JOIN unit_ids participant_ui ON participant_ui.id = bru.unit_id
  ;
`;

export const selectBattleReportSiegeResultsQuery = `
  SELECT
    bi.building AS buildingId,
    brb.field_id AS fieldId,
    requested.building AS requestedBuildingId,
    brb.targeting,
    brb.outcome,
    brb.reason,
    brb.level_before AS levelBefore,
    brb.level_after AS levelAfter
  FROM battle_report_buildings brb
  JOIN battle_reports b ON b.id = brb.battle_id
  LEFT JOIN building_ids bi ON bi.id = brb.building_id
  LEFT JOIN building_ids requested ON requested.id = brb.requested_building_id
  WHERE b.report_id = $report_id
  ORDER BY brb.id;
`;

export const selectAdventureReportQuery = `
  ${reportCte}
  SELECT
    ${reportColumns},
    ar.adventure_id, ar.item_id, ar.item_amount, ar.health_before, ar.health_after,
    p.name AS adventure_origin_player_name,
    p.slug AS adventure_origin_player_slug,
    v.name AS adventure_origin_village_name,
    t.x AS adventure_origin_x,
    t.y AS adventure_origin_y,
    ti.tribe AS adventure_origin_tribe
  FROM report r
  JOIN hero_adventure_reports ar ON ar.report_id = r.id
  JOIN villages v ON v.id = r.village_id
  JOIN players p ON p.id = v.player_id
  JOIN tiles t ON t.id = v.tile_id
  JOIN tribe_ids ti ON ti.id = p.tribe_id
  ;
`;

export const selectMovementReportQuery = `
  ${reportCte}
  SELECT
    ${reportColumns},
    mr.id AS movement_id, mr.movement_type,
    COALESCE(origin_tribe.tribe, 'nature') AS movement_tribe,
    mr.origin_tile_id AS movement_origin_tile_id,
    mr.target_tile_id AS movement_target_tile_id,
    COALESCE(origin_p.name, 'Nature') AS movement_origin_player_name,
    origin_p.slug AS movement_origin_player_slug,
    COALESCE(origin_v.name, 'Oasis') AS movement_origin_name,
    origin_t.x AS movement_origin_x, origin_t.y AS movement_origin_y,
    target_p.name AS movement_target_player_name,
    target_p.slug AS movement_target_player_slug,
    COALESCE(target_v.name, CASE WHEN target_o.id IS NOT NULL THEN 'Oasis' END) AS movement_target_name,
    target_t.x AS movement_target_x, target_t.y AS movement_target_y
  FROM report r
  JOIN movement_reports mr ON mr.report_id = r.id
  JOIN tiles origin_t ON origin_t.id = mr.origin_tile_id
  LEFT JOIN villages origin_v ON origin_v.tile_id = origin_t.id
  LEFT JOIN players origin_p ON origin_p.id = origin_v.player_id
  LEFT JOIN tribe_ids origin_tribe ON origin_tribe.id = origin_p.tribe_id
  JOIN tiles target_t ON target_t.id = mr.target_tile_id
  LEFT JOIN villages target_v ON target_v.tile_id = target_t.id
  LEFT JOIN players target_p ON target_p.id = target_v.player_id
  LEFT JOIN oasis target_o ON target_o.id = (
    SELECT MIN(id) FROM oasis WHERE tile_id = target_t.id
  );
`;

export const selectTradeReportQuery = `
  ${reportCte}
  SELECT
    ${reportColumns},
    tr.id AS trade_id,
    tr.origin_tile_id AS trade_origin_tile_id,
    tr.target_tile_id AS trade_target_tile_id,
    origin_p.name AS trade_origin_player_name,
    origin_p.slug AS trade_origin_player_slug,
    origin_v.name AS trade_origin_name,
    origin_t.x AS trade_origin_x, origin_t.y AS trade_origin_y,
    target_p.name AS trade_target_player_name,
    target_p.slug AS trade_target_player_slug,
    target_v.name AS trade_target_name,
    target_t.x AS trade_target_x, target_t.y AS trade_target_y,
    tr.wood AS trade_wood, tr.clay AS trade_clay,
    tr.iron AS trade_iron, tr.wheat AS trade_wheat
  FROM report r
  JOIN trade_reports tr ON tr.report_id = r.id
  JOIN tiles origin_t ON origin_t.id = tr.origin_tile_id
  JOIN villages origin_v ON origin_v.tile_id = origin_t.id
  JOIN players origin_p ON origin_p.id = origin_v.player_id
  JOIN tiles target_t ON target_t.id = tr.target_tile_id
  JOIN villages target_v ON target_v.tile_id = target_t.id
  JOIN players target_p ON target_p.id = target_v.player_id
  ;
`;

export const selectHuntingPartyReportQuery = `
  ${reportCte}
  SELECT
    ${reportColumns},
    hpr.id AS expedition_id,
    'nature' AS expedition_tribe,
    v.name AS expedition_village_name,
    t.x AS expedition_village_x,
    t.y AS expedition_village_y,
    NULL AS loot_wood, NULL AS loot_clay, NULL AS loot_iron, NULL AS loot_wheat
  FROM report r
  JOIN hunting_party_reports hpr ON hpr.report_id = r.id
  JOIN tiles t ON t.id = hpr.village_tile_id
  JOIN villages v ON v.tile_id = t.id;
`;

export const selectGatheringExpeditionReportQuery = `
  ${reportCte}
  SELECT
    ${reportColumns},
    ger.id AS expedition_id,
    ti.tribe AS expedition_tribe,
    v.name AS expedition_village_name,
    t.x AS expedition_village_x,
    t.y AS expedition_village_y,
    ger.loot_wood, ger.loot_clay, ger.loot_iron, ger.loot_wheat
  FROM report r
  JOIN gathering_expedition_reports ger ON ger.report_id = r.id
  JOIN tribe_ids ti ON ti.id = ger.tribe_id
  JOIN tiles t ON t.id = ger.village_tile_id
  JOIN villages v ON v.tile_id = t.id;
`;

export const selectScoutingReportQuery = `
  ${reportCte}
  SELECT ${reportColumns}, sr.id AS scouting_id, sr.perspective,
    sr.successful, sr.scouting_target, sr.wood, sr.clay, sr.iron, sr.wheat,
    sr.item_id, sr.item_amount,
    origin_p.name AS origin_player_name, origin_p.slug AS origin_player_slug,
    origin_v.name AS origin_name, origin_t.x AS origin_x, origin_t.y AS origin_y,
    COALESCE(target_p.name, 'Nature') AS target_player_name, COALESCE(target_p.slug, '') AS target_player_slug,
    COALESCE(target_v.name, 'Oasis') AS target_name, target_t.x AS target_x, target_t.y AS target_y,
    origin_tribe.tribe AS attacker_tribe, COALESCE(target_tribe.tribe, 'nature') AS defender_tribe
  FROM report r JOIN scouting_reports sr ON sr.report_id = r.id
  JOIN tiles origin_t ON origin_t.id = sr.origin_tile_id
  JOIN villages origin_v ON origin_v.tile_id = origin_t.id
  JOIN players origin_p ON origin_p.id = origin_v.player_id
  JOIN tribe_ids origin_tribe ON origin_tribe.id = origin_p.tribe_id
  JOIN tiles target_t ON target_t.id = sr.target_tile_id
  LEFT JOIN villages target_v ON target_v.tile_id = target_t.id
  LEFT JOIN villages owner_v ON owner_v.id = (SELECT MAX(village_id) FROM oasis WHERE tile_id = sr.target_tile_id)
  LEFT JOIN players target_p ON target_p.id = COALESCE(target_v.player_id, owner_v.player_id)
  LEFT JOIN tribe_ids target_tribe ON target_tribe.id = target_p.tribe_id;
`;

export const selectUnitResearchReportQuery = `
  ${reportCte}
  SELECT
    ${reportColumns},
    ui.unit AS unit_id,
    v.name AS village_name,
    t.x AS village_x,
    t.y AS village_y
  FROM report r
  JOIN unit_research_reports urr ON urr.report_id = r.id
  JOIN unit_ids ui ON ui.id = urr.unit_id
  JOIN villages v ON v.id = r.village_id
  JOIN tiles t ON t.id = v.tile_id;
`;

export const selectUnitImprovementReportQuery = `
  ${reportCte}
  SELECT
    ${reportColumns},
    ui.unit AS unit_id,
    uir.level,
    v.name AS village_name,
    t.x AS village_x,
    t.y AS village_y
  FROM report r
  JOIN unit_improvement_reports uir ON uir.report_id = r.id
  JOIN unit_ids ui ON ui.id = uir.unit_id
  JOIN villages v ON v.id = r.village_id
  JOIN tiles t ON t.id = v.tile_id;
`;

export const selectVillageFoundedReportQuery = `
  ${reportCte}
  SELECT
    ${reportColumns},
    vfr.origin_tile_id,
    vfr.target_tile_id,
    origin_v.name AS origin_name,
    origin_t.x AS origin_x,
    origin_t.y AS origin_y,
    target_v.name AS target_name,
    target_t.x AS target_x,
    target_t.y AS target_y
  FROM report r
  JOIN village_founding_reports vfr ON vfr.report_id = r.id
  JOIN tiles origin_t ON origin_t.id = vfr.origin_tile_id
  JOIN villages origin_v ON origin_v.tile_id = origin_t.id
  JOIN tiles target_t ON target_t.id = vfr.target_tile_id
  JOIN villages target_v ON target_v.tile_id = target_t.id;
`;

export const selectScheduledConstructionCancellationReportQuery = `
  ${reportCte}
  SELECT
    ${reportColumns},
    bi.building AS building_id,
    sccr.field_id,
    sccr.level,
    sccr.reason,
    sccr.reason_detail_json,
    v.name AS village_name,
    t.x AS village_x,
    t.y AS village_y
  FROM report r
  JOIN scheduled_construction_cancellation_reports sccr ON sccr.report_id = r.id
  JOIN building_ids bi ON bi.id = sccr.building_id
  JOIN villages v ON v.id = sccr.village_id
  JOIN tiles t ON t.id = v.tile_id;
`;

export const deleteReportQuery = `
  DELETE FROM reports
  WHERE id IN (SELECT value FROM json_each($report_ids))
`;

export const insertReportTagsQuery = `
  INSERT OR IGNORE INTO report_tags (report_id, report_tag_id)
  SELECT r.id, rti.id
  FROM json_each($report_ids) report_ids
  JOIN reports r ON r.id = report_ids.value
  CROSS JOIN json_each($tags) tag_updates
  JOIN report_tag_ids rti ON rti.tag = tag_updates.key
  WHERE tag_updates.value = 1
`;

export const deleteReportTagsQuery = `
  DELETE FROM report_tags
  WHERE (report_id, report_tag_id) IN (
    SELECT r.id, rti.id
    FROM json_each($report_ids) report_ids
    JOIN reports r ON r.id = report_ids.value
    CROSS JOIN json_each($tags) tag_updates
    JOIN report_tag_ids rti ON rti.tag = tag_updates.key
    WHERE tag_updates.value = 0
  )
`;

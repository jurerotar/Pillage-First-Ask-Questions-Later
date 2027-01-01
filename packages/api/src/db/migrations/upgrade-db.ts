import { z } from 'zod';
import { itemsMap } from '@pillage-first/game-assets/items';
import { PLAYER_ID } from '@pillage-first/game-assets/player';
import { calculateCulturePointsRequirementForVillageCount } from '@pillage-first/game-assets/utils/culture-points';
import { calculateHealthRegenerationInterval } from '@pillage-first/game-assets/utils/hero';
import { env } from '@pillage-first/utils/env';
import type { DbFacade } from '@pillage-first/utils/facades/database';
import { encodeAppVersionToDatabaseUserVersion } from '@pillage-first/utils/version';
import { insertNpcOasisProductionBonusesQuery } from '../../queries/oasis-queries';
import { completeGatheredResourceQuestsQuery } from '../../queries/quest-queries';
import { numberSchema } from '../../utils/zod/primitive-schemas';
import createEffectsIndexes from '../indexes/effects-indexes.sql?raw';
import createBattleReportBuildingsTable from '../schemas/battle-report-buildings-schema.sql?raw';
import createBattleReportCapturedAnimalsTable from '../schemas/battle-report-captured-animals-schema.sql?raw';
import createBattleReportConquestsTable from '../schemas/battle-report-conquests-schema.sql?raw';
import createBattleReportConsumablesTable from '../schemas/battle-report-consumables-schema.sql?raw';
import createBattleReportHeroesTable from '../schemas/battle-report-heroes-schema.sql?raw';
import createBattleReportRescuedUnitsTable from '../schemas/battle-report-rescued-units-schema.sql?raw';
import createBattleReportRescuesTable from '../schemas/battle-report-rescues-schema.sql?raw';
import createBattleReportStolenItemsTable from '../schemas/battle-report-stolen-items-schema.sql?raw';
import createBattleReportUnitsTable from '../schemas/battle-report-units-schema.sql?raw';
import createBattleReportsTable from '../schemas/battle-reports-schema.sql?raw';
import createBuildingFieldsTable from '../schemas/building-fields-schema.sql?raw';
import createCulturePointsTable from '../schemas/culture-points-schema.sql?raw';
import createEffectsTable from '../schemas/effects-schema.sql?raw';
import createEventsTable from '../schemas/events-schema.sql?raw';
import createFactionReputationTable from '../schemas/faction-reputation-schema.sql?raw';
import createFiltersTable from '../schemas/filters-schema.sql?raw';
import createHeroAuctionBuyListingsTable from '../schemas/hero-auction-buy-listings-schema.sql?raw';
import createHeroEquippedItemsTable from '../schemas/hero-equipped-items-schema.sql?raw';
import createEnemyCasualtyTotalsTable from '../schemas/history-tables/enemy-casualty-totals-schema.sql?raw';
import createGatheringResourceTotalsTable from '../schemas/history-tables/gathering-resource-totals-schema.sql?raw';
import createHuntingCaptureHistoryTable from '../schemas/history-tables/hunting-capture-history-schema.sql?raw';
import createBuildingIdsTable from '../schemas/lookup-tables/building-ids-schema.sql?raw';
import createEffectIdsTable from '../schemas/lookup-tables/effect-ids-schema.sql?raw';
import createEffectScopeIdsTable from '../schemas/lookup-tables/effect-scope-ids-schema.sql?raw';
import createEffectSourceIdsTable from '../schemas/lookup-tables/effect-source-ids-schema.sql?raw';
import createEffectTypeIdsTable from '../schemas/lookup-tables/effect-type-ids-schema.sql?raw';
import createOasisCaptureFailureReasonIdsTable from '../schemas/lookup-tables/oasis-capture-failure-reason-ids-schema.sql?raw';
import createVillageConquestFailureReasonIdsTable from '../schemas/lookup-tables/village-conquest-failure-reason-ids-schema.sql?raw';
import createMetaTable from '../schemas/meta-schema.sql?raw';
import createMovementReportUnitsTable from '../schemas/movement-report-units-schema.sql?raw';
import createNotificationPreferencesTable from '../schemas/notification-preferences-schema.sql?raw';
import createOasisClearCountsTable from '../schemas/oasis-clear-counts-schema.sql?raw';
import createQuestsTable from '../schemas/quests-schema.sql?raw';
import createReportGenerationSettingsTable from '../schemas/report-generation-settings-schema.sql?raw';
import createReportTagsTable from '../schemas/report-tags-schema.sql?raw';
import createScheduledBuildingUpgradesTable from '../schemas/scheduled-building-upgrades-schema.sql?raw';
import createScoutingReportAttackerUnitsTable from '../schemas/scouting-report-attacker-units-schema.sql?raw';
import createScoutingReportStructuresTable from '../schemas/scouting-report-structures-schema.sql?raw';
import createScoutingReportUnitsTable from '../schemas/scouting-report-units-schema.sql?raw';
import createTradeRoutesTable from '../schemas/trade-routes-schema.sql?raw';
import createWoundedTroopsTable from '../schemas/wounded-troops-schema.sql?raw';
import { oasisCaptureFailureReasonIdsSeeder } from '../seeders/oasis-capture-failure-reason-ids-seeder';
import { oasisTroopSeeder } from '../seeders/troop-seeder';
import { villageConquestFailureReasonIdsSeeder } from '../seeders/village-conquest-failure-reason-ids-seeder';
import { setupGlobalWriteTriggers } from '../triggers/global-write-triggers';
import { setupHistoryTriggers } from '../triggers/history-triggers';
import createReportRetentionTriggers from '../triggers/report-retention-triggers.sql?raw';
import { migrateTo } from './migrate-db';

// This function should only contain db upgrades between app's minor version bumps. At that point, these DB changes
// should already be part of the new schema, so contents of this function should be deleted
export const upgradeDb = (
  database: DbFacade,
  currentDatabaseVersion: number,
): void => {
  const targetDatabaseVersion = encodeAppVersionToDatabaseUserVersion(
    env.VERSION,
  );

  if (currentDatabaseVersion === targetDatabaseVersion) {
    return;
  }

  let databaseVersion = currentDatabaseVersion;

  const migrate = (
    targetVersion: string,
    onMigrate: (db: DbFacade) => void,
  ): void => {
    databaseVersion = migrateTo(
      targetVersion,
      database,
      onMigrate,
      databaseVersion,
    );
  };

  migrate('0.4.74', (db) => {
    db.transaction((tx) => {
      tx.execMulti({
        sql: `
          DROP INDEX IF EXISTS idx_villages_player_id;
          DROP INDEX IF EXISTS idx_villages_slug;
          DROP INDEX IF EXISTS idx_bookmarks_building_id;
          DROP INDEX IF EXISTS idx_bookmarks_village_id;
          DROP INDEX IF EXISTS idx_building_ids_building;
          DROP INDEX IF EXISTS idx_building_level_change_history_building_id;
          DROP INDEX IF EXISTS idx_effect_ids_effect;
          DROP INDEX IF EXISTS idx_effects_effect_id;
          DROP INDEX IF EXISTS idx_faction_ids_faction;
          DROP INDEX IF EXISTS idx_faction_reputation_source_faction_id;
          DROP INDEX IF EXISTS idx_faction_reputation_target_faction_id;
          DROP INDEX IF EXISTS idx_farm_list_tiles_farm_list_id;
          DROP INDEX IF EXISTS idx_hero_adventures_hero_id;
          DROP INDEX IF EXISTS idx_hero_equipped_items_hero_id;
          DROP INDEX IF EXISTS idx_hero_inventory_hero_id;
          DROP INDEX IF EXISTS idx_hero_selectable_attributes_hero_id;
          DROP INDEX IF EXISTS idx_loyalties_tile_id;
          DROP INDEX IF EXISTS idx_map_filters_player_id;
          DROP INDEX IF EXISTS idx_preferences_player_id;
          DROP INDEX IF EXISTS idx_report_type_ids_report_type;
          DROP INDEX IF EXISTS idx_resource_ids_resource;
          DROP INDEX IF EXISTS idx_tile_type_ids_type;
          DROP INDEX IF EXISTS idx_tiles_rfc_id;
          DROP INDEX IF EXISTS idx_trapper_cages_village_id;
          DROP INDEX IF EXISTS idx_tribe_ids_tribe;
          DROP INDEX IF EXISTS idx_troops_tile_id;
          DROP INDEX IF EXISTS idx_troops_unit_id;
          DROP INDEX IF EXISTS idx_unit_improvements_unit_id;
          DROP INDEX IF EXISTS idx_unit_research_unit_id;
          DROP INDEX IF EXISTS idx_unit_training_history_building_id;
          DROP INDEX IF EXISTS idx_world_items_tile_id;
          DROP INDEX IF EXISTS idx_wounded_troops_unit_id;
          DROP INDEX IF EXISTS idx_wounded_troops_village_id;
          CREATE INDEX idx_villages_player_id ON villages (player_id);
          CREATE INDEX idx_villages_slug ON villages (slug) WHERE slug IS NOT NULL;
        `,
      });
    });
  });

  migrate('0.4.76', (db) => {
    db.transaction((tx) => {
      tx.exec({
        sql: `
          ALTER TABLE servers
          ADD COLUMN culture_points_requirement_speed INTEGER CHECK (culture_points_requirement_speed IN (1, 2, 3, 4, 5)) NOT NULL DEFAULT 1;
        `,
      });

      tx.execMulti({ sql: createCulturePointsTable });

      const villageCount = tx.selectValue({
        sql: `
          SELECT
            (
              SELECT COUNT(*)
              FROM villages v
              WHERE v.player_id = $player_id
            ) + (
              SELECT COUNT(*)
              FROM events e
                JOIN villages v ON v.id = e.village_id
              WHERE
                v.player_id = $player_id
                AND e.type = 'troopMovementFindNewVillage'
            ) AS village_count;
        `,
        bind: { $player_id: PLAYER_ID },
        schema: numberSchema,
      })!;

      tx.exec({
        sql: `
          INSERT INTO culture_points
            (player_id, culture_points, culture_points_updated_at)
          VALUES ($player_id, $culture_points, $updated_at);
        `,
        bind: {
          $culture_points: calculateCulturePointsRequirementForVillageCount(
            villageCount,
            1,
          ),
          $updated_at: Date.now(),
          $player_id: PLAYER_ID,
        },
      });

      setupGlobalWriteTriggers(tx);
    });
  });

  migrate('0.4.77', (db) => {
    db.exec({
      sql: "ALTER TABLE map_markers ADD COLUMN icon TEXT NOT NULL DEFAULT 'mapMarker';",
    });

    db.exec({
      sql: `
        INSERT INTO effects (effect_id, value, type_id, scope_id, source_id)
        SELECT e.id, 1.0 / s.speed, t.id, sc.id, so.id
        FROM effect_ids e, servers s, effect_type_ids t,
          effect_scope_ids sc, effect_source_ids so
        WHERE e.effect = 'residenceTrainingDuration'
          AND t.type = 'bonus' AND sc.scope = 'server' AND so.source = 'server'
          AND NOT EXISTS (
            SELECT 1 FROM effects existing
            WHERE existing.effect_id = e.id AND existing.scope_id = sc.id
          );
      `,
    });
  });

  migrate('0.4.78', (db) => {
    db.exec({
      sql: 'ALTER TABLE developer_settings ADD COLUMN is_free_celebrations_enabled INTEGER NOT NULL DEFAULT 0 CHECK (is_free_celebrations_enabled IN (0, 1));',
    });

    db.exec({
      sql: 'ALTER TABLE developer_settings ADD COLUMN is_instant_celebrations_enabled INTEGER NOT NULL DEFAULT 0 CHECK (is_instant_celebrations_enabled IN (0, 1));',
    });
  });

  migrate('0.4.80', (db) => {
    db.transaction((tx) => {
      // Earlier migrations create this table using the current schema.
      const hasCelebrationsHeld = tx.selectValue({
        sql: "SELECT COUNT(*) FROM pragma_table_info('culture_points') WHERE name = 'celebrations_held';",
        schema: numberSchema,
      });

      if (!hasCelebrationsHeld) {
        tx.exec({
          sql: 'ALTER TABLE culture_points ADD COLUMN celebrations_held INTEGER NOT NULL DEFAULT 0 CHECK (celebrations_held >= 0);',
        });
      }

      for (const count of [1, 3, 5, 10, 15, 20, 30, 50, 75, 100]) {
        tx.exec({
          sql: `INSERT INTO quests (quest_id, village_id)
            SELECT $quest_id, NULL
            WHERE NOT EXISTS (
              SELECT 1 FROM quests WHERE quest_id = $quest_id AND village_id IS NULL
            );`,
          bind: { $quest_id: `celebrationCount-${count}` },
        });
      }
    });
  });

  migrate('0.4.81', (db) => {
    db.transaction((tx) => {
      tx.execMulti({ sql: createTradeRoutesTable });

      tx.exec({
        sql: `
          INSERT INTO trade_routes (
            id,
            village_id,
            target_village_id,
            resources,
            interval,
            starts_at
          )
          SELECT
            id,
            village_id,
            JSON_EXTRACT(meta, '$.targetVillageId'),
            JSON_EXTRACT(meta, '$.resources'),
            JSON_EXTRACT(meta, '$.interval'),
            starts_at
          FROM events
          WHERE type = 'tradeRoute';
        `,
      });

      tx.exec({
        sql: `
          UPDATE events
          SET meta = JSON_OBJECT('tradeRouteId', id)
          WHERE type = 'tradeRoute';
        `,
      });

      const hasPlayerId = (table: string) =>
        tx.selectValue({
          sql: "SELECT COUNT(*) FROM pragma_table_info($table) WHERE name = 'player_id';",
          bind: { $table: table },
          schema: numberSchema,
        });

      if (!hasPlayerId('quests')) {
        tx.execMulti({
          sql: `
            ALTER TABLE quests RENAME TO legacy_quests;
            DROP INDEX IF EXISTS idx_quests_village_id_notnull;
            DROP INDEX IF EXISTS idx_quests_quest_id;
          `,
        });

        tx.execMulti({ sql: createQuestsTable });

        tx.exec({
          sql: `
            INSERT INTO quests (id, quest_id, player_id, completed_at, collected_at, village_id)
            SELECT q.id, q.quest_id, COALESCE(v.player_id, $player_id), q.completed_at, q.collected_at, q.village_id
            FROM legacy_quests q LEFT JOIN villages v ON v.id = q.village_id;
            `,
          bind: { $player_id: PLAYER_ID },
        });

        tx.exec({ sql: 'DROP TABLE legacy_quests;' });
      }

      if (!hasPlayerId('faction_reputation')) {
        tx.exec({
          sql: 'ALTER TABLE faction_reputation RENAME TO legacy_faction_reputation;',
        });

        tx.execMulti({ sql: createFactionReputationTable });

        tx.exec({
          sql: `
            INSERT INTO faction_reputation (player_id, target_faction_id, reputation)
            SELECT p.id, fr.target_faction_id, fr.reputation
            FROM legacy_faction_reputation fr JOIN players p ON p.faction_id = fr.source_faction_id;
          `,
        });

        tx.exec({ sql: 'DROP TABLE legacy_faction_reputation;' });
      }

      setupGlobalWriteTriggers(tx);
    });
  });

  migrate('0.4.82', (db) => {
    db.transaction((tx) => {
      // Older migrations create trade_routes using the current schema.
      const hasMinimumResources = tx.selectValue({
        sql: "SELECT COUNT(*) FROM pragma_table_info('trade_routes') WHERE name = 'minimum_resources';",
        schema: numberSchema,
      });

      if (!hasMinimumResources) {
        tx.exec({
          sql: `ALTER TABLE trade_routes ADD COLUMN minimum_resources TEXT NOT NULL
          DEFAULT '{"wood":0,"clay":0,"iron":0,"wheat":0}' CHECK (JSON_VALID(minimum_resources));`,
        });
      }

      const hasMinimumMerchants = tx.selectValue({
        sql: "SELECT COUNT(*) FROM pragma_table_info('trade_routes') WHERE name = 'minimum_merchants';",
        schema: numberSchema,
      });

      if (!hasMinimumMerchants) {
        tx.exec({
          sql: 'ALTER TABLE trade_routes ADD COLUMN minimum_merchants INTEGER NOT NULL DEFAULT 0 CHECK (minimum_merchants >= 0);',
        });
      }
    });
  });

  migrate('0.4.83', (db) => {
    db.transaction((tx) => {
      tx.exec({
        sql: 'DROP TRIGGER IF EXISTS battle_report_units_create_wounded_troops_after_insert;',
      });

      tx.exec({
        sql: 'DROP TRIGGER IF EXISTS reports_delete_details_before_delete;',
      });

      tx.exec({ sql: 'DROP TABLE battle_report_units;' });
      tx.exec({ sql: 'DROP TABLE battle_report_buildings;' });

      tx.execMulti({ sql: createBattleReportUnitsTable });

      tx.execMulti({ sql: createVillageConquestFailureReasonIdsTable });
      villageConquestFailureReasonIdsSeeder(tx);

      tx.execMulti({ sql: createOasisCaptureFailureReasonIdsTable });
      oasisCaptureFailureReasonIdsSeeder(tx);

      tx.exec({ sql: 'DROP TABLE battle_reports;' });

      tx.execMulti({ sql: createBattleReportsTable });

      tx.execMulti({ sql: createBattleReportBuildingsTable });
      tx.exec({
        sql: 'CREATE INDEX idx_battle_report_buildings_battle ON battle_report_buildings(battle_id);',
      });

      tx.execMulti({ sql: createBattleReportHeroesTable });
      tx.execMulti({ sql: createBattleReportConsumablesTable });
      tx.execMulti({ sql: createBattleReportConquestsTable });
      tx.execMulti({ sql: createBattleReportRescuesTable });
      tx.execMulti({ sql: createBattleReportRescuedUnitsTable });
      tx.execMulti({ sql: createBattleReportCapturedAnimalsTable });
      tx.execMulti({ sql: createBattleReportStolenItemsTable });

      tx.execMulti({ sql: createReportGenerationSettingsTable });

      for (const [table, schema] of [
        ['filters', createFiltersTable],
        ['hunting_capture_history', createHuntingCaptureHistoryTable],
        ['movement_report_units', createMovementReportUnitsTable],
        ['report_tags', createReportTagsTable],
        ['scouting_report_units', createScoutingReportUnitsTable],
        [
          'scouting_report_attacker_units',
          createScoutingReportAttackerUnitsTable,
        ],
        ['scouting_report_structures', createScoutingReportStructuresTable],
        ['wounded_troops', createWoundedTroopsTable],
      ]) {
        tx.execMulti({
          sql: `CREATE TEMP TABLE rowid_table_backup AS SELECT * FROM ${table};
          DROP TABLE ${table};`,
        });
        tx.execMulti({ sql: schema });
        tx.execMulti({
          sql: `INSERT INTO ${table} SELECT * FROM rowid_table_backup;
          DROP TABLE rowid_table_backup;`,
        });
      }

      setupGlobalWriteTriggers(tx);
    });
  });

  migrate('0.4.84', (db) => {
    db.exec({ sql: 'PRAGMA foreign_keys = OFF;' });

    try {
      db.transaction((tx) => {
        tx.execMulti({
          sql: `
            DROP INDEX IF EXISTS idx_effects_tile_id;
            DROP INDEX IF EXISTS idx_effects_tile_effect_scope_spec;
            DROP INDEX IF EXISTS idx_effects_resource_site_resources;
          `,
        });

        tx.execMulti({ sql: createEffectsIndexes });
      });

      db.transaction((tx) => {
        tx.execMulti({
          sql: `
            CREATE TEMP TABLE building_durability_effect_ids_backup AS SELECT id, effect FROM effect_ids;
            DROP TABLE effect_ids;
          `,
        });

        tx.execMulti({ sql: createEffectIdsTable });

        tx.execMulti({
          sql: `
            INSERT INTO effect_ids (id, effect)
            SELECT id, effect
            FROM building_durability_effect_ids_backup;

            DROP TABLE building_durability_effect_ids_backup;

            INSERT INTO effect_ids (effect)
            VALUES ('buildingDurability')
            ON CONFLICT (effect) DO NOTHING;
          `,
        });

        const batches = tx.selectObjects({
          sql: `
            SELECT
              id,
              type,
              village_id,
              starts_at,
              duration,
              meta,
              JSON_EXTRACT(meta, '$.cageAmount') AS amount
            FROM
              events
            WHERE
              type IN ('animalCageProduction', 'trapperCageProduction')
              AND JSON_EXTRACT(meta, '$.cageAmount') IS NOT NULL;
          `,
          schema: z.strictObject({
            id: numberSchema,
            type: z.string(),
            village_id: numberSchema.nullable(),
            starts_at: numberSchema,
            duration: numberSchema,
            meta: z.string(),
            amount: z.int().positive(),
          }),
        });

        for (const batch of batches) {
          // Divide the saved batch duration rather than recalculating it from
          // today's speed/settings. The last cage keeps the original deadline.
          tx.exec({
            sql: `
              WITH RECURSIVE cages(i) AS (
                SELECT 0
                UNION ALL
                SELECT i + 1
                FROM cages
                WHERE i + 1 < $amount
              )
              INSERT INTO events (type, village_id, starts_at, duration, meta)
              SELECT
                $type,
                $village_id,
                $starts_at + CAST(1.0 * $duration * i / $amount AS INTEGER),
                CAST(1.0 * $duration * (i + 1) / $amount AS INTEGER)
                  - CAST(1.0 * $duration * i / $amount AS INTEGER),
                JSON_SET(JSON_REMOVE($meta, '$.cageAmount'),
                  '$.amount', $amount, '$.batchId', $batch_id)
              FROM
                cages;
            `,
            bind: {
              $type: batch.type,
              $village_id: batch.village_id,
              $starts_at: batch.starts_at,
              $duration: batch.duration,
              $meta: batch.meta,
              $amount: batch.amount,
              $batch_id: `legacy-cages-${batch.id}`,
            },
          });

          tx.exec({
            sql: 'DELETE FROM events WHERE id = $id;',
            bind: { $id: batch.id },
          });
        }

        // Keep removed item IDs recoverable without exposing them to inventory consumers.
        tx.exec({
          sql: `
            CREATE TABLE IF NOT EXISTS legacy_hero_inventory (
              hero_id INTEGER NOT NULL REFERENCES heroes (id) ON DELETE CASCADE,
              item_id INTEGER NOT NULL,
              amount INTEGER NOT NULL CHECK (amount > 0),
              PRIMARY KEY (hero_id, item_id)
            ) STRICT, WITHOUT ROWID;
          `,
        });

        tx.exec({
          sql: `
            INSERT INTO legacy_hero_inventory (hero_id, item_id, amount)
            SELECT hero_id, item_id, amount
            FROM hero_inventory
            WHERE item_id NOT IN (SELECT value FROM json_each($item_ids));
          `,
          bind: { $item_ids: JSON.stringify([...itemsMap.keys()]) },
        });

        tx.exec({
          sql: `
            DELETE FROM hero_inventory
            WHERE (hero_id, item_id) IN (
              SELECT hero_id, item_id
              FROM legacy_hero_inventory
            );
          `,
        });

        tx.exec({
          sql: 'ALTER TABLE heroes ADD COLUMN next_health_regeneration_at INTEGER;',
        });

        const nextLegacyTick = tx.selectValue({
          sql: "SELECT MIN(resolves_at) FROM events WHERE type = 'heroHealthRegeneration';",
          schema: numberSchema.nullable(),
        });

        const now = Date.now();

        const injuredHeroes = tx.selectObjects({
          sql: `
            SELECT heroes.id, player_id, health_regeneration, servers.speed
            FROM heroes CROSS JOIN servers
            WHERE health BETWEEN 1 AND 99 AND health_regeneration > 0;
          `,
          schema: z.strictObject({
            id: numberSchema,
            player_id: numberSchema,
            health_regeneration: numberSchema,
            speed: numberSchema,
          }),
        });

        for (const hero of injuredHeroes) {
          const interval = calculateHealthRegenerationInterval(
            hero.health_regeneration,
            hero.speed,
          );
          tx.exec({
            sql: 'UPDATE heroes SET next_health_regeneration_at = $next_at WHERE id = $hero_id;',
            bind: {
              $hero_id: hero.id,
              $next_at:
                (hero.player_id === PLAYER_ID ? nextLegacyTick : null) ??
                now + interval,
            },
          });
        }

        tx.exec({
          sql: "DELETE FROM events WHERE type = 'heroHealthRegeneration';",
        });
      });
    } finally {
      db.exec({ sql: 'PRAGMA foreign_keys = ON;' });
    }
  });

  migrate('0.4.85', (db) => {
    db.transaction((tx) => {
      tx.execMulti({
        sql: `
          DROP TRIGGER IF EXISTS reports_prune_oldest_before_insert;
          ${createReportRetentionTriggers}
        `,
      });
    });
  });

  migrate('0.4.86', (db) => {
    db.transaction((tx) => {
      tx.execMulti({ sql: createEnemyCasualtyTotalsTable });
      tx.execMulti({ sql: createGatheringResourceTotalsTable });

      // A completed milestone and retained expeditions strictly after it form
      // a lower bound. Keep whichever bound preserves the most known loot.
      tx.exec({
        sql: `
          WITH retained_expeditions AS (
            SELECT v.player_id, r.timestamp,
              ger.loot_wood + ger.loot_clay + ger.loot_iron + ger.loot_wheat AS amount
            FROM gathering_expedition_reports ger
              JOIN reports r ON r.id = ger.report_id
              JOIN villages v ON v.id = r.village_id
          )
          INSERT INTO gathering_resource_totals (player_id, amount)
          SELECT player_id, MAX(amount)
          FROM (
            SELECT player_id, SUM(amount) AS amount
            FROM retained_expeditions
            GROUP BY player_id

            UNION ALL

            SELECT q.player_id,
              CAST(substr(q.quest_id, length('gatheredResourceCount-') + 1) AS INTEGER)
              + COALESCE((
                SELECT SUM(re.amount)
                FROM retained_expeditions re
                WHERE re.player_id = q.player_id AND re.timestamp > q.completed_at
              ), 0)
            FROM quests q
            WHERE q.village_id IS NULL AND q.completed_at IS NOT NULL
              AND q.quest_id GLOB 'gatheredResourceCount-[0-9]*'
          )
          GROUP BY player_id
          HAVING MAX(amount) > 0
          ON CONFLICT (player_id) DO UPDATE SET
            amount = MAX(gathering_resource_totals.amount, EXCLUDED.amount);
        `,
      });

      // A retry must not count the same reports again from newly completed milestones.
      const latestExpeditionAt = tx.selectValue({
        sql: `
          SELECT COALESCE(MAX(r.timestamp), 0)
          FROM gathering_expedition_reports ger
          JOIN reports r ON r.id = ger.report_id;
        `,
        schema: numberSchema,
      })!;

      tx.exec({
        sql: completeGatheredResourceQuestsQuery,
        bind: { $completed_at: Math.max(Date.now(), latestExpeditionAt) },
      });
    });

    db.exec({ sql: 'PRAGMA foreign_keys = OFF;' });

    try {
      db.transaction((tx) => {
        tx.execMulti({
          sql: `
            CREATE TEMP TABLE building_ids_backup AS SELECT id, building FROM building_ids;
            DROP TABLE building_ids;

            ${createBuildingIdsTable}

            INSERT INTO building_ids (id, building)
            SELECT id, building FROM building_ids_backup;
            DROP TABLE building_ids_backup;

            INSERT INTO building_ids (building) VALUES ('STONEMASON')
            ON CONFLICT (building) DO NOTHING;
          `,
        });
        tx.exec({
          sql: `
            INSERT INTO bookmarks (village_id, building_id, tab_name)
            SELECT v.id, bi.id, 'default'
            FROM villages v
            CROSS JOIN building_ids bi
            WHERE v.player_id = $player_id AND bi.building = 'STONEMASON'
            ON CONFLICT (village_id, building_id) DO NOTHING;
          `,
          bind: { $player_id: PLAYER_ID },
        });
      });
    } finally {
      db.exec({ sql: 'PRAGMA foreign_keys = ON;' });
    }
  });

  migrate('0.4.87', (db) => {
    db.transaction((tx) => {
      const now = Date.now();
      tx.execMulti({
        sql: `
          ALTER TABLE loyalties ADD COLUMN next_loyalty_increase_at INTEGER NOT NULL DEFAULT 0;
          DROP TRIGGER IF EXISTS loyalties_delete_capped_entries_after_update;

          ALTER TABLE villages ADD COLUMN celebration_type TEXT CHECK (celebration_type IN ('small', 'large'));
          ALTER TABLE villages ADD COLUMN celebration_ends_at INTEGER
            CHECK ((celebration_type IS NULL) = (celebration_ends_at IS NULL));

          DELETE FROM effects
          WHERE source_id = (SELECT id FROM effect_source_ids WHERE source = 'building')
            AND effect_id IN (
              SELECT id FROM effect_ids
              WHERE effect IN ('defence', 'defenceBonus', 'infantryDefence', 'cavalryDefence')
            );

          DROP INDEX IF EXISTS idx_effects_tile_id;
          DROP INDEX IF EXISTS idx_effects_resource_site_resources;
          DROP INDEX IF EXISTS idx_effects_tile_effect_scope_spec;
          DROP INDEX IF EXISTS idx_building_fields_building_id_level;
          DROP INDEX IF EXISTS idx_troops_tile_unit;
          DROP INDEX IF EXISTS idx_oasis_resource_bonus;
          DROP INDEX IF EXISTS idx_players_faction_id;
          DROP INDEX IF EXISTS idx_players_tribe_id;

          CREATE INDEX IF NOT EXISTS idx_troops_tile_id ON troops(tile_id);
          CREATE INDEX idx_effects_tile_effect_scope_spec
            ON effects(tile_id, effect_id, scope_id, source_specifier, source_id, type_id);
          CREATE INDEX IF NOT EXISTS idx_effects_nonlocal_scope_effect_tile
            ON effects(scope_id, effect_id, tile_id)
            WHERE scope_id IN (1, 3);
        `,
      });

      tx.exec({
        sql: `
          WITH loyalty_clock AS (
            SELECT created_at, 3600000 / speed AS tick_interval FROM servers LIMIT 1
          )
          UPDATE loyalties SET next_loyalty_increase_at = COALESCE(
            (SELECT MIN(resolves_at) FROM events WHERE type = 'loyaltyIncrease'),
            (SELECT created_at + (MAX(0, $now - created_at) / tick_interval + 1) * tick_interval
              FROM loyalty_clock)
          );
        `,
        bind: { $now: now },
      });

      tx.exec({
        sql: `
          WITH active_celebrations AS (
            SELECT village_id, json_extract(meta, '$.celebrationType') AS celebration_type,
              resolves_at,
              ROW_NUMBER() OVER (PARTITION BY village_id ORDER BY resolves_at DESC, id DESC) AS rank
            FROM events
            WHERE type = 'culturePointsCelebration' AND resolves_at > $now
              AND village_id IS NOT NULL
              AND json_extract(meta, '$.celebrationType') IN ('small', 'large')
          )
          UPDATE villages
          SET celebration_type = active_celebrations.celebration_type,
            celebration_ends_at = active_celebrations.resolves_at
          FROM active_celebrations
          WHERE villages.id = active_celebrations.village_id AND active_celebrations.rank = 1;
        `,
        bind: { $now: now },
      });

      tx.exec({
        sql: "DELETE FROM events WHERE type IN ('culturePointsCelebration', 'loyaltyIncrease');",
      });
    });
  });

  migrate('0.4.88', (db) => {
    db.exec({ sql: 'PRAGMA foreign_keys = OFF;' });

    try {
      db.transaction((tx) => {
        tx.execMulti({
          sql: `
            CREATE TEMP TABLE effect_type_ids_backup AS SELECT id, type FROM effect_type_ids;
            DROP TABLE effect_type_ids;

            ${createEffectTypeIdsTable}

            INSERT INTO effect_type_ids (id, type)
            SELECT id, type FROM effect_type_ids_backup;
            DROP TABLE effect_type_ids_backup;
            INSERT INTO effect_type_ids (id, type) VALUES (4, 'fallback')
              ON CONFLICT (type) DO NOTHING;

            UPDATE effects
            SET type_id = (SELECT id FROM effect_type_ids WHERE type = 'fallback')
            WHERE effect_id IN (
              SELECT id FROM effect_ids WHERE effect IN ('warehouseCapacity', 'granaryCapacity')
            )
              AND type_id = (SELECT id FROM effect_type_ids WHERE type = 'base')
              AND scope_id = (SELECT id FROM effect_scope_ids WHERE scope = 'global')
              AND source_id = (SELECT id FROM effect_source_ids WHERE source = 'building')
              AND tile_id IS NULL
              AND source_specifier IS NULL
              AND value = 800;

            WITH storage_buildings AS (
              SELECT bi.id AS building_id, ei.id AS effect_id,
                CASE WHEN bi.building IN ('GREAT_WAREHOUSE', 'GREAT_GRANARY') THEN 3 ELSE 1 END AS multiplier
              FROM building_ids bi
              JOIN effect_ids ei ON ei.effect = CASE
                WHEN bi.building IN ('WAREHOUSE', 'GREAT_WAREHOUSE') THEN 'warehouseCapacity'
                ELSE 'granaryCapacity'
              END
              WHERE bi.building IN ('WAREHOUSE', 'GREAT_WAREHOUSE', 'GRANARY', 'GREAT_GRANARY')
            ),
            storage_levels AS (
              SELECT key AS level, value AS capacity FROM json_each(
                '[0,1200,1700,2300,3100,4000,5000,6300,7800,9600,11800,14400,17600,21400,25900,31300,37900,45700,55100,66400,80000]'
              )
            )
            UPDATE effects
            SET value = sl.capacity * sb.multiplier
            FROM storage_buildings sb
              JOIN building_fields bf ON bf.building_id = sb.building_id
              JOIN storage_levels sl ON sl.level = bf.level
              JOIN villages v ON v.id = bf.village_id
            WHERE effects.effect_id = sb.effect_id
              AND effects.tile_id = v.tile_id
              AND effects.source_specifier = bf.field_id
              AND effects.type_id = (SELECT id FROM effect_type_ids WHERE type = 'base')
              AND effects.scope_id = (SELECT id FROM effect_scope_ids WHERE scope = 'local')
              AND effects.source_id = (SELECT id FROM effect_source_ids WHERE source = 'building');

            DROP TABLE effect_scope_ids;
            ${createEffectScopeIdsTable}
            INSERT INTO effect_scope_ids (id, scope)
            VALUES (1, 'kingdom'), (2, 'village'), (3, 'server');
          `,
        });
      });
    } finally {
      db.exec({ sql: 'PRAGMA foreign_keys = ON;' });
    }
  });

  migrate('0.4.89', (db) => {
    db.transaction((tx) => {
      tx.exec({
        sql: insertNpcOasisProductionBonusesQuery,
        bind: { $player_id: PLAYER_ID },
      });

      tx.execMulti({
        sql: `
          ALTER TABLE preferences DROP COLUMN should_show_notifications_on_building_upgrade_completion;
          ALTER TABLE preferences DROP COLUMN should_show_notifications_on_unit_upgrade_completion;
          ALTER TABLE preferences DROP COLUMN should_show_notifications_on_academy_research_completion;
        `,
      });

      tx.execMulti({ sql: createNotificationPreferencesTable });
    });
  });

  migrate('0.4.91', (db) => {
    db.transaction((tx) => {
      tx.execMulti({
        sql: `
          DELETE FROM bookmarks WHERE tab_name = 'default';

          DELETE FROM quests
          WHERE village_id IS NULL
            AND (
              quest_id GLOB 'queuedTroopCountById-*_CHIEF-[0-9]*'
              OR quest_id GLOB 'queuedTroopCountById-*_SETTLER-[0-9]*'
            );

          -- Copy the original IDs so SQLite starts the sequence above existing offers.
          ALTER TABLE hero_auction_buy_listings RENAME TO old_hero_auction_buy_listings;
          ${createHeroAuctionBuyListingsTable}
          INSERT INTO hero_auction_buy_listings (id, item_id, amount, price, expires_at)
          SELECT id, item_id, amount, price, expires_at FROM old_hero_auction_buy_listings;
          DROP TABLE old_hero_auction_buy_listings;

          ALTER TABLE events RENAME TO old_events;
          DROP INDEX IF EXISTS idx_events_resolves_at;
          DROP INDEX IF EXISTS idx_events_type;
          DROP INDEX IF EXISTS idx_events_village_id;

          ${createEventsTable}

          INSERT INTO events (id, type, starts_at, duration, village_id, meta)
          SELECT id, type, starts_at, duration, village_id, meta FROM old_events;
          DROP TABLE old_events;

          UPDATE events
          SET meta = json_set(meta, '$.troops', json((
            SELECT json_group_object(unit, amount)
            FROM (
              SELECT value ->> '$.unitId' AS unit, SUM(value ->> '$.amount') AS amount
              FROM json_each(events.meta, '$.troops')
              GROUP BY unit
            )
          )))
          WHERE type IN (
            'troopMovementReinforcements', 'troopMovementRelocation',
            'troopMovementReturn', 'troopMovementFindNewVillage',
            'troopMovementAttack', 'troopMovementRaid',
            'troopMovementOasisOccupation', 'troopMovementAdventure',
            'gatherersHutGatheringTrip'
          ) AND json_type(meta, '$.troops') = 'array';
        `,
      });

      tx.execMulti({ sql: createOasisClearCountsTable });

      tx.exec({
        sql: `
          DELETE FROM troops
          WHERE tile_id = source_tile_id
            AND tile_id IN (SELECT tile_id FROM oasis);
        `,
      });

      const seed = tx.selectValue({
        sql: 'SELECT seed FROM servers',
        schema: z.string(),
      })!;

      oasisTroopSeeder(tx, seed);

      setupGlobalWriteTriggers(tx);
    });
  });

  migrate('0.4.92', (db) => {
    // SQLite can lose the JSON subtype across the 0.4.91 scalar subquery.
    // Repair pending movements and gathering trips that stored a quoted map.
    db.exec({
      sql: `
        UPDATE events
        SET meta = json_set(meta, '$.troops', json(meta ->> '$.troops'))
        WHERE json_type(meta, '$.troops') = 'text'
          AND json_type(meta ->> '$.troops') = 'object';
      `,
    });
  });

  migrate('0.4.93', (db) => {
    // SQLite requires rebuilding the table to add boots to the slot constraint.
    db.transaction((tx) => {
      tx.execMulti({
        sql: `
          ALTER TABLE hero_equipped_items RENAME TO old_hero_equipped_items;
          ${createHeroEquippedItemsTable}
          INSERT INTO hero_equipped_items (hero_id, slot, item_id, amount)
          SELECT hero_id, slot, item_id, amount FROM old_hero_equipped_items;
          DROP TABLE old_hero_equipped_items;
        `,
      });

      setupGlobalWriteTriggers(tx);
    });

    // Levels 1–13 used the training bonus of the previous level.
    db.exec({
      sql: `
        UPDATE effects
        SET value = (100 - bf.level) / 100.0
        FROM building_fields bf
          JOIN villages v ON v.id = bf.village_id
          JOIN building_ids bi ON bi.id = bf.building_id
        WHERE bi.building = 'HORSE_DRINKING_TROUGH'
          AND bf.level BETWEEN 1 AND 13
          AND effects.tile_id = v.tile_id
          AND effects.source_specifier = bf.field_id
          AND effects.source_id = (SELECT id FROM effect_source_ids WHERE source = 'building')
          AND effects.effect_id IN (
            SELECT id FROM effect_ids WHERE effect IN ('stableTrainingDuration', 'greatStableTrainingDuration')
          );
      `,
    });
  });

  migrate('0.4.94', (db) => {
    db.transaction((tx) => {
      tx.exec({
        sql: `
          ALTER TABLE trapper_cages ADD COLUMN source_village_id INTEGER
            REFERENCES villages (id) ON DELETE SET NULL ON UPDATE CASCADE
        `,
      });

      tx.execMulti({
        sql: `
          ALTER TABLE scouting_reports ADD COLUMN target_player_id INTEGER
            REFERENCES players (id) ON DELETE SET NULL;

          DROP INDEX IF EXISTS idx_villages_slug;
          CREATE UNIQUE INDEX idx_villages_slug ON villages (slug) WHERE slug IS NOT NULL;

          -- Keep the names referenced by global write triggers unchanged.
          CREATE TEMP TABLE saved_meta AS SELECT last_write FROM meta;
          DROP TABLE meta;
          ${createMetaTable}
          INSERT INTO meta (last_write) SELECT last_write FROM saved_meta;
          DROP TABLE saved_meta;

          -- Keep the old effects and their lookup tables together until copied.
          ALTER TABLE effects RENAME TO old_effects;
          ALTER TABLE effect_scope_ids RENAME TO old_effect_scope_ids;
          ALTER TABLE effect_source_ids RENAME TO old_effect_source_ids;
          ALTER TABLE effect_type_ids RENAME TO old_effect_type_ids;
          ${createEffectScopeIdsTable}
          ${createEffectSourceIdsTable}
          ${createEffectTypeIdsTable}
          INSERT INTO effect_scope_ids (id, scope) SELECT id, scope FROM old_effect_scope_ids;
          INSERT INTO effect_source_ids (id, source) SELECT id, source FROM old_effect_source_ids;
          INSERT INTO effect_type_ids (id, type) SELECT id, type FROM old_effect_type_ids;
          ${createEffectsTable}
          INSERT INTO effects (id, effect_id, value, type_id, scope_id, source_id, tile_id, source_specifier)
          SELECT id, effect_id, value, type_id, scope_id, source_id, tile_id, source_specifier FROM old_effects;
          DROP TABLE old_effects;
          DROP TABLE old_effect_scope_ids;
          DROP TABLE old_effect_source_ids;
          DROP TABLE old_effect_type_ids;
          ${createEffectsIndexes}

          ALTER TABLE building_fields RENAME TO old_building_fields;
          ${createBuildingFieldsTable}
          INSERT INTO building_fields (village_id, field_id, building_id, level)
          SELECT village_id, field_id, building_id, level FROM old_building_fields;
          DROP TABLE old_building_fields;

          -- The highest issued ID may belong to a completed event or upgrade.
          CREATE TEMP TABLE saved_sequences AS
          SELECT name, seq FROM sqlite_sequence WHERE name IN ('events', 'scheduled_building_upgrades');

          ALTER TABLE events RENAME TO old_events;
          DROP INDEX IF EXISTS idx_events_resolves_at;
          DROP INDEX IF EXISTS idx_events_type;
          DROP INDEX IF EXISTS idx_events_village_id;
          ${createEventsTable}
          INSERT INTO events (id, type, starts_at, duration, village_id, meta)
          SELECT id, type, starts_at, duration, village_id, meta FROM old_events;
          DROP TABLE old_events;

          ALTER TABLE scheduled_building_upgrades RENAME TO old_scheduled_building_upgrades;
          DROP INDEX IF EXISTS idx_scheduled_building_upgrades_village_order;
          DROP INDEX IF EXISTS idx_scheduled_building_upgrades_field_level;
          ${createScheduledBuildingUpgradesTable}
          INSERT INTO scheduled_building_upgrades (id, building_id, village_id, building_field_id, level, queue_position)
          SELECT id, building_id, village_id, building_field_id, level, queue_position FROM old_scheduled_building_upgrades;
          DROP TABLE old_scheduled_building_upgrades;

          UPDATE sqlite_sequence SET seq = MAX(sqlite_sequence.seq, saved_sequences.seq)
          FROM saved_sequences WHERE sqlite_sequence.name = saved_sequences.name;
          DROP TABLE saved_sequences;
        `,
      });

      setupGlobalWriteTriggers(tx);
      setupHistoryTriggers(tx);
    });
  });

  // If all migrations passed, bump it to current version
  if (databaseVersion !== targetDatabaseVersion) {
    database.exec({
      sql: `PRAGMA user_version=${targetDatabaseVersion};`,
    });
  }
};

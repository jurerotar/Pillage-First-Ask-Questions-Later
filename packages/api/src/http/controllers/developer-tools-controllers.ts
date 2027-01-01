import { z } from 'zod';
import { calculateHeroLevel } from '@pillage-first/game-assets/utils/hero';
import { developerSettingsSchema } from '@pillage-first/types/models/developer-settings';
import type { GameEventType } from '@pillage-first/types/models/game-event';
import { heroSchema } from '@pillage-first/types/models/hero';
import { resourceSchema } from '@pillage-first/types/models/resource';
import { tileIdSchema } from '@pillage-first/types/models/tile';
import { villageSizeSchema } from '@pillage-first/types/models/village';
import {
  getDeveloperSettings as readDeveloperSettings,
  setDeveloperSetting,
} from '../../cache/developer-settings-cache';
import { getServer } from '../../cache/server-cache';
import { materializeHeroAdventurePointsAt } from '../../utils/adventures';
import { addPlayerCulturePoints } from '../../utils/culture-points';
import { onHeroDeath } from '../../utils/hero';
import { adjustLoyalty } from '../../utils/loyalty';
import {
  getNpcRaidCandidates,
  npcAttackModeSchema,
  sendNpcRaid,
} from '../../utils/npc-raids';
import { respawnEmptyNpcVillages } from '../../utils/npc-troops';
import {
  addResourceSiteResourcesAt,
  subtractResourceSiteResourcesAt,
} from '../../utils/resource-site';
import { getVillageTileId } from '../../utils/village';
import { developerSettingNameSchema } from '../../utils/zod/developer-settings-schemas';
import { numberSchema } from '../../utils/zod/primitive-schemas';
import { createController } from '../controller';
import { triggerKick } from '../events/scheduler/scheduler-signal';

export const getDeveloperSettings = createController('/developer-settings', {
  summary: 'Get developer settings',
  response: developerSettingsSchema,
})(({ database }) => {
  return readDeveloperSettings(database);
});

export const updateDeveloperSettings = createController(
  '/developer-settings/:developerSettingName',
  'patch',
  {
    summary: 'Update developer setting',
    requestParams: {
      path: z.strictObject({
        developerSettingName: developerSettingNameSchema,
      }),
    },
    requestBody: z.strictObject({
      value: z.boolean(),
    }),
  },
)(({ database, body: { value }, path: { developerSettingName } }) => {
  setDeveloperSetting(database, developerSettingName, value);

  if (value) {
    let eventTypes: GameEventType[] = [];

    switch (developerSettingName) {
      case 'isInstantBuildingConstructionEnabled': {
        eventTypes = [
          'buildingLevelChange',
          'buildingConstruction',
          'buildingDestruction',
        ];
        break;
      }
      case 'isInstantUnitTrainingEnabled': {
        eventTypes = [
          'troopTraining',
          'animalCageProduction',
          'trapperCageProduction',
        ];
        break;
      }
      case 'isInstantUnitImprovementEnabled': {
        eventTypes = ['unitImprovement'];
        break;
      }
      case 'isInstantUnitResearchEnabled': {
        eventTypes = ['unitResearch'];
        break;
      }
      case 'isInstantUnitTravelEnabled': {
        eventTypes = [
          'troopMovementReinforcements',
          'troopMovementRelocation',
          'troopMovementReturn',
          'troopMovementFindNewVillage',
          'troopMovementAttack',
          'troopMovementRaid',
          'troopMovementAnimalCapture',
          'troopMovementScouting',
          'troopMovementOasisOccupation',
          'troopMovementAdventure',
          'huntersLodgeHunt',
          'gatherersHutGatheringTrip',
        ];
        break;
      }
      case 'isInstantCelebrationsEnabled': {
        database.exec({
          sql: `
            UPDATE villages
            SET celebration_type = NULL, celebration_ends_at = NULL
            WHERE celebration_ends_at IS NOT NULL;
          `,
        });
        break;
      }
      case 'isInstantHeroReviveEnabled': {
        eventTypes = ['heroRevival'];
        break;
      }
      case 'isFreeBuildingConstructionEnabled':
      case 'isFreeCelebrationsEnabled':
      case 'isFreeHeroReviveEnabled':
      case 'isFreeHuntingPartiesEnabled':
      case 'isFreeUnitImprovementEnabled':
      case 'isFreeUnitResearchEnabled':
      case 'isFreeUnitTrainingEnabled': {
        break;
      }
      default: {
        throw new Error('Unknown developer setting');
      }
    }

    if (eventTypes.length > 0) {
      database.exec({
        sql: `
          UPDATE events
          SET
            starts_at = $now,
            duration = 0
          WHERE
            type IN (${eventTypes.map((t) => `'${t}'`).join(', ')})
        `,
        bind: {
          $now: Date.now(),
        },
      });

      triggerKick();
    }
  }
});

export const levelUpHero = createController(
  '/developer/heroes/:heroId/level-up',
  'patch',
  {
    summary: 'Level up hero',
    requestParams: {
      path: z.strictObject({
        heroId: z.coerce.number(),
      }),
    },
  },
)(({ database, path: { heroId } }) => {
  const currentExperience = database.selectValue({
    sql: 'SELECT experience FROM heroes WHERE id = $hero_id',
    bind: { $hero_id: heroId },
    schema: heroSchema.shape.stats.shape.experience,
  })!;

  const { expToNextLevel } = calculateHeroLevel(currentExperience);

  database.exec({
    sql: `
      UPDATE heroes
      SET
        experience = $nextLevelExp
      WHERE
        id = $hero_id
    `,
    bind: {
      $hero_id: heroId,
      $nextLevelExp: currentExperience + expToNextLevel,
    },
  });
});

export const spawnHeroItem = createController(
  '/developer/heroes/:heroId/spawn-item',
  'patch',
  {
    summary: 'Spawn hero item',
    requestParams: {
      path: z.strictObject({
        heroId: z.coerce.number(),
      }),
    },
    requestBody: z.strictObject({
      itemId: numberSchema,
      amount: numberSchema,
    }),
  },
)(({ database, body: { itemId, amount }, path: { heroId } }) => {
  database.exec({
    sql: `
      INSERT INTO
        hero_inventory (hero_id, item_id, amount)
      VALUES
        ($hero_id, $itemId, $amount)
      ON CONFLICT (hero_id, item_id) DO UPDATE SET
        amount = amount + $amount
    `,
    bind: {
      $hero_id: heroId,
      $itemId: itemId,
      $amount: amount,
    },
  });
});

export const updateVillageResources = createController(
  '/developer/villages/:villageId/resources',
  'patch',
  {
    summary: 'Update village resources',
    requestParams: {
      path: z.strictObject({
        villageId: z.coerce.number(),
      }),
    },
    requestBody: z.strictObject({
      resource: resourceSchema,
      amount: numberSchema,
      direction: z.enum(['add', 'subtract']),
    }),
  },
)(({ database, body, path: { villageId } }) => {
  const { resource, amount, direction } = body;

  const now = Date.now();

  const resources = [0, 0, 0, 0];
  const resourceIndexMap = {
    wood: 0,
    clay: 1,
    iron: 2,
    wheat: 3,
  };

  resources[resourceIndexMap[resource]] = amount;
  const tileId = getVillageTileId(database, villageId);

  if (direction === 'add') {
    addResourceSiteResourcesAt(database, tileId, now, resources);
    return;
  }

  subtractResourceSiteResourcesAt(database, tileId, now, () => resources);
});

export const adjustCulturePoints = createController(
  '/developer/me/culture-points',
  'patch',
  {
    summary: 'Adjust player culture points',
    requestBody: z.strictObject({
      amount: z.union([
        z.literal(-10_000),
        z.literal(-1000),
        z.literal(1000),
        z.literal(10_000),
      ]),
    }),
  },
)(({ database, context: { playerId }, body: { amount } }) => {
  addPlayerCulturePoints(database, amount, Date.now(), playerId);
});

export const incrementHeroAdventurePoints = createController(
  '/developer/heroes/:heroId/increment-adventure-points',
  'patch',
  {
    summary: 'Increment hero adventure points',
    requestParams: {
      path: z.strictObject({
        heroId: z.coerce.number(),
      }),
    },
  },
)(({ database, path: { heroId } }) => {
  const now = Date.now();

  materializeHeroAdventurePointsAt(database, heroId, now);

  database.exec({
    sql: `
      UPDATE hero_adventures
      SET
        available = available + 1,
        last_updated_at = $now
      WHERE
        hero_id = $hero_id
    `,
    bind: {
      $hero_id: heroId,
      $now: now,
    },
  });
});

export const killHero = createController(
  '/developer/heroes/:heroId/kill',
  'patch',
  {
    summary: 'Kill hero',
    requestParams: {
      path: z.strictObject({
        heroId: z.coerce.number(),
      }),
    },
  },
)(({ database, path: { heroId } }) => {
  const heroInTroops = database.selectValue({
    sql: `
      SELECT
        1
      FROM
        troops
      WHERE
        unit_id = (SELECT id FROM unit_ids WHERE unit = 'HERO')
        AND tile_id = source_tile_id
    `,
    schema: numberSchema,
  });

  if (!heroInTroops) {
    throw new Error('Hero must be at home to be killed');
  }

  const now = Date.now();

  database.exec({
    sql: `
      UPDATE heroes
      SET
        health = 0
      WHERE
        id = $hero_id
    `,
    bind: {
      $hero_id: heroId,
    },
  });

  database.exec({
    sql: `
      DELETE FROM
        troops
      WHERE
        unit_id = (SELECT id FROM unit_ids WHERE unit = 'HERO')
        AND tile_id = source_tile_id
    `,
  });

  onHeroDeath(database, now);
});

export const adjustVillageLoyalty = createController(
  '/developer/tiles/:tileId/loyalty',
  'patch',
  {
    summary: 'Adjust village loyalty',
    requestParams: {
      path: z.strictObject({ tileId: z.coerce.number().pipe(tileIdSchema) }),
    },
    requestBody: z.strictObject({ amount: numberSchema }),
  },
)(({ database, path: { tileId }, body: { amount } }) => {
  adjustLoyalty(database, tileId, amount);
});

export const respawnNpcTroops = createController(
  '/developer/npc/respawn-troops',
  'post',
  {
    summary: 'Respawn troops in empty NPC villages',
    response: z.strictObject({ restored: z.number() }),
  },
)(({ database }) => {
  let restored = 0;
  database.transaction((tx) => {
    restored = respawnEmptyNpcVillages(tx, getServer(tx));
  });
  return { restored };
});

export const getNpcRaidOptions = createController(
  '/developer/npc/raid-options',
  {
    summary: 'Get live NPC attack troop ranges by village size',
    requestParams: { query: z.strictObject({ mode: npcAttackModeSchema }) },
    response: z.array(
      z.strictObject({
        size: villageSizeSchema,
        min: z.number(),
        max: z.number(),
      }),
    ),
  },
)(({ database, query: { mode } }) => {
  const groups = getNpcRaidCandidates(database, mode);

  return villageSizeSchema.options.flatMap((size) => {
    const candidates = groups.get(size);

    if (!candidates) {
      return [];
    }

    const counts = candidates.map(({ amount }) => amount);
    return [{ size, min: Math.min(...counts), max: Math.max(...counts) }];
  });
});

export const launchNpcRaid = createController('/developer/npc/raid', 'post', {
  summary: 'Send a raid or scouts from a random NPC village',
  requestBody: z.strictObject({
    mode: npcAttackModeSchema,
    size: villageSizeSchema,
    targetTileId: tileIdSchema,
  }),
  response: z.strictObject({
    amount: z.number(),
    x: z.number(),
    y: z.number(),
  }),
})(({ database, body: { size, targetTileId, mode } }) => {
  const candidates = getNpcRaidCandidates(database, mode).get(size);

  if (!candidates) {
    throw new Error('No NPC villages available for this size');
  }

  const source = candidates[Math.floor(Math.random() * candidates.length)];
  database.transaction((tx) => sendNpcRaid(tx, source, targetTileId, mode));
  return { amount: source.amount, x: source.x, y: source.y };
});

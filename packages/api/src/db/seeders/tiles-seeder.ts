import { type PRNGFunction, prngMulberry32 } from 'ts-seedrandom';
import { z } from 'zod';
import type { Resource } from '@pillage-first/types/models/resource';
import {
  type ResourceFieldComposition,
  resourceFieldCompositionSchema,
} from '@pillage-first/types/models/resource-field-composition';
import type { Server } from '@pillage-first/types/models/server';
import { type Tile, tileTypeSchema } from '@pillage-first/types/models/tile';
import type { DbFacade } from '@pillage-first/utils/facades/database';
import {
  calculateGridLayout,
  encodeGraphicsProperty,
} from '@pillage-first/utils/map';
import {
  seededRandomArrayElement,
  seededRandomIntFromInterval,
} from '@pillage-first/utils/random';
import { numberSchema } from '../../utils/zod/primitive-schemas';
import { batchInsert } from '../utils/batch-insert';
import {
  type GeneratedOasisBonus,
  generateOasisBonusesForTiles,
} from '../utils/oasis-bonus-generator';

type TileModel = Pick<Tile, 'id' | 'type'> &
  Tile['coordinates'] & {
    resource_field_composition: ResourceFieldComposition | null;
    oasis_graphics: number | null;
  };

type PartialTileModel = Omit<TileModel, 'type'>;

type MaybeAssignedTileModel = TileModel | PartialTileModel;

const generateGrid = (server: Server): MaybeAssignedTileModel[] => {
  const { configuration } = server;

  const { halfSize, totalTiles, mapBorderThreshold } = calculateGridLayout(
    configuration.mapSize,
  );

  let xCoordinateCounter = -halfSize - 1;
  let yCoordinateCounter = halfSize;

  let tileId = 0;

  const tiles: MaybeAssignedTileModel[] = Array.from({ length: totalTiles });

  for (let i = 0; i < totalTiles; i += 1) {
    tileId += 1;
    xCoordinateCounter += 1;
    const x = xCoordinateCounter;
    const y = yCoordinateCounter;

    if (xCoordinateCounter === halfSize) {
      xCoordinateCounter = -halfSize - 1;
      yCoordinateCounter -= 1;
    }

    const distanceSquared = x ** 2 + y ** 2;

    // We intentionally skip these tiles, since we'll generate them dynamically. This saves on db space and improves query performance
    if (distanceSquared >= mapBorderThreshold) {
      continue;
    }

    // Initial user village
    if (x === 0 && y === 0) {
      tiles[i] = {
        id: tileId,
        x,
        y,
        type: 'free',
        resource_field_composition: '4446',
        oasis_graphics: null,
      } satisfies TileModel;
      continue;
    }

    tiles[i] = {
      id: tileId,
      x,
      y,
      resource_field_composition: null,
      oasis_graphics: null,
    } satisfies PartialTileModel;
  }

  // Filter out all the missing border tiles
  return tiles.filter(Boolean);
};

type GenerateOasisTileArgs = {
  tile: MaybeAssignedTileModel;
  oasisGroup: number;
  oasisGroupPosition: number[];
  preGeneratedResourceType?: Resource;
  prng: PRNGFunction;
};

const generateOasisTile = ({
  tile,
  oasisGroup,
  oasisGroupPosition,
  prng,
  preGeneratedResourceType,
}: GenerateOasisTileArgs): TileModel => {
  const oasisResource = (() => {
    if (preGeneratedResourceType) {
      return preGeneratedResourceType;
    }

    // We need to have double non-wheat resources, because you have a change to have a wheat oasis on non-wheat oasis (clay-wheat,...)
    return seededRandomArrayElement<Resource>(prng, [
      'wheat',
      'iron',
      'clay',
      'wood',
      'wood',
      'clay',
      'iron',
    ]);
  })();

  const [row, column] = oasisGroupPosition;

  // const oasisVariants = variantsByResourceAndShape[oasisResource][oasisGroup];
  // const variant = seededRandomArrayElement(prng, oasisVariants);
  const variant = 0;

  const encodedGraphics = encodeGraphicsProperty(
    oasisResource,
    oasisGroup,
    row,
    column,
    variant,
  );

  return {
    ...tile,
    type: 'oasis',
    oasis_graphics: encodedGraphics,
  } satisfies TileModel;
};

type Shape = { group: number; shape: number[] };

const generateShapedOasisFields = (
  server: Server,
  tiles: MaybeAssignedTileModel[],
): MaybeAssignedTileModel[] => {
  const prng = prngMulberry32(server.seed);

  const shapes: Shape[] = [
    {
      group: 1,
      shape: [2],
    },
    {
      group: 2,
      shape: [2, 2],
    },
    {
      group: 3,
      shape: [1, 1, 1],
    },
    {
      group: 4,
      shape: [3],
    },
  ];

  const shapesByResource: Record<Resource, Shape[]> = {
    wood: shapes,
    clay: shapes,
    iron: shapes,
    wheat: shapes,
  };

  const tilesByCoordinates = new Map<
    `${number}-${number}`,
    MaybeAssignedTileModel
  >(tiles.map((tile) => [`${tile.x}-${tile.y}`, tile]));

  tileLoop: for (const currentTile of tiles) {
    if (Object.hasOwn(currentTile, 'type')) {
      continue; // Skip already occupied tiles
    }

    const willTileBeOasis: boolean =
      seededRandomIntFromInterval(prng, 1, 20) === 1;

    if (!willTileBeOasis) {
      continue;
    }

    const { x, y } = currentTile;
    const resourceType: Resource = seededRandomArrayElement<Resource>(prng, [
      'wheat',
      'iron',
      'clay',
      'wood',
    ]);
    const { group: oasisGroup, shape: oasisShape } = seededRandomArrayElement(
      prng,
      shapesByResource[resourceType],
    );

    const tilesToUpdate: MaybeAssignedTileModel[] = [];
    const oasisGroupPositions: number[][] = [];

    for (let k = 0; k < oasisShape.length; k += 1) {
      const amountOfTiles = oasisShape[k];
      for (let j = 0; j < amountOfTiles; j += 1) {
        const key: `${number}-${number}` = `${x + j}-${y - k}`;
        const tile = tilesByCoordinates.get(key);

        if (!tile || Object.hasOwn(tile, 'type')) {
          continue tileLoop;
        }

        oasisGroupPositions.push([k, j]);
        tilesToUpdate.push(tile);
      }
    }

    for (const [index, tile] of tilesToUpdate.entries()) {
      const oasisTile = generateOasisTile({
        tile,
        oasisGroup,
        oasisGroupPosition: oasisGroupPositions[index],
        preGeneratedResourceType: resourceType,
        prng,
      });
      Object.assign(tile, oasisTile);
    }
  }

  return tiles;
};

const weightedResourceFieldComposition: [number, ResourceFieldComposition][] = [
  [1, '00018'],
  [2, '11115'],
  [4, '3339'],
  [7, '4437'],
  [10, '4347'],
  [13, '3447'],
  [21, '3456'],
  [29, '4356'],
  [37, '3546'],
  [45, '4536'],
  [53, '5346'],
  [61, '5436'],
];

const generateOccupiableTileType = (
  prng: PRNGFunction,
): ResourceFieldComposition => {
  const randomInt = seededRandomIntFromInterval(prng, 1, 90);

  for (const [weight, composition] of weightedResourceFieldComposition) {
    if (randomInt <= weight) {
      return composition;
    }
  }

  // Fallback for randomInt > all defined weights
  return '4446';
};

const assignOasisAndFreeTileComposition = (
  server: Server,
  tiles: MaybeAssignedTileModel[],
): TileModel[] => {
  const prng = prngMulberry32(server.seed);

  return tiles.map((tile): TileModel => {
    // 1. If it already has a type from previous steps, just return
    if (Object.hasOwn(tile, 'type')) {
      return tile as TileModel;
    }

    const willBeOasis = seededRandomIntFromInterval(prng, 1, 20) === 1;
    if (willBeOasis) {
      return generateOasisTile({
        tile,
        oasisGroup: 0,
        oasisGroupPosition: [0, 0],
        prng,
      });
    }

    // If it's not an oasis, generate a resource composition
    const resourceFieldComposition = generateOccupiableTileType(prng);

    return {
      ...tile,
      type: 'free',
      resource_field_composition: resourceFieldComposition,
    } satisfies TileModel;
  });
};

const guaranteedCropperTargets: [ResourceFieldComposition, number][] = [
  ['00018', 4],
  ['11115', 12],
  ['3339', 20],
];

// There should be at least some "good" croppers. This means 18c/15c/9c with 150% bonus.
const applyGuaranteedCropperCompositions = (
  server: Server,
  tiles: TileModel[],
): GeneratedOasisBonus[] => {
  const freeTiles: TileModel[] = [];
  const oasisBonusSourceTiles: { id: number; oasis_graphics: number }[] = [];
  const freeTilesByCoordinates = new Map<`${number}-${number}`, TileModel>();
  const oasisTilesById = new Map<number, TileModel>();
  const tileById = new Map<number, TileModel>();
  const nearbyWheatOasisCountByTileId = new Map<number, number>();
  const eligibleTileIds: number[] = [];
  const cropperTileIds = new Map<ResourceFieldComposition, Set<number>>();

  for (const [rfc] of guaranteedCropperTargets) {
    cropperTileIds.set(rfc, new Set<number>());
  }

  for (const tile of tiles) {
    if (tile.type === 'free') {
      freeTiles.push(tile);
      freeTilesByCoordinates.set(`${tile.x}-${tile.y}`, tile);
      tileById.set(tile.id, tile);
      continue;
    }

    oasisTilesById.set(tile.id, tile);

    oasisBonusSourceTiles.push({
      id: tile.id,
      oasis_graphics: tile.oasis_graphics!,
    });
  }

  // Tiles are in ascending ID order, which determines the seeded bonus rolls.
  const oasisBonuses = generateOasisBonusesForTiles(
    server,
    oasisBonusSourceTiles,
  );
  for (const { tileId, resource, bonus } of oasisBonuses) {
    if (resource !== 'wheat' || bonus !== 50) {
      continue;
    }

    const oasisTile = oasisTilesById.get(tileId)!;

    for (let x = oasisTile.x - 3; x <= oasisTile.x + 3; x += 1) {
      for (let y = oasisTile.y - 3; y <= oasisTile.y + 3; y += 1) {
        const tile = freeTilesByCoordinates.get(`${x}-${y}`);

        if (!tile) {
          continue;
        }

        nearbyWheatOasisCountByTileId.set(
          tile.id,
          (nearbyWheatOasisCountByTileId.get(tile.id) ?? 0) + 1,
        );
      }
    }
  }

  for (const { id, resource_field_composition } of freeTiles) {
    if ((nearbyWheatOasisCountByTileId.get(id) ?? 0) < 3) {
      continue;
    }

    const cropperTileIdSet = cropperTileIds.get(resource_field_composition!);

    if (cropperTileIdSet) {
      cropperTileIdSet.add(id);
      continue;
    }

    eligibleTileIds.push(id);
  }

  const prng = prngMulberry32(server.seed);

  for (const [rfc, targetCount] of guaranteedCropperTargets) {
    const tileIds = cropperTileIds.get(rfc)!;

    while (tileIds.size < targetCount && eligibleTileIds.length > 0) {
      const index = Math.floor(prng() * eligibleTileIds.length);
      const [id] = eligibleTileIds.splice(index, 1);
      tileIds.add(id);
      tileById.get(id)!.resource_field_composition = rfc;
    }
  }

  return oasisBonuses;
};

export const tilesSeeder = (
  database: DbFacade,
  server: Server,
): GeneratedOasisBonus[] => {
  const emptyTiles = generateGrid(server);
  const tilesWithShapedOasisFields = generateShapedOasisFields(
    server,
    emptyTiles,
  );
  const tiles = assignOasisAndFreeTileComposition(
    server,
    tilesWithShapedOasisFields,
  );
  const oasisBonuses = applyGuaranteedCropperCompositions(server, tiles);

  const rfcRows = database.selectObjects({
    sql: 'SELECT resource_field_composition, id FROM resource_field_composition_ids;',
    schema: z.strictObject({
      resource_field_composition: resourceFieldCompositionSchema,
      id: numberSchema,
    }),
  });

  const rfcs = Object.fromEntries(
    rfcRows.map((t) => [t.resource_field_composition, t.id]),
  );

  const tileTypeRows = database.selectObjects({
    sql: 'SELECT type, id FROM tile_type_ids;',
    schema: z.strictObject({
      type: tileTypeSchema,
      id: numberSchema,
    }),
  });

  const tileTypeIds = Object.fromEntries(
    tileTypeRows.map((t) => [t.type, t.id]),
  );

  const rows = tiles.map((tile) => {
    const { id, x, y, type, resource_field_composition, oasis_graphics } = tile;

    const rfcId = type === 'free' ? rfcs[resource_field_composition!] : null;

    return [id, x, y, tileTypeIds[type], rfcId, oasis_graphics];
  });

  batchInsert(
    database,
    'tiles',
    [
      'id',
      'x',
      'y',
      'type_id',
      'resource_field_composition_id',
      'oasis_graphics',
    ],
    rows,
  );

  return oasisBonuses;
};

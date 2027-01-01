import { selectResourceEffectsByTileIdQuery } from './effect-queries';

export const selectResourceSiteResourcesByTileIdQuery = `
  SELECT
    (${selectResourceEffectsByTileIdQuery}) AS effects,
    rs.updated_at AS last_updated_at,
    rs.wood AS wood,
    rs.clay AS clay,
    rs.iron AS iron,
    rs.wheat AS wheat
  FROM
    resource_sites rs
  WHERE
    rs.tile_id = $tile_id;
`;

export const updateResourceSiteResourcesByTileIdToValuesQuery = `
  UPDATE resource_sites
  SET
    wood = $wood,
    clay = $clay,
    iron = $iron,
    wheat = $wheat,
    updated_at = $updated_at
  WHERE tile_id = $tile_id;
`;

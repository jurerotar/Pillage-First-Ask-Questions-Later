export const selectPlayerFarmListsQuery = `
  SELECT
    fl.id,
    fl.name,
    fl.village_id AS villageId,
    (
      SELECT COUNT(DISTINCT tile_id)
      FROM farm_list_tiles
      WHERE farm_list_id = fl.id
      ) AS targetCount
  FROM
    farm_lists fl
      JOIN villages v ON v.id = fl.village_id
  WHERE
    v.player_id = $player_id;
`;

export const selectVillageFarmListsQuery = `
  SELECT
    id,
    name,
    village_id AS villageId,
    (SELECT COUNT(DISTINCT tile_id) FROM farm_list_tiles WHERE farm_list_id = id) AS targetCount
  FROM
    farm_lists
  WHERE
    village_id = $village_id;
`;

export const insertFarmListQuery = `
  INSERT INTO farm_lists (village_id, name)
  VALUES
    ($village_id, $name);
`;

export const selectFarmListQuery = `
  SELECT
    id,
    name,
    village_id AS villageId,
    (
      SELECT COUNT(DISTINCT tile_id)
      FROM farm_list_tiles
      WHERE farm_list_id = $farm_list_id
      ) AS targetCount
  FROM
    farm_lists
  WHERE
    id = $farm_list_id;
`;

export const selectFarmListTargetsQuery = `
  SELECT
    t.id AS tile_id,
    tti.type,
    t.x AS coordinates_x,
    t.y AS coordinates_y,
    v.name AS village_name,
    COALESCE(
      MAX(CASE WHEN ri.resource <> 'wheat' THEN ri.resource END),
      MAX(ri.resource)
    ) AS resource,
    CASE
      WHEN COUNT(o.id) = 1 AND MAX(o.bonus) = 25 THEN 1
      WHEN COUNT(o.id) = 2 AND MIN(o.bonus) = 25 AND MAX(o.bonus) = 25 THEN 2
      WHEN COUNT(o.id) = 1 AND MAX(o.bonus) = 50 THEN 3
      ELSE NULL
    END AS bonus_type,
    (
      SELECT json_group_object(ui.unit, troops.amount)
      FROM
        farm_list_tiles troops
          JOIN unit_ids ui ON ui.id = troops.unit_id
      WHERE
        troops.farm_list_id = $farm_list_id
        AND troops.tile_id = flt.tile_id
    ) AS troops
  FROM
    (
      SELECT DISTINCT tile_id
      FROM farm_list_tiles
      WHERE farm_list_id = $farm_list_id
    ) flt
      JOIN tiles t ON t.id = flt.tile_id
      JOIN tile_type_ids tti ON tti.id = t.type_id
      LEFT JOIN villages v ON v.tile_id = t.id
      LEFT JOIN oasis o ON o.tile_id = t.id
      LEFT JOIN resource_ids ri ON ri.id = o.resource_id
  GROUP BY
    flt.tile_id
  ORDER BY
    flt.tile_id;
`;

export const deleteFarmListQuery = `
  DELETE
  FROM
    farm_lists
  WHERE
    id = $farm_list_id;
`;

export const selectFarmListTileCountQuery = `
  SELECT COUNT(DISTINCT tile_id)
  FROM
    farm_list_tiles
  WHERE
    farm_list_id = $farm_list_id;
`;

export const insertFarmListTileQuery = `
  INSERT INTO farm_list_tiles (farm_list_id, tile_id, unit_id, amount)
  SELECT $farm_list_id, $tile_id, ui.id, troop.value
  FROM
    json_each($troops) troop
      JOIN unit_ids ui ON ui.unit = troop.key;
`;

export const selectIsTileInFarmListQuery = `
  SELECT EXISTS (
    SELECT 1
    FROM farm_list_tiles
    WHERE farm_list_id = $farm_list_id
      AND tile_id = $tile_id
  );
`;

export const deleteFarmListTileQuery = `
  DELETE
  FROM
    farm_list_tiles
  WHERE
    farm_list_id = $farm_list_id
    AND tile_id = $tile_id;
`;

export const deletePlayerFarmListTileQuery = `
  DELETE
  FROM
    farm_list_tiles
  WHERE
    tile_id = $tile_id
    AND EXISTS (
      SELECT 1
      FROM
        farm_lists fl
      WHERE
        fl.id = farm_list_tiles.farm_list_id
        AND EXISTS (
          SELECT 1
          FROM villages v
          WHERE v.id = fl.village_id
            AND v.player_id = $player_id
        )
    );
`;

export const selectFarmListNameQuery = `
  SELECT name
  FROM
    farm_lists
  WHERE
    id = $farm_list_id;
`;

export const selectLastInsertedRowIdQuery = `
  SELECT last_insert_rowid();
`;

export const insertClonedFarmListTilesQuery = `
  INSERT INTO farm_list_tiles (farm_list_id, tile_id, unit_id, amount)
  SELECT $cloned_farm_list_id, tile_id, unit_id, amount
  FROM
    farm_list_tiles
  WHERE
    farm_list_id = $farm_list_id;
`;

export const updateFarmListNameQuery = `
  UPDATE farm_lists
  SET
    name = $name
  WHERE
    id = $farm_list_id;
`;

export const updateFarmListVillageQuery = `
  UPDATE farm_lists
  SET
    village_id = $village_id
  WHERE
    id = $farm_list_id;
`;

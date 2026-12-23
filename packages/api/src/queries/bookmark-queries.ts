export const selectVillageBookmarksQuery = `
  SELECT bi.building AS building_id, COALESCE(b.tab_name, 'default') AS tab_name
  FROM building_ids bi
  LEFT JOIN bookmarks b ON b.building_id = bi.id AND b.village_id = $village_id;
`;

export const deleteVillageBookmarkQuery = `
  DELETE FROM bookmarks
  WHERE village_id = $village_id
    AND building_id = (SELECT id FROM building_ids WHERE building = $building_id);
`;

export const updateVillageBookmarkTabQuery = `
  INSERT INTO bookmarks (village_id, building_id, tab_name)
  SELECT $village_id, id, $tab_name
  FROM building_ids
  WHERE building = $building_id
  ON CONFLICT(village_id, building_id) DO UPDATE SET tab_name = excluded.tab_name;
`;

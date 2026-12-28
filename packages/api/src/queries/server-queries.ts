export const selectServerQuery = `
  SELECT
    id,
    version,
    name,
    slug,
    created_at,
    seed,
    speed,
    culture_points_requirement_speed,
    map_size,
    player_name,
    player_tribe
  FROM
    servers;
`;

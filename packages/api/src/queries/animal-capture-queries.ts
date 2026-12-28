export const insertHuntingCaptureHistoryQuery = `
  INSERT INTO hunting_capture_history (player_id, unit_id, amount)
  SELECT
    $player_id,
    ui.id,
    captured.value
  FROM
    json_each($amounts) AS captured
      JOIN unit_ids ui ON ui.unit = captured.key
  WHERE TRUE
  ON CONFLICT (player_id, unit_id) DO UPDATE SET
    amount = hunting_capture_history.amount + EXCLUDED.amount;
`;

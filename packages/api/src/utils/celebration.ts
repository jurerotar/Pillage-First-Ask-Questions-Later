import { celebrationSchema } from '@pillage-first/types/models/celebration';
import type { DbFacade } from '@pillage-first/utils/facades/database';

export const getActiveCelebration = (
  database: DbFacade,
  villageId: number,
  now: number,
) => {
  return (
    database.selectObject({
      sql: `
      SELECT celebration_type AS celebrationType, celebration_ends_at AS endsAt
      FROM villages
      WHERE id = $village_id AND celebration_ends_at > $now;
    `,
      bind: { $village_id: villageId, $now: now },
      schema: celebrationSchema,
    }) ?? null
  );
};

import type { DbFacade } from '@pillage-first/utils/facades/database';

export const cancelUnitResearchEvents = (
  database: DbFacade,
  villageId: number,
) => {
  database.exec({
    sql: "DELETE FROM events WHERE village_id = $village_id AND type = 'unitResearch'",
    bind: { $village_id: villageId },
  });
};

export const cancelUnitImprovementEvents = (
  database: DbFacade,
  villageId: number,
) => {
  database.exec({
    sql: "DELETE FROM events WHERE village_id = $village_id AND type = 'unitImprovement'",
    bind: { $village_id: villageId },
  });
};

export const deleteUnitResearch = (database: DbFacade, villageId: number) => {
  database.exec({
    sql: 'DELETE FROM unit_research WHERE village_id = $village_id',
    bind: { $village_id: villageId },
  });
};

export const cleanUpVillage = (database: DbFacade, villageId: number) => {
  cancelUnitResearchEvents(database, villageId);
  cancelUnitImprovementEvents(database, villageId);
  deleteUnitResearch(database, villageId);
};

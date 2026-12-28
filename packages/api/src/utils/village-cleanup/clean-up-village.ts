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

export const cancelTroopTrainingEvents = (tx: DbFacade, villageId: number) => {
  const bind = { $village_id: villageId };

  // The history trigger counts every deleted troopTraining row as a completed unit.
  // Mark cancellations before deleting them in the same transaction.
  tx.exec({
    sql: `
      UPDATE events SET type = 'cancelledTroopTraining'
      WHERE village_id = $village_id AND type = 'troopTraining'
    `,
    bind,
  });

  tx.exec({
    sql: "DELETE FROM events WHERE village_id = $village_id AND type = 'cancelledTroopTraining'",
    bind,
  });
};

export const deleteUnitResearch = (database: DbFacade, villageId: number) => {
  database.exec({
    sql: 'DELETE FROM unit_research WHERE village_id = $village_id',
    bind: { $village_id: villageId },
  });
};

export const deleteWoundedTroops = (database: DbFacade, villageId: number) => {
  database.exec({
    sql: 'DELETE FROM wounded_troops WHERE village_id = $village_id',
    bind: { $village_id: villageId },
  });
};

export const cleanUpVillage = (database: DbFacade, villageId: number) => {
  cancelUnitResearchEvents(database, villageId);
  cancelUnitImprovementEvents(database, villageId);
  cancelTroopTrainingEvents(database, villageId);
  deleteUnitResearch(database, villageId);
  deleteWoundedTroops(database, villageId);
};

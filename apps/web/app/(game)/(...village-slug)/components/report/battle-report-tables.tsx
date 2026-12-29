import { use } from 'react';
import type { CombatDto } from '@pillage-first/types/dtos/combat';
import { BattleParticipantTable } from 'app/(game)/(...village-slug)/components/report/battle-participant-table';
import { BattleStatisticsTable } from 'app/(game)/(...village-slug)/components/report/battle-statistics-table';
import type { BattleReport } from 'app/(game)/(...village-slug)/components/report/report';
import { ReportContext } from 'app/(game)/(...village-slug)/components/report/report';

export const BattleReportTables = () => {
  const { report: _report } = use(ReportContext);
  const report = _report as BattleReport | CombatDto;
  const participants =
    'playerRole' in report
      ? {
          attacker: { troops: report.battle.attacker },
          defender: { troops: report.battle.defender },
          reinforcements: report.battle.defender.reinforcements.map(
            ({ id, ...troops }) => ({ key: id, participant: { troops } }),
          ),
        }
      : {
          attacker: report.battle.attacker,
          defender: report.battle.defender,
          reinforcements: report.battle.defender.reinforcements.map(
            (participant) => ({ key: participant.troops.id, participant }),
          ),
        };

  return (
    <>
      <BattleParticipantTable
        participant={participants.attacker}
        participantRole="attacker"
      />
      <BattleParticipantTable
        participant={participants.defender}
        participantRole="defender"
      />
      {participants.reinforcements.map(({ key, participant }) => (
        <BattleParticipantTable
          key={key}
          participant={participant}
          participantRole="reinforcement"
        />
      ))}
      <BattleStatisticsTable />
    </>
  );
};

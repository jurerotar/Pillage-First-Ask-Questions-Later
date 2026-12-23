import { use } from 'react';
import { useTranslation } from 'react-i18next';
import { Bookmark } from 'app/(game)/(village-slug)/(village)/(...building-field-id)/components/building-tabs/bookmark';
import { CombatSimulatorAttackerControlsRow } from 'app/(game)/(village-slug)/(village)/(...building-field-id)/components/building-tabs/rally-point/components/simulator/components/combat-simulator-attacker-controls-row';
import { CombatSimulatorDefenderControlsRow } from 'app/(game)/(village-slug)/(village)/(...building-field-id)/components/building-tabs/rally-point/components/simulator/components/combat-simulator-defender-controls-row';
import { CombatSimulatorReinforcementsControlsRows } from 'app/(game)/(village-slug)/(village)/(...building-field-id)/components/building-tabs/rally-point/components/simulator/components/combat-simulator-reinforcements-controls-rows';
import { CombatSimulatorReport } from 'app/(game)/(village-slug)/(village)/(...building-field-id)/components/building-tabs/rally-point/components/simulator/components/combat-simulator-report';
import { CombatSimulatorContext } from 'app/(game)/(village-slug)/(village)/(...building-field-id)/components/building-tabs/rally-point/components/simulator/providers/combat-simulator-context';
import { CombatSimulatorProvider } from 'app/(game)/(village-slug)/(village)/(...building-field-id)/components/building-tabs/rally-point/components/simulator/providers/combat-simulator-provider';
import {
  Section,
  SectionContent,
} from 'app/(game)/(village-slug)/components/building-layout';
import { InformationPopover } from 'app/(game)/components/information-popover';
import { SectionHeader } from 'app/(game)/components/section-header';
import { Text } from 'app/components/text';

const RallyPointSimulatorContent = () => {
  const { t } = useTranslation();
  const { state } = use(CombatSimulatorContext)!;
  const playerIsAttacker = state.playerRole === 'attacker';
  const isOasis = state.defender.tribe === 'nature';
  const defenderTitle = isOasis
    ? t('Oasis')
    : playerIsAttacker
      ? t('Defender')
      : t('You (Defender)');

  return (
    <Section>
      <SectionContent>
        <SectionHeader title={<Text as="h2">{t('Simulator')}</Text>}>
          <Bookmark tab="simulator" />
          <InformationPopover ariaLabel={t('Simulator')}>
            <Text>
              {t(
                'Use the simulator to estimate battle outcomes before sending troops. Results depend on the units, defenses, bonuses, and wall levels you enter.',
              )}
            </Text>
            <Text
              as="p"
              className="mt-2"
            >
              <strong>{t('Attack')}</strong>
            </Text>
            <Text as="p">
              {t(
                'The weaker side loses all its fighting troops. Rams can damage walls and catapults can damage buildings.',
              )}
            </Text>
            <Text
              as="p"
              className="mt-2"
            >
              <strong>{t('Raid')}</strong>
            </Text>
            <Text as="p">
              {t(
                'Both sides can have survivors. Your troops can loot resources, but rams and catapults cause no damage to walls or buildings.',
              )}
            </Text>
          </InformationPopover>
        </SectionHeader>
      </SectionContent>
      <SectionContent>
        <CombatSimulatorAttackerControlsRow
          title={playerIsAttacker ? t('You (Attacker)') : t('Attacker')}
        />
        <CombatSimulatorDefenderControlsRow title={defenderTitle} />
        <CombatSimulatorReinforcementsControlsRows />
        <CombatSimulatorReport />
      </SectionContent>
    </Section>
  );
};

export const RallyPointSimulator = () => {
  return (
    <CombatSimulatorProvider>
      <RallyPointSimulatorContent />
    </CombatSimulatorProvider>
  );
};

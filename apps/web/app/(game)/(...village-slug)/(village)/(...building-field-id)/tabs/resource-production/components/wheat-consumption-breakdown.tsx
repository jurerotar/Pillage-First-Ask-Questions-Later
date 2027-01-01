import { useTranslation } from 'react-i18next';
import {
  getOasisConsumption,
  getReinforcementConsumption,
} from 'app/(game)/(...village-slug)/(village)/(...building-field-id)/tabs/resource-production/utils/wheat-consumption';
import {
  OverflowContainer,
  SectionContent,
} from 'app/(game)/(...village-slug)/components/building-layout';
import { useCurrentVillage } from 'app/(game)/(...village-slug)/hooks/current-village/use-current-village';
import { useVillageTroops } from 'app/(game)/(...village-slug)/hooks/troops/use-village-troops';
import { Text } from 'app/components/text';
import {
  Table,
  TableBody,
  TableCell,
  TableHeader,
  TableHeaderCell,
  TableRow,
} from 'app/components/ui/table';

type WheatConsumptionBreakdownProps = {
  populationConsumption: number;
  troopConsumption: number;
  unitWheatConsumptionModifier: number;
};

export const WheatConsumptionBreakdown = ({
  populationConsumption,
  troopConsumption,
  unitWheatConsumptionModifier,
}: WheatConsumptionBreakdownProps) => {
  const { t } = useTranslation();
  const { currentVillage } = useCurrentVillage();
  const { villageTroops, sentReinforcements } = useVillageTroops();

  const reinforcementConsumption = getReinforcementConsumption(
    villageTroops,
    currentVillage.tileId,
    unitWheatConsumptionModifier,
  );

  const oasisTroopConsumption = getOasisConsumption(
    sentReinforcements,
    unitWheatConsumptionModifier,
  );

  const stationedTroopConsumption =
    troopConsumption - reinforcementConsumption - oasisTroopConsumption;

  const rows = [
    {
      label: t('Buildings (population)'),
      amount: populationConsumption,
    },
    {
      label: t('Stationed troops'),
      amount: stationedTroopConsumption,
    },
    {
      label: t('Reinforcements stationed here'),
      amount: reinforcementConsumption,
    },
    {
      label: t('Troops stationed at oases'),
      amount: oasisTroopConsumption,
    },
  ];

  return (
    <SectionContent>
      <Text as="h2">{t('Wheat consumption')}</Text>
      <OverflowContainer>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHeaderCell>
                <Text>{t('Source')}</Text>
              </TableHeaderCell>
              <TableHeaderCell>
                <Text>{t('Amount')}</Text>
              </TableHeaderCell>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map(({ label, amount }) => (
              <TableRow key={label}>
                <TableCell>
                  <Text>{label}</Text>
                </TableCell>
                <TableCell>
                  <Text>{amount === 0 ? 0 : -amount}</Text>
                </TableCell>
              </TableRow>
            ))}
            <TableRow className="font-medium">
              <TableCell>
                <Text>{t('Total consumption')}</Text>
              </TableCell>
              <TableCell>
                <Text>{-(populationConsumption + troopConsumption)}</Text>
              </TableCell>
            </TableRow>
          </TableBody>
        </Table>
      </OverflowContainer>
    </SectionContent>
  );
};

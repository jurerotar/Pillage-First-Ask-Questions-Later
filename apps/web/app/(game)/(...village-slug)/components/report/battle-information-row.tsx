import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { CapturedAnimals } from 'app/(game)/(...village-slug)/components/captured-animals';
import type { BattleReport } from 'app/(game)/(...village-slug)/components/report/report';
import { ReportItem } from 'app/(game)/(...village-slug)/components/report/report-item';
import { SiegeResultInformation } from 'app/(game)/(...village-slug)/components/report/siege-result-information';
import { UnitTableContentRow } from 'app/(game)/(...village-slug)/components/unit-table';
import { useIntl } from 'app/hooks/use-intl';

type BattleInformationRowProps = {
  outcome: BattleReport['battle']['outcome'];
  siegeResults: BattleReport['battle']['siegeResults'];
};

export const BattleInformationRow = ({
  outcome,
  siegeResults,
}: BattleInformationRowProps) => {
  const { formatNumber } = useIntl();
  const { t } = useTranslation();

  if (siegeResults === null) {
    return null;
  }

  const entries = new Map<string, ReactNode>();

  for (const [index, result] of siegeResults.entries()) {
    // Results are an immutable ordered list; identical hits must remain separate.
    entries.set(`siege:${index}`, <SiegeResultInformation result={result} />);
  }

  if (
    !outcome.conquest?.succeeded &&
    outcome.loyaltyBefore !== null &&
    outcome.loyaltyAfter !== null
  ) {
    entries.set(
      'loyalty',
      <>
        {t('Loyalty')}: {outcome.loyaltyBefore}% → {outcome.loyaltyAfter}%
      </>,
    );
  }

  if (outcome.conquest?.succeeded) {
    entries.set(
      'conquest',
      outcome.conquest.target === 'oasis'
        ? t('The oasis was occupied.')
        : t('The village was occupied.'),
    );
  } else if (outcome.conquest !== null) {
    entries.set(
      'conquest',
      <>
        {outcome.conquest.target === 'oasis'
          ? t('Oasis capture')
          : t('Village conquest')}
        : {t('Unsuccessful')}
        {outcome.conquest.failureReason !== null && (
          <span>{`. ${t(`REPORTS.CONQUEST_FAILURE_REASONS.${outcome.conquest.failureReason}`)}`}</span>
        )}
      </>,
    );
  }

  if (outcome.villageDestroyed) {
    entries.set('village-destroyed', t('The village was destroyed.'));
  }

  if (outcome.rescuedUnits !== null && outcome.rescuedUnits.length > 0) {
    let totalFreed = 0;
    let totalDied = 0;

    for (const unit of outcome.rescuedUnits) {
      totalFreed += unit.amountFreed;
      totalDied += unit.amountDied;
    }

    entries.set(
      'rescued-units',
      t(
        '{{freed}} freed, {{died}} died during rescue, {{returning}} returning home',
        {
          freed: formatNumber(totalFreed),
          died: formatNumber(totalDied),
          returning: formatNumber(totalFreed - totalDied),
        },
      ),
    );
  }

  if (outcome.capturedAnimals !== null && outcome.capturedAnimals.length > 0) {
    entries.set(
      'captured-animals',
      <div className="flex flex-wrap items-center gap-2">
        <span>{t('Animals captured')}:</span>
        <CapturedAnimals animals={outcome.capturedAnimals} />
      </div>,
    );
  }

  for (const { itemId, amount } of outcome.stolenItems ?? []) {
    entries.set(
      `item:${itemId}`,
      <>
        {t('Items stolen')}:{' '}
        <ReportItem
          itemId={itemId}
          itemAmount={amount}
        />
      </>,
    );
  }

  if (entries.size === 0) {
    return null;
  }

  return (
    <UnitTableContentRow label={t('Information')}>
      <div className="flex flex-col gap-1 text-sm">
        {Array.from(entries, ([key, entry]) => (
          <div key={key}>{entry}</div>
        ))}
      </div>
    </UnitTableContentRow>
  );
};

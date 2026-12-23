import { useTranslation } from 'react-i18next';
import { prngMulberry32 } from 'ts-seedrandom';
import { getAdventurePointTimings } from '@pillage-first/game-assets/utils/adventures';
import { seededRandomIntFromInterval } from '@pillage-first/utils/random';
import { useAdventuresActionsErrorBag } from 'app/(game)/(village-slug)/(hero)/components/hooks/use-adventures-actions-error-bag';
import {
  Section,
  SectionContent,
} from 'app/(game)/(village-slug)/components/building-layout';
import { Countdown } from 'app/(game)/(village-slug)/components/countdown';
import { ErrorBag } from 'app/(game)/(village-slug)/components/error-bag';
import { useHeroAdventures } from 'app/(game)/(village-slug)/hooks/use-hero-adventures';
import { useServer } from 'app/(game)/(village-slug)/hooks/use-server';
import { InformationPopover } from 'app/(game)/components/information-popover';
import { SectionHeader } from 'app/(game)/components/section-header';
import { Text } from 'app/components/text';
import { Button } from 'app/components/ui/button';
import { useIntl } from 'app/hooks/use-intl';
import {
  type FormatDurationOptions,
  formatDuration,
  formatTime,
} from 'app/utils/time';

const ageFormatOptions: FormatDurationOptions = {
  omitZeroSeconds: true,
  spellOutDays: true,
};
const intervalFormatOptions: FormatDurationOptions = {
  largestUnit: 'hours',
  omitZeroSeconds: true,
};

export const HeroAdventures = () => {
  const { t } = useTranslation();
  const intl = useIntl();
  const { server } = useServer();
  const { available, completed, nextAvailableAt, startAdventure } =
    useHeroAdventures();
  const { errorBag } = useAdventuresActionsErrorBag();

  const canStartAdventure = errorBag.length === 0;

  const {
    seed,
    configuration: { speed },
  } = server;

  const {
    weekDuration,
    monthDuration,
    firstPhaseDuration,
    secondPhaseDuration,
    thirdPhaseDuration,
  } = getAdventurePointTimings(speed);
  const firstWeek = formatDuration(weekDuration, intl, ageFormatOptions);
  const firstMonth = formatDuration(monthDuration, intl, ageFormatOptions);

  const adventurePrng = prngMulberry32(`${seed}${completed}`);

  const adventureDuration = Math.round(
    (seededRandomIntFromInterval(adventurePrng, 8 * 60, 12 * 60) * 1000) /
      speed,
  );

  return (
    <Section>
      <SectionContent>
        <SectionHeader title={<Text as="h2">{t('Adventures')}</Text>}>
          <InformationPopover ariaLabel={t('Adventures')}>
            <Text>
              {t('Your hero is eager to explore and bring back rewards.')}
            </Text>
            <Text>
              {t(
                'Adventures cost 5% health, but protective gear can reduce this loss.',
              )}
            </Text>
            <ul className="mt-2 list-disc space-y-1 pl-4">
              <li>
                {t(
                  'During the first {{age}}, earn 1 adventure point every {{interval}}.',
                  {
                    age: firstWeek,
                    interval: formatDuration(
                      firstPhaseDuration,
                      intl,
                      intervalFormatOptions,
                    ),
                  },
                )}
              </li>
              <li>
                {t(
                  'From {{startAge}} to {{endAge}}, earn 1 adventure point every {{interval}}.',
                  {
                    startAge: firstWeek,
                    endAge: firstMonth,
                    interval: formatDuration(
                      secondPhaseDuration,
                      intl,
                      intervalFormatOptions,
                    ),
                  },
                )}
              </li>
              <li>
                {t(
                  'From {{age}} onward, each new interval grants 1 adventure point after {{interval}}.',
                  {
                    age: firstMonth,
                    interval: formatDuration(
                      thirdPhaseDuration,
                      intl,
                      intervalFormatOptions,
                    ),
                  },
                )}
              </li>
            </ul>
          </InformationPopover>
        </SectionHeader>
        <Text>
          {completed === 0
            ? t('Your hero has not completed any adventures yet.')
            : t('Your hero has already completed {{count}} adventures.', {
                count: completed,
              })}
        </Text>
      </SectionContent>
      <SectionContent>
        <Text className="font-medium">
          {t(
            'You have enough adventure points for {{count}} adventures. You will receive your next adventure point in ',
            { count: available },
          )}
          <Countdown endsAt={nextAvailableAt} />.
        </Text>
        <Text className="font-medium">
          {t('You estimate next adventure will take {{duration}}.', {
            duration: formatTime(adventureDuration),
          })}
        </Text>
      </SectionContent>
      <SectionContent>
        <Button
          disabled={!canStartAdventure}
          onClick={() => startAdventure()}
          size="fit"
        >
          {t('Start adventure')}
        </Button>
        <ErrorBag errorBag={errorBag} />
      </SectionContent>
    </Section>
  );
};

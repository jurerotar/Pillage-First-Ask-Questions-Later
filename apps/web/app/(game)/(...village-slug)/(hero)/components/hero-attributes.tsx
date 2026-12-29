import { useMemo, useState } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { FaHome } from 'react-icons/fa';
import { FaStar } from 'react-icons/fa6';
import { LuMinus, LuPlus } from 'react-icons/lu';
import { Link } from 'react-router';
import {
  calculateHeroAttributePoints,
  calculateHeroLevel,
} from '@pillage-first/game-assets/utils/hero';
import type { HeroResourceToProduce } from '@pillage-first/types/models/hero';
import { HeroRevival } from 'app/(game)/(...village-slug)/(hero)/components/hero-revival';
import {
  allocateHeroAttributePoints,
  getHeroAllocationStats,
} from 'app/(game)/(...village-slug)/(hero)/components/utils/hero-attribute-points';
import {
  Section,
  SectionContent,
} from 'app/(game)/(...village-slug)/components/building-layout';
import { useCurrentVillage } from 'app/(game)/(...village-slug)/hooks/current-village/use-current-village';
import { useHero } from 'app/(game)/(...village-slug)/hooks/hero/use-hero';
import { useGameNavigation } from 'app/(game)/(...village-slug)/hooks/routes/use-game-navigation';
import { usePlayerVillageListing } from 'app/(game)/(...village-slug)/hooks/use-player-village-listing';
import { useServer } from 'app/(game)/(...village-slug)/hooks/use-server';
import { useTribe } from 'app/(game)/(...village-slug)/hooks/use-tribe';
import { InformationPopover } from 'app/(game)/components/information-popover';
import { SectionHeader } from 'app/(game)/components/section-header';
import { Icon } from 'app/components/icon';
import { Text } from 'app/components/text';
import { Button } from 'app/components/ui/button';
import { Progress } from 'app/components/ui/progress';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from 'app/components/ui/select';
import { Slider } from 'app/components/ui/slider';

// t('attackPower')
// t('resourceProduction')
// t('attackBonus')
// t('defenceBonus')

type StatValueProps = {
  value: number;
  gain: number;
  percentage?: boolean;
};

const StatValue = ({ value, gain, percentage = false }: StatValueProps) => {
  const { i18n } = useTranslation();

  const format = (amount: number) => {
    return percentage
      ? `${amount.toFixed(1)}%`
      : amount.toLocaleString(i18n.language);
  };

  return (
    <span>
      {format(value)}
      {gain > 0 && (
        <span className="text-success whitespace-nowrap">{` (+${format(gain)})`}</span>
      )}
    </span>
  );
};

export const HeroAttributes = () => {
  const { t, i18n } = useTranslation();
  const {
    hero,
    isHeroAlive,
    updateHeroAttributes,
    updateHeroResourceToProduce,
  } = useHero();
  const { server } = useServer();
  const { currentVillage } = useCurrentVillage();
  const tribe = useTribe();
  const { playerVillages } = usePlayerVillageListing();
  const { getNewVillageUrl } = useGameNavigation();

  const heroHomeVillage = playerVillages.find(({ id }) => {
    return hero.villageId === id;
  })!;
  const isHeroHomeVillageCurrent = currentVillage.id === hero.villageId;

  const { stats, selectableAttributes, resourceToProduce } = hero;
  const {
    experience,
    health,
    attackPower: baseAttackPower,
    experienceModifier,
    healthRegeneration,
    damageReduction,
    speed,
    natarianAttackBonus,
  } = stats;

  const { level, currentLevelExp, expToNextLevel, percentToNextLevel } =
    calculateHeroLevel(experience);
  const earnedXp = experience - currentLevelExp;
  const requiredXp = earnedXp + expToNextLevel;
  const gameWorldSpeed = server.configuration.speed;
  const effectiveHealthRegeneration = healthRegeneration * gameWorldSpeed;
  const [attributes, setAttributes] = useState(selectableAttributes);

  const totalSpentPoints = useMemo(() => {
    let total = 0;

    for (const attribute of Object.values(attributes)) {
      total += attribute;
    }

    return total;
  }, [attributes]);

  const initialSpentPoints = useMemo(() => {
    let total = 0;

    for (const attribute of Object.values(selectableAttributes)) {
      total += attribute;
    }

    return total;
  }, [selectableAttributes]);

  const availableAttributePoints = calculateHeroAttributePoints(level);
  const isLevelUpAvailable = availableAttributePoints > totalSpentPoints;
  const freePoints = availableAttributePoints - totalSpentPoints;

  const allocationStats = getHeroAllocationStats({
    tribe,
    savedStrength: baseAttackPower,
    saved: selectableAttributes,
    allocation: attributes,
    gameWorldSpeed,
  });

  const handleAttributeChange = (
    key: keyof typeof selectableAttributes,
    value: number | ((current: number) => number),
  ) => {
    setAttributes((prev) =>
      allocateHeroAttributePoints(
        prev,
        selectableAttributes,
        availableAttributePoints,
        key,
        typeof value === 'function' ? value(prev[key]) : value,
      ),
    );
  };

  return (
    <Section>
      <SectionContent>
        <SectionHeader title={<Text as="h2">{t('Attributes')}</Text>}>
          <InformationPopover ariaLabel={t('Attributes')}>
            <Text>
              {t(
                'You can improve your hero by gaining experience and leveling up, which will give you ability points to spend on different attributes.',
              )}
            </Text>
            <Text className="mt-2">
              <strong>{t('Strength')}</strong> -{' '}
              {t(
                "Your hero's starting power, allocated strength points and equipment.",
              )}
            </Text>
            <Text className="mt-2">
              <strong>{t('attackPower')}</strong> -{' '}
              {t(
                'Strength with the attack bonus applied. Applies during offensive battles.',
              )}
            </Text>
            <Text className="mt-2">
              <strong>{t('Defence power')}</strong> -{' '}
              {t(
                'Strength with the defence bonus applied. Applies during defensive battles.',
              )}
            </Text>
          </InformationPopover>
        </SectionHeader>
      </SectionContent>
      <SectionContent>
        <div className="inline-flex gap-2 items-center font-medium">
          <FaStar className="size-5" />
          <Text>{t('Your hero is level {{level}}.', { level })}</Text>
        </div>
        <div className="inline-flex gap-2 items-center font-medium">
          <FaHome className="size-6 min-w-6" />
          <span>
            {isHeroHomeVillageCurrent && (
              <span>
                {t(
                  "Your hero's home village is set to the current village. Should your hero die, it can only be revived from here.",
                )}
              </span>
            )}
            {!isHeroHomeVillageCurrent && (
              <span>
                <Trans
                  i18nKey="Your hero's home village is set to <villageLink>{{name}}</villageLink>. Should your hero die, it can only be revived from its home village."
                  values={{ name: heroHomeVillage.name }}
                  components={{
                    villageLink: (
                      <Link
                        className="text-link font-medium"
                        to={getNewVillageUrl(heroHomeVillage.slug)}
                      />
                    ),
                  }}
                />
              </span>
            )}
          </span>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div className="flex min-w-0 flex-col justify-between gap-2">
            <div className="flex flex-col">
              <Text className="text-xs font-medium text-muted-foreground uppercase">
                {t('Health')}
              </Text>
              <Text className="font-medium">{health}%</Text>
            </div>
            <Progress
              value={health}
              className="border border-[#506d00] bg-background [&_[data-slot=progress-indicator]]:bg-[linear-gradient(#c7e94f,#c7e94f_40%,#506d00)] h-2.5"
            />
          </div>
          <div className="flex min-w-0 flex-col justify-between gap-2">
            <div className="flex flex-col">
              <Text className="text-xs font-medium text-muted-foreground uppercase">
                {t('Experience')}
              </Text>
              <Text className="font-medium">
                {earnedXp.toLocaleString(i18n.language)}/
                {requiredXp.toLocaleString(i18n.language)} ({percentToNextLevel}
                %)
              </Text>
            </div>
            <Progress
              value={percentToNextLevel}
              className="border border-[#0d648e] bg-background [&_[data-slot=progress-indicator]]:bg-[linear-gradient(#b1e4ff,#24b4fd_60%,#1271a2)] h-2.5"
            />
          </div>
          <div className="flex flex-col">
            <Text className="text-xs font-medium text-muted-foreground uppercase">
              {t('attackPower')}
            </Text>
            <Text className="font-medium">
              <StatValue {...allocationStats.attack} />
            </Text>
          </div>
          <div className="flex flex-col">
            <Text className="text-xs font-medium text-muted-foreground uppercase">
              {t('Defence power')}
            </Text>
            <Text className="font-medium">
              <StatValue {...allocationStats.defence} />
            </Text>
          </div>
          <div className="flex flex-col">
            <Text className="text-xs font-medium text-muted-foreground uppercase">
              {t('Strength')}
            </Text>
            <Text className="font-medium">
              <StatValue {...allocationStats.strength} />
            </Text>
          </div>
          <div className="flex flex-col">
            <Text className="text-xs font-medium text-muted-foreground uppercase">
              {t('Experience modifier')}
            </Text>
            <Text className="font-medium">{experienceModifier}%</Text>
          </div>
          <div className="flex flex-col">
            <Text className="text-xs font-medium text-muted-foreground uppercase">
              {t('Health regeneration')}
            </Text>
            <Text className="font-medium">
              {effectiveHealthRegeneration}% / {t('day')}
            </Text>
          </div>
          <div className="flex flex-col">
            <Text className="text-xs font-medium text-muted-foreground uppercase">
              {t('Damage reduction')}
            </Text>
            <Text className="font-medium">
              {damageReduction} / {t('battle')}
            </Text>
          </div>
          <div className="flex flex-col">
            <Text className="text-xs font-medium text-muted-foreground uppercase">
              {t('Speed')}
            </Text>
            <Text className="font-medium">
              {speed} / {t('fields per hour')}
            </Text>
          </div>
          <div className="flex flex-col">
            <Text className="text-xs font-medium text-muted-foreground uppercase">
              {t('Attack bonus against Natarians')}
            </Text>
            <Text className="font-medium">{natarianAttackBonus}%</Text>
          </div>
          <div className="flex flex-col">
            <Text className="text-xs font-medium text-muted-foreground uppercase">
              {t('Attack bonus')}
            </Text>
            <Text className="font-medium">
              <StatValue
                {...allocationStats.attackBonus}
                percentage
              />
            </Text>
          </div>
          <div className="flex flex-col">
            <Text className="text-xs font-medium text-muted-foreground uppercase">
              {t('Defence bonus')}
            </Text>
            <Text className="font-medium">
              <StatValue
                {...allocationStats.defenceBonus}
                percentage
              />
            </Text>
          </div>
        </div>
      </SectionContent>
      {!isHeroAlive && <HeroRevival />}
      {isHeroAlive && (
        <>
          <SectionContent>
            <SectionHeader
              title={
                <div className="flex flex-wrap justify-between items-center gap-x-4 gap-y-2">
                  <Text as="h2">{t('Ability points')}</Text>
                  {isLevelUpAvailable && (
                    <Text className="text-primary font-bold">
                      {t('Free ability points')}: {freePoints}
                    </Text>
                  )}
                </div>
              }
            >
              <InformationPopover ariaLabel={t('Ability points')}>
                <Text>
                  {t(
                    'Ability points can be used to improve your hero. Hero starts their journey with 4 ability points. Each time a hero gains a level they earn 4 additional ability points that can be used to increase any of the four abilities. Each ability can only be increased a hundred times.',
                  )}
                </Text>
              </InformationPopover>
            </SectionHeader>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-6 mt-2">
              {(
                Object.keys(selectableAttributes) as Array<
                  keyof typeof selectableAttributes
                >
              ).map((key) => (
                <div
                  key={key}
                  className="flex flex-col gap-2"
                >
                  <div className="flex justify-between items-center">
                    <Text className="text-xs font-medium text-muted-foreground uppercase">
                      {t(key)}
                    </Text>
                    <Text className="font-bold text-sm">
                      {attributes[key]} / 100
                    </Text>
                  </div>
                  <div className="flex items-center gap-4">
                    <Button
                      variant="outline"
                      size="icon"
                      className="size-8 shrink-0"
                      onClick={() =>
                        handleAttributeChange(key, (current) => current - 1)
                      }
                      disabled={attributes[key] <= selectableAttributes[key]}
                    >
                      <LuMinus />
                    </Button>
                    <Slider
                      value={[attributes[key]]}
                      max={100}
                      disabled={
                        !isLevelUpAvailable &&
                        attributes[key] === selectableAttributes[key]
                      }
                      onValueChange={([val]) => handleAttributeChange(key, val)}
                    />
                    <Button
                      variant="outline"
                      size="icon"
                      className="size-8 shrink-0"
                      onClick={() =>
                        handleAttributeChange(key, (current) => current + 1)
                      }
                      disabled={!isLevelUpAvailable || attributes[key] >= 100}
                    >
                      <LuPlus />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
            <Button
              size="fit"
              className="mt-4"
              disabled={totalSpentPoints === initialSpentPoints}
              onClick={() => updateHeroAttributes(attributes)}
            >
              {t('Save changes')}
            </Button>
          </SectionContent>
          <SectionContent>
            <SectionHeader
              title={<Text as="h2">{t('Resource production')}</Text>}
            >
              <InformationPopover ariaLabel={t('Resource production')}>
                <Text>
                  {t(
                    'Your hero can produce a specific resource or a shared amount of all resources. Shared production means your hero will produce an equal amount of wood, clay, iron, and wheat.',
                  )}
                </Text>
              </InformationPopover>
            </SectionHeader>
            <div className="flex flex-col gap-2 mt-2">
              <Text className="text-xs font-medium text-muted-foreground uppercase">
                {t('Select resource to produce')}
              </Text>
              <Select
                value={resourceToProduce}
                onValueChange={(value: HeroResourceToProduce) =>
                  updateHeroResourceToProduce(value)
                }
              >
                <SelectTrigger className="w-full md:w-64">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="shared">
                    <Icon type="wood" />
                    <Icon type="clay" />
                    <Icon type="iron" />
                    <Icon type="wheat" />
                    <span>
                      +<StatValue {...allocationStats.sharedProduction} /> / h
                    </span>
                  </SelectItem>
                  {(['wood', 'clay', 'iron', 'wheat'] as const).map(
                    (resource) => (
                      <SelectItem
                        key={resource}
                        value={resource}
                      >
                        <Icon type={resource} />
                        <span>
                          +<StatValue {...allocationStats.focusedProduction} />{' '}
                          / h
                        </span>
                      </SelectItem>
                    ),
                  )}
                </SelectContent>
              </Select>
            </div>
          </SectionContent>
        </>
      )}
    </Section>
  );
};

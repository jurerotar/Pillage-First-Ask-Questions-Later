import { clsx } from 'clsx';
import { useTranslation } from 'react-i18next';
import { FaHome } from 'react-icons/fa';
import { FaSkull } from 'react-icons/fa6';
import { HiStar } from 'react-icons/hi2';
import { MdFace } from 'react-icons/md';
import { TbGrave2, TbShield, TbShoe } from 'react-icons/tb';
import { Link } from 'react-router';
import {
  calculateHeroAttributePoints,
  calculateHeroLevel,
} from '@pillage-first/game-assets/utils/hero';
import { useHero } from 'app/(game)/(...village-slug)/hooks/hero/use-hero';

export const HeroNavigationItem = () => {
  const { t } = useTranslation();
  const { hero, isHeroAlive, health, experience } = useHero();

  const { level, percentToNextLevel } = calculateHeroLevel(experience);

  let selectedAttributeCount = 0;

  for (const attribute of Object.values(hero?.selectableAttributes ?? {})) {
    selectedAttributeCount += attribute;
  }

  // Each level gets you 4 selectable attributes to pick. Show icon if user has currently selected less than total possible.
  const isLevelUpAvailable =
    calculateHeroAttributePoints(level) > selectedAttributeCount;

  return (
    <Link
      to="hero"
      tabIndex={0}
      className="flex items-center justify-center shadow-md rounded-full p-2.5 border border-[#f1f1f1] dark:border-border relative bg-linear-to-t from-[#f2f2f2] to-[#ffffff] dark:from-muted/40 dark:to-muted/60 transition-[background-color,border-color,transform] active:scale-95"
      aria-label={t('Hero')}
    >
      <span className="lg:size-10 flex items-center justify-center">
        {isHeroAlive && <MdFace className="text-2xl" />}
        {!isHeroAlive && <FaSkull className="text-2xl" />}
      </span>
      {isLevelUpAvailable && (
        <span className="absolute text-center size-4 bg-background dark:bg-muted top-0 -right-1.5 rounded-full border border-[#f1f1f1] dark:border-border shadow-md">
          <HiStar className="text-yellow-300 text-sm" />
        </span>
      )}
      <span className="absolute size-4 bg-background dark:bg-muted bottom-0 -right-1.5 rounded-full border border-[#f1f1f1] dark:border-border shadow-md inline-flex justify-center items-center">
        {isHeroAlive && (
          <>
            {hero.status.type === 'stationed' && (
              <FaHome className="text-gray-500 text-xs" />
            )}
            {hero.status.type === 'reinforcing' && (
              <TbShield className="text-gray-500 text-xs" />
            )}
            {(hero.status.type === 'travel' ||
              hero.status.type === 'adventure') && (
              <TbShoe className="text-gray-500 text-xs" />
            )}
          </>
        )}
        {!isHeroAlive && <TbGrave2 className="text-gray-500 text-xs" />}
      </span>
      <span className="inline-flex items-center justify-center absolute top-0 right-8 h-4 w-9 rounded-full border border-[#f1f1f1] dark:border-border shadow-md">
        <span className="relative inline-flex size-full bg-muted rounded-full overflow-hidden">
          <span
            className={clsx(
              'absolute top-0 left-0 w-full h-full origin-left transition-transform',
              health === 100 ? 'rounded-full' : 'rounded-l-full',
              health > 50
                ? 'bg-green-500'
                : health > 20
                  ? 'bg-orange-500'
                  : 'bg-red-500',
            )}
            style={{
              transform: `scaleX(${health / 100})`,
            }}
          />
        </span>
        <span className="absolute absolute-centering text-2xs text-foreground dark:text-shadow-lg">
          {health}%
        </span>
      </span>
      <span className="inline-flex items-center justify-center absolute bottom-0 right-8 h-4 w-9 rounded-full border border-[#f1f1f1] dark:border-border shadow-md">
        <span className="relative inline-flex size-full bg-muted rounded-full overflow-hidden">
          <span
            className={clsx(
              'absolute top-0 left-0 w-full h-full bg-blue-500 origin-left transition-transform',
              percentToNextLevel === 100 ? 'rounded-full' : 'rounded-l-full',
            )}
            style={{
              transform: `scaleX(${percentToNextLevel / 100})`,
            }}
          />
        </span>
        <span className="absolute absolute-centering text-2xs text-foreground dark:text-shadow-lg">
          {percentToNextLevel}%
        </span>
      </span>
    </Link>
  );
};

import { useHeroAdventures } from 'app/(game)/(...village-slug)/hooks/hero/use-hero-adventures';
import { useCollectableQuestCount } from 'app/(game)/(...village-slug)/hooks/quests/use-collectable-quest-count';
import { useUnreadReportCount } from 'app/(game)/(...village-slug)/hooks/reports/use-unread-report-count';

type CounterProps = {
  counter?: number;
};

const Counter = ({ counter }: CounterProps) => {
  if (!counter) {
    return null;
  }

  return (
    <span className="absolute size-5 lg:size-6 text-sm font-medium bg-background z-10 -top-2 lg:top-0 -right-2 lg:-right-3 rounded-full border lg:border-2 border-border shadow-md inline-flex justify-center items-center">
      {counter > 99 ? '99' : counter}
    </span>
  );
};

export const ReportsCounter = () => {
  const count = useUnreadReportCount();
  return <Counter counter={count} />;
};

export const AdventurePointsCounter = () => {
  const { available } = useHeroAdventures();
  return <Counter counter={available} />;
};

export const QuestsCounter = () => {
  const { collectableQuestCount } = useCollectableQuestCount();
  return <Counter counter={collectableQuestCount} />;
};

import { Tabs as TabsPrimitive } from '@base-ui/react/tabs';
import { clsx } from 'clsx';
import {
  Children,
  type ComponentProps,
  createContext,
  isValidElement,
  type ReactElement,
  type ReactNode,
  useCallback,
  useContext,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useTranslation } from 'react-i18next';
import { LuChevronDown } from 'react-icons/lu';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from 'app/components/ui/popover';

const TAB_GAP_WIDTH = 4;
const TAB_LIST_PADDING_WIDTH = 8;
const MORE_BUTTON_FALLBACK_WIDTH = 80;

const tabClassName = clsx(
  'inline-flex items-center justify-center rounded-md px-2 py-1 text-sm font-medium whitespace-nowrap transition-all cursor-pointer',
  'text-foreground/70 hover:text-foreground',
  'focus-visible:ring-[3px] focus-visible:ring-ring/50 outline-none',
  'disabled:pointer-events-none disabled:opacity-50',
  'data-active:bg-background data-active:text-foreground data-active:shadow-sm',
);

const getMoreButtonClassName = (isActive: boolean) => {
  return clsx(
    'inline-flex items-center justify-center gap-1 rounded-md px-3 py-1 text-sm font-medium whitespace-nowrap transition-all outline-none cursor-pointer',
    'hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50',
    isActive
      ? 'bg-background text-foreground shadow-sm'
      : 'text-muted-foreground',
  );
};

type TabsContextValue = {
  onValueChange: (value: string) => void;
  value: string;
};

const TabsContext = createContext<TabsContextValue | null>(null);

type TabsProps = Omit<
  ComponentProps<typeof TabsPrimitive.Root>,
  'value' | 'defaultValue' | 'onValueChange'
> & {
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
};

export const Tabs = ({
  children,
  value,
  onValueChange,
  defaultValue,
  ...props
}: TabsProps) => {
  const [internalValue, setInternalValue] = useState(defaultValue ?? '');
  const currentValue = value ?? internalValue;

  const handleValueChange = useCallback(
    (newValue: string) => {
      if (value === undefined) {
        setInternalValue(newValue);
      }
      onValueChange?.(newValue);
    },
    [value, onValueChange],
  );
  const contextValue = useMemo(
    () => ({ onValueChange: handleValueChange, value: currentValue }),
    [currentValue, handleValueChange],
  );

  return (
    <TabsContext.Provider value={contextValue}>
      <TabsPrimitive.Root
        value={currentValue}
        onValueChange={(value) => handleValueChange(String(value))}
        {...props}
      >
        {children}
      </TabsPrimitive.Root>
    </TabsContext.Provider>
  );
};

type TabElementProps = ComponentProps<typeof TabsPrimitive.Tab>;

type TabItem = {
  child: ReactElement<TabElementProps>;
  label: ReactNode;
  value: string;
};

const getTabItems = (children: ReactNode): TabItem[] => {
  const items: TabItem[] = [];

  for (const child of Children.toArray(children)) {
    if (!isValidElement<TabElementProps>(child)) {
      continue;
    }

    if (typeof child.props.value !== 'string') {
      continue;
    }

    items.push({
      child,
      label: child.props.children,
      value: child.props.value,
    });
  }

  return items;
};

export const TabList = ({
  children,
  className,
  ...props
}: ComponentProps<typeof TabsPrimitive.List>) => {
  const { t } = useTranslation();
  const tabsContext = useContext(TabsContext);
  const containerRef = useRef<HTMLDivElement>(null);
  const [visibleCount, setVisibleCount] = useState<number | null>(null);
  const [isMoreOpen, setIsMoreOpen] = useState(false);

  const tabItems = useMemo(() => getTabItems(children), [children]);
  const tabCount = tabItems.length;

  useLayoutEffect(() => {
    const container = containerRef.current;
    if (!container) {
      return;
    }

    const calculateOverflow = () => {
      const containerWidth = container.offsetWidth - TAB_LIST_PADDING_WIDTH;
      const tabElements = container.querySelectorAll<HTMLElement>(
        '[data-slot="tab-measure"]',
      );
      const moreButton = container.querySelector<HTMLElement>(
        '[data-slot="tab-more-measure"]',
      );

      if (
        containerWidth <= 0 ||
        tabElements.length === 0 ||
        tabElements.length !== tabCount
      ) {
        return;
      }

      let totalWidth = 0;
      for (const tabElement of tabElements) {
        totalWidth += tabElement.offsetWidth;
      }
      totalWidth += TAB_GAP_WIDTH * Math.max(0, tabElements.length - 1);

      if (totalWidth <= containerWidth) {
        setVisibleCount((currentVisibleCount) => {
          return currentVisibleCount === null ? currentVisibleCount : null;
        });
        return;
      }

      let usedWidth = moreButton?.offsetWidth ?? MORE_BUTTON_FALLBACK_WIDTH;
      let count = 0;

      for (const tabElement of tabElements) {
        const nextWidth = usedWidth + tabElement.offsetWidth + TAB_GAP_WIDTH;

        if (nextWidth > containerWidth) {
          break;
        }

        usedWidth = nextWidth;
        count += 1;
      }

      const nextVisibleCount = Math.min(
        Math.max(1, count),
        tabElements.length - 1,
      );

      setVisibleCount((currentVisibleCount) => {
        return currentVisibleCount === nextVisibleCount
          ? currentVisibleCount
          : nextVisibleCount;
      });
    };

    const observer = new ResizeObserver(() => {
      calculateOverflow();
    });

    observer.observe(container);
    calculateOverflow();

    return () => {
      observer.disconnect();
    };
  }, [tabCount]);

  const visibleTabs =
    visibleCount === null ? tabItems : tabItems.slice(0, visibleCount);
  const overflowTabs =
    visibleCount === null ? [] : tabItems.slice(visibleCount);
  const hasOverflow = overflowTabs.length > 0;
  const isOverflowActive =
    hasOverflow &&
    tabsContext &&
    overflowTabs.some((tab) => tab.value === tabsContext.value);

  return (
    // The list shrinks to its visible tabs, so only its container tells how much space there is.
    <div
      ref={containerRef}
      data-slot="tab-list-container"
      className="flex min-w-0"
    >
      <TabsPrimitive.List
        activateOnFocus
        className={clsx(
          'relative inline-flex max-w-full items-center gap-1 overflow-hidden rounded-lg bg-muted p-1 text-muted-foreground transition-colors',
          className,
        )}
        data-slot="tab-list"
        {...props}
      >
        {visibleTabs.map((tab) => tab.child)}
        {hasOverflow && (
          <Popover
            open={isMoreOpen}
            onOpenChange={setIsMoreOpen}
          >
            <PopoverTrigger
              render={
                <button
                  type="button"
                  className={getMoreButtonClassName(Boolean(isOverflowActive))}
                  data-slot="tab-more"
                >
                  {t('More')}
                  <LuChevronDown
                    aria-hidden="true"
                    className="size-3.5"
                  />
                </button>
              }
            />
            <PopoverContent
              align="end"
              className="flex flex-col gap-0.5 p-1"
            >
              {overflowTabs.map((tab) => (
                <button
                  key={tab.value}
                  type="button"
                  className={clsx(
                    'w-full rounded-md px-2 py-1 text-left text-sm font-medium transition-colors cursor-pointer',
                    'hover:bg-accent hover:text-accent-foreground',
                    'focus-visible:outline-none focus-visible:ring-ring/50 focus-visible:ring-[3px]',
                    tabsContext?.value === tab.value
                      ? 'bg-accent text-accent-foreground'
                      : 'text-foreground/70',
                  )}
                  onClick={() => {
                    tabsContext?.onValueChange(tab.value);
                    setIsMoreOpen(false);
                  }}
                >
                  {tab.label}
                </button>
              ))}
            </PopoverContent>
          </Popover>
        )}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-0 left-0 flex h-0 max-w-none gap-1 overflow-hidden opacity-0"
        >
          {tabItems.map((tab) => (
            <span
              key={tab.value}
              className={clsx(tabClassName, tab.child.props.className)}
              data-slot="tab-measure"
              data-value={tab.value}
            >
              {tab.label}
            </span>
          ))}
          <span
            className={getMoreButtonClassName(false)}
            data-slot="tab-more-measure"
          >
            {t('More')}
            <LuChevronDown
              aria-hidden="true"
              className="size-3.5"
            />
          </span>
        </div>
      </TabsPrimitive.List>
    </div>
  );
};

export const Tab = ({
  children,
  className,
  value,
  ...props
}: ComponentProps<typeof TabsPrimitive.Tab>) => {
  return (
    <TabsPrimitive.Tab
      value={value}
      data-slot="tab"
      data-value={value}
      className={clsx(tabClassName, className)}
      {...props}
    >
      {children}
    </TabsPrimitive.Tab>
  );
};

export const TabPanel = ({
  children,
  className,
  value,
  ...props
}: ComponentProps<typeof TabsPrimitive.Panel>) => {
  return (
    <TabsPrimitive.Panel
      value={value}
      className={clsx(
        'mt-2 flex-1 border border-border p-2 outline-none data-ending-style:hidden data-hidden:hidden',
        className,
      )}
      {...props}
    >
      {children}
    </TabsPrimitive.Panel>
  );
};

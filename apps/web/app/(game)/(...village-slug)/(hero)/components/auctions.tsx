import { useTranslation } from 'react-i18next';
import { silverItem } from '@pillage-first/game-assets/items';
import { AuctionPrice } from 'app/(game)/(...village-slug)/(hero)/components/auction-price';
import { AuctionsBuyItem } from 'app/(game)/(...village-slug)/(hero)/components/auctions-buy-item';
import { AuctionsSellItem } from 'app/(game)/(...village-slug)/(hero)/components/auctions-sell-item';
import { AuctionsTradeHistory } from 'app/(game)/(...village-slug)/(hero)/components/auctions-trade-history';
import {
  Section,
  SectionContent,
} from 'app/(game)/(...village-slug)/components/building-layout';
import { useHeroInventory } from 'app/(game)/(...village-slug)/hooks/hero/use-hero-inventory';
import { useTabParam } from 'app/(game)/(...village-slug)/hooks/routes/use-tab-param';
import { InformationPopover } from 'app/(game)/components/information-popover';
import { SectionHeader } from 'app/(game)/components/section-header';
import { Text } from 'app/components/text';
import { Tab, TabList, TabPanel, Tabs } from 'app/components/ui/tabs';

const tabs = ['buy', 'sell', 'history'];

export const Auctions = () => {
  const { t } = useTranslation();
  const { tabIndex, navigateToTab } = useTabParam(tabs, 'auctions-tab');

  const { heroInventory } = useHeroInventory();
  const silverAmount =
    heroInventory.find(({ id }) => id === silverItem.id)?.amount ?? 0;

  return (
    <Section>
      <SectionContent>
        <SectionHeader title={<Text as="h2">{t('Auctions')}</Text>}>
          <InformationPopover ariaLabel={t('Auctions')}>
            <Text>
              {t(
                "Auctions are used to buy and sell hero items with silver. They're a reliable way to obtain useful equipment or consumables when you need them.",
              )}
            </Text>
          </InformationPopover>
        </SectionHeader>
      </SectionContent>
      <div
        className="flex items-center gap-2"
        aria-live="polite"
      >
        <span className="font-semibold">{t('Silver balance')}:</span>
        <AuctionPrice price={silverAmount} />
      </div>
      <Tabs
        value={tabs[tabIndex] ?? tabs[0]}
        onValueChange={(value) => {
          navigateToTab(value);
        }}
      >
        <TabList>
          <Tab value="buy">{t('Buy')}</Tab>
          <Tab value="sell">{t('Sell')}</Tab>
          <Tab value="history">{t('History')}</Tab>
        </TabList>
        <TabPanel value="buy">
          <AuctionsBuyItem silverAmount={silverAmount} />
        </TabPanel>
        <TabPanel value="sell">
          <AuctionsSellItem />
        </TabPanel>
        <TabPanel value="history">
          <AuctionsTradeHistory />
        </TabPanel>
      </Tabs>
    </Section>
  );
};

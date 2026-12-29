import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { getItemDefinition } from '@pillage-first/game-assets/utils/items';
import { AuctionFilters } from 'app/(game)/(village-slug)/(hero)/components/auction-filters';
import { AuctionPrice } from 'app/(game)/(village-slug)/(hero)/components/auction-price';
import { useAuctionFilters } from 'app/(game)/(village-slug)/(hero)/components/hooks/use-auction-filters';
import { useHeroAuctionSellListings } from 'app/(game)/(village-slug)/(hero)/components/hooks/use-hero-auctions';
import { ItemTooltip } from 'app/(game)/(village-slug)/(hero)/components/item-tooltip';
import {
  isAuctionItemVisible,
  isAuctionSellableItem,
} from 'app/(game)/(village-slug)/(hero)/components/utils/auction-items';
import {
  Section,
  SectionContent,
} from 'app/(game)/(village-slug)/components/building-layout';
import { Countdown } from 'app/(game)/(village-slug)/components/countdown';
import { useHeroInventory } from 'app/(game)/(village-slug)/hooks/hero/use-hero-inventory';
import { usePagination } from 'app/(game)/(village-slug)/hooks/use-pagination';
import { InformationPopover } from 'app/(game)/components/information-popover';
import { SectionHeader } from 'app/(game)/components/section-header';
import { Text } from 'app/components/text';
import { Button } from 'app/components/ui/button';
import { Input } from 'app/components/ui/input';
import { Pagination } from 'app/components/ui/pagination';
import {
  Popover,
  PopoverClose,
  PopoverContent,
  PopoverTrigger,
} from 'app/components/ui/popover';
import { Slider } from 'app/components/ui/slider';
import {
  Table,
  TableBody,
  TableCell,
  TableHeader,
  TableHeaderCell,
  TableRow,
} from 'app/components/ui/table';
import { useIntl } from 'app/hooks/use-intl';

const getEstimatedPriceRange = (
  basePrice: number,
  amount: number,
  priceModifier: number,
) => {
  return {
    minimum: Math.max(1, Math.round(basePrice * amount * priceModifier * 0.9)),
    maximum: Math.max(1, Math.round(basePrice * amount * priceModifier * 1.1)),
  };
};

export const AuctionsSellItem = () => {
  const { formatNumber } = useIntl();
  const { t } = useTranslation();
  const { page, handlePageChange, ...auctionFilters } = useAuctionFilters();
  const { heroInventory } = useHeroInventory();
  const { sellListings, sellItem, isSellingItem } =
    useHeroAuctionSellListings();
  const [sellAmounts, setSellAmounts] = useState<Record<number, number>>({});

  const filteredInventory = useMemo(() => {
    return heroInventory.filter(({ id }) => {
      return (
        isAuctionSellableItem(id) &&
        isAuctionItemVisible(id, auctionFilters.auctionFilters)
      );
    });
  }, [heroInventory, auctionFilters.auctionFilters]);

  const pagination = usePagination(filteredInventory, 20, page);

  return (
    <Section>
      <SectionContent>
        <SectionHeader title={<Text as="h2">{t('Sell items')}</Text>}>
          <InformationPopover ariaLabel={t('Sell items')}>
            <Text>
              {t(
                'Sell hero items immediately for quick silver, or list them on auction for a better return after 24 hours.',
              )}
            </Text>
          </InformationPopover>
        </SectionHeader>
      </SectionContent>
      <AuctionFilters {...auctionFilters} />
      <div className="overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHeaderCell>{t('Item')}</TableHeaderCell>
              <TableHeaderCell>{t('Sell amount')}</TableHeaderCell>
              <TableHeaderCell>{t('Action')}</TableHeaderCell>
            </TableRow>
          </TableHeader>
          <TableBody>
            {pagination.currentPageItems.length === 0 ? (
              <TableRow>
                <TableCell
                  colSpan={3}
                  className="text-muted-foreground"
                >
                  {t('No inventory items match your filters')}
                </TableCell>
              </TableRow>
            ) : (
              pagination.currentPageItems.map((inventoryItem) => {
                const item = getItemDefinition(inventoryItem.id);
                const amount = Math.min(
                  inventoryItem.amount,
                  sellAmounts[inventoryItem.id] ?? 0,
                );
                const setAmount = (value: number) => {
                  const nextAmount = Math.min(
                    inventoryItem.amount,
                    Math.max(0, Number.isFinite(value) ? Math.trunc(value) : 0),
                  );

                  setSellAmounts((previousAmounts) => ({
                    ...previousAmounts,
                    [inventoryItem.id]: nextAmount,
                  }));
                };
                const instantPrice = getEstimatedPriceRange(
                  item.basePrice!,
                  amount,
                  0.2,
                );
                const auctionPrice = getEstimatedPriceRange(
                  item.basePrice!,
                  amount,
                  0.4,
                );

                return (
                  <TableRow key={inventoryItem.id}>
                    <TableCell>
                      <ItemTooltip item={item}>
                        {t(`ITEMS.${item.name}.NAME`)}
                      </ItemTooltip>
                    </TableCell>
                    <TableCell>
                      <div className="flex w-72 items-center gap-2">
                        <div className="min-w-0 flex-1">
                          <Slider
                            aria-label={t('Sell amount')}
                            min={0}
                            max={inventoryItem.amount}
                            value={[amount]}
                            onValueChange={([value]) => setAmount(value)}
                          />
                        </div>
                        <div className="w-20 shrink-0">
                          <Input
                            aria-label={t('Sell amount')}
                            type="number"
                            min={0}
                            max={inventoryItem.amount}
                            value={amount}
                            hideSpinner
                            onChange={(event) => {
                              setAmount(Number(event.currentTarget.value));
                            }}
                          />
                        </div>
                        <Button
                          type="button"
                          variant="outline"
                          size="fit"
                          className="px-1.5 py-1 h-full"
                          onClick={() => setAmount(inventoryItem.amount)}
                        >
                          ({formatNumber(inventoryItem.amount)})
                        </Button>
                      </div>
                    </TableCell>
                    <TableCell>
                      <Popover>
                        <PopoverTrigger
                          render={
                            <Button
                              size="sm"
                              disabled={isSellingItem || amount === 0}
                            >
                              {t('Sell')}
                            </Button>
                          }
                        />
                        <PopoverContent
                          align="end"
                          className="w-auto min-w-48 rounded-lg p-2 shadow-xl"
                        >
                          <div className="flex flex-col gap-2">
                            <PopoverClose
                              render={
                                <Button
                                  disabled={isSellingItem || amount === 0}
                                  onClick={() => {
                                    sellItem({
                                      itemId: inventoryItem.id,
                                      amount,
                                      mode: 'instant',
                                    });
                                  }}
                                >
                                  <span>{t('Sell now')}</span>
                                  <AuctionPrice
                                    price={instantPrice.minimum}
                                    maximum={instantPrice.maximum}
                                  />
                                </Button>
                              }
                            />
                            <PopoverClose
                              render={
                                <Button
                                  variant="outline"
                                  disabled={isSellingItem || amount === 0}
                                  onClick={() => {
                                    sellItem({
                                      itemId: inventoryItem.id,
                                      amount,
                                      mode: 'auction',
                                    });
                                  }}
                                >
                                  <span>{t('Auction')}</span>
                                  <AuctionPrice
                                    price={auctionPrice.minimum}
                                    maximum={auctionPrice.maximum}
                                  />
                                </Button>
                              }
                            />
                          </div>
                        </PopoverContent>
                      </Popover>
                    </TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
      </div>
      <div className="flex w-full justify-end">
        <Pagination
          {...pagination}
          setPage={handlePageChange}
        />
      </div>
      <SectionContent>
        <Text as="h3">{t('Pending sales')}</Text>
      </SectionContent>
      <div className="overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHeaderCell>{t('Item')}</TableHeaderCell>
              <TableHeaderCell>{t('Amount')}</TableHeaderCell>
              <TableHeaderCell>{t('Price')}</TableHeaderCell>
              <TableHeaderCell>{t('Sells in')}</TableHeaderCell>
            </TableRow>
          </TableHeader>
          <TableBody>
            {sellListings.length === 0 ? (
              <TableRow>
                <TableCell
                  colSpan={4}
                  className="text-muted-foreground"
                >
                  {t('No items are currently being sold')}
                </TableCell>
              </TableRow>
            ) : (
              sellListings.map((listing) => {
                const item = getItemDefinition(listing.itemId);

                return (
                  <TableRow key={listing.id}>
                    <TableCell>
                      <ItemTooltip item={item}>
                        {t(`ITEMS.${item.name}.NAME`)}
                      </ItemTooltip>
                    </TableCell>
                    <TableCell>{formatNumber(listing.amount)}</TableCell>
                    <TableCell>
                      <AuctionPrice price={listing.price} />
                    </TableCell>
                    <TableCell>
                      <Countdown endsAt={listing.sellsAt} />
                    </TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
      </div>
    </Section>
  );
};

import { describe, expect, test, vi } from 'vitest';
import { z } from 'zod';
import { prepareTestDatabase } from '@pillage-first/api/testing';
import { silverItem } from '@pillage-first/game-assets/items';
import { PLAYER_ID } from '@pillage-first/game-assets/player';
import { getHeroInventoryAmount } from '../../../utils/hero';
import {
  buyHeroAuctionListing,
  getHeroAuctionBuyListings,
  getHeroAuctionHistory,
  getHeroAuctionSellListings,
  sellHeroAuctionItem,
} from '../hero-auction-controllers';
import { createControllerArgs } from './utils/controller-args';

describe('hero-auction-controllers', () => {
  const playerId = PLAYER_ID;

  const getHeroId = (
    database: Awaited<ReturnType<typeof prepareTestDatabase>>,
  ) => {
    return database.selectValue({
      sql: 'SELECT id FROM heroes WHERE player_id = $player_id',
      bind: { $player_id: playerId },
      schema: z.number(),
    })!;
  };

  test('getHeroAuctionBuyListings should generate active listings on demand', async () => {
    using database = await prepareTestDatabase();

    const listings = getHeroAuctionBuyListings(
      database,
      createControllerArgs<'/me/hero/auctions/buy'>({
        context: { playerId },
      }),
    );

    expect(listings).toHaveLength(100);
    expect(listings.every((listing) => listing.amount > 0)).toBe(true);
    expect(listings.every((listing) => listing.price > 0)).toBe(true);
    expect(listings.every((listing) => listing.expiresAt > Date.now())).toBe(
      true,
    );
  });

  test.each([
    'highest ID expires',
    'purchase is repeated',
    'all listings expire',
  ])('rejects a stale purchase when %s', async (scenario) => {
    using database = await prepareTestDatabase();
    const now = Date.now();
    using clock = vi.spyOn(Date, 'now').mockReturnValue(now);
    const heroId = getHeroId(database);

    database.exec({
      sql: 'INSERT INTO hero_inventory (hero_id, item_id, amount) VALUES ($hero_id, $item_id, 1000000);',
      bind: { $hero_id: heroId, $item_id: silverItem.id },
    });

    const listings = getHeroAuctionBuyListings(
      database,
      createControllerArgs<'/me/hero/auctions/buy'>({ context: { playerId } }),
    );

    const ids = listings.map(({ id }) => id);
    const listingId =
      scenario === 'all listings expire' ? Math.min(...ids) : Math.max(...ids);

    const buy = () => {
      buyHeroAuctionListing(
        database,
        createControllerArgs<'/me/hero/auctions/buy/:listingId', 'post'>({
          context: { playerId },
          path: { listingId },
        }),
      );
    };

    if (scenario === 'purchase is repeated') {
      buy();
    } else if (scenario === 'all listings expire') {
      clock.mockReturnValue(
        Math.max(...listings.map(({ expiresAt }) => expiresAt)),
      );
    } else {
      database.exec({
        sql: 'UPDATE hero_auction_buy_listings SET expires_at = $now WHERE id = $id;',
        bind: { $now: now, $id: listingId },
      });
    }

    const silver = () =>
      getHeroInventoryAmount(database, heroId, silverItem.id);
    const before = silver();

    expect(buy).toThrow('Auction listing is no longer available');
    expect(silver()).toBe(before);
  });

  test('buyHeroAuctionListing should exchange silver for item and replenish listings after buying the highest ID', async () => {
    using database = await prepareTestDatabase();
    const heroId = getHeroId(database);

    database.exec({
      sql: `
        INSERT INTO
          hero_inventory (hero_id, item_id, amount)
        VALUES
          ($hero_id, $item_id, 1000000);
      `,
      bind: {
        $hero_id: heroId,
        $item_id: silverItem.id,
      },
    });

    const [listing] = getHeroAuctionBuyListings(
      database,
      createControllerArgs<'/me/hero/auctions/buy'>({
        context: { playerId },
      }),
    ).toSorted((a, b) => b.id - a.id);

    buyHeroAuctionListing(
      database,
      createControllerArgs<'/me/hero/auctions/buy/:listingId', 'post'>({
        context: { playerId },
        path: { listingId: listing.id },
      }),
    );

    const boughtItemAmount = database.selectValue({
      sql: `
        SELECT amount
        FROM
          hero_inventory
        WHERE
          hero_id = $hero_id
          AND item_id = $item_id;
      `,
      bind: {
        $hero_id: heroId,
        $item_id: listing.itemId,
      },
      schema: z.number(),
    });

    const silverAmount = database.selectValue({
      sql: `
        SELECT amount
        FROM
          hero_inventory
        WHERE
          hero_id = $hero_id
          AND item_id = $item_id;
      `,
      bind: {
        $hero_id: heroId,
        $item_id: silverItem.id,
      },
      schema: z.number(),
    })!;

    const activeListingAmount = database.selectValue({
      sql: 'SELECT COUNT(*) FROM hero_auction_buy_listings;',
      schema: z.number(),
    })!;

    const history = getHeroAuctionHistory(
      database,
      createControllerArgs<'/me/hero/auctions/history'>({
        context: { playerId },
      }),
    );

    expect(boughtItemAmount).toBe(listing.amount);
    expect(silverAmount).toBe(1_000_000 - listing.price);
    expect(activeListingAmount).toBe(100);
    expect(
      history.map(({ type, itemId, amount, price }) => ({
        type,
        itemId,
        amount,
        price,
      })),
    ).toContainEqual({
      type: 'buy',
      itemId: listing.itemId,
      amount: listing.amount,
      price: listing.price,
    });
  });

  test('sellHeroAuctionItem should sell immediately for silver', async () => {
    using database = await prepareTestDatabase();
    const heroId = getHeroId(database);
    const itemId = 1022;

    database.exec({
      sql: `
        INSERT INTO
          hero_inventory (hero_id, item_id, amount)
        VALUES
          ($hero_id, $item_id, 3);
      `,
      bind: {
        $hero_id: heroId,
        $item_id: itemId,
      },
    });

    sellHeroAuctionItem(
      database,
      createControllerArgs<'/me/hero/auctions/sell', 'post'>({
        context: { playerId },
        body: { itemId, amount: 2, mode: 'instant' },
      }),
    );

    const pendingListingCount = database.selectValue({
      sql: 'SELECT COUNT(*) FROM hero_auction_sell_listings WHERE hero_id = $hero_id',
      bind: { $hero_id: heroId },
      schema: z.number(),
    })!;

    const remainingItemAmount = database.selectValue({
      sql: `
        SELECT amount
        FROM
          hero_inventory
        WHERE
          hero_id = $hero_id
          AND item_id = $item_id;
      `,
      bind: {
        $hero_id: heroId,
        $item_id: itemId,
      },
      schema: z.number(),
    })!;

    const silverAmount = database.selectValue({
      sql: `
        SELECT amount
        FROM
          hero_inventory
        WHERE
          hero_id = $hero_id
          AND item_id = $item_id;
      `,
      bind: {
        $hero_id: heroId,
        $item_id: silverItem.id,
      },
      schema: z.number(),
    })!;

    const history = getHeroAuctionHistory(
      database,
      createControllerArgs<'/me/hero/auctions/history'>({
        context: { playerId },
      }),
    );

    expect(pendingListingCount).toBe(0);
    expect(remainingItemAmount).toBe(1);
    expect(silverAmount).toBeGreaterThan(0);
    expect(history).toContainEqual(
      expect.objectContaining({
        type: 'sell',
        itemId,
        amount: 2,
        price: silverAmount,
      }),
    );
  });

  test('sellHeroAuctionItem should complete auction sales after 24 hours on demand', async () => {
    using database = await prepareTestDatabase();
    const heroId = getHeroId(database);
    const itemId = 1022;

    database.exec({
      sql: `
        INSERT INTO
          hero_inventory (hero_id, item_id, amount)
        VALUES
          ($hero_id, $item_id, 3);
      `,
      bind: {
        $hero_id: heroId,
        $item_id: itemId,
      },
    });

    sellHeroAuctionItem(
      database,
      createControllerArgs<'/me/hero/auctions/sell', 'post'>({
        context: { playerId },
        body: { itemId, amount: 2, mode: 'auction' },
      }),
    );

    const listing = database.selectObject({
      sql: `
        SELECT id, item_id, amount, price, sells_at
        FROM
          hero_auction_sell_listings
        WHERE
          hero_id = $hero_id
          AND item_id = $item_id;
      `,
      bind: {
        $hero_id: heroId,
        $item_id: itemId,
      },
      schema: z.strictObject({
        id: z.number(),
        item_id: z.number(),
        amount: z.number(),
        price: z.number(),
        sells_at: z.number(),
      }),
    })!;

    const remainingItemAmount = database.selectValue({
      sql: `
        SELECT amount
        FROM
          hero_inventory
        WHERE
          hero_id = $hero_id
          AND item_id = $item_id;
      `,
      bind: {
        $hero_id: heroId,
        $item_id: itemId,
      },
      schema: z.number(),
    })!;

    expect(remainingItemAmount).toBe(1);

    database.exec({
      sql: `
        UPDATE hero_auction_sell_listings
        SET
          sells_at = $sells_at
        WHERE
          id = $id;
      `,
      bind: {
        $sells_at: Date.now() - 1,
        $id: listing.id,
      },
    });

    const pendingListings = getHeroAuctionSellListings(
      database,
      createControllerArgs<'/me/hero/auctions/sell'>({
        context: { playerId },
      }),
    );

    const silverAmount = database.selectValue({
      sql: `
        SELECT amount
        FROM
          hero_inventory
        WHERE
          hero_id = $hero_id
          AND item_id = $item_id;
      `,
      bind: {
        $hero_id: heroId,
        $item_id: silverItem.id,
      },
      schema: z.number(),
    })!;

    const history = getHeroAuctionHistory(
      database,
      createControllerArgs<'/me/hero/auctions/history'>({
        context: { playerId },
      }),
    );

    expect(pendingListings).toHaveLength(0);
    expect(silverAmount).toBe(listing.price);
    expect(history).toContainEqual(
      expect.objectContaining({
        type: 'sell',
        itemId,
        amount: 2,
        price: listing.price,
      }),
    );
  });
});

import { describe, expect, test } from 'vitest';
import {
  buildOasisSimulatorUrl,
  parseCombatSimulatorPrefill,
} from '../combat-simulator-params';

describe('combat-simulator-params', () => {
  test('builds and parses an oasis simulator url with nature animals', () => {
    const url = buildOasisSimulatorUrl(39, [
      { unitId: 'RAT', amount: 5 },
      { unitId: 'SPIDER', amount: 3 },
      { unitId: 'RAT', amount: 2 },
      { unitId: 'WOLF', amount: 0 },
    ]);

    expect(url).toBe(
      '../village/39?tab=simulator&defenderTribe=nature&defenderTroops=RAT%3A7%2CSPIDER%3A3',
    );

    const searchParams = new URLSearchParams(url.split('?')[1]);
    const prefill = parseCombatSimulatorPrefill(searchParams);

    expect(prefill).toStrictEqual({
      defenderTribe: 'nature',
      defenderTroops: new Map([
        ['RAT', 7],
        ['SPIDER', 3],
      ]),
    });
  });

  test('omits defenderTroops when oasis has no animals', () => {
    const url = buildOasisSimulatorUrl(39, []);

    expect(url).toBe('../village/39?tab=simulator&defenderTribe=nature');

    const searchParams = new URLSearchParams(url.split('?')[1]);
    const prefill = parseCombatSimulatorPrefill(searchParams);

    expect(prefill).toStrictEqual({
      defenderTribe: 'nature',
      defenderTroops: new Map(),
    });
  });

  test('ignores non-nature units and malformed entries', () => {
    const searchParams = new URLSearchParams({
      defenderTribe: 'nature',
      defenderTroops: 'LEGIONNAIRE:10,BAT:4,BAD_ENTRY,BEAR:-2,TIGER:2.9',
    });

    const prefill = parseCombatSimulatorPrefill(searchParams);

    expect(prefill).toStrictEqual({
      defenderTribe: 'nature',
      defenderTroops: new Map([
        ['BAT', 4],
        ['TIGER', 2],
      ]),
    });
  });

  test('returns null when defenderTribe is not nature', () => {
    expect(
      parseCombatSimulatorPrefill(new URLSearchParams({ tab: 'simulator' })),
    ).toBeNull();
    expect(
      parseCombatSimulatorPrefill(
        new URLSearchParams({ defenderTribe: 'romans' }),
      ),
    ).toBeNull();
  });
});

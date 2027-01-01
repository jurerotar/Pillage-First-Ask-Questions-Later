import { describe, expect, test } from 'vitest';
import { items } from '@pillage-first/game-assets/items';
import { buildingIdSchema } from '@pillage-first/types/models/building';
import { icons } from 'app/components/icons/icons';
import enUSAssets from '../en-US/assets.json' with { type: 'json' };
import frFRAssets from '../fr-FR/assets.json' with { type: 'json' };

const locales = [
  { locale: 'en-US', data: enUSAssets },
  { locale: 'fr-FR', data: frFRAssets },
];

// map to array-of-tuples [locale, data] so describe.each can use %s for the locale string
const localesArr = locales.map(({ locale, data }) => [locale, data] as const);

const getMissingKeys = (
  requiredKeys: string[],
  candidateKeys: string[],
): string[] => {
  return requiredKeys.filter((key) => !candidateKeys.includes(key));
};

const getUnexpectedKeys = (
  allowedKeys: string[],
  candidateKeys: string[],
): string[] => {
  return candidateKeys.filter((key) => !allowedKeys.includes(key));
};

describe('localization completeness check for assets.json', () => {
  describe.each(localesArr)('locale: %s', (_locale, data) => {
    test('units should have NAME, NAME_other and DESCRIPTION set', () => {
      for (const [unitKey, unitData] of Object.entries(data.UNITS)) {
        expect(
          Object.hasOwn(unitData, 'NAME'),
          `Missing NAME in UNITS.${unitKey}`,
        ).toBe(true);
        expect(
          Object.hasOwn(unitData, 'NAME_other'),
          `Missing NAME_other in UNITS.${unitKey}`,
        ).toBe(true);
        expect(
          Object.hasOwn(unitData, 'DESCRIPTION'),
          `Missing DESCRIPTION in UNITS.${unitKey}`,
        ).toBe(true);
        expect(unitData.NAME, `UNITS.${unitKey}.NAME is empty`).not.toBe('');
        expect(
          unitData.NAME_other,
          `UNITS.${unitKey}.NAME_other is empty`,
        ).not.toBe('');
        expect(
          unitData.DESCRIPTION,
          `UNITS.${unitKey}.DESCRIPTION is empty`,
        ).not.toBe('');
      }
    });

    test('building translations should match the building IDs', () => {
      expect(Object.keys(data.BUILDINGS).toSorted()).toStrictEqual(
        buildingIdSchema.options.toSorted(),
      );
    });

    test('buildings should have NAME, NAME_other and DESCRIPTION set', () => {
      for (const [buildingKey, buildingData] of Object.entries(
        data.BUILDINGS,
      )) {
        expect(
          Object.hasOwn(buildingData, 'NAME'),
          `Missing NAME in BUILDINGS.${buildingKey}`,
        ).toBe(true);
        expect(
          Object.hasOwn(buildingData, 'NAME_other'),
          `Missing NAME_other in BUILDINGS.${buildingKey}`,
        ).toBe(true);
        expect(
          Object.hasOwn(buildingData, 'DESCRIPTION'),
          `Missing DESCRIPTION in BUILDINGS.${buildingKey}`,
        ).toBe(true);
        expect(
          buildingData.NAME,
          `BUILDINGS.${buildingKey}.NAME is empty`,
        ).not.toBe('');
        expect(
          buildingData.NAME_other,
          `BUILDINGS.${buildingKey}.NAME_other is empty`,
        ).not.toBe('');
        expect(
          buildingData.DESCRIPTION,
          `BUILDINGS.${buildingKey}.DESCRIPTION is empty`,
        ).not.toBe('');
      }
    });

    test('items should match game asset item definitions', () => {
      const itemDefinitionKeys = items.map((item) => item.name).toSorted();
      const localizedItemKeys = Object.keys(data.ITEMS).toSorted();

      expect(
        getMissingKeys(itemDefinitionKeys, localizedItemKeys),
        'Missing ITEMS keys',
      ).toStrictEqual([]);
      expect(
        getUnexpectedKeys(itemDefinitionKeys, localizedItemKeys),
        'Unexpected ITEMS keys',
      ).toStrictEqual([]);
    });

    test('items should have NAME, NAME_other and DESCRIPTION set', () => {
      for (const [itemKey, itemData] of Object.entries(data.ITEMS)) {
        expect(
          Object.hasOwn(itemData, 'NAME'),
          `Missing NAME in ITEMS.${itemKey}`,
        ).toBe(true);
        expect(
          Object.hasOwn(itemData, 'NAME_other'),
          `Missing NAME_other in ITEMS.${itemKey}`,
        ).toBe(true);
        expect(
          Object.hasOwn(itemData, 'DESCRIPTION'),
          `Missing DESCRIPTION in ITEMS.${itemKey}`,
        ).toBe(true);
        expect(itemData.NAME, `ITEMS.${itemKey}.NAME is empty`).not.toBe('');
        expect(
          itemData.NAME_other,
          `ITEMS.${itemKey}.NAME_other is empty`,
        ).not.toBe('');
        expect(
          itemData.DESCRIPTION,
          `ITEMS.${itemKey}.DESCRIPTION is empty`,
        ).not.toBe('');
      }
    });

    test('icons should have a localization for all icons in typeToIconMap', () => {
      const effectLocalizations = data.ICONS;

      for (const iconKey of Object.keys(icons)) {
        // @ts-expect-error: Not sure if we care about this one
        const value = effectLocalizations?.[iconKey];

        expect(value, `Missing ICONS key: ${iconKey}`).toBeDefined();
        expect(value, `ICONS.${iconKey} is empty`).not.toBe('');
      }
    });
  });
});

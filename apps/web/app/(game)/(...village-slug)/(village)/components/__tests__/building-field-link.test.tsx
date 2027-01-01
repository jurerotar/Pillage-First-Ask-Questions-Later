// @vitest-environment happy-dom

import { act, cleanup, render } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, expect, test } from 'vitest';
import { BuildingFieldLink } from 'app/(game)/(...village-slug)/(village)/components/building-field-link';
import { EmptyBuildingField } from 'app/(game)/(...village-slug)/(village)/components/empty-building-field';

afterEach(cleanup);

test.each([
  {
    field: (
      <BuildingFieldLink
        buildingFieldId={23}
        tab="unit-improvement"
      />
    ),
    expected: '23?tab=unit-improvement',
  },
  { field: <EmptyBuildingField buildingFieldId={24} />, expected: '24' },
])(
  'repeated clicks keep the destination at $expected',
  async ({ field, expected }) => {
    const base = '/game/s-c9c9/v-1/village';
    const router = createMemoryRouter(
      [
        { path: base, element: field },
        { path: `${base}/:buildingFieldId`, element: <div /> },
      ],
      { basename: '/preview', initialEntries: [`/preview${base}`] },
    );
    const { getByRole } = render(<RouterProvider router={router} />);
    const link = getByRole('link');

    // Keep the original link mounted while the first navigation updates matches.
    await act(async () => {
      link.click();
      link.click();
    });

    const { pathname, search } = router.state.location;
    expect(pathname + search).toBe(`/preview${base}/${expected}`);
    router.dispose();
  },
);

import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { parseResourcesFromRFC } from '@pillage-first/utils/map';
import type { OasisBonusFinder } from 'app/(game)/(...village-slug)/(oasis-bonus-finder)/hooks/use-oasis-bonus-finder';
import { BorderIndicator } from 'app/(game)/(...village-slug)/components/border-indicator';
import {
  OverflowContainer,
  SectionContent,
} from 'app/(game)/(...village-slug)/components/building-layout';
import { Resources } from 'app/(game)/(...village-slug)/components/resources';
import { Icon } from 'app/components/icon';
import { getOasisBonusIconType } from 'app/components/icons/utils/icons';
import { Text } from 'app/components/text';
import { Pagination } from 'app/components/ui/pagination';
import {
  Table,
  TableBody,
  TableCell,
  TableHeader,
  TableHeaderCell,
  TableRow,
} from 'app/components/ui/table';
import { usePagination } from 'app/hooks/use-pagination';

type OasisBonusResultsProps = Pick<OasisBonusFinder, 'data' | 'isFetched'>;

export const OasisBonusResults = ({
  data,
  isFetched,
}: OasisBonusResultsProps) => {
  const { t } = useTranslation();
  const pagination = usePagination(data, 20, 1);
  const { currentPageItems, page, resultsPerPage } = pagination;

  return (
    <>
      <SectionContent>
        {isFetched && (
          <Text className="font-semibold">
            {t('Found a total of {{amount}} tiles that match your criteria.', {
              amount: data.length,
            })}
          </Text>
        )}

        <OverflowContainer>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHeaderCell />
                <TableHeaderCell>
                  <Text>{t('Resources')}</Text>
                </TableHeaderCell>
                <TableHeaderCell>
                  <Text>{t('Coordinates')}</Text>
                </TableHeaderCell>
                <TableHeaderCell>
                  <Text>{t('Owner village')}</Text>
                </TableHeaderCell>
                <TableHeaderCell>
                  <Text>{t('Oasis')}</Text>
                </TableHeaderCell>
                <TableHeaderCell>
                  <Text>{t('Distance')}</Text>
                </TableHeaderCell>
              </TableRow>
            </TableHeader>
            <TableBody>
              {!isFetched && (
                <TableRow>
                  <TableCell
                    className="text-left"
                    colSpan={6}
                  >
                    <Text>{t('Define your criteria and click search.')}</Text>
                  </TableCell>
                </TableRow>
              )}
              {isFetched &&
                currentPageItems.map(
                  (
                    {
                      tileId,
                      coordinates,
                      resourceFieldComposition,
                      ownerVillage,
                      nearbyOases,
                      distance,
                    },
                    index,
                  ) => {
                    const resources = parseResourcesFromRFC(
                      resourceFieldComposition,
                    );

                    return (
                      <TableRow key={tileId}>
                        <TableCell>
                          <Text className="text-sm font-medium">
                            {(page - 1) * resultsPerPage + index + 1}.
                          </Text>
                        </TableCell>
                        <TableCell>
                          <Text>
                            <span className="inline-flex gap-2">
                              <Resources
                                className="justify-center"
                                iconClassName="size-4"
                                resources={resources}
                              />
                            </span>
                          </Text>
                        </TableCell>
                        <TableCell>
                          <Text variant="link">
                            <Link
                              to={`../map?x=${coordinates.x}&y=${coordinates.y}`}
                            >
                              ({coordinates.x} | {coordinates.y})
                            </Link>
                          </Text>
                        </TableCell>
                        <TableCell>
                          {ownerVillage === null && <Text>/</Text>}
                          {ownerVillage !== null && (
                            <Text variant="link">
                              <Link
                                to={`../map?x=${ownerVillage.coordinates.x}&y=${ownerVillage.coordinates.y}`}
                              >
                                {ownerVillage.name}
                              </Link>
                            </Text>
                          )}
                        </TableCell>
                        <TableCell>
                          {nearbyOases.length === 0 && <Text>/</Text>}
                          {nearbyOases.length > 0 && (
                            <div className="flex flex-wrap gap-1">
                              {nearbyOases.map(
                                ({
                                  tileId: oasisTileId,
                                  coordinates: oasisCoordinates,
                                  resource,
                                  bonusType,
                                  isOccupied,
                                }) => (
                                  <Link
                                    key={oasisTileId}
                                    to={`../map?x=${oasisCoordinates.x}&y=${oasisCoordinates.y}`}
                                    aria-label={t(
                                      isOccupied
                                        ? 'Occupied oasis at ({{x}} | {{y}})'
                                        : 'Unoccupied oasis at ({{x}} | {{y}})',
                                      {
                                        x: oasisCoordinates.x,
                                        y: oasisCoordinates.y,
                                      },
                                    )}
                                  >
                                    <BorderIndicator
                                      variant={isOccupied ? 'red' : 'green'}
                                    >
                                      <Icon
                                        className="size-4"
                                        type={getOasisBonusIconType(
                                          resource,
                                          bonusType,
                                        )}
                                        shouldShowTooltip={false}
                                      />
                                    </BorderIndicator>
                                  </Link>
                                ),
                              )}
                            </div>
                          )}
                        </TableCell>
                        <TableCell>
                          <Text>{distance}</Text>
                        </TableCell>
                      </TableRow>
                    );
                  },
                )}
            </TableBody>
          </Table>
        </OverflowContainer>
      </SectionContent>
      <SectionContent>
        <div className="flex w-full justify-end">
          <Pagination {...pagination} />
        </div>
      </SectionContent>
    </>
  );
};

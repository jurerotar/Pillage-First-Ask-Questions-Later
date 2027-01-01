import { Link, type LinkProps, useResolvedPath } from 'react-router';
import type { BuildingField } from '@pillage-first/types/models/building-field';

type BuildingFieldLinkProps = Omit<LinkProps, 'to'> & {
  buildingFieldId: BuildingField['id'];
  tab?: string;
};

export const BuildingFieldLink = ({
  buildingFieldId,
  tab,
  ...props
}: BuildingFieldLinkProps) => {
  // Resolve before a second click can use the details route as its base.
  const path = useResolvedPath({
    pathname: String(buildingFieldId),
    search: tab === undefined ? '' : `tab=${tab}`,
  });

  return (
    <Link
      to={path}
      {...props}
    />
  );
};

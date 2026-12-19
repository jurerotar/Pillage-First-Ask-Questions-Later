import { type PropsWithChildren, type ReactNode, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { BiWorld } from 'react-icons/bi';
import { CiImport } from 'react-icons/ci';
import { FaChevronDown } from 'react-icons/fa';
import { GrHelpBook } from 'react-icons/gr';
import { IoIosChatbubbles } from 'react-icons/io';
import { IoCreate } from 'react-icons/io5';
import { PiCloudArrowUpBold, PiHandshakeBold } from 'react-icons/pi';
import { Link, type LinkProps, useLocation } from 'react-router';
import { DiscordButton } from 'app/(public)/components/discord-button';
import { Button } from 'app/components/ui/button';

const DropdownContent = ({ children }: PropsWithChildren) => {
  return (
    <div className="absolute top-full left-0 mt-0 w-64 bg-card rounded-lg shadow-xl border border-border py-2 pt-4 z-20">
      <div className="absolute -top-2 left-12 size-4 bg-card border-t border-l border-border rotate-45" />
      {children}
    </div>
  );
};

type DropdownLinkContentProps = {
  label: string;
  description: string;
  icon: ReactNode;
};

const DropdownLinkContent = ({
  label,
  description,
  icon,
}: DropdownLinkContentProps) => {
  return (
    <>
      <span className="mt-0.5 text-lg text-muted-foreground">{icon}</span>
      <span className="flex flex-col">
        <span className="font-medium">{label}</span>
        <span className="text-xs text-muted-foreground mt-0.5">
          {description}
        </span>
      </span>
    </>
  );
};

type NavMenuProps = {
  label: string;
  isOpen: boolean;
  onMouseEnter: () => void;
  onMouseLeave: () => void;
};

const NavMenu = ({
  label,
  children,
  isOpen,
  onMouseEnter,
  onMouseLeave,
}: PropsWithChildren<NavMenuProps>) => {
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: TODO: Fix this
    <div
      className="relative"
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
    >
      <button
        type="button"
        className="flex items-center gap-1 text-sm font-medium text-foreground/80 hover:text-foreground py-4 px-1 transition-colors"
      >
        {label}
        <FaChevronDown className="size-3 mt-1" />
      </button>
      {isOpen && <DropdownContent>{children}</DropdownContent>}
    </div>
  );
};

const NavLink = (props: PropsWithChildren<LinkProps>) => {
  return (
    <Link
      className="text-sm font-medium text-foreground/80 hover:text-foreground py-4 px-1 transition-colors"
      {...props}
    />
  );
};

const DesktopNavigationContent = () => {
  const { t } = useTranslation('public');

  const [activeDropdown, setActiveDropdown] = useState<
    'game' | 'resources' | 'guides' | 'social' | null
  >(null);

  return (
    <nav className="hidden lg:flex max-w-7xl mx-auto px-4 w-[calc(100%-1rem)] bg-card justify-between my-4 mb-6 border border-border rounded-md shadow-xl z-20 transition-colors">
      <div className="flex items-center justify-between w-full">
        <div className="flex items-center gap-8">
          <Link to="/">
            <img
              alt={t('Pillage First! logo')}
              width="200"
              height="30"
              src="/pillage-first-logo-horizontal.svg"
            />
          </Link>

          <div className="flex items-center gap-6">
            <NavMenu
              label={t('Game')}
              isOpen={activeDropdown === 'game'}
              onMouseEnter={() => setActiveDropdown('game')}
              onMouseLeave={() => setActiveDropdown(null)}
            >
              <Link
                to="/game-worlds/create"
                className="flex items-start gap-3 px-4 py-2.5 text-sm text-foreground hover:bg-muted transition-colors"
              >
                <DropdownLinkContent
                  label={t('Create a new game world')}
                  description={t('Create and configure a new world')}
                  icon={<IoCreate />}
                />
              </Link>
              <Link
                to="/game-worlds"
                className="flex items-start gap-3 px-4 py-2.5 text-sm text-foreground hover:bg-muted transition-colors"
              >
                <DropdownLinkContent
                  label={t('Your game worlds')}
                  description={t('Manage your existing game worlds')}
                  icon={<BiWorld />}
                />
              </Link>
              <Link
                to="/game-worlds/import"
                className="flex items-start gap-3 px-4 py-2.5 text-sm text-foreground hover:bg-muted transition-colors"
              >
                <DropdownLinkContent
                  label={t('Import game world')}
                  description={t('Import existing game world')}
                  icon={<CiImport />}
                />
              </Link>
            </NavMenu>

            <NavMenu
              label={t('Resources')}
              isOpen={activeDropdown === 'resources'}
              onMouseEnter={() => setActiveDropdown('resources')}
              onMouseLeave={() => setActiveDropdown(null)}
            >
              <Link
                to="/frequently-asked-questions"
                className="flex items-start gap-3 px-4 py-2.5 text-sm text-foreground hover:bg-muted transition-colors"
              >
                <DropdownLinkContent
                  label={t('Frequently asked questions')}
                  description={t('Answers to common questions')}
                  icon={<IoIosChatbubbles />}
                />
              </Link>
              <Link
                to="/get-involved"
                className="flex items-start gap-3 px-4 py-2.5 text-sm text-foreground hover:bg-muted transition-colors"
              >
                <DropdownLinkContent
                  label={t('Get involved')}
                  description={t('Contribute or join the community')}
                  icon={<PiHandshakeBold />}
                />
              </Link>
              <Link
                to="/self-hosting"
                className="flex items-start gap-3 px-4 py-2.5 text-sm text-foreground hover:bg-muted transition-colors"
              >
                <DropdownLinkContent
                  label={t('Host on Netlify')}
                  description={t('Deploy your own copy of the game')}
                  icon={<PiCloudArrowUpBold />}
                />
              </Link>
              <div className="flex items-start gap-3 px-4 py-2.5 text-sm text-foreground hover:bg-muted transition-colors opacity-50">
                <DropdownLinkContent
                  label={t('Wiki (coming soon)')}
                  description={t('Learn about the game')}
                  icon={<GrHelpBook />}
                />
              </div>
            </NavMenu>

            <NavLink to="/latest-updates">{t('Latest updates')}</NavLink>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Link to="/game-worlds/create">
            <Button>{t('Create new world')}</Button>
          </Link>
          <DiscordButton>Discord</DiscordButton>
        </div>
      </div>
    </nav>
  );
};

export const DesktopNavigation = () => {
  const { key } = useLocation();

  return <DesktopNavigationContent key={key} />;
};

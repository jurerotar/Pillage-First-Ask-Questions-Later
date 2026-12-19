import { Activity, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { BiWorld } from 'react-icons/bi';
import { CiImport } from 'react-icons/ci';
import { FaRedditAlien, FaRss } from 'react-icons/fa';
import { FaDiscord, FaGithub, FaRegNewspaper } from 'react-icons/fa6';
import { GrHelpBook } from 'react-icons/gr';
import { HiOutlineMenu } from 'react-icons/hi';
import { IoIosChatbubbles } from 'react-icons/io';
import { IoCloseOutline, IoCreate } from 'react-icons/io5';
import { PiCloudArrowUpBold, PiHandshakeBold } from 'react-icons/pi';
import { Link, useLocation } from 'react-router';
import { Text } from 'app/components/text';
import { Button } from 'app/components/ui/button';
import { useDialog } from 'app/hooks/use-dialog';

export const MobileNavigation = () => {
  const { t } = useTranslation('public');
  const { key } = useLocation();
  const { isOpen, openModal, closeModal } = useDialog();

  // biome-ignore lint/correctness/useExhaustiveDependencies: Key is expected
  useEffect(() => {
    closeModal();
  }, [key, closeModal]);

  return (
    <header className="flex lg:hidden mt-2 mb-4 mx-2 p-2 w-[calc(100%-1rem)] justify-between items-center shadow-2xl border border-border rounded-lg bg-card transition-colors">
      <Link to="/">
        <img
          alt={t('Pillage First! logo')}
          width="200"
          height="30"
          src="/pillage-first-logo-horizontal.svg"
        />
      </Link>
      <div className="flex items-center">
        <button
          className="p-2 bg-muted rounded-md transition-transform active:scale-95 active:shadow-inner"
          type="button"
          aria-label={t('Open navigation menu')}
          onClick={openModal}
        >
          <HiOutlineMenu className="text-xl text-foreground" />
        </button>
        <Activity mode={isOpen ? 'visible' : 'hidden'}>
          <div className="fixed inset-0 z-50 bg-background/50 p-safe backdrop-blur-xs">
            <div className="m-2 bg-card rounded-lg h-[calc(100%-1rem)] p-4 overflow-y-auto scrollbar-hidden border border-border shadow-2xl">
              <div className="relative flex flex-col gap-2 w-full h-full">
                <button
                  className="absolute -top-2 -right-2 p-2 bg-muted rounded-md transition-transform active:scale-95 active:shadow-inner"
                  type="button"
                  aria-label={t('Close navigation menu')}
                  onClick={closeModal}
                >
                  <IoCloseOutline className="text-xl text-foreground" />
                </button>
                <Link to="/">
                  <img
                    alt={t('Pillage First! logo')}
                    width="200"
                    height="30"
                    src="/pillage-first-logo-horizontal.svg"
                  />
                </Link>

                <div className="border border-dashed border-border w-full" />
                <div className="flex flex-col gap-2">
                  <Text className="text-2xs font-semibold uppercase text-muted-foreground">
                    {t('Game')}
                  </Text>
                  <ul className="flex flex-col gap-2">
                    <li>
                      <Link
                        className="inline-flex gap-2 items-center"
                        to="/game-worlds/create"
                      >
                        <IoCreate className="text-muted-foreground text-lg" />
                        <Text className="font-medium">
                          {t('Create a new game world')}
                        </Text>
                      </Link>
                    </li>
                    <li>
                      <Link
                        className="inline-flex gap-2 items-center"
                        to="/game-worlds"
                      >
                        <BiWorld className="text-muted-foreground text-lg" />
                        <Text className="font-medium">
                          {t('Your game worlds')}
                        </Text>
                      </Link>
                    </li>
                    <li>
                      <Link
                        className="inline-flex gap-2 items-center"
                        to="/game-worlds/import"
                      >
                        <CiImport className="text-muted-foreground text-lg" />
                        <Text className="font-medium">
                          {t('Import game world')}
                        </Text>
                      </Link>
                    </li>
                  </ul>
                </div>

                <div className="border border-dashed border-border w-full" />

                <ul className="flex flex-col gap-2">
                  <li>
                    <Link
                      className="inline-flex gap-2 items-center"
                      to="/latest-updates"
                    >
                      <FaRegNewspaper className="text-muted-foreground text-lg" />
                      <Text className="font-medium">{t('Latest updates')}</Text>
                    </Link>
                  </li>
                </ul>

                <div className="border border-dashed border-border w-full" />
                <div className="flex flex-col gap-2">
                  <Text className="text-2xs font-semibold uppercase text-muted-foreground">
                    {t('Resources')}
                  </Text>
                  <ul className="flex flex-col gap-2">
                    <li>
                      <Link
                        className="inline-flex gap-2 items-center"
                        to="/frequently-asked-questions"
                      >
                        <IoIosChatbubbles className="text-muted-foreground text-lg" />
                        <Text className="font-medium">
                          {t('Frequently asked questions')}
                        </Text>
                      </Link>
                    </li>
                    <li>
                      <Link
                        className="inline-flex gap-2 items-center"
                        to="/get-involved"
                      >
                        <PiHandshakeBold className="text-muted-foreground text-lg" />
                        <Text className="font-medium">{t('Get involved')}</Text>
                      </Link>
                    </li>
                    <li>
                      <Link
                        className="inline-flex gap-2 items-center"
                        to="/self-hosting"
                      >
                        <PiCloudArrowUpBold className="text-muted-foreground text-lg" />
                        <Text className="font-medium">
                          {t('Host on Netlify')}
                        </Text>
                      </Link>
                    </li>
                    <li>
                      <span className="inline-flex gap-2 items-center opacity-50">
                        <GrHelpBook className="text-muted-foreground text-lg" />
                        <Text className="font-medium">
                          {t('Wiki (coming soon)')}
                        </Text>
                      </span>
                    </li>
                  </ul>
                </div>

                <div className="border border-dashed border-border w-full" />
                <div className="flex flex-col gap-2">
                  <Text className="text-2xs font-semibold uppercase text-muted-foreground">
                    {t('Community & support')}
                  </Text>
                  <ul className="flex flex-wrap gap-2">
                    <li>
                      <a
                        href="https://discord.gg/Ep7NKVXUZA"
                        rel="noopener noreferrer nofollow"
                        target="_blank"
                        className="flex items-center justify-center gap-2 rounded-full bg-[#5865F2] shadow-md p-2 hover:opacity-80 transition-opacity"
                        aria-label="Discord"
                      >
                        <FaDiscord className="text-2xl md:text-3xl text-white" />
                      </a>
                    </li>
                    <li>
                      <a
                        href="https://www.reddit.com/r/PillageFirst/"
                        rel="noopener noreferrer nofollow"
                        target="_blank"
                        className="flex items-center justify-center gap-2 rounded-full bg-[#ff5700] shadow-md p-2 hover:opacity-80 transition-opacity"
                        aria-label="Reddit"
                      >
                        <FaRedditAlien className="text-2xl md:text-3xl text-white" />
                      </a>
                    </li>
                    <li>
                      <a
                        href="https://github.com/jurerotar/Pillage-First-Ask-Questions-Later"
                        rel="noopener noreferrer nofollow"
                        target="_blank"
                        className="flex items-center justify-center gap-2 rounded-full bg-[#24292e] shadow-md p-2 hover:opacity-80 transition-opacity"
                        aria-label="GitHub"
                      >
                        <FaGithub className="text-2xl md:text-3xl text-white" />
                      </a>
                    </li>
                    <li>
                      <a
                        href="https://pillagefirst.com/rss.xml"
                        rel="noopener noreferrer nofollow"
                        target="_blank"
                        className="flex items-center justify-center gap-2 rounded-full bg-[#f26522] shadow-md p-2 hover:opacity-80 transition-opacity"
                        aria-label="RSS"
                      >
                        <FaRss className="text-2xl md:text-3xl text-white" />
                      </a>
                    </li>
                  </ul>
                </div>
                <div className="flex flex-1" />
                <div className="border border-dashed border-border w-full" />
                <div className="flex justify-center gap-2">
                  <Link to="/game-worlds/create">
                    <Button>{t('Create new world')}</Button>
                  </Link>
                  <Link to="/game-worlds">
                    <Button variant="outline">{t('Your game worlds')}</Button>
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </Activity>
      </div>
    </header>
  );
};

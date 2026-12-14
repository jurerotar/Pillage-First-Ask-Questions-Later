import { useState } from 'react';
import {
  FaDownload,
  FaEllipsisVertical,
  FaShareNodes,
  FaSpinner,
  FaTrash,
} from 'react-icons/fa6';
import { IoCopyOutline } from 'react-icons/io5';
import { Link } from 'react-router';
import { env } from '@pillage-first/utils/env';
import {
  encodeAppVersionToDatabaseUserVersion,
  isSupportedDatabaseUserVersion,
} from '@pillage-first/utils/version';
import { ShareGameWorldDialog } from 'app/(public)/(game-worlds)/(index)/components/share-game-world-dialog';
import { useGameWorldActions } from 'app/(public)/(game-worlds)/hooks/use-game-world-actions';
import type { GameWorldListingEntry } from 'app/(public)/(game-worlds)/utils/game-world-listing';
import { Text } from 'app/components/text';
import { Alert } from 'app/components/ui/alert';
import { Badge } from 'app/components/ui/badge';
import { Button } from 'app/components/ui/button';
import { ConfirmationDialog } from 'app/components/ui/confirmation-dialog';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from 'app/components/ui/popover';
import { useDialog } from 'app/hooks/use-dialog';
import { useIntl } from 'app/hooks/use-intl';
import { daysSince } from 'app/utils/time';

type ServerCardProps = {
  server: GameWorldListingEntry;
};

export const ServerCard = ({ server }: ServerCardProps) => {
  const intl = useIntl();
  const lastOpened = server.lastOpenedAt ? new Date(server.lastOpenedAt) : null;
  const [isActionsOpen, setIsActionsOpen] = useState(false);
  const [isShareOpen, setIsShareOpen] = useState(false);
  const {
    isOpen: isDeleteOpen,
    openModal: requestDeletion,
    closeModal: cancelDeletion,
  } = useDialog();
  const {
    exportGameWorld,
    isExportGameWorldPending,
    duplicateGameWorld,
    isDuplicateGameWorldPending,
    deleteGameWorld,
    isDeleteGameWorldPending,
  } = useGameWorldActions();

  const isActionPending =
    isExportGameWorldPending ||
    isDuplicateGameWorldPending ||
    isDeleteGameWorldPending;

  const appVersion = env.VERSION;

  const timeSinceCreation = daysSince(server.createdAt, intl);

  const gameWorldVersion = server.version ?? '0.0.0';

  const shouldDisplayGameWorldOutdatedAlert = !isSupportedDatabaseUserVersion(
    encodeAppVersionToDatabaseUserVersion(gameWorldVersion),
    appVersion,
  );

  return (
    <div
      key={server.id}
      className="relative flex flex-col w-full md:w-auto md:min-w-100 gap-2 rounded-xs border border-border bg-transparent p-2 px-4 shadow-lg"
    >
      <Popover
        open={isActionsOpen}
        onOpenChange={setIsActionsOpen}
      >
        <PopoverTrigger
          render={
            <Button
              aria-label="Game world actions"
              aria-busy={isActionPending}
              className="absolute right-2 top-2 rounded-full border-border/70 bg-background/80 shadow-sm backdrop-blur-sm"
              disabled={isActionPending}
              size="icon"
              variant="outline"
            >
              {isActionPending ? (
                <FaSpinner className="animate-spin" />
              ) : (
                <FaEllipsisVertical />
              )}
            </Button>
          }
        />
        <PopoverContent
          align="end"
          className="rounded-lg p-1 shadow-xl"
          side="bottom"
        >
          <div className="flex flex-col">
            <Button
              className="h-8 justify-start gap-2 px-2 text-xs"
              disabled={isActionPending}
              variant="ghost"
              onClick={() => {
                setIsActionsOpen(false);
                setIsShareOpen(true);
              }}
            >
              <FaShareNodes className="text-gray-400 size-3.5" />
              Share game world
            </Button>
            <Button
              className="h-8 justify-start gap-2 px-2 text-xs"
              disabled={isActionPending}
              variant="ghost"
              onClick={() => {
                setIsActionsOpen(false);
                exportGameWorld({ server });
              }}
            >
              {isExportGameWorldPending ? (
                <FaSpinner className="text-gray-400 animate-spin size-3.5" />
              ) : (
                <FaDownload className="text-gray-400 size-3.5" />
              )}
              <span>
                {isExportGameWorldPending
                  ? 'Exporting game world...'
                  : 'Export game world'}
              </span>
            </Button>
            <Button
              className="h-8 justify-start gap-2 px-2 text-xs"
              disabled={isActionPending}
              variant="ghost"
              onClick={() => {
                setIsActionsOpen(false);
                duplicateGameWorld({ server });
              }}
            >
              {isDuplicateGameWorldPending ? (
                <FaSpinner className="text-gray-400 animate-spin size-3.5" />
              ) : (
                <IoCopyOutline className="text-gray-400 size-3.5" />
              )}
              <span>
                {isDuplicateGameWorldPending
                  ? 'Duplicating game world...'
                  : 'Duplicate game world'}
              </span>
            </Button>
            <Button
              className="h-8 justify-start gap-2 px-2 text-xs text-red-500 hover:text-red-500"
              disabled={isActionPending}
              variant="ghost"
              onClick={() => {
                setIsActionsOpen(false);
                requestDeletion();
              }}
            >
              {isDeleteGameWorldPending ? (
                <FaSpinner className="animate-spin size-3.5" />
              ) : (
                <FaTrash className="size-3.5" />
              )}
              <span>
                {isDeleteGameWorldPending
                  ? 'Deleting game world...'
                  : 'Delete game world'}
              </span>
            </Button>
          </div>
        </PopoverContent>
      </Popover>
      <ConfirmationDialog
        open={isDeleteOpen}
        title="Delete game world?"
        description={
          <>
            This permanently deletes <strong>{server.name}</strong> and all
            progress in this world. Download a backup first if you want to keep
            a copy.
          </>
        }
        confirmLabel="Delete world"
        confirmDisabled={isActionPending}
        onClose={cancelDeletion}
        onConfirm={() => deleteGameWorld({ server })}
        footerActions={
          <Button
            className="mr-auto"
            variant="outline"
            disabled={isActionPending}
            onClick={() => exportGameWorld({ server })}
          >
            <FaDownload />
            {isExportGameWorldPending ? 'Exporting…' : 'Download backup'}
          </Button>
        }
      />
      <ShareGameWorldDialog
        server={server}
        isOpen={isShareOpen}
        onClose={() => setIsShareOpen(false)}
      />
      <Text as="h2">{server.name}</Text>
      <div className="flex gap-2 flex-wrap">
        <Badge variant="successive">{server.configuration.speed}x</Badge>
        <Badge variant="successive">{server.playerConfiguration.tribe}</Badge>
        <Badge variant="successive">
          {server.configuration.mapSize}x{server.configuration.mapSize}
        </Badge>
        <Badge
          variant={
            shouldDisplayGameWorldOutdatedAlert ? 'destructive' : 'successive'
          }
        >
          v{gameWorldVersion}
        </Badge>
      </div>
      <div className="flex gap-2 flex-wrap">
        <span className="flex gap-2">
          <Text className="font-medium">Seed:</Text>
          <Text>
            <code>{server.seed}</code>
          </Text>
        </span>
        <span className="flex gap-2">
          <Text className="font-medium">Created:</Text>
          <Text>{timeSinceCreation}</Text>
        </span>
        {lastOpened && (
          <span className="flex gap-2">
            <Text
              as="span"
              className="font-medium"
            >
              Last opened:
            </Text>
            <Text as="span">
              <time dateTime={lastOpened.toISOString()}>
                {daysSince(lastOpened.getTime(), intl)}
              </time>
            </Text>
          </span>
        )}
      </div>
      {shouldDisplayGameWorldOutdatedAlert && (
        <Alert variant="error">
          This game world is incompatible with the latest version of the app.
          Check out{' '}
          <Link
            className="underline"
            to="/frequently-asked-questions#updating-game-worlds-to-latest-version"
          >
            frequently asked questions
          </Link>{' '}
          for more information.
        </Alert>
      )}
      {!shouldDisplayGameWorldOutdatedAlert && (
        <Link to={`/game/${server.slug}/v-1/resources`}>
          <Button variant="default">Enter</Button>
        </Link>
      )}
    </div>
  );
};

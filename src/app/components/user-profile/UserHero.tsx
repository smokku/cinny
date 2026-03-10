/*
Cinny Project
Copyright 2021-present Ajay Bura
SPDX-License-Identifier: AGPL-3.0-only
https://cinny.in

Please see LICENSE file in root of repository for full details.
*/

import React, { ReactNode, useState } from 'react';
import {
  Avatar,
  Badge,
  Box,
  Button,
  color,
  config,
  Icon,
  Icons,
  Modal,
  Overlay,
  OverlayBackdrop,
  OverlayCenter,
  Scroll,
  Text,
} from 'folds';
import classNames from 'classnames';
import FocusTrap from 'focus-trap-react';
import Linkify from 'linkify-react';
import * as css from './styles.css';
import { UserAvatar } from '../user-avatar';
import colorMXID from '../../../util/colorMXID';
import { getMxIdLocalPart } from '../../utils/matrix';
import { BreakWord, LineClamp3, PreWrap } from '../../styles/Text.css';
import { UserPresence } from '../../hooks/useUserPresence';
import { AvatarPresence, PresenceBadge } from '../presence';
import { ImageViewer } from '../image-viewer';
import { stopPropagation } from '../../utils/keyboard';
import { LINKIFY_OPTS } from '../../plugins/react-custom-html-parser';
import { useSetting } from '../../state/hooks/settings';
import { UserBiography, UserPronoun } from '../../hooks/useUserProfile';
import { RenderBody } from '../message/RenderBody';
import { useRoom } from '../../hooks/useRoom';
import { useRoomHeroes } from '../../hooks/storage/useRoomHeros';
import { useGetRoomName } from '../../hooks/storage/useGetRoomName';
import { useCreateRoomMembersAPI } from '../../hooks/useRoomMembers';
import { useMessageParserOptions } from '../../hooks/useMessageParserOptions';
import { useUserRoomProfileState } from '../../state/hooks/userRoomProfile';

export function UserHero({ children }: { children: ReactNode }) {
  return (
    <Box direction="Column" className={css.UserHero}>
      {children}
    </Box>
  );
}

export function UserHeroCover({
  userId,
  avatarUrl,
  bannerUrl,
  hasStatus,
}: {
  userId: string;
  avatarUrl?: string;
  bannerUrl?: string;
  hasStatus: boolean;
}) {
  const [err, setError] = useState(false);

  return (
    <div
      className={css.UserHeroCoverContainer}
      style={{
        backgroundColor: colorMXID(userId),
        filter: bannerUrl && !hasStatus ? undefined : 'brightness(50%)',
      }}
    >
      {!err && bannerUrl && (
        <img
          className={classNames(
            css.UserHeroCover,
            avatarUrl === bannerUrl && css.UserHeroCoverBlurred
          )}
          src={bannerUrl}
          alt={userId}
          decoding="async"
          draggable="false"
          onError={() => setError(true)}
        />
      )}
    </div>
  );
}
type UserHeroAvatarProps = {
  userId: string;
  avatarUrl?: string;
  presence?: UserPresence;
};
export function UserHeroAvatar({ userId, avatarUrl, presence }: UserHeroAvatarProps) {
  const [viewAvatar, setViewAvatar] = useState<string>();

  const { status } = presence ?? {};

  return (
    <div className={css.UserHeroAvatarContainer}>
      <AvatarPresence
        className={css.UserAvatarContainer}
        badge={presence && <PresenceBadge presence={presence.presence} />}
      >
        <Avatar
          as={avatarUrl ? 'button' : 'div'}
          onClick={avatarUrl ? () => setViewAvatar(avatarUrl) : undefined}
          className={css.UserHeroAvatar}
          size="500"
        >
          <UserAvatar
            className={css.UserHeroAvatarImg}
            userId={userId}
            src={avatarUrl}
            alt={userId}
            renderFallback={() => <Icon size="500" src={Icons.User} filled />}
          />
        </Avatar>
      </AvatarPresence>
      {status && (
        <div className={css.UserHeroStatus}>
          <div className={css.UserHeroStatusContent}>
            <Text title={status} className={classNames(BreakWord, LineClamp3)} size="T200">
              <Linkify options={LINKIFY_OPTS}>{status}</Linkify>
            </Text>
          </div>
        </div>
      )}
      {viewAvatar && (
        <Overlay open backdrop={<OverlayBackdrop />}>
          <OverlayCenter>
            <FocusTrap
              focusTrapOptions={{
                initialFocus: false,
                onDeactivate: () => setViewAvatar(undefined),
                clickOutsideDeactivates: true,
                escapeDeactivates: stopPropagation,
              }}
            >
              <Modal size="500" onContextMenu={(evt: any) => evt.stopPropagation()}>
                <ImageViewer
                  src={viewAvatar}
                  alt={userId}
                  requestClose={() => setViewAvatar(undefined)}
                />
              </Modal>
            </FocusTrap>
          </OverlayCenter>
        </Overlay>
      )}
    </div>
  );
}

export function UserTimezone({ timezone }: { timezone: string }) {
  const [hour24Clock] = useSetting('hour24Clock');

  let time: string | undefined;
  let offset: string | undefined;

  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: timezone,
      hour: '2-digit',
      minute: '2-digit',
      hour12: !hour24Clock,
      timeZoneName: 'shortOffset',
    }).formatToParts(new Date());

    time = parts
      .filter((p) => (p.type !== 'timeZoneName' && p.type !== 'literal') || p.type === 'literal')
      .map((p) => p.value)
      .join('')
      .trim();

    offset = parts.find((p) => p.type === 'timeZoneName')?.value; // e.g. "GMT+5:30"
  } catch (e) {
    console.error(e);
  }

  return (
    <Box as="span" alignItems="Center" gap="100">
      <Icon style={{ opacity: config.opacity.P300 }} size="50" src={Icons.Clock} />
      <Text as="span" size="T200" priority="300" truncate>
        {time} local time · {timezone}
        {offset ? ` (${offset})` : ''}
      </Text>
    </Box>
  );
}

type UserHeroNameProps = {
  displayName?: string;
  userId: string;
  pronouns?: UserPronoun[];
  showFullId?: boolean;
};
export function UserHeroName({ displayName, userId, pronouns, showFullId }: UserHeroNameProps) {
  const username = getMxIdLocalPart(userId);
  const identifier = showFullId ? userId : `@${username}`;

  return (
    <Box grow="Yes" direction="Column" gap="100">
      <Box alignItems="Center" gap="100" wrap="Wrap">
        <Text
          size="H4"
          className={classNames(BreakWord, LineClamp3)}
          title={displayName ?? username}
        >
          {displayName ?? username ?? userId}
        </Text>
      </Box>
      <Box alignItems="Center" gap="200" wrap="Wrap">
        <Text size="T200" className={classNames(BreakWord, LineClamp3)} title={identifier}>
          {identifier}
        </Text>
        {pronouns?.map((pronoun) =>
          pronoun.summary ? (
            <Badge key={pronoun.summary} variant="Primary" fill="Soft" size="400">
              <Text size="L400" truncate>
                {pronoun.summary}
              </Text>
            </Badge>
          ) : undefined
        )}
      </Box>
    </Box>
  );
}

export function UserHeroBiography({ bio }: { bio: UserBiography }) {
  const roomId = useRoom();
  const profile = useUserRoomProfileState();
  const members = useCreateRoomMembersAPI(roomId);
  const getRoomHeroes = useRoomHeroes();
  const getRoomName = useGetRoomName(getRoomHeroes);
  const { htmlReactParserOptions, linkifyOpts } = useMessageParserOptions(
    roomId,
    getRoomName,
    members.getName,
    undefined,
    profile
  );

  return (
    <Scroll
      data-profile-bio
      direction="Vertical"
      variant="SurfaceVariant"
      visibility="Always"
      size="300"
      style={{
        backgroundColor: color.Background.Container,
        borderRadius: config.radii.R400,
        maxHeight: '200px',
      }}
    >
      <Box style={{ padding: config.space.S200, wordBreak: 'break-word' }}>
        <Text
          as="div"
          size="T200"
          priority="400"
          className={bio.formattedBody ? undefined : PreWrap}
        >
          <RenderBody
            body={bio.body}
            customBody={bio.formattedBody || undefined}
            htmlReactParserOptions={htmlReactParserOptions}
            linkifyOpts={linkifyOpts}
          />
        </Text>
      </Box>
    </Scroll>
  );
}

function formatProfileValue(value: unknown): string {
  if (value === null || value === undefined) return 'n/a';
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  const text = typeof value === 'object' ? JSON.stringify(value) : String(value);
  return text.length > 128 ? `${text.slice(0, 128)}...` : text;
}

export function UserProfileFields({ fields }: { fields: Record<string, unknown> }) {
  const [showMore, setShowMore] = useState(false);
  const entries = Object.entries(fields);
  if (!entries.length) return null;

  return (
    <Box direction="Column" gap="100">
      <Button
        variant="Secondary"
        size="300"
        fill="None"
        aria-expanded={showMore}
        onClick={() => setShowMore(!showMore)}
        after={<Icon size="50" src={showMore ? Icons.ChevronTop : Icons.ChevronBottom} />}
        style={{ padding: '1rem', justifyContent: 'flex-start', width: 'fit-content' }}
      >
        <Text size="T200" priority="400">
          {showMore ? 'Show less' : `+ ${entries.length} more info`}
        </Text>
      </Button>

      {showMore && (
        <Box
          direction="Column"
          style={{
            padding: config.space.S200,
            backgroundColor: color.Surface.Container,
            borderRadius: config.radii.R400,
          }}
        >
          {entries.map(([key, value]) => (
            <Box
              key={key}
              className={BreakWord}
              direction="Column"
              style={{ marginBottom: config.space.S100 }}
            >
              <Text size="T200" priority="400" style={{ letterSpacing: '0.05em' }}>
                {key}
              </Text>
              <Text size="T200" priority="300">
                {formatProfileValue(value)}
              </Text>
            </Box>
          ))}
        </Box>
      )}
    </Box>
  );
}

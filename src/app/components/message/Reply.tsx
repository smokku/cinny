/*
Cinny Project
Copyright 2021-present Ajay Bura
SPDX-License-Identifier: AGPL-3.0-only
https://cinny.in

Please see LICENSE file in root of repository for full details.
*/

import { Box, Icon, Icons, Text, color, config, toRem } from 'folds';
import React, { MouseEventHandler, ReactNode, useCallback, useMemo } from 'react';
import { ClientEventWithoutRoomId } from 'neurone/lib/api/types';
import { HTMLReactParserOptions } from 'html-react-parser';
import { Opts } from 'linkifyjs';
import { LinePlaceholder } from './placeholder';
import { randomNumberBetween } from '../../utils/common';
import { useRoomEvent } from '../../hooks/useRoomEvent';
import colorMXID from '../../../util/colorMXID';
import { GetMemberPowerTag } from '../../hooks/useMemberPowerTag';
import { GetRoomMemberNameCallback } from '../../hooks/useRoomMembers';
import { rContent, rUnsigned } from '../../../client/reader';
import { TimelineView } from '../../../client/room';
import { RenderInlineContent } from '../RenderInlineContent';
import { FailedToLoadContent, RedactedContent } from './MsgTypeRenderers';
import { useObservableValueOptionally } from '../../hooks/useObservableValue';
import { getLatestEditEvent } from '../../utils/room';
import { MessageContent } from '../MessageContent';
import { useClient } from '../../hooks/useClient';

type ReplyMessageProps = {
  eventId: string;
  username?: ReactNode;
  usernameColor?: string;
  children: ReactNode;
  onClick: () => void;
};
export function ReplyMessage({
  eventId,
  username,
  usernameColor,
  onClick,
  children,
}: ReplyMessageProps) {
  return (
    <Box
      as="button"
      type="button"
      alignItems="Center"
      gap="100"
      data-event-id={eventId}
      onClick={onClick}
      style={{ textAlign: 'start', cursor: 'pointer' }}
    >
      <Box shrink="No" gap="0" alignItems="Center" style={{ maxWidth: toRem(120) }}>
        <Icon style={{ color: usernameColor }} size="100" src={Icons.ReplyArrow} filled />
        {username}
      </Box>
      <Box>{children}</Box>
    </Box>
  );
}

type ReplyProps = {
  roomId: string;
  eventId: string;
  onClick: (replyId: string) => void;
  onUserClick?: MouseEventHandler<HTMLButtonElement>;
  getMemberPowerTag?: GetMemberPowerTag;
  accessibleTagColors?: Map<string, string>;
  legacyUsernameColor?: boolean;
  getMemberName: GetRoomMemberNameCallback;
  timeline?: TimelineView;
  htmlReactParserOptions: HTMLReactParserOptions;
  linkifyOpts: Opts;
};

export function Reply({
  roomId,
  eventId,
  onClick,
  onUserClick,
  getMemberPowerTag,
  accessibleTagColors,
  legacyUsernameColor,
  getMemberName,
  timeline,
  htmlReactParserOptions,
  linkifyOpts,
}: ReplyProps) {
  const ct = useClient();
  const placeholderWidth = useMemo(() => randomNumberBetween(40, 400), []);

  const redactedEvents = useObservableValueOptionally(timeline?.relations.redacted);
  const edits = useObservableValueOptionally(timeline?.relations.edits.eventToRelations);

  const replyEvent = useRoomEvent(
    roomId,
    eventId,
    useCallback(() => timeline?.findEvent(eventId), [timeline, eventId])
  );

  const sender = replyEvent?.sender;
  const powerTag = sender ? getMemberPowerTag?.(sender) : undefined;
  const tagColor = powerTag?.color ? accessibleTagColors?.get(powerTag.color) : undefined;

  const usernameColor = legacyUsernameColor ? colorMXID(sender ?? eventId) : tagColor;

  const redacted =
    redactedEvents?.has(eventId) || !!rUnsigned.redactedBecause(replyEvent?.unsigned);

  const renderEventContent = (event: ClientEventWithoutRoomId) => {
    const editEvents = edits?.get(eventId);

    const editedEvent = getLatestEditEvent(event, editEvents, redactedEvents);

    return (
      <Box direction="Column" alignSelf="Start" style={{ maxWidth: '100%' }} as="div">
        {redacted ? (
          <RedactedContent size="T300" />
        ) : (
          <MessageContent
            event={event}
            editedEvent={editedEvent}
            roomId={roomId}
            decryptionManager={ct.decryption}
            size="T300"
            truncate
          >
            {(contentEvent) => (
              <RenderInlineContent
                displayName={getMemberName(event.sender)}
                eventType={contentEvent.type}
                edited={!!editedEvent}
                content={rContent.newContent(contentEvent.content) ?? contentEvent.content}
                htmlReactParserOptions={htmlReactParserOptions}
                linkifyOpts={linkifyOpts}
              />
            )}
          </MessageContent>
        )}
      </Box>
    );
  };

  return (
    <ReplyMessage
      onClick={() => onClick(eventId)}
      usernameColor={usernameColor}
      username={
        sender && (
          <Text
            as="span"
            onContextMenu={onUserClick}
            style={{ color: usernameColor }}
            data-user-id={sender}
            size="T300"
            truncate
          >
            <b>{getMemberName(sender)}</b>
          </Text>
        )
      }
      eventId={eventId}
    >
      {replyEvent && renderEventContent(replyEvent)}
      {replyEvent === null && <FailedToLoadContent size="T300" truncate />}
      {replyEvent === undefined && (
        <LinePlaceholder
          style={{
            backgroundColor: color.SurfaceVariant.ContainerActive,
            width: toRem(placeholderWidth),
            maxWidth: '100%',
            margin: `${toRem(2)} 0`,
            height: `calc(${config.lineHeight.T300} - ${toRem(4)})`,
          }}
        />
      )}
    </ReplyMessage>
  );
}

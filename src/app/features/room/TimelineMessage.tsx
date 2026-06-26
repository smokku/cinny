import React from 'react';
import { config } from 'folds';
import { rContent, rUnsigned } from '../../../client/reader';
import { TimelineView } from '../../../client/room';
import { RedactedContent, Reply } from '../../components/message';
import { MessageContent } from '../../components/MessageContent';
import { RenderMessageContent } from '../../components/RenderMessageContent';
import { useClient } from '../../hooks/useClient';
import { useRoom } from '../../hooks/useRoom';
import { GetMemberPowerTag } from '../../hooks/useMemberPowerTag';
import {
  useInlinePreviewOptions,
  useMessageParserOptions,
} from '../../hooks/useMessageParserOptions';
import { getLatestEditEvent } from '../../utils/room';
import { useTimelineRelations } from './hooks/useTimeline';
import { useSendReaction } from './hooks/useSendReaction';
import { Message, MessageProps, Reactions } from './message';
import { MessageLayout } from '../../state/settings';
import { MessageEditor } from './message/MessageEditor';

export type TimelineMessageProps = Omit<
  MessageProps,
  'reply' | 'reactionEvents' | 'redacted' | 'memberPowerTag' | 'editedEvent'
> &
  Pick<ReturnType<typeof useMessageParserOptions>, 'htmlReactParserOptions' | 'linkifyOpts'> & {
    previewOptions: ReturnType<typeof useInlinePreviewOptions>;
    relations: ReturnType<typeof useTimelineRelations>;
    timeline: TimelineView;
    replyEventId?: string;
    onReferenceClick: (eventId: string) => void;
    getMemberPowerTag: GetMemberPowerTag;
    reactionSender: ReturnType<typeof useSendReaction>['reactionSender'];
    canRedactReaction: boolean;
    mediaAutoLoad: boolean;
    showUrlPreview: boolean;
    onEditId: (eventId?: string) => void;
  };

export function TimelineMessage({
  timeline,
  replyEventId,
  onReferenceClick,
  getMemberPowerTag,
  reactionSender,
  canRedactReaction,
  mediaAutoLoad,
  showUrlPreview,
  htmlReactParserOptions,
  previewOptions,
  relations: { redacted, reactions, edits },
  linkifyOpts,
  ...props
}: TimelineMessageProps) {
  const ct = useClient();
  const { event, membersAPI, edit, imagePackRooms, onEditId, canSendReaction } = props;
  const { legacyUsernameColor, accessibleTagColors, onUserClick, messageLayout } = props;
  const removed = redacted.has(event.event_id) || !!rUnsigned.redactedBecause(event.unsigned);
  const roomId = useRoom();
  const reactionEvents = reactions.get(event.event_id)?.filter((r) => !redacted.has(r.event_id));
  const reactionSenderTarget =
    reactionSender?.localEvent.original.content['m.relates_to'].event_id === event.event_id;

  const editEvents = edits.get(event.event_id);
  const editedEvent = getLatestEditEvent(event, editEvents, redacted);
  const replyJSX = replyEventId ? (
    <Reply
      roomId={roomId}
      eventId={replyEventId}
      onClick={onReferenceClick}
      onUserClick={onUserClick}
      getMemberPowerTag={getMemberPowerTag}
      accessibleTagColors={accessibleTagColors}
      legacyUsernameColor={legacyUsernameColor}
      getMemberName={membersAPI.getName}
      timeline={timeline}
      {...previewOptions}
    />
  ) : null;

  const reactionJSX = (reactionSenderTarget || (reactionEvents && reactionEvents?.length > 0)) && (
    <Reactions
      style={{ marginTop: config.space.S200 }}
      roomId={roomId}
      reactions={reactionEvents ?? []}
      reactionSender={reactionSenderTarget ? reactionSender : undefined}
      eventId={event.event_id}
      canSendReaction={canSendReaction}
      canRedactReaction={canRedactReaction}
    />
  );

  return (
    <Message
      {...props}
      editedEvent={editedEvent}
      data-message-id={event.event_id}
      data-sender-id={event.sender}
      reactionEvents={reactionEvents?.length ? reactionEvents : undefined}
      redacted={removed}
      memberPowerTag={getMemberPowerTag(event.sender)}
      reply={replyJSX}
    >
      {removed ? (
        <RedactedContent />
      ) : (
        <MessageContent
          event={event}
          editedEvent={editedEvent}
          roomId={roomId}
          decryptionManager={ct.decryption}
        >
          {(contentEvent) =>
            edit ? (
              <MessageEditor
                style={{ maxWidth: '100%', width: '100vw' }}
                roomId={roomId}
                eventId={event.event_id}
                contentEvent={contentEvent}
                imagePackRooms={imagePackRooms}
                onCancel={onEditId}
              />
            ) : (
              <RenderMessageContent
                displayName={membersAPI.getName(event.sender)}
                eventType={contentEvent.type}
                ts={event.origin_server_ts}
                edited={!!editedEvent}
                content={rContent.newContent(contentEvent.content) ?? contentEvent.content}
                mediaAutoLoad={mediaAutoLoad}
                urlPreview={showUrlPreview}
                htmlReactParserOptions={htmlReactParserOptions}
                linkifyOpts={linkifyOpts}
                outlineAttachment={messageLayout === MessageLayout.Bubble}
              />
            )
          }
        </MessageContent>
      )}
      {reactionJSX}
    </Message>
  );
}

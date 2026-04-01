import React, { useMemo } from 'react';
import { Box, Chip, Text, config } from 'folds';
import { getLatestEditEvent } from '../../utils/room';
import { useClient } from '../../hooks/useClient';
import { useMediaAuthentication } from '../../hooks/useMediaAuthentication';
import { StackedAvatar } from '../../components/stacked-avatar';
import { UserAvatar } from '../../components/user-avatar';
import { MessageContent } from '../../components/MessageContent';
import { mxcToHttp } from '../../../client/mxcToHttp';
import { rContent } from '../../../client/reader';
import { TimelineMessage, TimelineMessageProps } from '../room/TimelineMessage';
import { formatThreadReplyCount, ForumPost } from './forumPosts';
import * as css from './ForumView.css';

type ForumThreadItemProps = Omit<TimelineMessageProps, 'event' | 'collapse'> & {
  post: ForumPost;
  roomId: string;
  onClick: (id: string) => void;
};
export function ForumThreadItem({ post, roomId, onClick, ...rootProps }: ForumThreadItemProps) {
  const ct = useClient();
  const members = rootProps.membersAPI;
  const authenticated = useMediaAuthentication();
  const mEventId = post.event.event_id;
  const { replies: visibleReplies } = post;
  const uniqueSenders = useMemo(
    () => [...new Set(visibleReplies.map((ev) => ev.sender).filter((id): id is string => !!id))],
    [visibleReplies]
  );

  const lastReply = visibleReplies.at(-1);
  const { edits, redacted } = rootProps.relations;
  const editedReply =
    lastReply && getLatestEditEvent(lastReply, edits.get(lastReply.event_id), redacted);
  const lastSenderId = lastReply?.sender ?? '';
  const lastDisplayName = members.getName(lastSenderId);
  const handleCardClick = (evt: React.MouseEvent) => {
    // Don't open thread if the click originated from a button, link, or other interactive element
    const target = evt.target as HTMLElement;
    if (!evt.currentTarget.contains(target) || window.getSelection()?.toString()) return;
    if (target.closest('button, a, input, video, audio, [contenteditable], [role="button"]'))
      return;
    onClick(mEventId);
  };

  return (
    <Box
      className={css.ForumThreadItem}
      direction="Row"
      alignItems="Center"
      onClick={handleCardClick}
      style={{ marginTop: config.space.S200 }}
    >
      <Box direction="Column" grow="Yes" style={{ minWidth: 0 }}>
        <TimelineMessage {...rootProps} event={post.event} collapse={false} />

        {/* Thread reply chip */}
        <Box style={{ paddingLeft: config.space.S700, paddingTop: config.space.S100 }}>
          <Chip
            as="button"
            style={{ alignSelf: 'flex-start' }}
            size="400"
            variant="SurfaceVariant"
            radii="300"
            onClick={(evt: React.MouseEvent) => {
              evt.stopPropagation();
              onClick(mEventId);
            }}
            before={
              uniqueSenders.length > 0 ? (
                <Box alignItems="Center" style={{ gap: 0 }}>
                  {uniqueSenders.slice(0, 3).map((sid) => {
                    const avatarMxc = members.getAvatar(sid);
                    const avatarUrl = avatarMxc
                      ? mxcToHttp(ct.session.baseUrl, avatarMxc, authenticated).thumbnail({
                          width: 20,
                          height: 20,
                          method: 'crop',
                        })
                      : undefined;
                    const dn = members.getName(sid);
                    return (
                      <StackedAvatar
                        key={sid}
                        title={dn}
                        size="200"
                        variant="SurfaceVariant"
                        radii="Pill"
                      >
                        <UserAvatar
                          userId={sid}
                          src={avatarUrl}
                          alt={dn}
                          renderFallback={() => (
                            <span style={{ fontSize: '10px', fontWeight: 'bold', lineHeight: 1 }}>
                              {dn[0]?.toUpperCase() ?? '?'}
                            </span>
                          )}
                        />
                      </StackedAvatar>
                    );
                  })}
                </Box>
              ) : undefined
            }
          >
            <Text size="T300" style={{ whiteSpace: 'nowrap' }}>
              {formatThreadReplyCount(post.replyCount, post.redactedCount)}
            </Text>
            {lastReply && (
              <MessageContent
                roomId={roomId}
                event={lastReply}
                editedEvent={editedReply}
                decryptionManager={ct.decryption}
                size="T300"
                truncate
              >
                {(reply) => {
                  const lastContent = rContent.newContent(reply.content) ?? reply.content;
                  const lastBody = rContent.body(lastContent) ?? '';
                  return (
                    lastBody && (
                      <Text
                        size="T300"
                        style={{
                          opacity: 0.7,
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        &nbsp;·&nbsp;{lastDisplayName}:&nbsp;
                        {lastBody.slice(0, 60)}
                      </Text>
                    )
                  );
                }}
              </MessageContent>
            )}
          </Chip>
        </Box>
      </Box>
    </Box>
  );
}

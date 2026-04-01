/*
Cinny Project
Copyright 2021-present Ajay Bura
SPDX-License-Identifier: AGPL-3.0-only
https://cinny.in

Please see LICENSE file in root of repository for full details.
*/

import React, { RefObject, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ReactEditor } from 'slate-react';
import { Editor } from 'slate';
import { Box, Scroll, Text, config } from 'folds';
import { MessageEventWithoutRoomId } from 'neurone/lib/api/types';
import { useVirtualPaginator } from '../../../hooks/useVirtualPaginator';
import { DefaultPlaceholder, CompactPlaceholder, DividerTime } from '../../../components/message';
import { fallbackReply, getReplyId } from '../../../utils/room';
import { useSettings } from '../../../state/hooks/settings';
import { MessageLayout } from '../../../state/settings';
import { TimelineMessage } from '../TimelineMessage';
import * as css from './styles.css';
import { usePowerLevelsContext } from '../../../hooks/usePowerLevels';
import { MessageEvent, StateEvent } from '../../../../types/matrix/room';
import { useIgnoredUsers } from '../../../hooks/useIgnoredUsers';
import { useImagePackRooms } from '../../../hooks/useImagePackRooms';
import { useIsDirectRoom, useRoom } from '../../../hooks/useRoom';
import { useRoomCreators } from '../../../hooks/useRoomCreators';
import { useRoomPinnedEvents } from '../../../hooks/useRoomPinnedEvents';
import { useRoomPermissions } from '../../../hooks/useRoomPermissions';
import {
  useAccessiblePowerTagColors,
  useGetMemberPowerTag,
} from '../../../hooks/useMemberPowerTag';
import { useTheme } from '../../../hooks/useTheme';
import { useRoomCreatorsTag } from '../../../hooks/useRoomCreatorsTag';
import { usePowerLevelTags, usePowerLevelTagsState } from '../../../hooks/usePowerLevelTags';
import { ThreadTimeline } from '../../../../client/room/ThreadTimeline';
import { useObservableValue, useObservableValueListener } from '../../../hooks/useObservableValue';
import { useClient } from '../../../hooks/useClient';
import { useRoomMembersAPI, useRoomMembersAPIWithCache } from '../../../hooks/useRoomMembers';
import { useGetRoomName } from '../../../hooks/storage/useGetRoomName';
import { useRoomHeroes } from '../../../hooks/storage/useRoomHeros';
import {
  useAtBottomToggle,
  useAutoMarkAsRead,
  useEditorResizeStickBottom,
  useEventCollapse,
  useEventDivider,
  useFocusItem,
  useGetItemElement,
  useJumpHandlers,
  useMessageArrive,
  useMessageEditorOutOfViewFocus,
  useNewDividerVisiblity,
  useOnRangeChange,
  useReplyClickHandler,
  useRestoreScrollToBottom,
  useTimelineBatch,
  useTimelineContainerResizeStickBottom,
  useTimelinePaginate,
  useTimelinePrefetch,
  useTimelineRelations,
  useTimelineScrollRestore,
  useUnreadMarker,
  useUpArrowEdit,
  useUserClickHandler,
  useUsernameClickHandler,
} from '../hooks/useTimeline';
import {
  TimelineFloat,
  JumpToLatestButton,
  ComboDivider,
  PlaceholderList,
  ThreadUnreadControls,
} from '../components';
import { OutboxView } from '../OutboxView';
import { useUserReadReceipt } from '../../../hooks/useReadReceipt';
import {
  useInlinePreviewOptions,
  useMessageParserOptions,
} from '../../../hooks/useMessageParserOptions';
import { useSendReaction } from '../hooks/useSendReaction';
import { useWindowFocus } from '../../../hooks/useWindowFocus';
import { useMarkAsRead } from '../../../hooks/useMarkAsRead';

function ThreadBegins({ ts }: { ts: number }) {
  return (
    <Box
      grow="Yes"
      alignItems="Center"
      justifyContent="Center"
      direction="Column"
      className={css.ZigZagLine}
      style={{ padding: `${config.space.S700} ${config.space.S700} ${config.space.S400}` }}
      gap="700"
    >
      <Box
        style={{ padding: `${config.space.S600} 0` }}
        grow="Yes"
        alignItems="Center"
        justifyContent="Center"
        direction="Column"
        gap="300"
      >
        <Text size="H1">✦</Text>
        <Text size="L400">A Thread Begins</Text>
      </Box>
      <Text size="T200" align="Center">
        <DividerTime ts={ts} />
      </Text>
    </Box>
  );
}

type TimelineViewProps = {
  timeline: ThreadTimeline;
  threadInputRef: RefObject<HTMLElement>;
  editor: Editor;
  eventId?: string;
};

const PAGINATION_LIMIT = 80;

export function TimelineView({ timeline, threadInputRef, editor, eventId }: TimelineViewProps) {
  const ct = useClient();
  const roomId = useRoom();
  const pinnedEvents = useRoomPinnedEvents(roomId);
  const encryptedRooms = useObservableValue(ct.encryptedRooms);

  const {
    hideActivity,
    messageLayout,
    messageSpacing,
    legacyUsernameColor,
    mediaAutoLoad,
    urlPreview,
    encUrlPreview,
    developerTools,
    hour24Clock,
    dateFormatString,
    bubbleOwnRight,
  } = useSettings();

  const direct = useIsDirectRoom();
  const showUrlPreview = encryptedRooms.has(roomId) ? encUrlPreview : urlPreview;

  const ignoredUsersList = useIgnoredUsers();
  const ignoredUsersSet = useMemo(() => new Set(ignoredUsersList), [ignoredUsersList]);

  const powerLevels = usePowerLevelsContext();
  const creators = useRoomCreators(roomId);

  const getRoomHeroes = useRoomHeroes();
  const getRoomName = useGetRoomName(getRoomHeroes);

  const membersAPI = useRoomMembersAPIWithCache(roomId, useRoomMembersAPI());
  const creatorsTag = useRoomCreatorsTag();
  const powerLevelTagsState = usePowerLevelTagsState(roomId);
  const powerLevelTags = usePowerLevelTags(powerLevels, powerLevelTagsState.value);
  const getMemberPowerTag = useGetMemberPowerTag(creators, powerLevels);

  const theme = useTheme();
  const accessiblePowerTagColors = useAccessiblePowerTagColors(
    theme.kind,
    creatorsTag,
    powerLevelTags
  );

  const permissions = useRoomPermissions(creators, powerLevels);

  const canRedact = permissions.action('redact', ct.session.userId);
  const canDeleteOwn = permissions.event(MessageEvent.RoomRedaction, ct.session.userId);
  const canSendReaction = permissions.event(MessageEvent.Reaction, ct.session.userId);
  const canPinEvent = permissions.stateEvent(StateEvent.RoomPinnedEvents, ct.session.userId);
  const [editId, setEditId] = useState<string>();

  const imagePackRooms = useImagePackRooms(roomId);

  const scrollRef = useRef<HTMLDivElement>(null);
  const timelineContainerRef = useRef<HTMLDivElement>(null);

  const previewOptions = useInlinePreviewOptions(roomId, getRoomName, membersAPI.getName);
  const { linkifyOpts, htmlReactParserOptions } = useMessageParserOptions(
    roomId,
    getRoomName,
    membersAPI.getName
  );

  const threadMeta = useObservableValue(timeline.meta);
  const relations = useTimelineRelations(timeline);
  const { redacted, reactions } = relations;

  const localEventSenders = useObservableValue(timeline.outbox.senders);
  const { messageBatch, events, range, rangeAtStart, rangeAtEnd, atLiveEnd } =
    useTimelineBatch(timeline);

  const getScrollElement = useCallback(() => scrollRef.current, []);

  const readReceipt = useUserReadReceipt(timeline.threadId);

  const [eventLoading, setEventLoading] = useState(false);
  useTimelinePrefetch(timeline, PAGINATION_LIMIT, !eventLoading);
  const handlePaginate = useTimelinePaginate(timeline, PAGINATION_LIMIT, !eventLoading);

  const { getItems, scrollToItem, scrollToElement, observeBackAnchor, observeFrontAnchor } =
    useVirtualPaginator({
      count: messageBatch.size,
      limit: PAGINATION_LIMIT,
      range,
      onRangeChange: useOnRangeChange(timeline),
      getScrollElement,
      getItemElement: useGetItemElement(scrollRef),
      onEnd: handlePaginate,
    });

  const { focusItem, setFocusItem } = useFocusItem(timeline, scrollToItem);
  const focused = useWindowFocus();
  useTimelineScrollRestore(timeline, scrollRef);
  useRestoreScrollToBottom(scrollRef, messageBatch);

  const { atBottomLazy, atBottomObservable, atBottomAnchorRef } = useAtBottomToggle(
    getScrollElement,
    atLiveEnd
  );

  const { markerTs, markerTsRef } = useUnreadMarker(atBottomLazy, focused, readReceipt?.ts);

  const markAsRead = useMarkAsRead(roomId, timeline.threadId);

  const { observeNewDivider, newDividerVisible } = useNewDividerVisiblity(getScrollElement);
  const lastDividerVisibleTs = useRef<number>();
  if (newDividerVisible) {
    lastDividerVisibleTs.current = markerTs;
  }

  const autoMarkAsRead = useAutoMarkAsRead(
    atBottomObservable,
    markerTsRef,
    lastDividerVisibleTs,
    markAsRead
  );

  useMessageArrive(
    timeline,
    useCallback(() => {
      setTimeout(autoMarkAsRead, 100);
    }, [autoMarkAsRead])
  );

  useObservableValueListener(atBottomObservable, autoMarkAsRead);

  useTimelineContainerResizeStickBottom(
    timeline,
    getScrollElement,
    useCallback(() => timelineContainerRef.current, []),
    atBottomObservable,
    !focusItem && atLiveEnd
  );
  useEditorResizeStickBottom(
    getScrollElement,
    useCallback(() => threadInputRef.current, [threadInputRef]),
    atBottomObservable
  );
  useMessageEditorOutOfViewFocus(scrollRef, scrollToElement, editId);
  useUpArrowEdit(editor, setEditId);

  const { handleOpenEvent, handleJumpToUnread } = useJumpHandlers(
    timeline,
    readReceipt,
    scrollToItem,
    setFocusItem,
    setEventLoading,
    timeline.threadId
  );

  useEffect(() => {
    if (eventId) {
      handleOpenEvent(eventId);
      const t = ct.roomToTimeline.read.get(roomId);
      t?.openThread(timeline.threadId);
    }
  }, [ct, roomId, eventId, timeline, handleOpenEvent]);

  const handleUserClick = useUserClickHandler();
  const handleUsernameClick = useUsernameClickHandler(editor);
  const [replyDraft, handleReplyClick] = useReplyClickHandler(editor, timeline.threadId);

  const { reactionSender, handleAddReaction } = useSendReaction(reactions, redacted);

  const handleEdit = useCallback(
    (editEvtId?: string) => {
      if (editEvtId) {
        setEditId(editEvtId);
        return;
      }
      setEditId(undefined);
      if (editor) {
        ReactEditor.focus(editor);
      }
    },
    [editor]
  );

  const renderMatrixEvent = (event: MessageEventWithoutRoomId, item: number, collapse: boolean) => (
    <TimelineMessage
      key={event.event_id}
      data-message-item={item}
      event={event}
      threadId={timeline.threadId}
      membersAPI={membersAPI}
      messageSpacing={messageSpacing}
      messageLayout={messageLayout}
      collapse={collapse}
      highlight={focusItem?.eventId === event.event_id && focusItem.highlight}
      selected={replyDraft?.eventId === event.event_id}
      edit={editId === event.event_id}
      canDelete={canRedact || (canDeleteOwn && event.sender === ct.session.userId)}
      canSendReaction={canSendReaction}
      pinned={pinnedEvents.includes(event.event_id)}
      canPinEvent={canPinEvent}
      imagePackRooms={imagePackRooms}
      onUserClick={handleUserClick}
      onUsernameClick={handleUsernameClick}
      onReplyClick={handleReplyClick}
      onReactionToggle={handleAddReaction}
      onEditId={handleEdit}
      hideReadReceipts={hideActivity}
      showDeveloperTools={developerTools}
      accessibleTagColors={accessiblePowerTagColors}
      legacyUsernameColor={legacyUsernameColor || direct}
      hour24Clock={hour24Clock}
      dateFormatString={dateFormatString}
      bubbleOwnRight={bubbleOwnRight}
      timeline={timeline}
      relations={relations}
      replyEventId={fallbackReply(event.content) ? undefined : getReplyId(event.content)}
      onReferenceClick={handleOpenEvent}
      getMemberPowerTag={getMemberPowerTag}
      reactionSender={reactionSender}
      canRedactReaction={canRedact || canDeleteOwn}
      mediaAutoLoad={mediaAutoLoad}
      showUrlPreview={showUrlPreview}
      htmlReactParserOptions={htmlReactParserOptions}
      linkifyOpts={linkifyOpts}
      previewOptions={previewOptions}
    />
  );

  const {
    getDayDivider,
    getThreadRootDivider,
    getNewDivider,
    updateDivider,
    clearDayDivider,
    clearNewDivider,
  } = useEventDivider(markerTs);
  const { getCollapsed, updateCollapse } = useEventCollapse(timeline.threadId);
  const eventRenderer = (event: MessageEventWithoutRoomId, item: number) => {
    if (event.sender && ignoredUsersSet.has(event.sender)) {
      return null;
    }

    const newDivider = getNewDivider(event) && event.sender !== ct.session.userId;
    const dayDivider = getDayDivider(event);
    const replyCount =
      threadMeta && getThreadRootDivider(threadMeta.rootEvent) ? threadMeta.replyCount : undefined;
    const collapsed = getCollapsed(event, newDivider, dayDivider);

    const eventJSX = renderMatrixEvent(event, item, collapsed);
    updateCollapse(event, !!eventJSX);
    updateDivider(event);

    if (!eventJSX) return null;

    const dividerJSX =
      dayDivider || replyCount || newDivider ? (
        <ComboDivider
          messageSpacing={messageSpacing}
          ts={dayDivider ? event.origin_server_ts : undefined}
          replyCount={replyCount}
          unread={newDivider}
          ref={newDivider ? observeNewDivider : undefined}
        />
      ) : null;

    if (newDivider && dividerJSX) clearNewDivider();
    if (dayDivider && dividerJSX) clearDayDivider();

    return (
      <React.Fragment key={event.event_id}>
        {dividerJSX}
        {eventJSX}
      </React.Fragment>
    );
  };

  return (
    <Box grow="Yes" style={{ position: 'relative' }}>
      {events.length > 0 && !eventLoading && (
        <ThreadUnreadControls
          threadId={timeline.threadId}
          meta={timeline.meta}
          visible={!newDividerVisible}
          onJumpToUnread={handleJumpToUnread}
          onMarkAsRead={markAsRead}
        />
      )}
      <Scroll ref={scrollRef} size="0" visibility="Hover" hideTrack>
        <Box ref={timelineContainerRef} direction="Column" style={{ minHeight: '100%' }}>
          <ThreadBegins ts={threadMeta?.rootEvent.origin_server_ts ?? Date.now()} />
          <Box
            grow="No"
            direction="Column"
            justifyContent="Start"
            style={{
              padding: `${config.space.S600} ${config.space.S400} ${config.space.S600} 0`,
            }}
          >
            {!messageBatch.prev.end || !rangeAtStart || !threadMeta || eventLoading ? (
              <PlaceholderList
                ref={observeBackAnchor}
                count={5}
                Placeholder={
                  messageLayout === MessageLayout.Compact ? CompactPlaceholder : DefaultPlaceholder
                }
              />
            ) : (
              <>{eventRenderer(threadMeta.rootEvent, -1)}</>
            )}
            {!eventLoading &&
              getItems().map((item) => {
                const event = events[item];
                if (!event) return null;
                return eventRenderer(event, item);
              })}
            {(!messageBatch.next.end || !rangeAtEnd) && (
              <PlaceholderList
                ref={observeFrontAnchor}
                count={5}
                Placeholder={
                  messageLayout === MessageLayout.Compact ? CompactPlaceholder : DefaultPlaceholder
                }
              />
            )}
            {rangeAtEnd && messageBatch.next.end && (
              <OutboxView
                onReplyClick={handleOpenEvent}
                previewOptions={previewOptions}
                threadRootEvent={threadMeta?.rootEvent}
                senders={localEventSenders}
                messageBatch={messageBatch}
                membersAPI={membersAPI}
                messageLayout={messageLayout}
                messageSpacing={messageSpacing}
                onUserClick={handleUserClick}
                onUsernameClick={handleUsernameClick}
                getMemberPowerTag={getMemberPowerTag}
                accessibleTagColors={accessiblePowerTagColors}
                legacyUsernameColor={legacyUsernameColor || direct}
                bubbleOwnRight={bubbleOwnRight}
                mediaAutoLoad={mediaAutoLoad}
                urlPreview={showUrlPreview}
                htmlReactParserOptions={htmlReactParserOptions}
                linkifyOpts={linkifyOpts}
              />
            )}
            <span ref={atBottomAnchorRef} />
          </Box>
        </Box>
      </Scroll>
      {!atBottomLazy && (
        <TimelineFloat position="Bottom">
          <JumpToLatestButton getScrollElement={getScrollElement} />
        </TimelineFloat>
      )}
    </Box>
  );
}

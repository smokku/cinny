import React, { useMemo, useRef, useCallback, useEffect, useState } from 'react';
import { Box, Button, Icon, IconButton, Icons, Scroll, Spinner, Text, config } from 'folds';
import { useInfiniteQuery } from '@tanstack/react-query';
import { Timeline } from '../../../client/room';
import { useClient } from '../../hooks/useClient';
import { useRoomNavigate } from '../../hooks/useRoomNavigate';
import { useRoom } from '../../hooks/useRoom';
import { useRoomThreads } from '../../hooks/useRoomThreads';
import { useObservableValue } from '../../hooks/useObservableValue';
import { LobbyHeroSection } from '../lobby/LobbyHero';
import { ScrollTopContainer } from '../../components/scroll-top-container';
import { Page, PageContent, PageContentCenter } from '../../components/page';
import { useEditor } from '../../components/editor';
import { RoomInputPlaceholder } from '../room/RoomInputPlaceholder';
import { OutboxView } from '../room/OutboxView';
import { RoomInput } from '../room/RoomInput';
import { RoomTombstone } from '../room/RoomTombstone';
import { useCanMessage } from '../room/hooks/useCanMessage';
import { collectForumPosts, getForumReplyId } from './forumPosts';

import { ForumThreadItem } from './ForumThreadItem';
import { useWindowFocus } from '../../hooks/useWindowFocus';
import { useRoomPinnedEvents } from '../../hooks/useRoomPinnedEvents';
import { useMarkAsRead } from '../../hooks/useMarkAsRead';
import {
  useTimelineRelations,
  useUserClickHandler,
  useUsernameClickHandler,
} from '../room/hooks/useTimeline';
import { useSendReaction } from '../room/hooks/useSendReaction';
import { useSettings } from '../../state/hooks/settings';
import { usePowerLevelsContext } from '../../hooks/usePowerLevels';
import { MessageEvent, StateEvent } from '../../../types/matrix/room';
import { useIgnoredUsers } from '../../hooks/useIgnoredUsers';
import { useImagePackRooms } from '../../hooks/useImagePackRooms';
import { useRoomCreators } from '../../hooks/useRoomCreators';
import { useRoomPermissions } from '../../hooks/useRoomPermissions';
import { useAccessiblePowerTagColors, useGetMemberPowerTag } from '../../hooks/useMemberPowerTag';
import { useTheme } from '../../hooks/useTheme';
import { useRoomCreatorsTag } from '../../hooks/useRoomCreatorsTag';
import { usePowerLevelTags, usePowerLevelTagsState } from '../../hooks/usePowerLevelTags';
import { useRoomMembersAPI, useRoomMembersAPIWithCache } from '../../hooks/useRoomMembers';
import { useGetRoomName } from '../../hooks/storage/useGetRoomName';
import { useRoomHeroes } from '../../hooks/storage/useRoomHeros';
import {
  useInlinePreviewOptions,
  useMessageParserOptions,
} from '../../hooks/useMessageParserOptions';

export function ForumView({ timeline }: { timeline: Timeline }) {
  const ct = useClient();
  const roomId = useRoom();
  const editor = useEditor();
  const { navigateRoom } = useRoomNavigate();
  const roomViewRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const heroSectionRef = useRef<HTMLDivElement>(null);
  const canMessage = useCanMessage();
  const replacement = useObservableValue(ct.roomToReplacement).get(roomId);
  const encrypted = useObservableValue(ct.encryptedRooms).has(roomId);
  const senders = useObservableValue(timeline.outbox.senders);
  const batch = useObservableValue(timeline.batch);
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

  const showUrlPreview = encrypted ? encUrlPreview : urlPreview;
  const previewOptions = useInlinePreviewOptions(roomId, getRoomName, membersAPI.getName);
  const pinnedEvents = useRoomPinnedEvents(roomId);
  const { htmlReactParserOptions, linkifyOpts } = useMessageParserOptions(
    roomId,
    getRoomName,
    membersAPI.getName
  );
  const relations = useTimelineRelations(timeline);
  const { redacted, reactions } = relations;
  const { reactionSender, handleAddReaction } = useSendReaction(reactions, redacted);
  const handleUserClick = useUserClickHandler();
  const insertMention = useUsernameClickHandler(editor);
  const handleUsernameClick = canMessage && !replacement ? insertMention : handleUserClick;
  const markAsRead = useMarkAsRead(roomId);
  const firstSync = useObservableValue(ct.firstSync);
  const focused = useWindowFocus();
  const latest = useObservableValue(ct.roomToLatestMainEvent).get(roomId);
  useEffect(() => {
    if (focused && !firstSync && latest) markAsRead();
  }, [firstSync, focused, latest, markAsRead]);

  const handleOpenThread = useCallback(
    (postEventId: string) => {
      timeline.openThread(postEventId);
    },
    [timeline]
  );

  const threadQuery = useRoomThreads(roomId, false);
  const history = useInfiniteQuery({
    queryKey: ['forum-posts', ct.session.baseUrl, ct.session.userId, roomId],
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam, signal }) => timeline.loadBackwardPage(pageParam, 50, signal),
    getNextPageParam: (last) => (last.end === last.start ? undefined : last.end),
  });

  const localThreads = useObservableValue(timeline.threads);
  const [loadedThreads, setLoadedThreads] = useState(localThreads);
  useEffect(() => {
    const onThreadUpdate = () => setLoadedThreads(new Map(localThreads));
    const subscriptions = Array.from(localThreads.values()).flatMap((thread) => [
      thread.batch.subscribe(onThreadUpdate),
      thread.meta.subscribe(onThreadUpdate),
    ]);
    onThreadUpdate();
    return () => subscriptions.forEach((unsubscribe) => unsubscribe());
  }, [localThreads]);

  const posts = useMemo(
    () =>
      collectForumPosts(
        threadQuery.threads,
        [...(history.data?.pages.flatMap((page) => page.chunk) ?? []), ...batch.messages.events],
        redacted,
        loadedThreads
      ),
    [threadQuery.threads, history.data, batch.messages.events, redacted, loadedThreads]
  );
  const loading = history.isLoading || threadQuery.isLoading;
  const canLoadMore = history.hasNextPage || threadQuery.hasMore;

  return (
    <Page style={{ position: 'relative' }}>
      <Scroll ref={scrollRef} hideTrack visibility="Hover" style={{ flexGrow: 1 }}>
        <PageContent>
          <PageContentCenter>
            <ScrollTopContainer scrollRef={scrollRef} anchorRef={heroSectionRef}>
              <IconButton
                onClick={() => scrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' })}
                variant="SurfaceVariant"
                radii="Pill"
                outlined
                size="300"
                aria-label="Scroll to Top"
              >
                <Icon src={Icons.ChevronTop} size="300" />
              </IconButton>
            </ScrollTopContainer>
            <LobbyHeroSection ref={heroSectionRef} roomId={roomId} />
            <Box
              ref={roomViewRef}
              shrink="No"
              direction="Column"
              style={{ padding: `${config.space.S400} 0` }}
            >
              {replacement ? (
                <RoomTombstone roomId={roomId} replacementRoomId={replacement} />
              ) : (
                <>
                  {canMessage && (
                    <RoomInput
                      editor={editor}
                      fileDropContainerRef={roomViewRef}
                      topicPlaceholder={encrypted ? 'Start an encrypted topic…' : 'Start a topic…'}
                    />
                  )}
                  {!canMessage && (
                    <RoomInputPlaceholder
                      style={{ padding: config.space.S200 }}
                      alignItems="Center"
                      justifyContent="Center"
                    >
                      <Text align="Center">You do not have permission to post in this room</Text>
                    </RoomInputPlaceholder>
                  )}
                </>
              )}
            </Box>
            <Box direction="Column" gap="300">
              <OutboxView
                onReplyClick={handleOpenThread}
                previewOptions={previewOptions}
                senders={senders}
                messageBatch={batch}
                membersAPI={membersAPI}
                messageLayout={messageLayout}
                messageSpacing={messageSpacing}
                onUserClick={handleUserClick}
                onUsernameClick={handleUsernameClick}
                getMemberPowerTag={getMemberPowerTag}
                accessibleTagColors={accessiblePowerTagColors}
                legacyUsernameColor={legacyUsernameColor}
                bubbleOwnRight={bubbleOwnRight}
                mediaAutoLoad={mediaAutoLoad}
                urlPreview={showUrlPreview}
                htmlReactParserOptions={htmlReactParserOptions}
                linkifyOpts={linkifyOpts}
              />
              {loading && posts.length === 0 && <Spinner variant="Secondary" />}
              {history.isError && (
                <Box alignItems="Center" gap="200">
                  <Text role="alert">Could not load older topics.</Text>
                  <Button size="300" onClick={() => history.refetch()}>
                    Retry
                  </Button>
                </Box>
              )}
              {!loading && !history.isError && posts.length === 0 && (
                <Box
                  direction="Column"
                  alignItems="Center"
                  justifyContent="Center"
                  style={{ padding: config.space.S700, gap: config.space.S300 }}
                >
                  <Icon size="400" src={Icons.Message} />
                  <Text size="T300" align="Center" priority="300">
                    No posts yet.
                  </Text>
                </Box>
              )}
              {posts.map((post) => {
                const { event } = post;
                if (ignoredUsersSet.has(event.sender)) return null;
                return (
                  <ForumThreadItem
                    key={event.event_id}
                    roomId={roomId}
                    post={post}
                    onClick={handleOpenThread}
                    timeline={timeline}
                    replyEventId={getForumReplyId(event)}
                    onReferenceClick={(id) => navigateRoom(roomId, id)}
                    getMemberPowerTag={getMemberPowerTag}
                    reactionSender={reactionSender}
                    canRedactReaction={canRedact || canDeleteOwn}
                    mediaAutoLoad={mediaAutoLoad}
                    showUrlPreview={showUrlPreview}
                    htmlReactParserOptions={htmlReactParserOptions}
                    relations={relations}
                    previewOptions={previewOptions}
                    pinned={pinnedEvents.includes(event.event_id)}
                    linkifyOpts={linkifyOpts}
                    membersAPI={membersAPI}
                    messageSpacing={messageSpacing}
                    messageLayout={messageLayout}
                    highlight={false}
                    edit={editId === event.event_id}
                    canDelete={canRedact || (canDeleteOwn && event.sender === ct.session.userId)}
                    canSendReaction={canSendReaction}
                    canPinEvent={canPinEvent}
                    imagePackRooms={imagePackRooms}
                    onUserClick={handleUserClick}
                    onUsernameClick={handleUsernameClick}
                    onReplyClick={() => handleOpenThread(event.event_id)}
                    onReactionToggle={handleAddReaction}
                    onEditId={setEditId}
                    hideReadReceipts={hideActivity}
                    showDeveloperTools={developerTools}
                    accessibleTagColors={accessiblePowerTagColors}
                    legacyUsernameColor={legacyUsernameColor}
                    hour24Clock={hour24Clock}
                    dateFormatString={dateFormatString}
                    bubbleOwnRight={bubbleOwnRight}
                  />
                );
              })}
              {canLoadMore && (
                <Box>
                  <Button
                    size="300"
                    disabled={history.isFetchingNextPage || threadQuery.isLoadingMore}
                    onClick={() => {
                      if (history.hasNextPage) history.fetchNextPage();
                      if (threadQuery.hasMore) threadQuery.loadMore();
                    }}
                  >
                    Load older topics
                  </Button>
                </Box>
              )}
            </Box>
          </PageContentCenter>
        </PageContent>
      </Scroll>
    </Page>
  );
}

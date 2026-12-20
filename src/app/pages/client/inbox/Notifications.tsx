/*
Cinny Project
Copyright 2021-present Ajay Bura
SPDX-License-Identifier: AGPL-3.0-only
https://cinny.in

Please see LICENSE file in root of repository for full details.
*/

/* eslint-disable react/destructuring-assignment */
import React, {
  MouseEventHandler,
  ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  Avatar,
  Box,
  Chip,
  Header,
  Icon,
  IconButton,
  Icons,
  Scroll,
  Text,
  config,
  toRem,
} from 'folds';
import { useSearchParams } from 'react-router-dom';
import { useVirtualizer } from '@tanstack/react-virtual';
import { useAtomValue } from 'jotai';
import {
  getNotifications,
  GetNotificationsOK,
} from 'neurone/lib/api/matrix/client/v3/notifications';
import { parseMatrixResp } from 'neurone/lib/matrix-request';
import { NotificationChunk } from 'neurone/lib/api/types';
import { Page, PageContent, PageContentCenter, PageHeader } from '../../../components/page';
import { InboxNotificationsPathSearchParams } from '../../paths';
import { AsyncStatus, useAsyncCallback } from '../../../hooks/useAsyncCallback';
import { SequenceCard } from '../../../components/sequence-card';
import { RoomAvatar, RoomIcon } from '../../../components/room-avatar';
import { ScrollTopContainer } from '../../../components/scroll-top-container';
import { useInterval } from '../../../hooks/useInterval';
import {
  AvatarBase,
  ModernLayout,
  RedactedContent,
  Reply,
  Time,
  Username,
  UsernameBold,
} from '../../../components/message';
import { useSettings } from '../../../state/hooks/settings';
import { useRoomNavigate } from '../../../hooks/useRoomNavigate';
import { ContainerColor } from '../../../styles/ContainerColor.css';
import { VirtualTile } from '../../../components/virtualizer';
import { UserAvatar } from '../../../components/user-avatar';
import { ScreenSize, useScreenSizeContext } from '../../../hooks/useScreenSize';
import { BackRouteHandler } from '../../../components/BackRouteHandler';
import { useMediaAuthentication } from '../../../hooks/useMediaAuthentication';
import { allRoomsAtom } from '../../../state/room-list/roomList';
import {
  PowerLevelsContextProvider,
  usePowerLevels,
  usePowerLevelsContext,
  usePowerLevelsState,
} from '../../../hooks/usePowerLevels';
import {
  PowerLevelTagsContextProvider,
  usePowerLevelTags,
  usePowerLevelTagsContext,
  usePowerLevelTagsState,
} from '../../../hooks/usePowerLevelTags';
import { useTheme } from '../../../hooks/useTheme';
import { PowerIcon } from '../../../components/power';
import colorMXID from '../../../../util/colorMXID';
import { mDirectAtom } from '../../../state/mDirectList';
import {
  getPowerTagIconSrc,
  useAccessiblePowerTagColors,
  useGetMemberPowerTag,
} from '../../../hooks/useMemberPowerTag';
import { useRoomCreatorsTag } from '../../../hooks/useRoomCreatorsTag';
import { useRoomCreators } from '../../../hooks/useRoomCreators';
import { useClient } from '../../../hooks/useClient';
import {
  RoomMembersAPIProvider,
  useRoomMembers,
  useRoomMembersAPI,
} from '../../../hooks/useRoomMembers';
import {
  useInlinePreviewOptions,
  useMessageParserOptions,
} from '../../../hooks/useMessageParserOptions';
import { useRoomHeroes } from '../../../hooks/storage/useRoomHeros';
import { GetRoomNameCallback, useGetRoomName } from '../../../hooks/storage/useGetRoomName';
import { GetRoomAvatarCallback, useGetRoomAvatar } from '../../../hooks/storage/useGetRoomAvatar';
import { mxcToHttp } from '../../../../client/mxcToHttp';
import { useRoomUnread } from '../../../state/hooks/unread';
import { unreadRoomsAtom } from '../../../state/room/roomToUnread';
import { ErrorCode } from '../../../cs-errorcode';
import {
  useObservableValue,
  useObservableValueOptionally,
} from '../../../hooks/useObservableValue';
import { Timeline } from '../../../../client/room';
import { ReadMarker } from '../../../../client/ReadMarker';
import { getReadReceiptId, ReadReceiptObject } from '../../../../client/storage/collections';
import { ThreadId } from '../../../../types/matrix/room';
import { MessageContent } from '../../../components/MessageContent';
import { fallbackReply, getLatestEditEvent, getReplyId, getThreadId } from '../../../utils/room';
import { RenderMessageContent } from '../../../components/RenderMessageContent';
import { rContent } from '../../../../client/reader';
import { redacted } from '../../../../client/room/relations';
import { useMarkAsRead, useMarkRoomsAsRead } from '../../../hooks/useMarkAsRead';
import {
  getRoomTotalNotifications,
  useRoomNotifications,
} from '../../../state/hooks/roomNotifications';
import { roomToNotificationsAtom } from '../../../state/room/roomToNotifications';

type RoomNotificationsGroup = {
  roomId: string;
  threadId?: string;
  notifications: NotificationChunk[];
};
type NotificationTimeline = {
  nextToken?: string;
  notifications: NotificationChunk[];
};
type LoadTimeline = (from?: string) => Promise<void>;
type SilentReloadTimeline = () => Promise<void>;

const groupNotifications = (
  notifications: NotificationChunk[],
  allowRooms: Set<string>,
  receipts: Map<string, ReadReceiptObject>,
  userId: string,
  includeRead: boolean
): RoomNotificationsGroup[] => {
  const groups: RoomNotificationsGroup[] = [];
  notifications.forEach((notification) => {
    const { room_id: roomId, event } = notification;
    if (!allowRooms.has(roomId)) return;

    const threadId = getThreadId(event);
    const receipt = receipts.get(getReadReceiptId(roomId, userId, threadId ?? ThreadId.Main));
    const roomWide = receipts.get(getReadReceiptId(roomId, userId, ThreadId.Unthreaded));
    const read =
      notification.read ||
      event.sender === userId ||
      (receipt && !ReadMarker.hasUnread(receipt, event, userId)) ||
      (roomWide && !ReadMarker.hasUnread(roomWide, event, userId));
    if (read && !includeRead) return;

    const entry = read && !notification.read ? { ...notification, read: true } : notification;

    const groupIndex = groups.length - 1;
    const lastAddedGroup: RoomNotificationsGroup | undefined = groups[groupIndex];
    if (
      lastAddedGroup &&
      roomId === lastAddedGroup.roomId &&
      threadId === lastAddedGroup.threadId
    ) {
      lastAddedGroup.notifications.push(entry);
      return;
    }
    groups.push({
      roomId,
      threadId,
      notifications: [entry],
    });
  });
  return groups;
};

const useNotificationTimeline = (
  paginationLimit: number,
  onlyHighlight?: boolean
): [NotificationTimeline, LoadTimeline, SilentReloadTimeline] => {
  const ct = useClient();
  const generation = useRef(0);

  const [notificationTimeline, setNotificationTimeline] = useState<NotificationTimeline>({
    notifications: [],
  });

  const fetchNotifications = useCallback(
    async (from?: string, limit?: number, only?: 'highlight') => {
      const resp = await ct.requestAuthJSON(
        getNotifications({ searchParams: { from, limit, only } })
      );
      const [err, result] = await parseMatrixResp<GetNotificationsOK>(resp);
      if (err) {
        if (err.data.errcode === ErrorCode.M_UNRECOGNIZED) {
          throw new Error('This feature is not supported by your homeserver!');
        }
        throw new Error(err.data.error ?? err.data.errcode);
      }

      return result;
    },
    [ct]
  );

  const loadTimeline: LoadTimeline = useCallback(
    async (from) => {
      // Switching between All and Highlighted can leave an older request in flight.
      if (!from) {
        generation.current += 1;
        setNotificationTimeline({ notifications: [] });
      }
      const requestGeneration = generation.current;
      const data = await fetchNotifications(
        from,
        paginationLimit,
        onlyHighlight ? 'highlight' : undefined
      );

      setNotificationTimeline((current) => {
        if (generation.current !== requestGeneration || current.nextToken !== from) return current;
        return {
          nextToken: data.next_token,
          notifications: from
            ? current.notifications.concat(data.notifications)
            : data.notifications,
        };
      });
    },
    [paginationLimit, onlyHighlight, fetchNotifications]
  );

  // Refresh read flags as well as new events, retaining older pages beyond the overlap.
  const silentReloadTimeline: SilentReloadTimeline = useCallback(async () => {
    const requestGeneration = generation.current;
    const data = await fetchNotifications(
      undefined,
      paginationLimit,
      onlyHighlight ? 'highlight' : undefined
    );
    setNotificationTimeline((current) => {
      if (generation.current !== requestGeneration) return current;
      const page = data.notifications;
      const last = page.at(-1);
      const overlap =
        last && current.notifications.findIndex((n) => n.event.event_id === last.event.event_id);
      if (overlap === undefined || overlap < 0) {
        return { notifications: page, nextToken: data.next_token };
      }
      if (
        overlap === page.length - 1 &&
        page.every(
          (n, i) =>
            n.event.event_id === current.notifications[i].event.event_id &&
            n.read === current.notifications[i].read
        )
      )
        return current;
      return { ...current, notifications: page.concat(current.notifications.slice(overlap + 1)) };
    });
  }, [paginationLimit, onlyHighlight, fetchNotifications]);

  return [notificationTimeline, loadTimeline, silentReloadTimeline];
};

type RoomNotificationsProps = {
  roomId: string;
  timeline?: Timeline;
  notifications: NotificationChunk[];
  mediaAutoLoad?: boolean;
  urlPreview?: boolean;
  legacyUsernameColor?: boolean;
  hour24Clock: boolean;
  dateFormatString: string;
  getRoomName: GetRoomNameCallback;
  onOpen: (roomId: string, eventId: string) => void;
};
function RoomNotifications({
  roomId,
  timeline,
  notifications,
  mediaAutoLoad,
  urlPreview,
  legacyUsernameColor,
  hour24Clock,
  dateFormatString,
  getRoomName,
  onOpen,
}: RoomNotificationsProps) {
  const ct = useClient();
  const membersAPI = useRoomMembersAPI();
  const useAuthentication = useMediaAuthentication();

  const redactedSet = useObservableValueOptionally(timeline?.relations.redacted);
  const edits = useObservableValueOptionally(timeline?.relations.edits.eventToRelations);

  const creators = useRoomCreators(roomId);
  const powerLevels = usePowerLevelsContext();
  const getMemberPowerTag = useGetMemberPowerTag(creators, powerLevels);
  const creatorsTag = useRoomCreatorsTag();
  const powerLevelTags = usePowerLevelTagsContext();

  const theme = useTheme();
  const accessibleTagColors = useAccessiblePowerTagColors(theme.kind, creatorsTag, powerLevelTags);

  const { linkifyOpts, htmlReactParserOptions } = useMessageParserOptions(
    roomId,
    getRoomName,
    membersAPI.getName
  );
  const previewOptions = useInlinePreviewOptions(roomId, getRoomName, membersAPI.getName);

  const handleOpenClick: MouseEventHandler = (evt) => {
    const eventId = evt.currentTarget.getAttribute('data-event-id');
    if (!eventId) return;
    onOpen(roomId, eventId);
  };

  return (
    <Box direction="Column" gap="100">
      {notifications.map((notification) => {
        const { event } = notification;

        const displayName = membersAPI.getName(event.sender);

        const senderAvatarMxc = membersAPI.getAvatar(event.sender);

        const memberPowerTag = getMemberPowerTag(event.sender);
        const tagColor = memberPowerTag?.color
          ? accessibleTagColors?.get(memberPowerTag.color)
          : undefined;
        const tagIconSrc = memberPowerTag?.icon
          ? getPowerTagIconSrc(ct, useAuthentication, memberPowerTag.icon)
          : undefined;

        const usernameColor = legacyUsernameColor ? colorMXID(event.sender) : tagColor;

        const editEvents = edits?.get(event.event_id);
        const editedEvent = getLatestEditEvent(event, editEvents, redactedSet);
        const replyEventId = fallbackReply(event.content) ? undefined : getReplyId(event.content);

        return (
          <SequenceCard
            key={notification.event.event_id}
            style={{ padding: `${config.space.S300} ${config.space.S400}` }}
            variant="SurfaceVariant"
            direction="Column"
          >
            <ModernLayout
              before={
                <AvatarBase>
                  <Avatar size="300">
                    <UserAvatar
                      userId={event.sender}
                      src={
                        senderAvatarMxc
                          ? mxcToHttp(
                              ct.session.baseUrl,
                              senderAvatarMxc,
                              useAuthentication
                            ).thumbnail({ width: 96, height: 96, method: 'crop' })
                          : undefined
                      }
                      alt={displayName}
                      renderFallback={() => <Icon size="200" src={Icons.User} filled />}
                    />
                  </Avatar>
                </AvatarBase>
              }
            >
              <Box gap="300" justifyContent="SpaceBetween" alignItems="Center" grow="Yes">
                <Box gap="200" alignItems="Baseline">
                  <Box alignItems="Center" gap="200">
                    <Username style={{ color: usernameColor }}>
                      <Text as="span" truncate>
                        <UsernameBold>{displayName}</UsernameBold>
                      </Text>
                    </Username>
                    {tagIconSrc && <PowerIcon size="100" iconSrc={tagIconSrc} />}
                  </Box>
                  <Time
                    ts={event.origin_server_ts}
                    hour24Clock={hour24Clock}
                    dateFormatString={dateFormatString}
                  />
                </Box>
                <Box shrink="No" gap="200" alignItems="Center">
                  <Chip
                    data-event-id={event.event_id}
                    onClick={handleOpenClick}
                    variant="Secondary"
                    radii="400"
                  >
                    <Text size="T200">Open</Text>
                  </Chip>
                </Box>
              </Box>
              {replyEventId && (
                <Reply
                  roomId={roomId}
                  eventId={replyEventId}
                  onClick={(eventId) => onOpen(roomId, eventId)}
                  getMemberPowerTag={getMemberPowerTag}
                  accessibleTagColors={accessibleTagColors}
                  legacyUsernameColor={legacyUsernameColor}
                  getMemberName={membersAPI.getName}
                  timeline={timeline}
                  {...previewOptions}
                />
              )}
              {redactedSet?.has(event.event_id) || redacted(event) ? (
                <RedactedContent />
              ) : (
                <MessageContent
                  event={event}
                  editedEvent={editedEvent}
                  roomId={roomId}
                  decryptionManager={ct.decryption}
                >
                  {(contentEvent) => (
                    <RenderMessageContent
                      displayName={membersAPI.getName(event.sender)}
                      eventType={contentEvent.type}
                      ts={event.origin_server_ts}
                      edited={!!editedEvent}
                      content={rContent.newContent(contentEvent.content) ?? contentEvent.content}
                      mediaAutoLoad={mediaAutoLoad}
                      urlPreview={urlPreview}
                      htmlReactParserOptions={htmlReactParserOptions}
                      linkifyOpts={linkifyOpts}
                    />
                  )}
                </MessageContent>
              )}
            </ModernLayout>
          </SequenceCard>
        );
      })}
    </Box>
  );
}

type RoomNotificationsGroupProps = {
  roomId: string;
  threadId?: string;
  notifications: NotificationChunk[];
  getRoomName: GetRoomNameCallback;
  getRoomAvatar: GetRoomAvatarCallback;
  children: ReactNode;
};
function RoomNotificationsGroupComp({
  roomId,
  threadId,
  notifications,
  getRoomName,
  getRoomAvatar,
  children,
}: RoomNotificationsGroupProps) {
  const ct = useClient();
  const useAuthentication = useMediaAuthentication();
  const unread = useRoomUnread(roomId, unreadRoomsAtom);
  const notification = useRoomNotifications(roomId, roomToNotificationsAtom);
  const notificationCount =
    (threadId ? notification?.threads.get(threadId) : notification)?.notification_count ?? 0;

  const canMarkAsRead =
    notificationCount > 0 || (!threadId && unread) || notifications.some((n) => !n.read);

  const users = useMemo(
    () => Array.from(new Set(notifications.map((n) => n.event.sender))),
    [notifications]
  );

  const avatarMxc = getRoomAvatar(roomId);

  const powerLevelStateResult = usePowerLevelsState(roomId);
  const powerLevels = usePowerLevels(powerLevelStateResult.value);

  const powerLevelTagsStateResult = usePowerLevelTagsState(roomId);
  const powerLevelTags = usePowerLevelTags(powerLevels, powerLevelTagsStateResult.value);

  const membersAPI = useRoomMembers(roomId, users);

  const markAsRead = useMarkAsRead(roomId, threadId);

  const handleMarkAsRead = () => {
    markAsRead();
  };

  return (
    <Box direction="Column" gap="200">
      <Header size="300">
        <Box gap="200" grow="Yes" alignItems="Center">
          <Avatar size="200" radii="300">
            <RoomAvatar
              roomId={roomId}
              src={
                avatarMxc
                  ? mxcToHttp(ct.session.baseUrl, avatarMxc, useAuthentication).thumbnail({
                      width: 48,
                      height: 48,
                      method: 'crop',
                    })
                  : undefined
              }
              alt={getRoomName(roomId)}
              renderFallback={() => (
                <RoomIcon
                  size="50"
                  roomType={ct.roomToType.read.get(roomId)}
                  joinRule={ct.roomToJoinRule.read.get(roomId)}
                  filled
                />
              )}
            />
          </Avatar>
          <Text size="H4" truncate>
            {getRoomName(roomId) ?? 'Unknown'}
          </Text>
          {threadId && <Icon src={Icons.Thread} size="50" />}
        </Box>
        <Box shrink="No">
          {canMarkAsRead && (
            <Chip
              variant="Primary"
              radii="Pill"
              onClick={handleMarkAsRead}
              before={<Icon size="100" src={Icons.CheckTwice} />}
            >
              <Text size="T200">Mark as Read</Text>
            </Chip>
          )}
        </Box>
      </Header>

      <RoomMembersAPIProvider value={membersAPI}>
        <PowerLevelsContextProvider value={powerLevels}>
          <PowerLevelTagsContextProvider value={powerLevelTags}>
            {children}
          </PowerLevelTagsContextProvider>
        </PowerLevelsContextProvider>
      </RoomMembersAPIProvider>
    </Box>
  );
}

const useNotificationsSearchParams = (
  searchParams: URLSearchParams
): InboxNotificationsPathSearchParams =>
  useMemo(
    () => ({
      only: searchParams.get('only') ?? undefined,
      read: searchParams.get('read') ?? undefined,
    }),
    [searchParams]
  );

const DEFAULT_REFRESH_MS = 7000;

export function Notifications() {
  const ct = useClient();

  const { mediaAutoLoad, urlPreview, legacyUsernameColor, hour24Clock, dateFormatString } =
    useSettings();
  const screenSize = useScreenSizeContext();
  const mDirects = useAtomValue(mDirectAtom);

  const { navigateRoom } = useRoomNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const notificationsSearchParams = useNotificationsSearchParams(searchParams);
  const scrollRef = useRef<HTMLDivElement>(null);
  const scrollTopAnchorRef = useRef<HTMLDivElement>(null);
  const [refreshIntervalTime, setRefreshIntervalTime] = useState(DEFAULT_REFRESH_MS);

  const onlyHighlight = notificationsSearchParams.only === 'highlight';
  const includeRead = notificationsSearchParams.read === '1';
  const setFilter = (name: keyof InboxNotificationsPathSearchParams, value?: string) => {
    const next = new URLSearchParams(searchParams);
    if (value === undefined) next.delete(name);
    else next.set(name, value);
    setSearchParams(next);
  };

  const [notificationTimeline, _loadTimeline, silentReloadTimeline] = useNotificationTimeline(
    24,
    onlyHighlight
  );
  const [timelineState, loadTimeline] = useAsyncCallback(_loadTimeline);

  const allRooms = useAtomValue(allRoomsAtom);
  const allJoinedRooms = useMemo(() => new Set(allRooms), [allRooms]);
  const userReadReceipts = useObservableValue(ct.userReadReceipt);
  const receipts = useMemo(
    () => new Map(userReadReceipts.map((r) => [r.id, r])),
    [userReadReceipts]
  );
  const groups = useMemo(
    () =>
      groupNotifications(
        notificationTimeline.notifications,
        allJoinedRooms,
        receipts,
        ct.session.userId,
        includeRead
      ),
    [notificationTimeline.notifications, allJoinedRooms, receipts, ct.session.userId, includeRead]
  );

  const roomToNotifications = useAtomValue(roomToNotificationsAtom);
  const roomsToMark = useMemo(() => {
    const ids = new Set<string>();
    roomToNotifications.forEach((counts, roomId) => {
      if (allJoinedRooms.has(roomId) && getRoomTotalNotifications(counts).count > 0)
        ids.add(roomId);
    });
    groups.forEach(({ roomId, notifications }) => {
      if (notifications.some((n) => !n.read)) ids.add(roomId);
    });
    return Array.from(ids);
  }, [roomToNotifications, allJoinedRooms, groups]);
  const [markAllState, markRoomsAsRead] = useAsyncCallback(useMarkRoomsAsRead());
  const markingAll = markAllState.status === AsyncStatus.Loading;

  const virtualizer = useVirtualizer({
    count: groups.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => 40,
    overscan: 4,
  });
  const vItems = virtualizer.getVirtualItems();

  useInterval(
    useCallback(() => {
      silentReloadTimeline();
    }, [silentReloadTimeline]),
    refreshIntervalTime
  );

  const handleScrollTopVisibility = useCallback(
    (onTop: boolean) => setRefreshIntervalTime(onTop ? DEFAULT_REFRESH_MS : -1),
    []
  );

  useEffect(() => {
    loadTimeline();
  }, [loadTimeline]);

  const lastVItem = vItems[vItems.length - 1];
  const lastVItemIndex: number | undefined = lastVItem?.index;
  useEffect(() => {
    if (
      timelineState.status === AsyncStatus.Success &&
      includeRead &&
      groups.length - 1 === lastVItemIndex &&
      notificationTimeline.nextToken
    ) {
      loadTimeline(notificationTimeline.nextToken);
    }
  }, [
    timelineState,
    notificationTimeline,
    includeRead,
    groups.length,
    lastVItemIndex,
    loadTimeline,
  ]);

  const roomToTimeline = useObservableValue(ct.roomToTimeline);

  const getRoomHeroes = useRoomHeroes();
  const getRoomName = useGetRoomName(getRoomHeroes);
  const getRoomAvatar = useGetRoomAvatar(getRoomHeroes);

  return (
    <Page>
      <PageHeader balance>
        <Box grow="Yes" gap="200">
          <Box grow="Yes" basis="No">
            {screenSize === ScreenSize.Mobile && (
              <BackRouteHandler>
                {(onBack) => (
                  <IconButton onClick={onBack}>
                    <Icon src={Icons.ArrowLeft} />
                  </IconButton>
                )}
              </BackRouteHandler>
            )}
          </Box>
          <Box alignItems="Center" gap="200">
            {screenSize !== ScreenSize.Mobile && <Icon size="400" src={Icons.Message} />}
            <Text size="H3" truncate>
              Notification Messages
            </Text>
          </Box>
          <Box grow="Yes" basis="No" />
        </Box>
      </PageHeader>

      <Box style={{ position: 'relative' }} grow="Yes">
        <Scroll ref={scrollRef} hideTrack visibility="Hover">
          <PageContent>
            <PageContentCenter>
              <Box direction="Column" gap="200">
                <Box ref={scrollTopAnchorRef} direction="Column" gap="100">
                  <span data-spacing-node />
                  <Text size="L400">Filter</Text>
                  <Box gap="200" wrap="Wrap">
                    <Box role="group" aria-label="Notification Type" gap="200" wrap="Wrap">
                      <Chip
                        onClick={() => setFilter('only')}
                        variant={!onlyHighlight ? 'Success' : 'Surface'}
                        aria-pressed={!onlyHighlight}
                        before={!onlyHighlight && <Icon size="100" src={Icons.Check} />}
                        outlined
                      >
                        <Text size="T200">All Notifications</Text>
                      </Chip>
                      <Chip
                        onClick={() => setFilter('only', 'highlight')}
                        variant={onlyHighlight ? 'Success' : 'Surface'}
                        aria-pressed={onlyHighlight}
                        before={onlyHighlight && <Icon size="100" src={Icons.Check} />}
                        outlined
                      >
                        <Text size="T200">Highlighted</Text>
                      </Chip>
                    </Box>
                    <Box
                      gap="200"
                      wrap="Wrap"
                      justifyContent="End"
                      style={{ marginInlineStart: 'auto' }}
                    >
                      <Chip
                        onClick={() => setFilter('read', includeRead ? undefined : '1')}
                        variant={includeRead ? 'Success' : 'Surface'}
                        aria-pressed={includeRead}
                        before={includeRead && <Icon size="100" src={Icons.Check} />}
                        outlined
                      >
                        <Text size="T200">Show Read</Text>
                      </Chip>
                      {(roomsToMark.length > 0 || markingAll) && (
                        <Chip
                          onClick={() => markRoomsAsRead(roomsToMark).catch(() => undefined)}
                          disabled={markingAll}
                          variant="Primary"
                          radii="Pill"
                          before={<Icon size="100" src={Icons.CheckTwice} />}
                        >
                          <Text size="T200">Mark All as Read</Text>
                        </Chip>
                      )}
                    </Box>
                  </Box>
                  {markAllState.status === AsyncStatus.Error && roomsToMark.length > 0 && (
                    <Text role="alert" size="T200">
                      {markAllState.error instanceof Error
                        ? markAllState.error.message
                        : 'Unable to mark rooms as read.'}
                    </Text>
                  )}
                </Box>
                <ScrollTopContainer
                  scrollRef={scrollRef}
                  anchorRef={scrollTopAnchorRef}
                  onVisibilityChange={handleScrollTopVisibility}
                >
                  <IconButton
                    onClick={() => virtualizer.scrollToOffset(0)}
                    variant="SurfaceVariant"
                    radii="Pill"
                    outlined
                    size="300"
                    aria-label="Scroll to Top"
                  >
                    <Icon src={Icons.ChevronTop} size="300" />
                  </IconButton>
                </ScrollTopContainer>
                <div
                  style={{
                    position: 'relative',
                    height: virtualizer.getTotalSize(),
                  }}
                >
                  {vItems.map((vItem) => {
                    const group = groups[vItem.index];
                    if (!group) return null;

                    return (
                      <VirtualTile
                        virtualItem={vItem}
                        style={{ paddingTop: config.space.S500 }}
                        ref={virtualizer.measureElement}
                        key={vItem.index}
                      >
                        <RoomNotificationsGroupComp
                          roomId={group.roomId}
                          threadId={group.threadId}
                          notifications={group.notifications}
                          getRoomName={getRoomName}
                          getRoomAvatar={getRoomAvatar}
                        >
                          <RoomNotifications
                            roomId={group.roomId}
                            timeline={roomToTimeline.get(group.roomId)}
                            notifications={group.notifications}
                            mediaAutoLoad={mediaAutoLoad}
                            urlPreview={urlPreview}
                            onOpen={navigateRoom}
                            legacyUsernameColor={legacyUsernameColor || mDirects.has(group.roomId)}
                            hour24Clock={hour24Clock}
                            dateFormatString={dateFormatString}
                            getRoomName={getRoomName}
                          />
                        </RoomNotificationsGroupComp>
                      </VirtualTile>
                    );
                  })}
                </div>

                {timelineState.status === AsyncStatus.Success && groups.length === 0 && (
                  <Box
                    className={ContainerColor({ variant: 'SurfaceVariant' })}
                    style={{
                      padding: config.space.S300,
                      borderRadius: config.radii.R400,
                    }}
                    direction="Column"
                    gap="200"
                  >
                    <Text>{includeRead ? 'No Notifications' : 'No Unread Notifications'}</Text>
                    {notificationTimeline.nextToken && (
                      <Text size="T200">You can check older notifications below.</Text>
                    )}
                  </Box>
                )}

                {notificationTimeline.nextToken && (!includeRead || !groups.length) && (
                  <Chip
                    onClick={() => loadTimeline(notificationTimeline.nextToken)}
                    disabled={timelineState.status === AsyncStatus.Loading}
                    outlined
                  >
                    <Text size="T200">Load Older Notifications</Text>
                  </Chip>
                )}

                {timelineState.status === AsyncStatus.Loading && (
                  <Box direction="Column" gap="100">
                    {[...Array(8).keys()].map((key) => (
                      <SequenceCard
                        variant="SurfaceVariant"
                        key={key}
                        style={{ minHeight: toRem(80) }}
                      />
                    ))}
                  </Box>
                )}
                {timelineState.status === AsyncStatus.Error && (
                  <Box
                    className={ContainerColor({ variant: 'Critical' })}
                    style={{
                      padding: config.space.S300,
                      borderRadius: config.radii.R400,
                    }}
                    direction="Column"
                    gap="200"
                  >
                    <Text size="L400">
                      {timelineState.error instanceof Error
                        ? timelineState.error.message
                        : 'Unknown Error'}
                    </Text>
                  </Box>
                )}
              </Box>
            </PageContentCenter>
          </PageContent>
        </Scroll>
      </Box>
    </Page>
  );
}

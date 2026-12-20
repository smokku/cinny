/*
Cinny Project
Copyright 2021-present Ajay Bura
SPDX-License-Identifier: AGPL-3.0-only
https://cinny.in

Please see LICENSE file in root of repository for full details.
*/

import { useCallback } from 'react';
import { MessageEventWithoutRoomId } from 'neurone/lib/api/types';
import { useClient } from './useClient';
import { getReadReceiptId } from '../../client/storage/collections';
import { ThreadId } from '../../types/matrix/room';
import { ReadMarker } from '../../client/ReadMarker';
import { useSetting, useSettings } from '../state/hooks/settings';
import { ClientContext } from '../../client/context';
import { RoomToNotifications } from '../state/room/roomToNotifications';
import { getTotalCount } from '../state/hooks/roomNotifications';

const getLatestTimelineEvent = (ct: ClientContext, roomId: string, threadId?: string) => {
  if (!threadId) return ct.roomToLatestMainEvent.read.get(roomId);

  const threadTimeline = ct.roomToTimeline.read.get(roomId)?.threads.read.get(threadId);
  const batch = threadTimeline?.batch.read;
  if (!batch?.next.end) return undefined;
  const lastReply = batch.messages.events.at(-1);
  return lastReply?.event_id === threadId ? undefined : lastReply;
};

// A room-wide receipt covers the main timeline and all threads.
const markScopeAsRead = async (
  ct: ClientContext,
  roomId: string,
  privateReceipt: boolean,
  threadId?: string,
  throughEvent?: MessageEventWithoutRoomId
) => {
  if (ct.firstSync.read) return;
  if (throughEvent) {
    const batch = ct.roomToTimeline.read.get(roomId)?.batch.read;
    if (!batch?.next.end || batch.messages.events.at(-1)?.event_id !== throughEvent.event_id) {
      return;
    }
  }
  const roomWide = threadId === ThreadId.Unthreaded;
  const latest =
    throughEvent ?? (roomWide ? undefined : getLatestTimelineEvent(ct, roomId, threadId));
  const main =
    !threadId || roomWide ? ct.notifications.read.find((n) => n.id === roomId) : undefined;
  const threads = threadId
    ? ct.threadNotifications.read.filter(
        (n) => n.roomId === roomId && (roomWide || n.threadId === threadId)
      )
    : [];
  const receiptId = getReadReceiptId(roomId, ct.session.userId, threadId ?? ThreadId.Main);
  const receipt = ct.userReadReceipt.read.find((r) => r.id === receiptId);
  if (throughEvent && receipt?.eventId === throughEvent.event_id) return;
  if (
    !throughEvent &&
    !getTotalCount(main?.unread ?? {}) &&
    !threads.some((n) => getTotalCount(n.unread)) &&
    receipt &&
    latest &&
    !ReadMarker.hasUnread(receipt, latest, ct.session.userId)
  )
    return;
  const marked = await ct.readMarker.markAsRead(
    roomId,
    privateReceipt ? 'm.read.private' : 'm.read',
    latest?.event_id,
    throughEvent ? threadId ?? ThreadId.Main : threadId,
    latest?.origin_server_ts
  );
  if (!marked) return;
  // Sync may have replaced a counter while the receipt was in flight.
  if (main && ct.notifications.read.includes(main))
    await ct.storage.unreadNotifications.write.delete(roomId);
  const cleared = threads.filter((n) => ct.threadNotifications.read.includes(n)).map((n) => n.id);
  if (cleared.length) await ct.storage.unreadThreadNotifications.write.deleteMultiple(cleared);
};

export const useMarkAsRead = (
  roomId: string,
  scope?: string,
  throughEvent?: MessageEventWithoutRoomId
) => {
  const threadId = scope === ThreadId.Main ? undefined : scope;
  const ct = useClient();
  const { hideActivity } = useSettings();
  return useCallback(
    () => markScopeAsRead(ct, roomId, hideActivity, threadId, throughEvent),
    [ct, roomId, hideActivity, threadId, throughEvent]
  );
};

export const useMarkMultipleRoomsAsRead = (
  rooms: string[],
  roomToNotifications: RoomToNotifications,
  unreadRooms: Set<string>
) => {
  const ct = useClient();
  const [hideActivity] = useSetting('hideActivity');

  const markAsRead = useCallback(() => {
    rooms.forEach((roomId) => {
      const n = roomToNotifications.get(roomId);
      if (unreadRooms.has(roomId) || (n && (getTotalCount(n) > 0 || n.threads.size > 0))) {
        markScopeAsRead(ct, roomId, hideActivity, ThreadId.Unthreaded).catch(console.error);
      }
    });
  }, [ct, rooms, roomToNotifications, unreadRooms, hideActivity]);

  return markAsRead;
};

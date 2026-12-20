/*
Cinny Project
Copyright 2021-present Ajay Bura
SPDX-License-Identifier: AGPL-3.0-only
https://cinny.in

Please see LICENSE file in root of repository for full details.
*/

import { atom, useSetAtom } from 'jotai';
import { useCallback, useEffect } from 'react';
import { UnreadNotificationCounts } from 'neurone/lib/api/types';
import { useRoomsNotificationPreferencesContext } from '../../hooks/useRoomsNotificationPreferences';
import { ClientContext } from '../../../client/context';
import { useObservableValue, useObservableValueListener } from '../../hooks/useObservableValue';
import { useLocalThreadUnread } from './useLocalThreadUnread';

export type ThreadNotification = UnreadNotificationCounts & { local?: true };

export type Notifications = UnreadNotificationCounts & {
  threads: Map<string, ThreadNotification>;
};
export type RoomToNotifications = Map<string, Notifications>;

export const roomToNotificationsAtom = atom<RoomToNotifications>(new Map());

export const useBindRoomToNotificationsAtom = (
  ct: ClientContext,
  notificationsAtom: typeof roomToNotificationsAtom
) => {
  const setNotificationAtom = useSetAtom(notificationsAtom);
  const roomsNotificationPreferences = useRoomsNotificationPreferencesContext();
  const notifications = useObservableValue(ct.notifications);
  const threadNotifications = useObservableValue(ct.threadNotifications);
  const localUnread = useLocalThreadUnread(ct);
  const spaceRooms = useObservableValue(ct.spaceRooms);

  const processNotifications = useCallback(() => {
    const { mute, specialMessages } = roomsNotificationPreferences;
    const roomToThreadsNotifications = new Map<string, Map<string, ThreadNotification>>();
    const putThread = (roomId: string, threadId: string, unread: ThreadNotification) => {
      if (spaceRooms.has(roomId) || mute.has(roomId)) return;
      const threads =
        roomToThreadsNotifications.get(roomId) ?? new Map<string, ThreadNotification>();
      threads.set(threadId, unread);
      roomToThreadsNotifications.set(roomId, threads);
    };

    // A locally unread thread contributes a dot. Older servers may also need a count estimate.
    localUnread.forEach((highlight, thread) => {
      putThread(thread.roomId, thread.threadId, {
        notification_count: highlight,
        highlight_count: highlight,
        local: true,
      });
    });
    threadNotifications.forEach(({ roomId, threadId, unread }) => {
      if (unread.notification_count || unread.highlight_count) {
        putThread(roomId, threadId, unread);
      } else if (roomToThreadsNotifications.get(roomId)?.has(threadId)) {
        // A synced zero clears the local estimate, but the read receipt still warrants a dot.
        putThread(roomId, threadId, { ...unread, local: true });
      }
    });

    const roomToNotifications: RoomToNotifications = new Map();
    notifications.forEach((item) => {
      if (spaceRooms.has(item.id) || mute.has(item.id)) return;

      roomToNotifications.set(item.id, {
        ...item.unread,
        threads: new Map(),
      });
    });

    roomToThreadsNotifications.forEach((tn, roomId) => {
      // Apply the preference after server counts have replaced local estimates.
      if (specialMessages.has(roomId)) {
        tn.forEach((unread, id) => {
          if (!unread.highlight_count) tn.delete(id);
        });
      }
      if (!tn.size) return;
      const n = roomToNotifications.get(roomId) ?? { threads: new Map() };
      n.threads = tn;
      roomToNotifications.set(roomId, n);
    });

    setNotificationAtom(roomToNotifications);
  }, [
    notifications,
    threadNotifications,
    localUnread,
    setNotificationAtom,
    roomsNotificationPreferences,
    spaceRooms,
  ]);

  useEffect(() => {
    if (!ct.firstSync.read) {
      processNotifications();
    }
  }, [ct.firstSync, processNotifications]);

  useObservableValueListener(
    ct.firstSync,
    useCallback(() => {
      processNotifications();
    }, [processNotifications])
  );
};

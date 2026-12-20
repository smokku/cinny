/*
Cinny Project
Copyright 2021-present Ajay Bura
SPDX-License-Identifier: AGPL-3.0-only
https://cinny.in

Please see LICENSE file in root of repository for full details.
*/

import { atom, useSetAtom } from 'jotai';
import { ObjectReader } from 'neurone/lib/utils';
import { useCallback, useEffect, useMemo } from 'react';
import { ThreadId } from '../../../types/matrix/room';
import {
  useObservableValue,
  useObservableValueListener,
  useObservableValuePromise,
} from '../../hooks/useObservableValue';
import { getReadReceiptId } from '../../../client/storage/collections';
import { ClientContext } from '../../../client/context';
import { ReadMarker } from '../../../client/ReadMarker';
import { useRoomsNotificationPreferencesContext } from '../../hooks/useRoomsNotificationPreferences';

export const unreadRoomsAtom = atom<Set<string>>(new Set<string>());

export const useBindUnreadRoomsAtom = (ct: ClientContext, unreadRooms: typeof unreadRoomsAtom) => {
  const setUnreadRooms = useSetAtom(unreadRooms);
  const roomToLatestEvent = useObservableValue(ct.roomToLatestMainEvent);
  const userReadReceipts = useObservableValue(ct.userReadReceipt);
  const roomsNotificationPreferences = useRoomsNotificationPreferencesContext();
  const spaceRooms = useObservableValue(ct.spaceRooms);
  const fullyReadPromise = useMemo(
    () => ct.storage.joinAccountData.observableRead.queryIndex('type', 'm.fully_read'),
    [ct]
  );
  const { value: fullyRead } = useObservableValuePromise(fullyReadPromise);

  const processUnread = useCallback(() => {
    const unreads = new Set<string>();

    const receipts = new Map(userReadReceipts.map((r) => [r.id, r]));
    const markers = new Map(
      fullyRead?.map((r) => [r.roomId, ObjectReader.string(r.event.content, 'event_id')])
    );
    roomToLatestEvent.forEach((event, roomId) => {
      if (
        spaceRooms.has(roomId) ||
        roomsNotificationPreferences.mute.has(roomId) ||
        roomsNotificationPreferences.specialMessages.has(roomId)
      ) {
        return;
      }

      const receipt = receipts.get(getReadReceiptId(roomId, ct.session.userId, ThreadId.Main));
      if (!receipt || !ReadMarker.hasUnread(receipt, event, ct.session.userId)) return;

      const eventId = markers.get(roomId);
      const fullyReadEvent =
        eventId === event.event_id
          ? event
          : eventId && ct.roomToTimeline.read.get(roomId)?.findEvent(eventId);
      if (fullyReadEvent && fullyReadEvent.origin_server_ts >= event.origin_server_ts) return;
      unreads.add(roomId);
    });

    setUnreadRooms(unreads);
  }, [
    ct,
    setUnreadRooms,
    userReadReceipts,
    roomToLatestEvent,
    fullyRead,
    roomsNotificationPreferences,
    spaceRooms,
  ]);

  useEffect(() => {
    if (!ct.firstSync.read) {
      processUnread();
    }
  }, [ct.firstSync, processUnread]);

  useObservableValueListener(
    ct.firstSync,
    useCallback(() => {
      processUnread();
    }, [processUnread])
  );
};

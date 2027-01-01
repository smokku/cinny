/*
Cinny Project
Copyright 2021-present Ajay Bura
SPDX-License-Identifier: AGPL-3.0-only
https://cinny.in

Please see LICENSE file in root of repository for full details.
*/

import { getJoinedRooms, GetJoinedRoomsOK } from 'neurone/lib/api/matrix/client/v3/joinedRooms';
import { getSync, GetSyncOK } from 'neurone/lib/api/matrix/client/v3/sync';
import { parseMatrixResp, printMatrixError } from 'neurone/lib/matrix-request';
import { getLatestEventSyncFilter } from './filter';
import {
  writeJoinRoomLatestEvent,
  writeJoinAccountData,
  writeReadReceipt,
  writeUnreadNotifications,
  writeUnreadThreadNotifications,
} from './syncWriter/utils';
import { ClientContext } from './context';
import { writeSync } from './syncWriter';

// A resumed incremental sync need not resend m.room.create for a damaged cache.
export const restoreMissingJoinedRooms = async (ct: ClientContext) => {
  const response = await ct.requestAuthJSON(getJoinedRooms({}), AbortSignal.timeout(15000));
  const [error, data] = await parseMatrixResp<GetJoinedRoomsOK>(response);
  if (error) throw new Error(printMatrixError(error));
  const joined = new Set(ct.rooms.join.read);
  const missing = data.joined_rooms.filter((roomId) => !joined.has(roomId));
  if (missing.length === 0) return;

  const filter = getLatestEventSyncFilter();
  filter.room = {
    rooms: missing,
    state: { lazy_load_members: true },
    timeline: { limit: 0, unread_thread_notifications: true },
  };
  const snapshot = await ct.requestAuthJSON(
    getSync({ searchParams: { filter: JSON.stringify(filter), timeout: 0 } }),
    AbortSignal.timeout(180000)
  );
  const [snapshotError, state] = await parseMatrixResp<GetSyncOK>(snapshot);
  if (snapshotError) throw new Error(printMatrixError(snapshotError));
  if (state.rooms?.join) {
    await writeSync(ct, { next_batch: state.next_batch, rooms: { join: state.rooms.join } });
  }
};

export const syncLatestEvent = async (ct: ClientContext, since?: string) => {
  const snapshotKey = 'unreadReceiptSnapshot';
  const needsSnapshot = !!since && !(await ct.storage.sessionValue.read.get(snapshotKey));

  try {
    // Older v5 caches discarded unchanged room counters on incremental sync.
    const filter = getLatestEventSyncFilter();
    if (needsSnapshot && filter.room) {
      // Include read boundaries that may point to reactions or membership events.
      filter.room.state = { types: [], lazy_load_members: true };
      filter.room.timeline = { limit: 10, unread_thread_notifications: true };
      filter.room.ephemeral = { types: ['m.receipt'] };
      filter.room.account_data = { types: ['m.fully_read'] };
    }
    const resp = await ct.requestAuthJSON(
      getSync({
        searchParams: {
          filter: JSON.stringify(filter),
          since: needsSnapshot ? undefined : since,
          timeout: 0,
        },
      }),
      AbortSignal.timeout(needsSnapshot ? 180000 : 15000)
    );

    const [error, syncData] = await parseMatrixResp<GetSyncOK>(resp);
    if (error) {
      console.error(printMatrixError(error));
      return;
    }

    const { join } = syncData.rooms ?? {};
    if (join) {
      const joinRooms = Object.keys(join);
      if (needsSnapshot) {
        await writeReadReceipt(ct, joinRooms, join);
        await writeJoinAccountData(ct, joinRooms, join);
        await writeUnreadNotifications(ct, joinRooms, join);
        await writeUnreadThreadNotifications(ct, joinRooms, join);
      }
      await writeJoinRoomLatestEvent(ct, joinRooms, join, !needsSnapshot);
    }
    if (!since || (needsSnapshot && join)) {
      await ct.storage.sessionValue.write.put({ id: snapshotKey, value: true });
    }
  } catch (error) {
    console.error('Latest event sync failed:', error);
  }
};

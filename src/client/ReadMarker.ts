/*
Cinny Project
Copyright 2021-present Ajay Bura
SPDX-License-Identifier: AGPL-3.0-only
https://cinny.in

Please see LICENSE file in root of repository for full details.
*/

import to from 'await-to-js';
import { MatrixRequest, parseMatrixResp } from 'neurone/lib/matrix-request';
import { MessageEventWithoutRoomId, ReceiptType } from 'neurone/lib/api/types';
import {
  getMessages,
  GetMessagesOK,
  postReceiptEventId,
  PostReceiptEventIdOK,
} from 'neurone/lib/api/matrix/client/v3/rooms';
import { AsyncTaskQueue, MatrixRequestRetrier, sleep } from 'neurone/lib/utils';
import { getRelationsRelType } from 'neurone/lib/api/matrix/client/v1/rooms';
import { getThreadId } from '../app/utils/room';
import { Storage } from './storage';
import { getReadReceiptId, ReadReceiptObject } from './storage/collections';
import { ThreadId } from '../types/matrix/room';
import { RelationType } from '../types/matrix/common';

export class ReadMarker {
  private readonly queue = new AsyncTaskQueue();

  static hasUnread = (
    receipt: ReadReceiptObject,
    event: MessageEventWithoutRoomId,
    userId: string
  ) =>
    receipt &&
    receipt.eventId !== event.event_id &&
    (receipt.eventTs ?? receipt.ts) < event.origin_server_ts &&
    event.sender !== userId;

  constructor(
    private readonly storage: Storage,
    private readonly request: MatrixRequest,
    private readonly userId: string
  ) {}

  public async markAsRead(
    roomId: string,
    receiptType: ReceiptType,
    eventId?: string,
    threadId?: string,
    eventTs?: number
  ): Promise<boolean> {
    return this.queue.enqueue(() => this.read(roomId, receiptType, eventId, threadId, eventTs));
  }

  private async read(
    roomId: string,
    receiptType: ReceiptType,
    eventId?: string,
    threadId?: string,
    eventTs?: number
  ): Promise<boolean> {
    const retrier = new MatrixRequestRetrier(sleep);
    const unthreaded = threadId === ThreadId.Unthreaded;

    // Explicit thread and room-wide receipts keep the selected event through the queue.
    let targetEventId = eventId;
    let targetEventTs = eventTs;
    if (!threadId || !eventId) {
      const [, latestEvent] = await to(this.fetchTrueLatestEvent(roomId, threadId, eventId));
      if (latestEvent) {
        targetEventId = latestEvent.event_id;
        targetEventTs = latestEvent.origin_server_ts;
      }
    }

    if (!targetEventId) return false;

    const endpoint = postReceiptEventId({
      pathParams: { roomId, receiptType, eventId: targetEventId },
      body: unthreaded ? {} : { thread_id: threadId ?? ThreadId.Main },
    });

    const response = await retrier.execute(() => this.request(endpoint));
    const [err] = await parseMatrixResp<PostReceiptEventIdOK>(response);
    if (err) {
      throw new Error(err.data.error ?? err.data.errcode ?? 'Unknown Error');
    }
    await this.updateStore(roomId, receiptType, targetEventId, threadId, targetEventTs);
    return true;
  }

  // The latest room activity can be a membership event or a reply in a thread.
  private async fetchTrueLatestEvent(
    roomId: string,
    threadId?: string,
    cachedMain?: string
  ): Promise<MessageEventWithoutRoomId | undefined> {
    if (threadId && threadId !== ThreadId.Unthreaded && threadId !== ThreadId.Main) {
      const resp = await this.request(
        getRelationsRelType({
          pathParams: { roomId, eventId: threadId, relType: RelationType.Thread },
          searchParams: { dir: 'b', limit: 1 },
        })
      );
      const [err, result] = await parseMatrixResp<GetMessagesOK>(resp);
      return err ? undefined : result.chunk[0];
    }

    const roomWide = threadId === ThreadId.Unthreaded;
    const fetchPage = async (from?: string): Promise<MessageEventWithoutRoomId | undefined> => {
      const resp = await this.request(
        getMessages({
          pathParams: { roomId },
          searchParams: { dir: 'b', limit: roomWide || cachedMain ? 1 : 20, from },
        })
      );
      const [err, page] = await parseMatrixResp<GetMessagesOK>(resp);
      if (err) return undefined;
      const event = roomWide ? page.chunk[0] : page.chunk.find((e) => !getThreadId(e));
      if (event || cachedMain || !page.end || page.end === from) return event;
      return fetchPage(page.end);
    };
    return fetchPage();
  }

  private async updateStore(
    roomId: string,
    receiptType: ReceiptType,
    eventId: string,
    threadId?: string,
    eventTs?: number
  ) {
    const id = getReadReceiptId(roomId, this.userId, threadId ?? ThreadId.Main);
    const receipt: ReadReceiptObject = {
      id,
      roomId,
      userId: this.userId,
      type: receiptType,
      eventId,
      ts: Date.now(),
      eventTs,
      threadId: threadId ?? ThreadId.Main,
    };

    if (threadId === ThreadId.Unthreaded) {
      // Sync also projects an unthreaded receipt onto the main timeline.
      await this.storage.readReceipt.write.putMultiple([
        receipt,
        {
          ...receipt,
          id: getReadReceiptId(roomId, this.userId, ThreadId.Main),
          threadId: ThreadId.Main,
        },
      ]);
      return;
    }

    await this.storage.readReceipt.write.put(receipt);
  }
}

import { useEffect, useState } from 'react';
import { ClientContext } from '../../../client/context';
import { EventDecryptionSuccess } from '../../../client/decryption';
import { ThreadTimeline } from '../../../client/room/ThreadTimeline';
import { getReadReceiptId } from '../../../client/storage/collections';
import { MessageEvent, ThreadId } from '../../../types/matrix/room';
import { useObservableValue } from '../../hooks/useObservableValue';
import { useSpecVersionSupport } from '../../hooks/useSpecVersions';
import { countThreadUnread, getUnreadThreadEvents } from '../../utils/thread';

// Observe only threads already loaded by v5. Opening a sidebar must not fetch history.
export const useLocalThreadUnread = (ct: ClientContext) => {
  const timelines = useObservableValue(ct.roomToTimeline);
  const supportsThreadCounts = useSpecVersionSupport('v1.4');
  const [unread, setUnread] = useState(() => new Map<ThreadTimeline, number>());

  useEffect(() => {
    const { userId } = ct.session;
    const highlights = new Map<ThreadTimeline, number>();
    const subscriptions: (() => void)[] = [];
    const subscribed = new Map<
      ThreadTimeline,
      { onChange: () => void; pendingDecryptions: Map<string, () => void> }
    >();
    const getReceipts = () => new Map(ct.userReadReceipt.read.map((r) => [r.id, r]));
    let receipts = getReceipts();
    let pending = false;
    let active = true;

    const publish = () => {
      if (pending) return;
      pending = true;
      queueMicrotask(() => {
        pending = false;
        if (active) setUnread(new Map(highlights));
      });
    };

    const setThreadUnread = (thread: ThreadTimeline, highlightCount: number | undefined) => {
      if (highlightCount === undefined) {
        if (highlights.delete(thread)) publish();
      } else if (highlights.get(thread) !== highlightCount) {
        highlights.set(thread, highlightCount);
        publish();
      }
    };

    const update = (thread: ThreadTimeline) => {
      const { roomId, threadId } = thread;
      const timeline = timelines.get(roomId);
      const subscription = subscribed.get(thread);
      if (!timeline || !subscription) return;
      const receipt = receipts.get(getReadReceiptId(roomId, userId, threadId));
      const unthreaded = receipts.get(getReadReceiptId(roomId, userId, ThreadId.Unthreaded));
      const unreadEvents = getUnreadThreadEvents(
        thread,
        userId,
        receipt,
        unthreaded?.eventTs ?? unthreaded?.ts
      );
      if (supportsThreadCounts) {
        // Matrix allows the server to omit a thread when its notification counts are zero.
        // Only the unread dot needs local receipt evidence.
        setThreadUnread(thread, unreadEvents.length ? 0 : undefined);
        return;
      }
      const { onChange, pendingDecryptions } = subscription;
      const waitingForKey = new Set<string>();
      unreadEvents.forEach((event) => {
        if (
          event.type !== MessageEvent.RoomMessageEncrypted ||
          ct.decryption.getDecryptedMessageEvent(roomId, event)
        )
          return;
        const eventId = event.event_id;
        waitingForKey.add(eventId);
        if (pendingDecryptions.has(eventId)) return;
        const encrypted = ct.decryption.decryptableMessageEvent(roomId, event);
        pendingDecryptions.set(
          eventId,
          encrypted.decryption.subscribe((result) => {
            if (result instanceof EventDecryptionSuccess) onChange();
          })
        );
      });
      pendingDecryptions.forEach((unsubscribe, eventId) => {
        if (waitingForKey.has(eventId)) return;
        unsubscribe();
        pendingDecryptions.delete(eventId);
      });

      const { hasUnread, highlightCount } = countThreadUnread(
        unreadEvents,
        timeline,
        userId,
        ct.decryption
      );
      setThreadUnread(thread, hasUnread ? highlightCount : undefined);
    };

    timelines.forEach(({ threads, batch, relations }) => {
      let scheduled = false;
      const onHistoryChange = () => {
        if (scheduled) return;
        scheduled = true;
        queueMicrotask(() => {
          scheduled = false;
          if (active) threads.read.forEach(update);
        });
      };

      const observeThreads = () => {
        threads.read.forEach((thread) => {
          if (subscribed.has(thread)) return;
          subscribed.set(thread, { onChange: onHistoryChange, pendingDecryptions: new Map() });
          subscriptions.push(
            thread.liveMessages.subscribe(onHistoryChange),
            thread.batch.subscribe(onHistoryChange),
            thread.meta.subscribe(onHistoryChange)
          );
          update(thread);
        });
        onHistoryChange();
      };
      subscriptions.push(
        threads.subscribe(observeThreads),
        batch.subscribe(onHistoryChange),
        relations.redacted.subscribe(onHistoryChange)
      );
      observeThreads();
    });
    publish();

    subscriptions.push(
      ct.userReadReceipt.subscribe(() => {
        const previous = receipts;
        receipts = getReceipts();
        subscribed.forEach((_, thread) => {
          const id = getReadReceiptId(thread.roomId, userId, thread.threadId);
          const all = getReadReceiptId(thread.roomId, userId, ThreadId.Unthreaded);
          const previousReceipt = previous.get(id);
          const receipt = receipts.get(id);
          if (
            previousReceipt?.eventId !== receipt?.eventId ||
            previousReceipt?.ts !== receipt?.ts ||
            previousReceipt?.eventTs !== receipt?.eventTs ||
            previous.get(all)?.eventTs !== receipts.get(all)?.eventTs ||
            previous.get(all)?.ts !== receipts.get(all)?.ts
          )
            update(thread);
        });
      })
    );

    return () => {
      active = false;
      subscriptions.forEach((unsubscribe) => unsubscribe());
      subscribed.forEach(({ pendingDecryptions }) =>
        pendingDecryptions.forEach((unsubscribe) => unsubscribe())
      );
    };
  }, [ct, timelines, supportsThreadCounts]);

  return unread;
};

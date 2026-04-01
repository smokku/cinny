import { MessageEventWithoutRoomId } from 'neurone/lib/api/types';
import { redacted } from '../../client/room/relations';
import { MessageEvent } from '../../types/matrix/room';
import { RelationType } from '../../types/matrix/common';
import { ThreadMeta } from '../../client/room/ThreadMeta';
import { DecryptionManager } from '../../client/decryption';
import { ReadMarker } from '../../client/ReadMarker';
import { rContent, rMentions, rRelatesTo } from '../../client/reader';
import { ReadReceiptObject } from '../../client/storage/collections';
import { ThreadTimeline } from '../../client/room/ThreadTimeline';
import { Timeline } from '../../client/room/Timeline';
import { fallbackReply, getReplyId, getThreadId } from './room';

/**
 * Client-evaluable highlight check for thread unread fallback.
 *
 * Returns true iff the event is either:
 *  - an MSC3952 intentional mention (`m.mentions.user_ids` contains
 *    `userId`), or
 *  - an explicit rich reply (`m.in_reply_to`) whose target event was
 *    sent by `userId`.
 *
 * Thread replies carry an `m.in_reply_to` with `is_falling_back: true`
 * pointing at the previous thread message (MSC3440) so non-thread-aware
 * clients still render them in context.  That relation is NOT an explicit
 * reply from the user's perspective, so we must ignore it when classifying
 * highlights — otherwise every follow-up message in a thread the user has
 * posted in would be treated as a reply to the user.
 *
 * These are the only two push rules we can evaluate reliably without
 * server-side state or text matching against display names / keywords.
 * Other rules (display-name mention, keyword match) stay server-side.
 */
function isClientHighlight(
  event: MessageEventWithoutRoomId,
  userId: string,
  timeline: Timeline,
  decryption: DecryptionManager
): boolean {
  const { content } = decryption.getDecryptedMessageEvent(timeline.roomId, event) ?? event;
  const mentions = rContent.mentions(content);
  if (rMentions.userIds(mentions)?.includes(userId)) return true;

  if (fallbackReply(event.content)) return false;

  const inReplyToId = getReplyId(event.content);
  if (!inReplyToId) return false;
  return timeline.findEventInRoom(inReplyToId)?.sender === userId;
}

/**
 * Get unread reply events in a thread from other users after the read marker.
 *
 * Excludes the thread root (it's the anchor, not a reply) and reactions/edits.
 * Without the root exclusion, clicking "Reply in Thread" on someone else's
 * message without actually sending a reply would surface a phantom unread
 * badge in the browser: a new thread contains only the
 * root event, the client hasn't sent a thread read receipt yet, and every
 * call site treats the root as "an unread message from the other user".
 */
export function getUnreadThreadEvents(
  thread: ThreadTimeline,
  userId: string,
  receipt?: ReadReceiptObject,
  unthreadedTs?: number
): MessageEventWithoutRoomId[] {
  const messages = thread.liveMessages.read;
  const receiptOutsideWindow = receipt && !messages.get(receipt.eventId) ? receipt : undefined;
  const isCountableReply = (e: MessageEventWithoutRoomId) =>
    e.event_id !== thread.threadId &&
    e.sender !== userId &&
    (e.type === MessageEvent.RoomMessage ||
      e.type === MessageEvent.RoomMessageEncrypted ||
      e.type === MessageEvent.Sticker) &&
    getThreadId(e) === thread.threadId &&
    !redacted(e) &&
    !thread.relations.redacted.read.has(e.event_id) &&
    (!receiptOutsideWindow || ReadMarker.hasUnread(receiptOutsideWindow, e, userId)) &&
    (!unthreadedTs || e.origin_server_ts > unthreadedTs);

  const { events } = messages;
  // The old SDK synthesized a receipt for our own replies. Preserve that
  // boundary when another user's reply arrives before the receipt syncs.
  for (let i = events.length - 1; i >= 0; i -= 1) {
    const event = events[i];
    if (event.event_id === receipt?.eventId || event.sender === userId) {
      return events.slice(i + 1).filter(isCountableReply);
    }
  }
  return events.filter(isCountableReply);
}

/**
 * Check if a thread has unread events via read receipts.
 * Fallback for servers that don't provide per-thread notification counts.
 *
 * Returns:
 * - hasUnread: true if there is any unread reply from another user (for a dot)
 * - highlight: true if at least one unread reply qualifies as a highlight
 *   (see `isClientHighlight`)
 * - highlightCount: number of unread replies that qualify as highlights.
 *   This is the only count we can produce without running the full push
 *   rule engine, so it is also the only number we feed into the sidebar's
 *   unread badge.  A plain reply shows up as a dot (`hasUnread: true`,
 *   `highlightCount: 0`), not a number.
 */
export function countThreadUnread(
  unreadEvents: readonly MessageEventWithoutRoomId[],
  timeline: Timeline,
  userId: string,
  decryption: DecryptionManager
): { hasUnread: boolean; highlight: boolean; highlightCount: number } {
  const highlightEvents = unreadEvents.filter((e) =>
    isClientHighlight(e, userId, timeline, decryption)
  );
  return {
    hasUnread: unreadEvents.length > 0,
    highlight: highlightEvents.length > 0,
    highlightCount: highlightEvents.length,
  };
}

export const isReactionOrEdit = (event: MessageEventWithoutRoomId) => {
  const relation = rRelatesTo.relType(rContent.relatesTo(event.content));
  return (
    event.type === MessageEvent.Reaction ||
    relation === RelationType.Annotation ||
    relation === RelationType.Replace
  );
};

export const getThreadReplySummary = (
  meta: ThreadMeta,
  events: readonly MessageEventWithoutRoomId[],
  redactedIds?: ReadonlySet<string>
) => {
  const { rootEvent, latestReplyEvent: latestReply } = meta;
  // Prefer the loaded copy of the bundled reply, which may have since been redacted.
  const replies = new Map<string, MessageEventWithoutRoomId>();
  if (latestReply) replies.set(latestReply.event_id, latestReply);
  events.forEach((event) => replies.set(event.event_id, event));

  const visibleReplies: MessageEventWithoutRoomId[] = [];
  let redactedCount = 0;
  let latestTs = rootEvent.origin_server_ts;
  replies.forEach((event) => {
    const threadId = getThreadId(event);
    if (
      event.event_id === rootEvent.event_id ||
      (threadId && threadId !== rootEvent.event_id) ||
      'state_key' in event ||
      event.type === MessageEvent.RoomRedaction ||
      isReactionOrEdit(event)
    )
      return;

    if (redactedIds?.has(event.event_id) || redacted(event)) {
      if (
        event.type !== MessageEvent.RoomMessage &&
        event.type !== MessageEvent.Sticker &&
        event.type !== MessageEvent.RoomMessageEncrypted
      )
        return;
      redactedCount += 1;
    } else {
      visibleReplies.push(event);
    }
    latestTs = Math.max(latestTs, event.origin_server_ts);
  });

  return {
    ...meta.getReplyCounts(visibleReplies.length, redactedCount),
    redactedCount,
    visibleReplies,
    latestTs,
  };
};

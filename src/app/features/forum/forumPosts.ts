import { ClientEvent, MessageEventWithoutRoomId } from 'neurone/lib/api/types';
import { ObjectReader } from 'neurone/lib/utils';
import { rInReplyTo } from '../../../client/reader';
import { ThreadTimeline } from '../../../client/room/ThreadTimeline';
import { ThreadMeta } from '../../../client/room/ThreadMeta';
import { redacted } from '../../../client/room/relations';
import { getReplyId, getThreadId } from '../../utils/room';
import { MessageEvent } from '../../../types/matrix/room';
import { getThreadReplySummary, isReactionOrEdit } from '../../utils/thread';

export const formatThreadReplyCount = (displayCount: number, redactedCount: number): string => {
  const label = `${displayCount} ${displayCount === 1 ? 'reply' : 'replies'}`;
  if (redactedCount > 0) return `${label} (${redactedCount} deleted)`;
  return label;
};

const forumMessageTypes = [
  MessageEvent.RoomMessage,
  MessageEvent.RoomMessageEncrypted,
  MessageEvent.Sticker,
];

export function getForumReplyId(event: MessageEventWithoutRoomId) {
  return (
    getReplyId(event.content) ??
    rInReplyTo.eventId(ObjectReader.object(event.content, 'm.in_reply_to'))
  );
}

// Plain replies are topics too. Only actual thread replies belong inside a topic.
export const isForumPostEvent = (
  event: ClientEvent | MessageEventWithoutRoomId
): event is MessageEventWithoutRoomId =>
  !('state_key' in event) &&
  forumMessageTypes.some((type) => type === event.type) &&
  !getThreadId(event) &&
  !isReactionOrEdit(event);

export type ForumPost = {
  event: MessageEventWithoutRoomId;
  latestTs: number;
  replyCount: number;
  redactedCount: number;
  replies: MessageEventWithoutRoomId[];
};

export function collectForumPosts(
  roots: MessageEventWithoutRoomId[],
  events: readonly (ClientEvent | MessageEventWithoutRoomId)[],
  redactedIds: ReadonlySet<string> | undefined,
  threads: ReadonlyMap<string, ThreadTimeline>
): ForumPost[] {
  const topics = new Map<string, ThreadMeta>();
  const liveReplies = new Map<string, Map<string, MessageEventWithoutRoomId>>();

  const redactedRoots = new Map<string, MessageEventWithoutRoomId>();
  const addTopic = (meta: ThreadMeta) => {
    const id = meta.rootEvent.event_id;
    if (redacted(meta.rootEvent)) redactedRoots.set(id, meta.rootEvent);
    topics.set(id, ThreadMeta.latest(meta, topics.get(id), redactedIds));
  };

  events.forEach((event) => {
    const threadId = getThreadId(event);
    if (!threadId) {
      if (isForumPostEvent(event)) addTopic(ThreadTimeline.makeThreadMeta(event));
      return;
    }

    const replies = liveReplies.get(threadId) ?? new Map<string, MessageEventWithoutRoomId>();
    replies.set(event.event_id, event);
    liveReplies.set(threadId, replies);
  });

  threads.forEach((thread) => {
    const meta = thread.meta.read;
    if (meta && isForumPostEvent(meta.rootEvent)) addTopic(meta);

    const replies =
      liveReplies.get(thread.threadId) ?? new Map<string, MessageEventWithoutRoomId>();
    thread.batch.read.messages.events.forEach((reply) => replies.set(reply.event_id, reply));
    liveReplies.set(thread.threadId, replies);
  });

  roots.forEach((root) => {
    if (isForumPostEvent(root)) addTopic(ThreadTimeline.makeThreadMeta(root));
  });

  const posts: ForumPost[] = [];
  topics.forEach((meta, id) => {
    const event = redactedRoots.get(id) ?? meta.rootEvent;
    const replies = liveReplies.get(event.event_id);
    const { visible, redactedCount, visibleReplies, latestTs } = getThreadReplySummary(
      meta,
      Array.from(replies?.values() ?? []),
      redactedIds
    );
    if ((redacted(event) || redactedIds?.has(id)) && visible === 0) return;

    posts.push({
      event,
      latestTs,
      replyCount: visible,
      redactedCount,
      replies: visibleReplies.sort((a, b) => a.origin_server_ts - b.origin_server_ts),
    });
  });
  return posts.sort((a, b) => b.latestTs - a.latestTs);
}

/*
Cinny Project
Copyright 2021-present Ajay Bura
SPDX-License-Identifier: AGPL-3.0-only
https://cinny.in

Please see LICENSE file in root of repository for full details.
*/

import { MessageEventWithoutRoomId } from 'neurone/lib/api/types';
import { redacted } from './relations/utils';

export class ThreadMeta {
  constructor(
    public readonly rootEvent: MessageEventWithoutRoomId,
    public readonly latestReplyEvent: MessageEventWithoutRoomId | undefined,
    public readonly knownReplyCount: number | undefined,
    public readonly currentUserParticipated: boolean
  ) {}

  get replyCount(): number {
    return this.knownReplyCount ?? 0;
  }

  getReplyCounts(knownVisible: number, knownDeleted: number) {
    const total = this.knownReplyCount ?? knownVisible + knownDeleted;
    // The server may already have removed a deleted reply from its count.
    const visible = Math.min(total, Math.max(knownVisible, total - knownDeleted));
    return { total, visible };
  }

  // Keep the count and latest reply from the same snapshot. Prefer the listed
  // summary on a tie so a refreshed, lower count can replace cached metadata.
  static latest(
    listed: ThreadMeta,
    cached?: ThreadMeta,
    redactedIds?: ReadonlySet<string>
  ): ThreadMeta {
    if (!cached) return listed;
    const listedTs = listed.latestReplyEvent?.origin_server_ts ?? -Infinity;
    const cachedReply = cached.latestReplyEvent;
    // Deleting the latest reply can move the server's latest timestamp backwards.
    if (
      listed.knownReplyCount !== undefined &&
      cachedReply &&
      (redactedIds?.has(cachedReply.event_id) || redacted(cachedReply))
    )
      return listed;
    const cachedTs = cachedReply?.origin_server_ts ?? -Infinity;
    if (cachedTs === listedTs && listed.knownReplyCount === undefined) return cached;
    return cachedTs > listedTs ? cached : listed;
  }
}

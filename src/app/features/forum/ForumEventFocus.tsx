import { useCallback, useEffect, useRef } from 'react';
import { useLocation, resolvePath, useNavigate } from 'react-router-dom';
import { Timeline } from '../../../client/room';
import { useRoomEvent } from '../../hooks/useRoomEvent';
import { ROOM_TIMELINE_SEARCH_PARAM } from '../../pages/paths';
import { getThreadId } from '../../utils/room';
import { isForumPostEvent } from './forumPosts';

export function ForumEventFocus({ timeline, eventId }: { timeline: Timeline; eventId: string }) {
  const getLocal = useCallback(() => timeline.findEventInRoom(eventId), [timeline, eventId]);
  const event = useRoomEvent(timeline.roomId, eventId, getLocal);
  const navigate = useNavigate();
  const { pathname, search } = useLocation();
  const handled = useRef(false);

  useEffect(() => {
    if (handled.current || event === undefined) return;
    handled.current = true;
    const threadId = event && getThreadId(event);
    if (threadId) {
      timeline.openThread(threadId, eventId);
    } else if (event && isForumPostEvent(event)) {
      timeline.openThread(eventId);
    } else {
      const params = new URLSearchParams(search);
      params.set(ROOM_TIMELINE_SEARCH_PARAM, 'true');
      navigate({ pathname, search: params.toString() }, { replace: true });
      return;
    }
    // Like a timeline jump, consume the link after focusing its target.
    navigate({ pathname: resolvePath('..', pathname).pathname, search }, { replace: true });
  }, [event, eventId, timeline, pathname, search, navigate]);
  return null;
}

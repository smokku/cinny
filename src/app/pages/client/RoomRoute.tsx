import React, { useEffect } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useClient } from '../../hooks/useClient';
import { useObservableValue } from '../../hooks/useObservableValue';
import { Room } from '../../features/room';
import { useRoom } from '../../hooks/useRoom';
import {
  getDirectForumPath,
  getDirectRoomPath,
  getHomeForumPath,
  getHomeRoomPath,
  getSpaceForumPath,
  getSpaceRoomPath,
} from '../pathUtils';
import { ROOM_TIMELINE_SEARCH_PARAM } from '../paths';
import { isForumRoom } from '../../utils/room';

type RoomRouteSection = 'home' | 'direct' | 'space';

type RoomRouteProps = {
  section: RoomRouteSection;
  forum: boolean;
};

/**
 * Renders the forum view for forum rooms and the timeline for everything else,
 * redirecting links that point at the wrong one (keeping the event id).
 */
export function RoomRoute({ section, forum }: RoomRouteProps) {
  const roomId = useRoom();
  const ct = useClient();
  const navigate = useNavigate();
  const { roomIdOrAlias, spaceIdOrAlias, eventId } = useParams();
  const [searchParams] = useSearchParams();
  // Lets the developer tools open a forum room's timeline without being redirected back.
  const timelineRequested = searchParams.get(ROOM_TIMELINE_SEARCH_PARAM) === 'true';
  const isForum = isForumRoom(useObservableValue(ct.roomToType).get(roomId)) && !timelineRequested;

  useEffect(() => {
    if (isForum === forum || !roomIdOrAlias) return;

    let path: string;
    if (section === 'space') {
      if (!spaceIdOrAlias) return;
      path = isForum
        ? getSpaceForumPath(spaceIdOrAlias, roomIdOrAlias, eventId)
        : getSpaceRoomPath(spaceIdOrAlias, roomIdOrAlias, eventId);
    } else if (section === 'direct') {
      path = isForum
        ? getDirectForumPath(roomIdOrAlias, eventId)
        : getDirectRoomPath(roomIdOrAlias, eventId);
    } else {
      path = isForum
        ? getHomeForumPath(roomIdOrAlias, eventId)
        : getHomeRoomPath(roomIdOrAlias, eventId);
    }

    navigate({ pathname: path, search: searchParams.toString() }, { replace: true });
  }, [eventId, forum, isForum, navigate, roomIdOrAlias, section, spaceIdOrAlias, searchParams]);

  if (isForum !== forum) return null;
  return <Room forumView={forum} />;
}

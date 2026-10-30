import { useEffect, useMemo } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useClient } from '../../hooks/useClient';
import { useJoinedRoomId } from '../../hooks/useJoinedRoomId';
import { useRoomNavigate } from '../../hooks/useRoomNavigate';
import { parseMatrixUri } from '../../plugins/matrix-uri';
import { getMatrixLinkSearchParams } from '../pathSearchParam';
import {
  encodeSearchParamValueArray,
  getMatrixLaunchPath,
  getDirectCreatePath,
  getHomePath,
  getHomeRoomPath,
  withSearchParam,
} from '../pathUtils';
import { _RoomSearchParams, DirectCreateSearchParams } from '../paths';

/**
 * Internal destination for a Matrix link delivered by the installed app.
 * Resolves the URI passed in `?uri=` and replaces itself with the matching app route.
 */
export function MatrixLink() {
  const ct = useClient();
  const navigate = useNavigate();
  const { navigateRoom, navigateSpace } = useRoomNavigate();
  const [searchParams] = useSearchParams();
  const { uri } = getMatrixLinkSearchParams(searchParams);

  const link = useMemo(() => (uri ? parseMatrixUri(uri) : undefined), [uri]);
  const roomId = useJoinedRoomId(
    ct.rooms.join.read,
    link && 'roomIdOrAlias' in link ? link.roomIdOrAlias : ''
  );

  useEffect(() => {
    if (!link) {
      navigate(getHomePath(), { replace: true });
      return;
    }

    if ('userId' in link) {
      navigate(
        withSearchParam<DirectCreateSearchParams>(getDirectCreatePath(), { userId: link.userId }),
        { replace: true }
      );
      return;
    }

    const { roomIdOrAlias, eventId, viaServers } = link;
    if (roomId) {
      if (ct.spaceRooms.read.has(roomId)) navigateSpace(roomId, { replace: true });
      else navigateRoom(roomId, eventId, { replace: true });
      return;
    }

    // not joined yet, let the room route offer to join
    const path = getHomeRoomPath(roomIdOrAlias, eventId);
    navigate(
      viaServers
        ? withSearchParam<_RoomSearchParams>(path, {
            viaServers: encodeSearchParamValueArray(viaServers),
          })
        : path,
      { replace: true }
    );
  }, [ct, link, roomId, navigate, navigateRoom, navigateSpace]);

  return null;
}

// The launch that opened this document has already navigated to its target URL.
const documentHref = window.location.href;
let documentLaunchSeen = false;

/**
 * With `launch_handler.client_mode` set to `focus-existing`, links opened through the protocol
 * handler focus the running app window instead of loading a new one, and the target URL is
 * delivered here instead.
 */
export function MatrixLinkLaunchConsumer() {
  const navigate = useNavigate();

  useEffect(() => {
    window.launchQueue?.setConsumer(({ targetURL }) => {
      if (!targetURL) return;
      if (!documentLaunchSeen) {
        documentLaunchSeen = true;
        if (targetURL === documentHref) return;
      }

      const path = getMatrixLaunchPath(targetURL);
      if (path) navigate(path);
    });
  }, [navigate]);

  return null;
}

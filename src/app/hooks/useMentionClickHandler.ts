/*
Cinny Project
Copyright 2021-present Ajay Bura
SPDX-License-Identifier: AGPL-3.0-only
https://cinny.in

Please see LICENSE file in root of repository for full details.
*/

import { ReactEventHandler, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useRoomNavigate } from './useRoomNavigate';
import { isRoomId, isUserId } from '../utils/matrix';
import { getHomeRoomPath, withSearchParam } from '../pages/pathUtils';
import { _RoomSearchParams } from '../pages/paths';
import { useCloseUserRoomProfile, useOpenUserRoomProfile } from '../state/hooks/userRoomProfile';
import { useSpaceOptionally } from './useSpace';
import { useClient } from './useClient';
import type { UserRoomProfileState } from '../state/userRoomProfile';

export const useMentionClickHandler = (
  roomId: string,
  profile?: Pick<UserRoomProfileState, 'cords' | 'position'>
): ReactEventHandler<HTMLElement> => {
  const ct = useClient();
  const { navigateRoom, navigateSpace } = useRoomNavigate();
  const navigate = useNavigate();
  const openProfile = useOpenUserRoomProfile();
  const closeProfile = useCloseUserRoomProfile();
  const spaceId = useSpaceOptionally();

  const handleClick: ReactEventHandler<HTMLElement> = useCallback(
    (evt) => {
      evt.stopPropagation();
      evt.preventDefault();
      const target = evt.currentTarget;
      const mentionId = target.getAttribute('data-mention-id');
      if (typeof mentionId !== 'string') return;

      if (isUserId(mentionId)) {
        openProfile(
          roomId,
          spaceId,
          mentionId,
          profile?.cords ?? target.getBoundingClientRect(),
          profile?.position
        );
        return;
      }

      if (profile) closeProfile();
      const eventId = target.getAttribute('data-mention-event-id') || undefined;
      if (isRoomId(mentionId) && ct.rooms.join.read.includes(mentionId)) {
        if (ct.spaceRooms.read.has(mentionId)) navigateSpace(mentionId);
        else navigateRoom(mentionId, eventId);
        return;
      }

      const viaServers = target.getAttribute('data-mention-via') || undefined;
      const path = getHomeRoomPath(mentionId, eventId);

      navigate(viaServers ? withSearchParam<_RoomSearchParams>(path, { viaServers }) : path);
    },
    [ct, navigate, navigateRoom, navigateSpace, roomId, spaceId, openProfile, closeProfile, profile]
  );

  return handleClick;
};

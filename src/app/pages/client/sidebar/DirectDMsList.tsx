import React from 'react';
import { useNavigate } from 'react-router-dom';
import { Text } from 'folds';
import { mxcToHttp } from '../../../../client/mxcToHttp';
import { useClient } from '../../../hooks/useClient';
import { useMediaAuthentication } from '../../../hooks/useMediaAuthentication';
import { useSelectedRoom } from '../../../hooks/router/useSelectedRoom';
import { useRoomHeroes } from '../../../hooks/storage/useRoomHeros';
import { useGetRoomAvatar } from '../../../hooks/storage/useGetRoomAvatar';
import { useGetRoomName } from '../../../hooks/storage/useGetRoomName';
import {
  useRoomNotifications,
  useRoomTotalNotifications,
} from '../../../state/hooks/roomNotifications';
import { roomToNotificationsAtom } from '../../../state/room/roomToNotifications';
import { nameInitials } from '../../../utils/common';
import { getDirectRoomPath } from '../../pathUtils';
import {
  SidebarAvatar,
  SidebarItem,
  SidebarItemBadge,
  SidebarItemTooltip,
} from '../../../components/sidebar';
import { RoomAvatar } from '../../../components/room-avatar';
import { UnreadBadge } from '../../../components/unread-badge';

type DMItemProps = {
  roomId: string;
  selected: boolean;
};

function DMItem({ roomId, selected }: DMItemProps) {
  const ct = useClient();
  const useAuthentication = useMediaAuthentication();
  const navigate = useNavigate();
  const getHeroes = useRoomHeroes();
  const roomName = useGetRoomName(getHeroes)(roomId) ?? roomId;
  const avatarMxc = useGetRoomAvatar(getHeroes)(roomId);
  const avatarUrl =
    avatarMxc &&
    mxcToHttp(ct.session.baseUrl, avatarMxc, useAuthentication).thumbnail({
      width: 96,
      height: 96,
      method: 'crop',
    });
  const unread = useRoomTotalNotifications(useRoomNotifications(roomId, roomToNotificationsAtom));

  const handleClick = () => {
    navigate(getDirectRoomPath(ct.roomToAlias.read.get(roomId) ?? roomId));
  };

  return (
    <SidebarItem active={selected}>
      <SidebarItemTooltip tooltip={roomName}>
        {(triggerRef) => (
          <SidebarAvatar
            as="button"
            aria-label={roomName || roomId}
            ref={triggerRef}
            outlined
            onClick={handleClick}
          >
            <RoomAvatar
              roomId={roomId}
              src={avatarUrl}
              alt={roomName}
              renderFallback={() => (
                <Text as="span" size="H4">
                  {nameInitials(roomName)}
                </Text>
              )}
            />
          </SidebarAvatar>
        )}
      </SidebarItemTooltip>
      {unread.count > 0 && (
        <SidebarItemBadge hasCount>
          <UnreadBadge highlight={unread.highlight} count={unread.count} />
        </SidebarItemBadge>
      )}
    </SidebarItem>
  );
}

export function DirectDMsList({ roomIds }: { roomIds: string[] }) {
  const selectedRoomId = useSelectedRoom();
  return (
    <>
      {roomIds.map((roomId) => (
        <DMItem key={roomId} roomId={roomId} selected={selectedRoomId === roomId} />
      ))}
    </>
  );
}

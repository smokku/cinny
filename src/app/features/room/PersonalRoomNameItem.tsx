import React from 'react';
import { PrivateNameMenuItem } from '../../components/PrivateNameMenuItem';
import { useGetRoomName } from '../../hooks/storage/useGetRoomName';
import { useRoomHeroes } from '../../hooks/storage/useRoomHeros';
import { useRoomNamePrivate, useSetRoomNamePrivate } from '../../hooks/useRoomNamePrivate';

type PersonalRoomNameItemProps = {
  roomId: string;
  requestClose: () => void;
};
export function PersonalRoomNameItem({ roomId, requestClose }: PersonalRoomNameItemProps) {
  const currentName = useRoomNamePrivate(roomId);
  const canonicalName = useGetRoomName(useRoomHeroes())(roomId, true) ?? roomId;
  const setRoomName = useSetRoomNamePrivate();
  return (
    <PrivateNameMenuItem
      label="Personal Name"
      action="Rename"
      defaultValue={currentName ?? canonicalName}
      description={`Others see: ${canonicalName}`}
      placeholder="Enter a name..."
      canClear
      onSave={(name) => setRoomName(roomId, name)}
      requestClose={requestClose}
    />
  );
}

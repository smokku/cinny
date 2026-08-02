import React, { KeyboardEventHandler, useEffect, useRef, useState } from 'react';
import { Box, Icon, Icons, MenuItem, Text, color, config } from 'folds';
import { useGetRoomName } from '../../hooks/storage/useGetRoomName';
import { useRoomHeroes } from '../../hooks/storage/useRoomHeros';
import { AsyncStatus, useAsyncCallback } from '../../hooks/useAsyncCallback';
import { useRoomNamePrivate, useSetRoomNamePrivate } from '../../hooks/useRoomNamePrivate';

type PersonalRoomNameItemProps = {
  roomId: string;
  requestClose: () => void;
};
export function PersonalRoomNameItem({ roomId, requestClose }: PersonalRoomNameItemProps) {
  const [editing, setEditing] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const currentName = useRoomNamePrivate(roomId);
  const canonicalName = useGetRoomName(useRoomHeroes())(roomId, true) ?? roomId;
  const [saveState, setRoomName] = useAsyncCallback(useSetRoomNamePrivate());
  const saving = saveState.status === AsyncStatus.Loading;

  useEffect(() => {
    if (editing) inputRef.current?.focus();
  }, [editing]);

  const handleSave = () => {
    // Empty string is a valid blank name per MSC4431, so send it verbatim.
    setRoomName(roomId, inputRef.current?.value ?? '').then(requestClose, () => undefined);
  };

  const handleClear = () => {
    setRoomName(roomId, undefined).then(requestClose, () => undefined);
  };

  const handleKeyDown: KeyboardEventHandler<HTMLInputElement> = (e) => {
    if (e.key === 'Enter') handleSave();
    if (e.key === 'Escape') setEditing(false);
  };

  if (!editing) {
    return (
      <MenuItem
        onClick={() => setEditing(true)}
        size="300"
        after={<Icon size="100" src={Icons.Pencil} />}
        radii="300"
      >
        <Text style={{ flexGrow: 1 }} as="span" size="T300" truncate>
          Rename
        </Text>
      </MenuItem>
    );
  }

  return (
    <Box
      direction="Column"
      gap="100"
      style={{ padding: `${config.space.S100} ${config.space.S200}` }}
    >
      <Text size="L400">Personal Name</Text>
      <Text size="T200" priority="300" truncate>
        Others see: {canonicalName}
      </Text>
      <input
        ref={inputRef}
        disabled={saving}
        aria-label="Personal Name"
        defaultValue={currentName ?? canonicalName}
        placeholder="Enter a name..."
        onKeyDown={handleKeyDown}
        style={{
          background: color.Surface.Container,
          color: color.Surface.OnContainer,
          border: `${config.borderWidth.B300} solid ${color.Surface.ContainerLine}`,
          borderRadius: '6px',
          padding: '4px 8px',
          fontSize: '14px',
          width: '100%',
          outline: 'none',
        }}
      />
      {saveState.status === AsyncStatus.Error && (
        <Text size="T200" role="alert">
          {saveState.error instanceof Error
            ? saveState.error.message
            : 'Failed to save personal name.'}
        </Text>
      )}
      <Box gap="200">
        <MenuItem
          size="300"
          radii="300"
          variant="Success"
          fill="None"
          disabled={saving}
          onClick={handleSave}
        >
          <Text size="B300">Save</Text>
        </MenuItem>
        <MenuItem
          size="300"
          radii="300"
          variant="Critical"
          fill="None"
          disabled={saving}
          onClick={handleClear}
        >
          <Text size="B300">Clear</Text>
        </MenuItem>
      </Box>
    </Box>
  );
}

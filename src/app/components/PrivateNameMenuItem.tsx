import React, { KeyboardEventHandler, useEffect, useRef, useState } from 'react';
import { Box, Icon, Icons, MenuItem, Text, color, config } from 'folds';
import { AsyncStatus, useAsyncCallback } from '../hooks/useAsyncCallback';

type PrivateNameMenuItemProps = {
  label: string;
  action: string;
  defaultValue?: string;
  placeholder: string;
  description?: string;
  canClear: boolean;
  onSave: (name: string | undefined) => Promise<void>;
  requestClose: () => void;
};

export function PrivateNameMenuItem({
  label,
  action,
  defaultValue,
  placeholder,
  description,
  canClear,
  onSave,
  requestClose,
}: PrivateNameMenuItemProps) {
  const [editing, setEditing] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const [saveState, save] = useAsyncCallback(onSave);
  const saving = saveState.status === AsyncStatus.Loading;

  useEffect(() => {
    if (editing) inputRef.current?.focus();
  }, [editing]);

  const handleSave = () => {
    save(inputRef.current?.value ?? '').then(requestClose, () => undefined);
  };

  const handleClear = () => {
    save(undefined).then(requestClose, () => undefined);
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
          {action}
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
      <Text size="L400">{label}</Text>
      {description && (
        <Text size="T200" priority="300" truncate>
          {description}
        </Text>
      )}
      <input
        ref={inputRef}
        disabled={saving}
        aria-label={label}
        defaultValue={defaultValue}
        placeholder={placeholder}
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
            : `Failed to save ${label.toLowerCase()}.`}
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
        {canClear && (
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
        )}
      </Box>
    </Box>
  );
}

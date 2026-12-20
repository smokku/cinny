import React, { ChangeEventHandler, FormEventHandler, useEffect, useState } from 'react';
import { Box, Button, config, Icon, IconButton, Icons, Input, Spinner, Text } from 'folds';
import { SettingTile } from '../../../components/setting-tile';

type StatusEditorProps = {
  current?: string;
  onSave: (status: string) => Promise<void>;
  disabled?: boolean;
  compact?: boolean;
};

export function StatusEditor({ current = '', onSave, disabled, compact }: StatusEditorProps) {
  const [error, setError] = useState<string>();
  const [value, setValue] = useState(current);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setValue(current);
  }, [current]);

  const handleChange: ChangeEventHandler<HTMLInputElement> = (evt) => {
    setValue(evt.currentTarget.value);
  };

  const handleReset = () => {
    setValue(current);
  };

  const handleSubmit: FormEventHandler<HTMLFormElement> = async (evt) => {
    evt.preventDefault();
    if (saving || disabled) return;

    if (value === current) return;

    setError(undefined);
    setSaving(true);
    try {
      await onSave(value);
    } catch (err) {
      setError(String(err));
    } finally {
      setSaving(false);
    }
  };

  const hasChanges = value !== current;

  return (
    <SettingTile title={compact ? undefined : 'Status'}>
      <Box direction="Column" grow="Yes" gap="100">
        <Box
          as="form"
          onSubmit={handleSubmit}
          gap="200"
          aria-disabled={saving || disabled}
          grow="Yes"
        >
          <Box grow="Yes" direction="Column">
            <Input
              name="statusInput"
              value={value}
              onChange={handleChange}
              placeholder="What's on your mind?"
              aria-label="Status message"
              variant={compact ? 'Background' : 'Secondary'}
              size={compact ? '300' : undefined}
              radii="300"
              style={{ paddingRight: config.space.S200 }}
              readOnly={saving || disabled}
              after={
                hasChanges &&
                !saving && (
                  <IconButton
                    type="reset"
                    onClick={handleReset}
                    size="300"
                    radii="300"
                    variant="Secondary"
                  >
                    <Icon src={Icons.Cross} size="100" />
                  </IconButton>
                )
              }
            />
          </Box>
          {(!compact || hasChanges || saving) && (
            <Button
              size={compact ? '300' : '400'}
              variant={hasChanges ? 'Success' : 'Secondary'}
              fill={hasChanges ? 'Solid' : 'Soft'}
              outlined
              radii="300"
              disabled={!hasChanges || saving || disabled}
              type="submit"
            >
              {saving && <Spinner variant="Success" fill="Solid" size="300" />}
              <Text size={compact ? 'B300' : 'B400'}>Save</Text>
            </Button>
          )}
        </Box>
        {error && (
          <Text size="T200" role="alert">
            {error}
          </Text>
        )}
      </Box>
    </SettingTile>
  );
}

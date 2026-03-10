import React from 'react';
import { useGetNickname, useSetNickname } from '../../hooks/useNickname';
import { PrivateNameMenuItem } from '../PrivateNameMenuItem';

export function NicknameMenuItem({
  userId,
  placeholder,
  requestClose,
}: {
  userId: string;
  placeholder?: string;
  requestClose: () => void;
}) {
  const nickname = useGetNickname()(userId);
  const setNickname = useSetNickname();
  return (
    <PrivateNameMenuItem
      label="Nickname"
      action={nickname ? 'Edit Nickname' : 'Set Nickname'}
      defaultValue={nickname}
      placeholder={placeholder ?? 'Enter a nickname...'}
      canClear={!!nickname}
      onSave={(value) => setNickname(userId, value)}
      requestClose={requestClose}
    />
  );
}

/*
Cinny Project
Copyright 2021-present Ajay Bura
SPDX-License-Identifier: AGPL-3.0-only
https://cinny.in

Please see LICENSE file in root of repository for full details.
*/

import { useCallback } from 'react';
import { ObjectReader } from 'neurone/lib/utils';
import { AccountDataType } from '../../types/matrix/accountData';
import { useAccountData } from './storage/useAccountData';
import { GetRoomMemberNameCallback } from './useRoomMembers';

export function useMemberListName(getName: GetRoomMemberNameCallback): GetRoomMemberNameCallback {
  const { value: nicknames } = useAccountData(AccountDataType.SableNicknames);

  return useCallback(
    (userId) => ObjectReader.string(nicknames?.content, userId) || getName(userId),
    [getName, nicknames]
  );
}

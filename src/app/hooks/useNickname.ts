/*
Cinny Project
Copyright 2021-present Ajay Bura
SPDX-License-Identifier: AGPL-3.0-only
https://cinny.in

Please see LICENSE file in root of repository for full details.
*/

import { useCallback } from 'react';
import { AsyncTaskQueue, ObjectReader } from 'neurone/lib/utils';
import { putAccountData } from 'neurone/lib/api/matrix/client/v3/user';
import { parseMatrixResp, printMatrixError } from 'neurone/lib/matrix-request';
import { AccountDataType } from '../../types/matrix/accountData';
import { useAccountData } from './storage/useAccountData';
import { useClient } from './useClient';

export function useGetNickname() {
  const { value: nicknames } = useAccountData(AccountDataType.SableNicknames);
  return useCallback(
    (userId: string) => ObjectReader.string(nicknames?.content, userId) || undefined,
    [nicknames]
  );
}

// Each edit replaces the account's entire nickname map.
const nicknameWrites = new AsyncTaskQueue();

export function useSetNickname() {
  const ct = useClient();
  return useCallback(
    (userId: string, value: string | undefined) =>
      nicknameWrites.enqueue(async () => {
        const type = AccountDataType.SableNicknames;
        const prev = await ct.storage.accountData.read.get(type);
        const content: Record<string, unknown> = { ...prev?.event.content };
        const nickname = value?.trim();
        if (nickname) content[userId] = nickname;
        else delete content[userId];

        const pathParams = { userId: ct.session.userId, type };
        const [error] = await parseMatrixResp(
          await ct.requestAuthJSON(putAccountData({ pathParams, body: content }))
        );
        if (error) throw new Error(printMatrixError(error));
        await ct.storage.accountData.write.put({ id: type, event: { type, content } });
      }),
    [ct]
  );
}

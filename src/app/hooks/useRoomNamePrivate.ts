import { useCallback } from 'react';
import { putRoomAccountData } from 'neurone/lib/api/matrix/client/v3/user';
import { parseMatrixResp, printMatrixError } from 'neurone/lib/matrix-request';
import { AccountDataType, RoomNamePrivateContent } from '../../types/matrix/accountData';
import { useClient } from './useClient';
import { useObservableValue } from './useObservableValue';

/**
 * MSC4431 — personal room name override.
 *
 * Reads the per-user `m.room.name.private` room account data. Returns the
 * overridden name when set, or `undefined` when there is no override.
 *
 * Per the MSC, an empty object (`{}`) means the override was removed (→
 * `undefined`), while `{ name: "" }` is a valid blank name and is returned as
 * an empty string. Hence we honor any value where `name` is a string.
 */
export const useRoomNamePrivate = (roomId: string): string | undefined => {
  const ct = useClient();
  return useObservableValue(ct.roomToPrivateName).get(roomId);
};

export const useSetRoomNamePrivate = () => {
  const ct = useClient();
  return useCallback(
    async (roomId: string, name: string | undefined) => {
      // `undefined` clears the override via the empty object (MSC4431 removal).
      const content: RoomNamePrivateContent = name === undefined ? {} : { name };
      const type = AccountDataType.RoomNamePrivate;
      const pathParams = { userId: ct.session.userId, roomId, type };
      const response = await ct.requestAuthJSON(putRoomAccountData({ pathParams, body: content }));
      const [error] = await parseMatrixResp(response);
      if (error) throw new Error(printMatrixError(error));
    },
    [ct]
  );
};

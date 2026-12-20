import { putStatus } from 'neurone/lib/api/matrix/client/v3/presence';
import { Presence } from 'neurone/lib/api/types';
import { parseMatrixResp, printMatrixError } from 'neurone/lib/matrix-request';
import { ClientContext } from '../../client/context';

export const setUserPresence = async (
  ct: ClientContext,
  presence: Presence,
  statusMsg: string
): Promise<void> => {
  const { userId } = ct.session;
  const [error] = await parseMatrixResp(
    await ct.requestAuthJSON(
      putStatus({ pathParams: { userId }, body: { presence, status_msg: statusMsg } })
    )
  );
  if (error) throw new Error(printMatrixError(error));
  ct.sync.setSyncPresence(presence);

  const previous = await ct.storage.presence.read.get(userId);
  await ct.storage.presence.write.put({
    id: userId,
    presence,
    content: { ...previous?.content, presence, status_msg: statusMsg },
  });
};

/*
Cinny Project
SPDX-License-Identifier: AGPL-3.0-only
*/

import { useQuery } from '@tanstack/react-query';
import { getWebPushStatus, supportsWebPush } from '../../client/webPush';
import type { Session } from '../../client/sessions';
import { useClient } from './useClient';

export const webPushStatusKey = ({ userId, deviceId }: Session): string[] => [
  'webPushStatus',
  userId,
  deviceId,
];

export function useWebPushStatus() {
  const { session, requestAuthJSON } = useClient();
  return useQuery({
    queryKey: webPushStatusKey(session),
    queryFn: () => getWebPushStatus(session, requestAuthJSON),
    enabled: supportsWebPush(),
    retry: false,
    refetchInterval: (query) => (query.state.data === 'pending' ? 1000 : false),
  });
}

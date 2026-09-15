/*
Cinny Project
SPDX-License-Identifier: AGPL-3.0-only
*/

import React from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Box, Button, Spinner, Switch, Text } from 'folds';
import { disableWebPush, enableWebPush, getWebPushServerKey } from '../../../../client/webPush';
import { WEB_PUSH_ACCOUNT_PARAM } from '../../../../client/webPushStore';
import { useClient } from '../../../hooks/useClient';
import { useCapabilities } from '../../../hooks/useCapabilities';
import { clientBranding, useClientConfig } from '../../../hooks/useClientConfig';
import { useWebPushStatus, webPushStatusKey } from '../../../hooks/useWebPushStatus';
import { SettingTile } from '../../../components/setting-tile';
import { SequenceCard } from '../../../components/sequence-card';
import { SequenceCardStyle } from '../styles.css';
import {
  getInboxNotificationsPath,
  getOriginBaseUrl,
  withOriginBaseUrl,
} from '../../../pages/pathUtils';

export function WebPushNotification() {
  const { requestAuthJSON, session } = useClient();
  const clientConfig = useClientConfig();
  const queryClient = useQueryClient();
  const status = useWebPushStatus();
  const serverKey = getWebPushServerKey(useCapabilities());
  const change = useMutation({
    mutationFn: async (enabled: boolean) => {
      if (!enabled) {
        await disableWebPush(requestAuthJSON, session);
        return;
      }
      if (!serverKey) return;
      const inboxUrl = new URL(
        withOriginBaseUrl(getOriginBaseUrl(clientConfig.hashRouter), getInboxNotificationsPath())
      );
      inboxUrl.searchParams.set(WEB_PUSH_ACCOUNT_PARAM, session.userId);
      await enableWebPush(
        requestAuthJSON,
        session,
        serverKey,
        inboxUrl.href,
        clientBranding(clientConfig).name
      );
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: webPushStatusKey(session) }),
  });

  if (!serverKey && status.data === 'off') return null;

  const busy = change.isPending || status.isPending;
  const knownRegistration = status.data !== undefined && status.data !== 'off';
  let description = 'Get notifications in this browser even when Cinny is closed.';
  if (change.isError) description = change.error.message;
  else if (status.isError) description = 'Could not read Web Push settings.';
  else if (status.data === 'pending') description = 'Waiting for the homeserver’s confirmation.';
  else if (status.data === 'reconnect')
    description = 'Reconnect to resume background notifications.';

  return (
    <SequenceCard
      className={SequenceCardStyle}
      variant="SurfaceVariant"
      direction="Column"
      gap="400"
    >
      <SettingTile
        title="Web Push Notifications"
        description={description}
        after={
          busy ? (
            <Spinner variant="Secondary" />
          ) : (
            <Box alignItems="Center" gap="200">
              {status.data === 'reconnect' && serverKey && (
                <Button size="300" radii="300" onClick={() => change.mutate(true)}>
                  <Text size="B300">Reconnect</Text>
                </Button>
              )}
              {(serverKey || knownRegistration) && (
                <Switch
                  aria-label="Web Push Notifications"
                  value={knownRegistration}
                  onChange={(enabled) => change.mutate(enabled)}
                />
              )}
            </Box>
          )
        }
      />
    </SequenceCard>
  );
}

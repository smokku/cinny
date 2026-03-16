import { Icons, IconSrc } from 'folds';
import { ObjectReader } from 'neurone/lib/utils';
import { useMemo } from 'react';
import { mxcToHttp } from '../../client/mxcToHttp';
import { StateEvent } from '../../types/matrix/room';
import { useRoomState } from './storage/useRoomStateEvent';
import { useClient } from './useClient';
import { useMediaAuthentication } from './useMediaAuthentication';

export type RoomIntegration = {
  key: string;
  name: string;
  description: string;
  icon: IconSrc;
  avatarUrl?: string;
};

// --- MSC2346 bridges (uk.half-shot.bridge) ---

function bridgeToIntegration(
  stateKey: string,
  content: object,
  baseUrl: string,
  useAuthentication: boolean
): RoomIntegration | undefined {
  const protocol = ObjectReader.object(content, 'protocol');
  if (!protocol) return undefined;
  const network = ObjectReader.object(content, 'network');
  const channel = ObjectReader.object(content, 'channel');

  const name =
    ObjectReader.string(protocol, 'displayname') ??
    ObjectReader.string(protocol, 'id') ??
    'Unknown Bridge';
  const channelName =
    ObjectReader.string(channel, 'displayname') ?? ObjectReader.string(channel, 'id');
  const networkName =
    ObjectReader.string(network, 'displayname') ?? ObjectReader.string(network, 'id');
  let description: string;
  if (channelName && networkName) {
    description = `${channelName} on ${networkName}`;
  } else {
    description = channelName ?? networkName ?? 'Unknown Channel';
  }

  const avatarMxc =
    ObjectReader.string(protocol, 'avatar_url') ?? ObjectReader.string(channel, 'avatar_url');
  const avatarUrl = avatarMxc
    ? mxcToHttp(baseUrl, avatarMxc, useAuthentication).thumbnail({
        width: 36,
        height: 36,
        method: 'crop',
      })
    : undefined;

  return {
    key: `bridge:${stateKey}`,
    name,
    description,
    icon: Icons.Link,
    avatarUrl,
  };
}

// --- Hookshot connections (uk.half-shot.matrix-hookshot.*) ---

const HOOKSHOT_PREFIX = 'uk.half-shot.matrix-hookshot.';

const HOOKSHOT_NAMES: Record<string, { name: string; icon: IconSrc }> = {
  feed: { name: 'RSS/Atom Feed', icon: Icons.Globe },
  'github.repository': { name: 'GitHub', icon: Icons.Code },
  'gitlab.repository': { name: 'GitLab', icon: Icons.Code },
  'jira.project': { name: 'JIRA', icon: Icons.Bookmark },
  'generic.hook': { name: 'Webhook', icon: Icons.Link },
  figma: { name: 'Figma', icon: Icons.Pencil },
};

function hookshotDescription(connectionType: string, content: object, stateKey: string): string {
  if (connectionType === 'feed') {
    return ObjectReader.string(content, 'label') ?? ObjectReader.string(content, 'url') ?? stateKey;
  }
  if (connectionType === 'github.repository' || connectionType === 'gitlab.repository') {
    const org = ObjectReader.string(content, 'org');
    const repo = ObjectReader.string(content, 'repo');
    if (org && repo) return `${org}/${repo}`;
    return stateKey;
  }
  if (connectionType === 'generic.hook') {
    return ObjectReader.string(content, 'name') ?? stateKey;
  }
  return stateKey;
}

export const useRoomIntegrations = (roomId: string): RoomIntegration[] => {
  const { baseUrl } = useClient().session;
  const useAuthentication = useMediaAuthentication();
  const { value: events } = useRoomState(roomId);

  return useMemo(() => {
    const integrations: RoomIntegration[] = [];
    events?.forEach(({ event }) => {
      const { type, content, state_key: stateKey } = event;
      if (type === StateEvent.Bridge) {
        const bridge = bridgeToIntegration(stateKey, content, baseUrl, useAuthentication);
        if (bridge) integrations.push(bridge);
        return;
      }
      if (!type.startsWith(HOOKSHOT_PREFIX) || Object.keys(content).length === 0) return;
      const connectionType = type.slice(HOOKSHOT_PREFIX.length);
      const display = HOOKSHOT_NAMES[connectionType];

      integrations.push({
        key: `hookshot:${type}:${stateKey}`,
        name: display?.name ?? connectionType,
        description: hookshotDescription(connectionType, content, stateKey),
        icon: display?.icon ?? Icons.Link,
      });
    });
    return integrations;
  }, [events, baseUrl, useAuthentication]);
};

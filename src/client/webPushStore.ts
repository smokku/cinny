/*
Cinny Project
SPDX-License-Identifier: AGPL-3.0-only
*/

import { DBSchema, openDB } from 'idb';

export const WEB_PUSH_APP_ID = 'in.cinny.webpush';
export const WEB_PUSH_KIND = 'org.matrix.msc4174.webpush';
export const WEB_PUSH_ACK_PATH = '/_matrix/client/unstable/org.matrix.msc4174/pushers/ack';
export const WEB_PUSH_ACCOUNT_PARAM = 'notification-account';

// MSC4174 expires an acknowledgement token after five minutes.
export const PUSH_ACTIVATION_TTL_MS = 5 * 60 * 1000;

type PushActivation = {
  accessToken?: string;
  expiresAt: number;
};

export type WebPushRegistration = {
  scope: string;
  userId: string;
  deviceId: string;
  baseUrl: string;
  pushkey: string;
  inboxUrl: string;
  activation?: PushActivation;
};

type RegistrationKey = Pick<WebPushRegistration, 'scope' | 'userId' | 'deviceId'>;

interface WebPushDatabase extends DBSchema {
  registrations: {
    key: [string, string, string];
    value: WebPushRegistration;
    indexes: { scope: string };
  };
}

const keyOf = ({ scope, userId, deviceId }: RegistrationKey): [string, string, string] => [
  scope,
  userId,
  deviceId,
];

let db: ReturnType<typeof openDB<WebPushDatabase>> | undefined;

function openWebPushStore() {
  db ??= openDB<WebPushDatabase>('cinny-web-push', 1, {
    upgrade(database) {
      database.createObjectStore('registrations').createIndex('scope', 'scope');
    },
  }).catch((error: unknown) => {
    db = undefined;
    throw error;
  });
  return db;
}

export async function listWebPushRegistrations(scope: string): Promise<WebPushRegistration[]> {
  const store = await openWebPushStore();
  return store.getAllFromIndex('registrations', 'scope', scope);
}

export async function getWebPushRegistration(
  key: RegistrationKey
): Promise<WebPushRegistration | undefined> {
  const store = await openWebPushStore();
  return store.get('registrations', keyOf(key));
}

export async function putWebPushRegistration(registration: WebPushRegistration): Promise<void> {
  const store = await openWebPushStore();
  await store.put('registrations', registration, keyOf(registration));
}

export async function deleteWebPushRegistration(key: RegistrationKey): Promise<void> {
  const store = await openWebPushStore();
  await store.delete('registrations', keyOf(key));
}

// Discard the access token once the activation succeeds or expires. The
// transaction keeps a late acknowledgement from restoring a removed pusher.
export async function settleWebPushActivation(
  registration: WebPushRegistration,
  activated: boolean
): Promise<boolean> {
  const dbHandle = await openWebPushStore();
  const tx = dbHandle.transaction('registrations', 'readwrite');
  const key = keyOf(registration);
  const current = await tx.store.get(key);
  const matches =
    current &&
    registration.activation &&
    current.pushkey === registration.pushkey &&
    current.activation?.expiresAt === registration.activation.expiresAt;
  if (matches) {
    await tx.store.put({ ...current, activation: activated ? undefined : { expiresAt: 0 } }, key);
  }
  await tx.done;
  return !!matches;
}

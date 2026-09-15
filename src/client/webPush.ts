/*
Cinny Project
SPDX-License-Identifier: AGPL-3.0-only
*/

import { getPushers, GetPushersOK, postPushersSet } from 'neurone/lib/api/matrix/client/v3/pushers';
import { MatrixRequest, parseMatrixResp, printMatrixError } from 'neurone/lib/matrix-request';
import type { Session } from './sessions';
import {
  deleteWebPushRegistration,
  getWebPushRegistration,
  listWebPushRegistrations,
  PUSH_ACTIVATION_TTL_MS,
  putWebPushRegistration,
  settleWebPushActivation,
  WEB_PUSH_APP_ID,
  WEB_PUSH_KIND,
  WebPushRegistration,
} from './webPushStore';

const CAPABILITY_NAMES = ['m.webpush', WEB_PUSH_KIND];
const REQUEST_TIMEOUT_MS = 10000;

type WebPushCapability = {
  enabled?: boolean;
  vapid?: string;
};

export type WebPushStatus = 'off' | 'pending' | 'active' | 'reconnect';

export function supportsWebPush(): boolean {
  return 'Notification' in window && 'PushManager' in window && 'serviceWorker' in navigator;
}

export function getWebPushServerKey(capabilities: Record<string, unknown>): string | undefined {
  return CAPABILITY_NAMES.map((name) => capabilities[name] as WebPushCapability | undefined).find(
    (capability) =>
      capability?.enabled === true &&
      typeof capability.vapid === 'string' &&
      capability.vapid.trim()
  )?.vapid;
}

// A VAPID key travels as base64url and applicationServerKey wants bytes.
function vapidBytes(key: string): Uint8Array<ArrayBuffer> {
  const base64 = key.replaceAll('-', '+').replaceAll('_', '/');
  const binary = atob(base64);
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}

// A subscription is minted under one VAPID key and cannot be re-keyed.
function applicationServerKeyMatches(subscription: PushSubscription, key: Uint8Array): boolean {
  const buffer = subscription.options.applicationServerKey;
  if (!buffer) return false;
  const bytes = new Uint8Array(buffer);
  return bytes.length === key.length && bytes.every((byte, i) => byte === key[i]);
}

async function currentServiceWorker(): Promise<ServiceWorkerRegistration | undefined> {
  if (!('serviceWorker' in navigator)) return undefined;
  return navigator.serviceWorker.getRegistration();
}

type PusherList = {
  pushers: (GetPushersOK['pushers'][number] & { activated?: boolean })[];
};

async function serverPusherActivated(request: MatrixRequest, pushkey: string): Promise<boolean> {
  const response = await request(getPushers({}), AbortSignal.timeout(REQUEST_TIMEOUT_MS));
  const [error, result] = await parseMatrixResp<PusherList>(response);
  if (error) throw new Error(printMatrixError(error));
  return result.pushers.some(
    (pusher) =>
      pusher.app_id === WEB_PUSH_APP_ID &&
      pusher.kind === WEB_PUSH_KIND &&
      pusher.pushkey === pushkey &&
      pusher.activated === true
  );
}

export async function getWebPushStatus(
  session: Session,
  request: MatrixRequest
): Promise<WebPushStatus> {
  const worker = await currentServiceWorker();
  if (!worker) return 'off';
  const registration = await getWebPushRegistration({ ...session, scope: worker.scope });
  if (!registration) return 'off';
  const { activation } = registration;
  const expired = activation && activation.expiresAt <= Date.now();
  if (expired && activation.accessToken) await settleWebPushActivation(registration, false);
  if (!supportsWebPush() || Notification.permission !== 'granted') return 'reconnect';
  const subscription = await worker.pushManager.getSubscription();
  if (subscription?.toJSON().keys?.p256dh !== registration.pushkey) return 'reconnect';
  if (activation) return expired ? 'reconnect' : 'pending';
  const active = await serverPusherActivated(request, registration.pushkey).catch(() => true);
  return active ? 'active' : 'reconnect';
}

async function removePusher(request: MatrixRequest, pushkey: string): Promise<void> {
  const response = await request(
    postPushersSet({
      body: { kind: null, app_id: WEB_PUSH_APP_ID, pushkey },
    }),
    AbortSignal.timeout(REQUEST_TIMEOUT_MS)
  );
  const [error] = await parseMatrixResp(response);
  if (error && error.status !== 404) throw new Error(printMatrixError(error));
}

async function withSubscriptionLock(
  worker: ServiceWorkerRegistration,
  change: () => Promise<void>
): Promise<void> {
  if (navigator.locks) {
    await navigator.locks.request(`cinny-web-push:${worker.scope}`, change);
  } else {
    await change();
  }
}

export async function enableWebPush(
  request: MatrixRequest,
  session: Session,
  vapid: string,
  inboxUrl: string,
  appName: string
): Promise<void> {
  if (!supportsWebPush()) throw new Error('Web Push is unavailable in this browser.');
  if (
    Notification.permission !== 'granted' &&
    (await Notification.requestPermission()) !== 'granted'
  ) {
    throw new Error('Allow notifications in your browser to enable Web Push.');
  }

  const worker = await currentServiceWorker();
  if (!worker?.active) throw new Error('Reload Cinny to finish setting up Web Push.');

  await withSubscriptionLock(worker, async () => {
    const key = { scope: worker.scope, userId: session.userId, deviceId: session.deviceId };
    const baseUrl = session.baseUrl.replace(/\/+$/, '');
    const publicKey = vapidBytes(vapid);
    const [existing, registrations, currentSubscription] = await Promise.all([
      getWebPushRegistration(key),
      listWebPushRegistrations(worker.scope),
      worker.pushManager.getSubscription(),
    ]);
    const otherAccounts = registrations.filter(
      (entry) => entry.userId !== session.userId || entry.deviceId !== session.deviceId
    );
    let subscription = currentSubscription;
    const matchesKey = subscription ? applicationServerKeyMatches(subscription, publicKey) : false;

    // One PushManager subscription per service worker. Keep the existing
    // accounts working if enabling this one would replace their subscription.
    if (
      otherAccounts.some((entry) => entry.baseUrl !== baseUrl) ||
      (subscription && !matchesKey && otherAccounts.length > 0)
    ) {
      throw new Error(
        'Turn off Web Push for the other accounts in this browser before switching push keys or homeservers.'
      );
    }

    if (subscription && !matchesKey) {
      await subscription.unsubscribe();
      subscription = null;
    }
    subscription ??= await worker.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: publicKey,
    });

    const { endpoint, keys } = subscription.toJSON();
    if (!endpoint || !keys?.p256dh || !keys.auth) {
      throw new Error('Push subscription keys are missing.');
    }
    if (existing && existing.pushkey !== keys.p256dh) {
      await removePusher(request, existing.pushkey);
    }

    const registration: WebPushRegistration = {
      ...key,
      baseUrl,
      inboxUrl,
      pushkey: keys.p256dh,
    };
    if (await serverPusherActivated(request, registration.pushkey)) {
      await putWebPushRegistration(registration);
      return;
    }
    // A concurrent settings tab may already have registered this subscription.
    if (
      existing?.pushkey === registration.pushkey &&
      existing.activation &&
      existing.activation.expiresAt > Date.now()
    )
      return;

    // Save the session before the homeserver can deliver its validation push.
    const pending = {
      ...registration,
      activation: {
        accessToken: session.accessToken,
        expiresAt: Date.now() + PUSH_ACTIVATION_TTL_MS,
      },
    };
    await putWebPushRegistration(pending);

    const data = {
      url: endpoint,
      auth: keys.auth,
      format: 'event_id_only',
      default_payload: { user_id: session.userId, cinny_device_id: session.deviceId },
    };
    const response = await request(
      postPushersSet({
        body: {
          kind: WEB_PUSH_KIND,
          app_id: WEB_PUSH_APP_ID,
          pushkey: keys.p256dh,
          app_display_name: `${appName} (Web Push)`,
          device_display_name: 'This browser',
          lang: navigator.language || 'en',
          data,
          append: true,
        },
      }),
      AbortSignal.timeout(REQUEST_TIMEOUT_MS)
    );
    const [error] = await parseMatrixResp(response);
    if (error) {
      await settleWebPushActivation(pending, false);
      throw new Error(printMatrixError(error));
    }

    // Some servers preserve activation on an update and send no new test push.
    const activated = await serverPusherActivated(request, registration.pushkey).catch(() => false);
    if (activated) await settleWebPushActivation(pending, true);
  });
}

export async function disableWebPush(
  request: MatrixRequest,
  session: Session,
  loggingOut = false
): Promise<void> {
  const worker = await currentServiceWorker();
  if (!worker) return;
  await withSubscriptionLock(worker, async () => {
    const key = { scope: worker.scope, userId: session.userId, deviceId: session.deviceId };
    const registration = await getWebPushRegistration(key);
    if (!registration) return;

    if (!loggingOut) await removePusher(request, registration.pushkey);
    await deleteWebPushRegistration(key);
    if (loggingOut) await removePusher(request, registration.pushkey).catch(() => undefined);

    const [registrations, notifications] = await Promise.all([
      listWebPushRegistrations(worker.scope),
      worker.getNotifications(),
    ]);
    notifications
      .filter(({ data }) => data?.webPush === true && data?.userId === session.userId)
      .forEach((notification) => notification.close());

    if (registrations.length === 0) {
      const subscription = await worker.pushManager?.getSubscription();
      await subscription?.unsubscribe();
    }
  });
}

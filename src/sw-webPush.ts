/*
Cinny Project
SPDX-License-Identifier: AGPL-3.0-only
*/

/// <reference lib="WebWorker" />

import {
  getWebPushRegistration,
  listWebPushRegistrations,
  settleWebPushActivation,
  WEB_PUSH_ACK_PATH,
  WEB_PUSH_APP_ID,
  WebPushRegistration,
} from './client/webPushStore';

type WebPushValidation = { app_id: string; ack_token: string };

function isWebPushActivationPayload(data: Record<string, unknown>): data is WebPushValidation {
  return (
    typeof data.app_id === 'string' &&
    typeof data.ack_token === 'string' &&
    data.room_id === undefined &&
    data.event_id === undefined &&
    data.type === undefined
  );
}

const ACK_ATTEMPTS = 3;

async function acknowledgeWebPusher(
  registration: WebPushRegistration,
  validation: WebPushValidation
): Promise<boolean> {
  const { activation, baseUrl } = registration;
  if (!activation?.accessToken || activation.expiresAt <= Date.now()) return false;
  const url = `${baseUrl}${WEB_PUSH_ACK_PATH}`;
  for (let attempt = 1; ; attempt += 1) {
    try {
      // eslint-disable-next-line no-await-in-loop
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${activation.accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(validation),
        redirect: 'error',
        signal: AbortSignal.timeout(5000),
      });
      if (response.ok) return settleWebPushActivation(registration, true);
      if (response.status < 500) return false;
    } catch {
      // Retry transient network failures while the worker is awake.
    }
    if (attempt === ACK_ATTEMPTS) return false;
    // eslint-disable-next-line no-await-in-loop
    await new Promise((resolve) => {
      setTimeout(resolve, 1000 * attempt);
    });
  }
}

function showNotification(
  worker: ServiceWorkerRegistration,
  registration: WebPushRegistration,
  title: string,
  body?: string,
  tag = 'messages'
): Promise<void> {
  return worker.showNotification(title, {
    body,
    icon: new URL('res/android/android-chrome-192x192.png', worker.scope).href,
    tag: `cinny-web-push:${tag}:${registration.userId}`,
    data: { webPush: true, userId: registration.userId, url: registration.inboxUrl },
  });
}

async function receiveWebPush(
  worker: ServiceWorkerRegistration,
  data: Record<string, unknown>
): Promise<void> {
  if (isWebPushActivationPayload(data)) {
    if (data.app_id !== WEB_PUSH_APP_ID) return;
    // The test push doesn't identify the account. Only accounts currently
    // awaiting activation share their Matrix session with the worker.
    const registrations = await listWebPushRegistrations(worker.scope);
    await Promise.all(
      registrations.map(async (registration) => {
        const { app_id: appId, ack_token: ackToken } = data;
        if (await acknowledgeWebPusher(registration, { app_id: appId, ack_token: ackToken })) {
          await showNotification(worker, registration, 'Web Push enabled', undefined, 'activation');
        }
      })
    );
    return;
  }

  const { user_id: userId, cinny_device_id: deviceId, unread, event_id: eventId } = data;
  if (typeof userId !== 'string' || typeof deviceId !== 'string') return;
  const registration = await getWebPushRegistration({ scope: worker.scope, userId, deviceId });
  if (!registration) return;

  if (typeof eventId === 'string' && eventId) {
    await showNotification(
      worker,
      registration,
      'New message',
      'You have unread notifications in Cinny.'
    );
  } else if (unread === 0) {
    const notifications = await worker.getNotifications({
      tag: `cinny-web-push:messages:${userId}`,
    });
    notifications.forEach((notification) => notification.close());
  }
}

async function openPushInbox(worker: ServiceWorkerGlobalScope, href: string): Promise<void> {
  const url = new URL(href);
  if (!url.href.startsWith(worker.registration.scope)) return;

  const clients = await worker.clients.matchAll({ type: 'window', includeUncontrolled: true });
  const inbox = clients.find((client) => client.url === url.href);
  if (inbox) await inbox.focus();
  else await worker.clients.openWindow(url.href);
}

export function registerWebPushHandlers(worker: ServiceWorkerGlobalScope): void {
  worker.addEventListener('push', (event) => {
    try {
      const data: unknown = event.data?.json();
      if (data && typeof data === 'object') {
        event.waitUntil(receiveWebPush(worker.registration, data as Record<string, unknown>));
      }
    } catch {
      // Ignore payloads that are not JSON.
    }
  });

  worker.addEventListener('notificationclick', (event) => {
    const { data } = event.notification;
    if (data?.webPush !== true || typeof data.url !== 'string') return;
    event.notification.close();
    event.waitUntil(openPushInbox(worker, data.url));
  });
}

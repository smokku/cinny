import { useMemo } from 'react';
import { useClient } from '../../../hooks/useClient';
import { useObservableValue } from '../../../hooks/useObservableValue';
import { useRoomsLatestEvent } from '../../../hooks/useRoomsLatestEvent';
import { getTotalCount, useRoomsNotifications } from '../../../state/hooks/roomNotifications';
import { roomToNotificationsAtom } from '../../../state/room/roomToNotifications';
import { activityTsScope, factoryRoomIdByActivity } from '../../../utils/sort';

const MAX_SIDEBAR_DMS = 3;

export const useSidebarDirectRoomIds = (directs: string[]): string[] => {
  const ct = useClient();
  const firstSync = useObservableValue(ct.firstSync);
  const latest = useRoomsLatestEvent(directs);
  const notifications = useRoomsNotifications(directs, roomToNotificationsAtom);

  return useMemo(() => {
    if (firstSync) return [];
    const withUnread = directs.filter(
      (roomId) => getTotalCount(notifications.get(roomId) ?? {}) > 0
    );
    return withUnread
      .sort(factoryRoomIdByActivity(activityTsScope(ct, latest)))
      .slice(0, MAX_SIDEBAR_DMS);
  }, [ct, directs, firstSync, latest, notifications]);
};

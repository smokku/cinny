/*
Cinny Project
Copyright 2021-present Ajay Bura
SPDX-License-Identifier: AGPL-3.0-only
https://cinny.in

Please see LICENSE file in root of repository for full details.
*/

import React, { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { Icon, Icons } from 'folds';
import { useAtomValue } from 'jotai';
import {
  SidebarAvatar,
  SidebarItem,
  SidebarItemBadge,
  SidebarItemTooltip,
} from '../../../components/sidebar';
import {
  getInboxInvitesPath,
  getInboxNotificationsPath,
  getInboxPath,
  joinPathComponent,
} from '../../pathUtils';
import { useInboxSelected } from '../../../hooks/router/useInbox';
import { UnreadBadge } from '../../../components/unread-badge';
import { ScreenSize, useScreenSizeContext } from '../../../hooks/useScreenSize';
import { useNavToActivePathAtom } from '../../../state/hooks/navToActivePath';
import { useObservableValue } from '../../../hooks/useObservableValue';
import { useClient } from '../../../hooks/useClient';
import { getRoomTotalNotifications } from '../../../state/hooks/roomNotifications';
import { roomToNotificationsAtom } from '../../../state/room/roomToNotifications';

export function InboxTab() {
  const ct = useClient();
  const screenSize = useScreenSizeContext();
  const navigate = useNavigate();
  const navToActivePath = useAtomValue(useNavToActivePathAtom());
  const inboxSelected = useInboxSelected();
  const allInvites = useObservableValue(ct.rooms.invite);
  const inviteCount = allInvites.length;
  const joinedRooms = useObservableValue(ct.rooms.join);
  const notifications = useObservableValue(ct.notifications);
  const roomToNotifications = useAtomValue(roomToNotificationsAtom);
  const directRooms = useObservableValue(ct.directRooms);
  const summaries = useObservableValue(ct.roomToSummary);
  const spaces = useObservableValue(ct.spaceRooms);
  const inboxNotifications = useMemo(() => {
    const highlights = new Map(notifications.map(({ id, unread }) => [id, unread.highlight_count]));
    let count = 0;
    let highlight = false;
    joinedRooms.forEach((roomId) => {
      const isDirect =
        !spaces.has(roomId) &&
        (directRooms.has(roomId) || summaries.get(roomId)?.['m.joined_member_count'] === 2);
      if (isDirect) {
        const total = getRoomTotalNotifications(roomToNotifications.get(roomId));
        count += total.count;
        highlight ||= total.highlight;
      } else {
        const roomHighlights = highlights.get(roomId) ?? 0;
        count += roomHighlights;
        highlight ||= roomHighlights > 0;
      }
    });
    return { count, highlight };
  }, [joinedRooms, notifications, directRooms, summaries, spaces, roomToNotifications]);
  const badgeCount = inviteCount + inboxNotifications.count;

  const handleInboxClick = () => {
    if (screenSize === ScreenSize.Mobile) {
      navigate(getInboxPath());
      return;
    }
    const activePath = navToActivePath.get('inbox');
    if (activePath) {
      navigate(joinPathComponent(activePath));
      return;
    }

    const path = inviteCount > 0 ? getInboxInvitesPath() : getInboxNotificationsPath();
    navigate(path);
  };

  return (
    <SidebarItem active={inboxSelected}>
      <SidebarItemTooltip tooltip="Inbox">
        {(triggerRef) => (
          <SidebarAvatar as="button" ref={triggerRef} outlined onClick={handleInboxClick}>
            <Icon src={Icons.Inbox} filled={inboxSelected} />
          </SidebarAvatar>
        )}
      </SidebarItemTooltip>
      {badgeCount > 0 && (
        <SidebarItemBadge hasCount>
          <UnreadBadge
            highlight={inboxNotifications.highlight || inviteCount > 0}
            count={badgeCount}
          />
        </SidebarItemBadge>
      )}
    </SidebarItem>
  );
}

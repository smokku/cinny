/*
Cinny Project
Copyright 2021-present Ajay Bura
SPDX-License-Identifier: AGPL-3.0-only
https://cinny.in

Please see LICENSE file in root of repository for full details.
*/

import React, { useRef } from 'react';
import classNames from 'classnames';
import { Scroll } from 'folds';

import {
  Sidebar,
  SidebarContent,
  SidebarStackSeparator,
  SidebarStack,
} from '../../components/sidebar';
import {
  DirectTab,
  HomeTab,
  SpaceTabs,
  InboxTab,
  ExploreTab,
  SettingsTab,
  UnverifiedTab,
  SearchTab,
} from './sidebar';
import { CreateTab } from './sidebar/CreateTab';
import { useDirectRooms } from './direct/useDirectRooms';
import { useSidebarDirectRoomIds } from './sidebar/useSidebarDirectRoomIds';
import { DirectDMsList } from './sidebar/DirectDMsList';
import { darkTheme } from '../../../colors.css';
import { onDarkFontWeight } from '../../../config.css';
import { useSetting } from '../../state/hooks/settings';

export function SidebarNav() {
  const scrollRef = useRef<HTMLDivElement>(null);
  const directRooms = useDirectRooms();
  const sidebarRoomIds = useSidebarDirectRoomIds(directRooms);
  const [darkSidebar] = useSetting('darkSidebar');

  return (
    <Sidebar className={darkSidebar ? classNames(darkTheme, onDarkFontWeight) : undefined}>
      <SidebarContent
        scrollable={
          <Scroll ref={scrollRef} variant="Background" size="0">
            <SidebarStack>
              <HomeTab />
              <DirectTab directRooms={directRooms} sidebarRoomIds={sidebarRoomIds} />
              <DirectDMsList roomIds={sidebarRoomIds} />
            </SidebarStack>
            <SpaceTabs scrollRef={scrollRef} />
            <SidebarStackSeparator />
            <SidebarStack>
              <ExploreTab />
              <CreateTab />
            </SidebarStack>
          </Scroll>
        }
        sticky={
          <>
            <SidebarStackSeparator />
            <SidebarStack>
              <SearchTab />
              <UnverifiedTab />
              <InboxTab />
              <SettingsTab />
            </SidebarStack>
          </>
        }
      />
    </Sidebar>
  );
}

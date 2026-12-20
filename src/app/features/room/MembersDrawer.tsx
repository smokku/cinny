/*
Cinny Project
Copyright 2021-present Ajay Bura
SPDX-License-Identifier: AGPL-3.0-only
https://cinny.in

Please see LICENSE file in root of repository for full details.
*/

import React, {
  ChangeEventHandler,
  MouseEventHandler,
  useCallback,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  Avatar,
  AvatarFallback,
  AvatarImage,
  Badge,
  Box,
  Chip,
  Header,
  Icon,
  IconButton,
  Icons,
  Input,
  MenuItem,
  PopOut,
  RectCords,
  Scroll,
  Spinner,
  Text,
  Tooltip,
  TooltipProvider,
  config,
} from 'folds';
import { useVirtualizer } from '@tanstack/react-virtual';
import classNames from 'classnames';
import { ObjectReader } from 'neurone/lib/utils';
import * as css from './MembersDrawer.css';
import { UseStateProvider } from '../../components/UseStateProvider';
import { UseAsyncSearchOptions, useAsyncSearch } from '../../hooks/useAsyncSearch';
import { useDebounce } from '../../hooks/useDebounce';
import { TypingIndicator } from '../../components/typing-indicator';
import { getMemberSearchStr } from '../../utils/room';
import { useSetSetting, useSetting } from '../../state/hooks/settings';
import { millify } from '../../plugins/millify';
import { ScrollTopContainer } from '../../components/scroll-top-container';
import { UserAvatar } from '../../components/user-avatar';
import { useRoomTypingMember } from '../../hooks/useRoomTypingMembers';
import { useMediaAuthentication } from '../../hooks/useMediaAuthentication';
import { useMembershipFilter, useMembershipFilterMenu } from '../../hooks/useMemberFilter';
import { useMemberPowerSort, useMemberSort, useMemberSortMenu } from '../../hooks/useMemberSort';
import { useGetMemberPowerLevel, usePowerLevelsContext } from '../../hooks/usePowerLevels';
import { MembershipFilterMenu } from '../../components/MembershipFilterMenu';
import { MemberSortMenu } from '../../components/MemberSortMenu';
import { useOpenUserRoomProfile, useUserRoomProfileState } from '../../state/hooks/userRoomProfile';
import { useSpaceOptionally } from '../../hooks/useSpace';
import { ContainerColor } from '../../styles/ContainerColor.css';
import { useFlattenPowerTagMembers, useGetMemberPowerTag } from '../../hooks/useMemberPowerTag';
import { useRoomCreators } from '../../hooks/useRoomCreators';
import { useRoom } from '../../hooks/useRoom';
import { useClient } from '../../hooks/useClient';
import {
  GetRoomMemberAvatarCallback,
  GetRoomMemberNameCallback,
  useRoomMembersAPI,
} from '../../hooks/useRoomMembers';
import { JoinRoomMemberObject } from '../../../client/storage/collections';
import { ClientContext } from '../../../client/context';
import { mxcToHttp } from '../../../client/mxcToHttp';
import { usePendingMembers } from '../../hooks/usePendingMembers';
import { useConnectedUserIds, useUserPresence } from '../../hooks/useUserPresence';
import { useRoomStateEvent } from '../../hooks/storage/useRoomStateEvent';
import { AvatarPresence, PresenceBadge } from '../../components/presence';
import { RoomIntegration, useRoomIntegrations } from '../../hooks/useRoomIntegrations';

type MemberDrawerHeaderProps = {
  memberCount: number;
};
function MemberDrawerHeader({ memberCount }: MemberDrawerHeaderProps) {
  const setPeopleDrawer = useSetSetting('isPeopleDrawer');

  return (
    <Header className={css.MembersDrawerHeader} variant="Background" size="600">
      <Box grow="Yes" alignItems="Center" gap="200">
        <Box grow="Yes" alignItems="Center" gap="200">
          <Text title={`${memberCount} Members`} size="H5" truncate>
            {memberCount > 0 ? `${millify(memberCount)} Members` : 'Members'}
          </Text>
        </Box>
        <Box shrink="No" alignItems="Center">
          <TooltipProvider
            position="Bottom"
            align="End"
            offset={4}
            tooltip={
              <Tooltip>
                <Text>Close</Text>
              </Tooltip>
            }
          >
            {(triggerRef) => (
              <IconButton
                ref={triggerRef}
                variant="Background"
                onClick={() => setPeopleDrawer(false)}
              >
                <Icon src={Icons.Cross} />
              </IconButton>
            )}
          </TooltipProvider>
        </Box>
      </Box>
    </Header>
  );
}

type MemberItemProps = {
  ct: ClientContext;
  useAuthentication: boolean;
  member: JoinRoomMemberObject;
  getName: GetRoomMemberNameCallback;
  getAvatar: GetRoomMemberAvatarCallback;
  onClick: MouseEventHandler<HTMLButtonElement>;
  pressed?: boolean;
  typing?: boolean;
};
function MemberItem({
  ct,
  useAuthentication,
  member,
  getName,
  getAvatar,
  onClick,
  pressed,
  typing,
}: MemberItemProps) {
  const presence = useUserPresence(member.userId);

  const name = getName(member.userId);
  const avatarMxcUrl = getAvatar(member.userId);
  const avatarUrl = avatarMxcUrl
    ? mxcToHttp(ct.session.baseUrl, avatarMxcUrl, useAuthentication).thumbnail({
        width: 96,
        height: 96,
        method: 'crop',
      })
    : undefined;

  return (
    <MenuItem
      style={{ padding: `0 ${config.space.S200}` }}
      aria-pressed={pressed}
      data-user-id={member.userId}
      variant="Background"
      radii="400"
      onClick={onClick}
      before={
        <AvatarPresence
          variant="Background"
          badge={presence && <PresenceBadge size="200" presence={presence.presence} />}
        >
          <Avatar size="200">
            <UserAvatar
              userId={member.userId}
              src={avatarUrl ?? undefined}
              alt={name}
              renderFallback={() => <Icon size="50" src={Icons.User} filled />}
            />
          </Avatar>
        </AvatarPresence>
      }
      after={
        typing && (
          <Badge size="300" variant="Secondary" fill="Soft" radii="Pill" outlined>
            <TypingIndicator size="300" />
          </Badge>
        )
      }
    >
      <Box grow="Yes" direction="Column">
        <Text size="T300" truncate>
          {name}
        </Text>
        {presence?.status && (
          <Text size="T200" priority="300" truncate>
            {presence.status}
          </Text>
        )}
      </Box>
    </MenuItem>
  );
}

function IntegrationItem({ integration }: { integration: RoomIntegration }) {
  return (
    <Box
      style={{ padding: `${config.space.S100} ${config.space.S200}` }}
      alignItems="Center"
      gap="200"
    >
      <Box shrink="No">
        <Avatar size="200">
          {integration.avatarUrl ? (
            <AvatarImage src={integration.avatarUrl} />
          ) : (
            <AvatarFallback>
              <Icon size="50" src={integration.icon} filled />
            </AvatarFallback>
          )}
        </Avatar>
      </Box>
      <Box direction="Column" grow="Yes" gap="0">
        <Text size="T400" truncate>
          {integration.name}
        </Text>
        <Text size="T200" truncate style={{ opacity: config.opacity.P300 }}>
          {integration.description}
        </Text>
      </Box>
    </Box>
  );
}

const SEARCH_OPTIONS: UseAsyncSearchOptions = {
  limit: 1000,
  matchOptions: {
    contain: true,
  },
};

const EMPTY_MEMBER_LIST: JoinRoomMemberObject[] = [];
export function MembersDrawer() {
  const ct = useClient();
  const roomId = useRoom();
  const useAuthentication = useMediaAuthentication();
  const scrollRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const scrollTopAnchorRef = useRef<HTMLDivElement>(null);

  const powerLevels = usePowerLevelsContext();
  const creators = useRoomCreators(roomId);
  const getPowerTag = useGetMemberPowerTag(creators, powerLevels);
  const getPowerLevel = useGetMemberPowerLevel(powerLevels);

  const membersAPI = useRoomMembersAPI();
  const getMemberName = membersAPI.getName;
  const members = membersAPI.memberEventsResult.value ?? EMPTY_MEMBER_LIST;
  const loadingFromMemory = membersAPI.memberEventsResult.pending;

  const fetchingMembers = usePendingMembers(roomId);

  const openUserRoomProfile = useOpenUserRoomProfile();
  const spaceId = useSpaceOptionally();
  const openProfileUserId = useUserRoomProfileState()?.userId;

  const membershipFilterMenu = useMembershipFilterMenu(membersAPI.getMembership);
  const sortFilterMenu = useMemberSortMenu(getMemberName);
  const [sortFilterIndex, setSortFilterIndex] = useSetting('memberSortFilterIndex');
  const [membershipFilterIndex, setMembershipFilterIndex] = useState(0);

  const membershipFilter = useMembershipFilter(membershipFilterIndex, membershipFilterMenu);
  const memberSort = useMemberSort(sortFilterIndex, sortFilterMenu);
  const memberPowerSort = useMemberPowerSort(creators, getPowerLevel);

  const typingMembers = useRoomTypingMember(roomId);
  const integrations = useRoomIntegrations(roomId);

  const filteredMembers = useMemo(
    () => members.filter(membershipFilter.filterFn).sort(memberSort.sortFn).sort(memberPowerSort),
    [members, membershipFilter, memberSort, memberPowerSort]
  );
  const memberCount = filteredMembers.length ?? 0;

  const [result, search, resetSearch] = useAsyncSearch(
    filteredMembers,
    useCallback((m, query) => getMemberSearchStr(m, query, membersAPI), [membersAPI]),
    SEARCH_OPTIONS
  );
  if (!result && searchInputRef.current?.value) search(searchInputRef.current.value);

  const processMembers = result ? result.items : filteredMembers;

  const [groupByPresence] = useSetting('groupMembersByPresence');
  const connected = useConnectedUserIds();
  const memberList = useRoomStateEvent(roomId, 'moe.sable.room.member_list', '');
  const level = ObjectReader.number(memberList.value?.event.content, 'always_listed_from');
  const alwaysListedFrom = level !== undefined && Number.isSafeInteger(level) ? level : 1;
  const [listed, offline] = useMemo(() => {
    if (!groupByPresence || !connected) return [processMembers, EMPTY_MEMBER_LIST];

    const roleMembers: JoinRoomMemberObject[] = [];
    const offlineMembers: JoinRoomMemberObject[] = [];
    processMembers.forEach((member) => {
      const { userId } = member;
      if (
        creators?.has(userId) ||
        getPowerLevel(userId) >= alwaysListedFrom ||
        connected.has(userId)
      ) {
        roleMembers.push(member);
      } else {
        offlineMembers.push(member);
      }
    });
    return [roleMembers.sort(memberPowerSort), offlineMembers.sort(memberSort.sortFn)];
  }, [
    groupByPresence,
    connected,
    processMembers,
    creators,
    getPowerLevel,
    alwaysListedFrom,
    memberPowerSort,
    memberSort,
  ]);

  const PLTagOrRoomMember = useFlattenPowerTagMembers(listed, getPowerTag, offline);

  const virtualizer = useVirtualizer({
    count: PLTagOrRoomMember.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => 40,
    overscan: 10,
  });

  const handleSearchChange: ChangeEventHandler<HTMLInputElement> = useDebounce(
    useCallback(
      (evt) => {
        if (evt.target.value) search(evt.target.value);
        else resetSearch();
      },
      [search, resetSearch]
    ),
    { wait: 200 }
  );

  const handleMemberClick: MouseEventHandler<HTMLButtonElement> = (evt) => {
    const btn = evt.currentTarget as HTMLButtonElement;
    const userId = btn.getAttribute('data-user-id');
    if (!userId) return;
    openUserRoomProfile(roomId, spaceId, userId, btn.getBoundingClientRect(), 'Left');
  };

  return (
    <Box
      className={classNames(css.MembersDrawer, ContainerColor({ variant: 'Background' }))}
      shrink="No"
      direction="Column"
    >
      <MemberDrawerHeader memberCount={memberCount} />
      <Box className={css.MemberDrawerContentBase} grow="Yes">
        <Scroll ref={scrollRef} variant="Background" size="300" visibility="Hover" hideTrack>
          <Box className={css.MemberDrawerContent} direction="Column" gap="200">
            {integrations.length > 0 && (
              <Box className={css.DrawerGroup} direction="Column" gap="100">
                <Box style={{ padding: config.space.S200 }} alignItems="Center" gap="100">
                  <Icon src={Icons.Link} size="50" />
                  <Text size="T200">Integrations</Text>
                </Box>
                {integrations.map((integration) => (
                  <IntegrationItem key={integration.key} integration={integration} />
                ))}
              </Box>
            )}
            <Box ref={scrollTopAnchorRef} className={css.DrawerGroup} direction="Column" gap="200">
              <Box alignItems="Center" justifyContent="SpaceBetween" gap="200">
                <UseStateProvider initial={undefined}>
                  {(anchor: RectCords | undefined, setAnchor) => (
                    <PopOut
                      anchor={anchor}
                      position="Bottom"
                      align="Start"
                      offset={4}
                      content={
                        <MembershipFilterMenu
                          selected={membershipFilterIndex}
                          onSelect={setMembershipFilterIndex}
                          requestClose={() => setAnchor(undefined)}
                        />
                      }
                    >
                      <Chip
                        onClick={
                          ((evt) =>
                            setAnchor(
                              evt.currentTarget.getBoundingClientRect()
                            )) as MouseEventHandler<HTMLButtonElement>
                        }
                        variant="Background"
                        size="400"
                        radii="300"
                        before={<Icon src={Icons.Filter} size="50" />}
                      >
                        <Text size="T200">{membershipFilter.name}</Text>
                      </Chip>
                    </PopOut>
                  )}
                </UseStateProvider>
                <UseStateProvider initial={undefined}>
                  {(anchor: RectCords | undefined, setAnchor) => (
                    <PopOut
                      anchor={anchor}
                      position="Bottom"
                      align="End"
                      offset={4}
                      content={
                        <MemberSortMenu
                          selected={sortFilterIndex}
                          onSelect={setSortFilterIndex}
                          requestClose={() => setAnchor(undefined)}
                        />
                      }
                    >
                      <Chip
                        onClick={
                          ((evt) =>
                            setAnchor(
                              evt.currentTarget.getBoundingClientRect()
                            )) as MouseEventHandler<HTMLButtonElement>
                        }
                        variant="Background"
                        size="400"
                        radii="300"
                        after={<Icon src={Icons.Sort} size="50" />}
                      >
                        <Text size="T200">{memberSort.name}</Text>
                      </Chip>
                    </PopOut>
                  )}
                </UseStateProvider>
              </Box>
              <Box direction="Column" gap="100">
                <Input
                  ref={searchInputRef}
                  onChange={handleSearchChange}
                  style={{ paddingRight: config.space.S200 }}
                  placeholder="Type name..."
                  variant="Surface"
                  size="400"
                  radii="400"
                  before={<Icon size="50" src={Icons.Search} />}
                  after={
                    result && (
                      <Chip
                        variant={result.items.length > 0 ? 'Success' : 'Critical'}
                        size="400"
                        radii="Pill"
                        aria-pressed
                        onClick={() => {
                          if (searchInputRef.current) {
                            searchInputRef.current.value = '';
                            searchInputRef.current.focus();
                          }
                          resetSearch();
                        }}
                        after={<Icon size="50" src={Icons.Cross} />}
                      >
                        <Text size="B300">{`${result.items.length || 'No'} ${
                          result.items.length === 1 ? 'Result' : 'Results'
                        }`}</Text>
                      </Chip>
                    )
                  }
                />
              </Box>
            </Box>

            <ScrollTopContainer scrollRef={scrollRef} anchorRef={scrollTopAnchorRef}>
              <IconButton
                onClick={() => virtualizer.scrollToOffset(0)}
                variant="Surface"
                radii="Pill"
                outlined
                size="300"
                aria-label="Scroll to Top"
              >
                <Icon src={Icons.ChevronTop} size="300" />
              </IconButton>
            </ScrollTopContainer>

            {!loadingFromMemory && !fetchingMembers && !result && processMembers.length === 0 && (
              <Text style={{ padding: config.space.S300 }} align="Center">
                {`No "${membershipFilter.name}" Members`}
              </Text>
            )}

            <Box className={css.MembersGroup} direction="Column" gap="100">
              <div
                style={{
                  position: 'relative',
                  height: virtualizer.getTotalSize(),
                }}
              >
                {virtualizer.getVirtualItems().map((vItem) => {
                  const tagOrMember = PLTagOrRoomMember[vItem.index];
                  if (!('userId' in tagOrMember)) {
                    return (
                      <Text
                        style={{
                          transform: `translateY(${vItem.start}px)`,
                        }}
                        data-index={vItem.index}
                        ref={virtualizer.measureElement}
                        key={`${roomId}-${vItem.index}`}
                        className={classNames(css.MembersGroupLabel, css.DrawerVirtualItem)}
                        size="L400"
                      >
                        {tagOrMember.name}
                      </Text>
                    );
                  }

                  return (
                    <div
                      style={{
                        transform: `translateY(${vItem.start}px)`,
                      }}
                      className={css.DrawerVirtualItem}
                      data-index={vItem.index}
                      key={`${roomId}-${tagOrMember.userId}`}
                      ref={virtualizer.measureElement}
                    >
                      <MemberItem
                        ct={ct}
                        useAuthentication={useAuthentication}
                        member={tagOrMember}
                        getName={getMemberName}
                        getAvatar={membersAPI.getAvatar}
                        onClick={handleMemberClick}
                        pressed={openProfileUserId === tagOrMember.userId}
                        typing={typingMembers.some((userId) => userId === tagOrMember.userId)}
                      />
                    </div>
                  );
                })}
              </div>
            </Box>

            {(fetchingMembers || loadingFromMemory) && (
              <Box justifyContent="Center">
                <Spinner />
              </Box>
            )}
          </Box>
        </Scroll>
      </Box>
    </Box>
  );
}

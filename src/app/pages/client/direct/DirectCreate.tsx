/*
Cinny Project
Copyright 2021-present Ajay Bura
SPDX-License-Identifier: AGPL-3.0-only
https://cinny.in

Please see LICENSE file in root of repository for full details.
*/

import React, { useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Box, Icon, IconButton, Icons, Scroll, Spinner } from 'folds';
import { useQuery } from '@tanstack/react-query';
import { getDirectCreateSearchParams } from '../../pathSearchParam';
import { useRoomNavigate } from '../../../hooks/useRoomNavigate';
import { getDMRoomFor } from '../../../utils/matrix';
import { ScreenSize, useScreenSizeContext } from '../../../hooks/useScreenSize';
import {
  Page,
  PageContent,
  PageContentCenter,
  PageHeader,
  PageHero,
  PageHeroSection,
} from '../../../components/page';
import { BackRouteHandler } from '../../../components/BackRouteHandler';
import { CreateChat } from '../../../features/create-chat';
import { useClient } from '../../../hooks/useClient';

export function DirectCreate() {
  const ct = useClient();
  const screenSize = useScreenSizeContext();

  const { navigateRoom } = useRoomNavigate();
  const [searchParams] = useSearchParams();
  const { userId } = getDirectCreateSearchParams(searchParams);

  const lookup = useQuery({
    queryKey: ['existing-direct-room', ct.session.baseUrl, ct.session.userId, userId],
    queryFn: async () => (userId && (await getDMRoomFor(ct, userId))) || null,
    enabled: !!userId,
    networkMode: 'always',
    gcTime: 0,
    retry: false,
    refetchOnWindowFocus: false,
  });
  const roomId = lookup.data;
  useEffect(() => {
    if (roomId && !lookup.isFetching) navigateRoom(roomId, undefined, { replace: true });
  }, [roomId, lookup.isFetching, navigateRoom]);

  return (
    <Page>
      {screenSize === ScreenSize.Mobile && (
        <PageHeader balance outlined={false}>
          <Box grow="Yes" alignItems="Center" gap="200">
            <BackRouteHandler>
              {(onBack) => (
                <IconButton onClick={onBack}>
                  <Icon src={Icons.ArrowLeft} />
                </IconButton>
              )}
            </BackRouteHandler>
          </Box>
        </PageHeader>
      )}
      <Box grow="Yes">
        <Scroll hideTrack visibility="Hover">
          <PageContent>
            <PageContentCenter>
              <PageHeroSection>
                <Box direction="Column" gap="700">
                  <PageHero
                    icon={<Icon size="600" src={Icons.Mention} />}
                    title="Create Chat"
                    subTitle="Start a private, encrypted chat by entering a user ID."
                  />
                  {userId && (lookup.isFetching || roomId) ? (
                    <Spinner size="300" aria-label="Looking for an existing chat" />
                  ) : (
                    <CreateChat key={userId} defaultUserId={userId} />
                  )}
                </Box>
              </PageHeroSection>
            </PageContentCenter>
          </PageContent>
        </Scroll>
      </Box>
    </Page>
  );
}

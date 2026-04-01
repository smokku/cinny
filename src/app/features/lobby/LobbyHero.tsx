/*
Cinny Project
Copyright 2021-present Ajay Bura
SPDX-License-Identifier: AGPL-3.0-only
https://cinny.in

Please see LICENSE file in root of repository for full details.
*/

import React, { forwardRef } from 'react';
import { Avatar, color, config, Overlay, OverlayBackdrop, OverlayCenter, Text } from 'folds';
import FocusTrap from 'focus-trap-react';
import { useRoomBannerUrl } from '../../hooks/useRoomBanner';
import { RoomAvatar } from '../../components/room-avatar';
import { nameInitials } from '../../utils/common';
import { UseStateProvider } from '../../components/UseStateProvider';
import { RoomTopicViewer } from '../../components/room-topic-viewer';
import * as css from './LobbyHero.css';
import { PageHero, PageHeroSection } from '../../components/page';
import { onEnterOrSpace, stopPropagation } from '../../utils/keyboard';
import { useMediaAuthentication } from '../../hooks/useMediaAuthentication';
import { useClient } from '../../hooks/useClient';
import { useRoomHeroes } from '../../hooks/storage/useRoomHeros';
import { useGetRoomName } from '../../hooks/storage/useGetRoomName';
import { useGetRoomAvatar } from '../../hooks/storage/useGetRoomAvatar';
import { useRoomTopic } from '../../hooks/storage/useRoomTopic';
import { mxcToHttp } from '../../../client/mxcToHttp';

export const LobbyHeroSection = forwardRef<HTMLDivElement, { roomId: string }>(
  ({ roomId }, ref) => {
    const ct = useClient();
    const useAuthentication = useMediaAuthentication();
    const bannerUrl = useRoomBannerUrl(roomId);

    const getRoomHeroes = useRoomHeroes();
    const getRoomName = useGetRoomName(getRoomHeroes);
    const getRoomAvatar = useGetRoomAvatar(getRoomHeroes);
    const topic = useRoomTopic(roomId);

    const avatarMxc = getRoomAvatar(roomId);
    const avatarUrl = avatarMxc
      ? mxcToHttp(ct.session.baseUrl, avatarMxc, useAuthentication).thumbnail({
          width: 96,
          height: 96,
          method: 'crop',
        })
      : undefined;

    const name = getRoomName(roomId) ?? 'Unknown';

    return (
      <PageHeroSection
        ref={ref}
        style={{
          padding: bannerUrl ? 40 : 0,
          borderTopLeftRadius: config.radii.R400,
          borderTopRightRadius: config.radii.R400,
          overflow: 'hidden',
          backgroundSize: 'cover',
          backgroundPosition: 'center',
          backgroundRepeat: 'no-repeat',
          backgroundImage: bannerUrl
            ? `linear-gradient(to bottom, transparent, ${color.Surface.Container} 77%), url(${bannerUrl})`
            : undefined,
          maxWidth: bannerUrl ? 'unset' : undefined,
          textShadow: bannerUrl
            ? `1px 1px 0px ${color.Surface.Container}, -1px -1px 0px ${color.Surface.Container}, 1px -1px 0px ${color.Surface.Container}, -1px 1px 0px ${color.Surface.Container}`
            : undefined,
        }}
      >
        <PageHero
          icon={
            <Avatar size="500">
              <RoomAvatar
                roomId={roomId}
                src={avatarUrl}
                alt={name}
                renderFallback={() => <Text size="H4">{nameInitials(name)}</Text>}
              />
            </Avatar>
          }
          title={name}
          subTitle={
            topic && (
              <UseStateProvider initial={false}>
                {(viewTopic, setViewTopic) => (
                  <>
                    <Overlay open={viewTopic} backdrop={<OverlayBackdrop />}>
                      <OverlayCenter>
                        <FocusTrap
                          focusTrapOptions={{
                            initialFocus: false,
                            clickOutsideDeactivates: true,
                            onDeactivate: () => setViewTopic(false),
                            escapeDeactivates: stopPropagation,
                          }}
                        >
                          <RoomTopicViewer
                            name={name}
                            topic={topic}
                            requestClose={() => setViewTopic(false)}
                          />
                        </FocusTrap>
                      </OverlayCenter>
                    </Overlay>
                    <Text
                      as="span"
                      onClick={() => setViewTopic(true)}
                      onKeyDown={onEnterOrSpace(() => setViewTopic(true))}
                      tabIndex={0}
                      className={css.LobbyHeroTopic}
                      size="Inherit"
                      priority="300"
                    >
                      {topic}
                    </Text>
                  </>
                )}
              </UseStateProvider>
            )
          }
        />
      </PageHeroSection>
    );
  }
);

/*
Cinny Project
Copyright 2021-present Ajay Bura
SPDX-License-Identifier: AGPL-3.0-only
https://cinny.in

Please see LICENSE file in root of repository for full details.
*/

import { ObjectReader } from 'neurone/lib/utils';
import { mxcToHttp } from '../../client/mxcToHttp';
import { useClient } from './useClient';
import { useMediaAuthentication } from './useMediaAuthentication';
import { StateEventType } from '../../types/matrix/room';
import { useRoomStateEvent } from './storage/useRoomStateEvent';

export const useRoomBanner = (roomId: string): string | undefined => {
  const bannerEvent = useRoomStateEvent(roomId, StateEventType.RoomBanner, '');
  return ObjectReader.string(bannerEvent.value?.event.content, 'url');
};

export const useRoomBannerUrl = (roomId: string): string | undefined => {
  const ct = useClient();
  const useAuthentication = useMediaAuthentication();
  const banner = useRoomBanner(roomId);
  return banner ? mxcToHttp(ct.session.baseUrl, banner, useAuthentication).url() : undefined;
};

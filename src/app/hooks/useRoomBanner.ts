/*
Cinny Project
Copyright 2021-present Ajay Bura
SPDX-License-Identifier: AGPL-3.0-only
https://cinny.in

Please see LICENSE file in root of repository for full details.
*/

import { ObjectReader } from 'neurone/lib/utils';
import { StateEventType } from '../../types/matrix/room';
import { useRoomStateEvent } from './storage/useRoomStateEvent';

export const useRoomBanner = (roomId: string): string | undefined => {
  const bannerEvent = useRoomStateEvent(roomId, StateEventType.RoomBanner, '');
  return ObjectReader.string(bannerEvent.value?.event.content, 'url');
};

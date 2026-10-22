/*
Cinny Project
Copyright 2021-present Ajay Bura
SPDX-License-Identifier: AGPL-3.0-only
https://cinny.in

Please see LICENSE file in root of repository for full details.
*/

import { useMemo } from 'react';
import { Opts as LinkifyOpts } from 'linkifyjs';
import { HTMLReactParserOptions } from 'html-react-parser';
import {
  factoryRenderLinkifyWithMention,
  getReactCustomHtmlInlineParser,
  getReactCustomHtmlParser,
  LINKIFY_OPTS,
  makeMentionCustomProps,
  renderMatrixMention,
} from '../plugins/react-custom-html-parser';
import type { UserRoomProfileState } from '../state/userRoomProfile';
import { useClient } from './useClient';
import { useMentionClickHandler } from './useMentionClickHandler';
import { useSpoilerClickHandler } from './useSpoilerClickHandler';
import { GetRoomNameCallback } from './storage/useGetRoomName';
import { GetRoomMemberNameCallback } from './useRoomMembers';
import { useMediaAuthentication } from './useMediaAuthentication';

// A preview inside a navigation button must have a single click and tab target.
export function useInlinePreviewOptions(
  roomId: string,
  getRoomName: GetRoomNameCallback,
  getMemberName: GetRoomMemberNameCallback
) {
  const ct = useClient();
  const useAuthentication = useMediaAuthentication();

  return useMemo(() => {
    const linkifyOpts: LinkifyOpts = {
      ...LINKIFY_OPTS,
      render: factoryRenderLinkifyWithMention(
        (href) => renderMatrixMention(ct, roomId, href, {}, getMemberName, getRoomName, true),
        true
      ),
    };
    const htmlReactParserOptions = getReactCustomHtmlInlineParser(ct, roomId, {
      linkifyOpts,
      useAuthentication,
      getMemberName,
      getRoomName,
      noLink: true,
    });
    return { linkifyOpts, htmlReactParserOptions };
  }, [ct, roomId, useAuthentication, getMemberName, getRoomName]);
}

export const useMessageParserOptions = (
  roomId: string,
  getRoomName: GetRoomNameCallback,
  getMemberName: GetRoomMemberNameCallback,
  highlightRegex?: RegExp,
  profile?: Pick<UserRoomProfileState, 'cords' | 'position'>
) => {
  const ct = useClient();
  const useAuthentication = useMediaAuthentication();

  const mentionClickHandler = useMentionClickHandler(roomId, profile);
  const spoilerClickHandler = useSpoilerClickHandler();

  const linkifyOpts = useMemo<LinkifyOpts>(
    () => ({
      ...LINKIFY_OPTS,
      render: factoryRenderLinkifyWithMention((href) =>
        renderMatrixMention(
          ct,
          roomId,
          href,
          makeMentionCustomProps(mentionClickHandler),
          getMemberName,
          getRoomName
        )
      ),
    }),
    [ct, roomId, mentionClickHandler, getMemberName, getRoomName]
  );

  const htmlReactParserOptions = useMemo<HTMLReactParserOptions>(
    () =>
      getReactCustomHtmlParser(ct, roomId, {
        linkifyOpts,
        useAuthentication,
        highlightRegex,
        handleSpoilerClick: spoilerClickHandler,
        handleMentionClick: mentionClickHandler,
        getMemberName,
        getRoomName,
      }),
    [
      ct,
      roomId,
      linkifyOpts,
      highlightRegex,
      spoilerClickHandler,
      mentionClickHandler,
      useAuthentication,
      getMemberName,
      getRoomName,
    ]
  );

  const htmlReactParserInlineOptions = useMemo<HTMLReactParserOptions>(
    () =>
      getReactCustomHtmlInlineParser(ct, roomId, {
        linkifyOpts,
        useAuthentication,
        handleMentionClick: mentionClickHandler,
        getMemberName,
        getRoomName,
      }),
    [ct, roomId, linkifyOpts, useAuthentication, mentionClickHandler, getMemberName, getRoomName]
  );

  return {
    linkifyOpts,
    htmlReactParserOptions,
    htmlReactParserInlineOptions,
  };
};

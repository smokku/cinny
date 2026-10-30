/*
Cinny Project
Copyright 2021-present Ajay Bura
SPDX-License-Identifier: AGPL-3.0-only
https://cinny.in

Please see LICENSE file in root of repository for full details.
*/

const MATRIX_URI = 'matrix:';

const encodeMatrixId = (id: string): string => encodeURIComponent(id).replace(/%3A/gi, ':');

const decodeMatrixId = (id: string, sigil: string): string | undefined => {
  try {
    const value = decodeURIComponent(id);
    return value.startsWith(sigil) ? value : sigil + value;
  } catch {
    return undefined;
  }
};

const withViaServers = (uri: string, viaServers: string[]): string =>
  `${uri}?${viaServers.map((server) => `via=${encodeURIComponent(server)}`).join('&')}`;

export const getMatrixUriUser = (userId: string): string =>
  `${MATRIX_URI}u/${encodeMatrixId(userId)}`;

export const getMatrixUriRoom = (roomIdOrAlias: string, viaServers?: string[]): string => {
  const type = roomIdOrAlias.startsWith('!') ? 'roomid' : 'r';
  let uri = `${MATRIX_URI}${type}/${encodeMatrixId(roomIdOrAlias)}`;

  if (Array.isArray(viaServers) && viaServers.length > 0) {
    uri = withViaServers(uri, viaServers);
  }

  return uri;
};

export const getMatrixUriRoomEvent = (
  roomId: string,
  eventId: string,
  viaServers?: string[]
): string => {
  let uri = `${MATRIX_URI}roomid/${encodeMatrixId(roomId)}/e/${encodeMatrixId(eventId)}`;

  if (Array.isArray(viaServers) && viaServers.length > 0) {
    uri = withViaServers(uri, viaServers);
  }

  return uri;
};

export type MatrixUriRoom = {
  roomIdOrAlias: string;
  viaServers?: string[];
};

export type MatrixUriRoomEvent = MatrixUriRoom & {
  eventId: string;
};

const MATRIX_URI_TEST = /^matrix:/i;

export const testMatrixUri = (uri: string): boolean => MATRIX_URI_TEST.test(uri);

// Accept standard sigil-less IDs as well as the sigiled IDs emitted by older clients.
const MATRIX_URI_USER = /^matrix:(?:u|user)\/([^/?#]+)\/?(?:\?[^#]*)?$/i;
const MATRIX_URI_ROOM = /^matrix:(r|room|roomid)\/([^/?#]+)\/?(\?[^#]*)?$/i;
const MATRIX_URI_ROOM_EVENT =
  /^matrix:(r|room|roomid)\/([^/?#]+)\/(?:e|event)\/([^/?#]+)\/?(\?[^#]*)?$/i;

export const parseMatrixUriUser = (uri: string): string | undefined => {
  const match = uri.match(MATRIX_URI_USER);
  return match ? decodeMatrixId(match[1], '@') : undefined;
};

const parseViaServers = (searchStr?: string): string[] | undefined => {
  if (!searchStr) return undefined;

  const viaServers = new URLSearchParams(searchStr).getAll('via');

  return viaServers.length === 0 ? undefined : viaServers;
};

const decodeRoomId = (type: string, id: string) =>
  decodeMatrixId(id, type.toLowerCase() === 'roomid' ? '!' : '#');

export const parseMatrixUriRoom = (uri: string): MatrixUriRoom | undefined => {
  const match = uri.match(MATRIX_URI_ROOM);
  if (!match) return undefined;
  const roomIdOrAlias = decodeRoomId(match[1], match[2]);
  return roomIdOrAlias ? { roomIdOrAlias, viaServers: parseViaServers(match[3]) } : undefined;
};

export const parseMatrixUriRoomEvent = (uri: string): MatrixUriRoomEvent | undefined => {
  const match = uri.match(MATRIX_URI_ROOM_EVENT);
  if (!match) return undefined;
  const roomIdOrAlias = decodeRoomId(match[1], match[2]);
  const eventId = decodeMatrixId(match[3], '$');
  return roomIdOrAlias && eventId
    ? { roomIdOrAlias, eventId, viaServers: parseViaServers(match[4]) }
    : undefined;
};

export const parseMatrixUri = (
  uri: string
): { userId: string } | (MatrixUriRoom & { eventId?: string }) | undefined => {
  const [target] = uri.split('#');
  const path = target.replace(/^matrix:\/\/[^/]*\//i, 'matrix:');
  const userId = parseMatrixUriUser(path);
  return userId ? { userId } : parseMatrixUriRoomEvent(path) ?? parseMatrixUriRoom(path);
};

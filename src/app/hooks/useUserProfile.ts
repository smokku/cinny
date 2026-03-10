/*
Cinny Project
Copyright 2021-present Ajay Bura
SPDX-License-Identifier: AGPL-3.0-only
https://cinny.in

Please see LICENSE file in root of repository for full details.
*/

import { useCallback } from 'react';
import { useQuery } from '@tanstack/react-query';
import { getProfile, GetProfileOK } from 'neurone/lib/api/matrix/client/v3/profile';
import { MatrixRequest, parseMatrixResp } from 'neurone/lib/matrix-request';
import { ObjectReader } from 'neurone/lib/utils';
import { sanitizeCustomHtml } from '../utils/sanitize';
import { useClient } from './useClient';

export type UserPronoun = {
  grammaticalGender?: string;
  language?: string;
  summary?: string;
};

export type UserBiography = {
  body: string;
  formattedBody?: string;
};

export type UserProfile = {
  avatarUrl?: string;
  displayName?: string;
  bannerUrl?: string;
  timezone?: string;
  pronouns?: UserPronoun[];
  biography?: UserBiography;
  extended?: Record<string, unknown>;
};

const knownProfileFields = new Set([
  'avatar_url',
  'displayname',
  'io.fsky.nyx.pronouns',
  'm.pronouns',
  'us.cloke.msc4175.tz',
  'm.tz',
  'moe.sable.app.bio',
  'chat.commet.profile_bio',
  'chat.commet.profile_banner',
  'chat.commet.profile_status',
  'm.biography',
  'gay.fomx.biography',
  'm.banner_url',
]);

export const useUserProfileRequest = (
  userId: string,
  request: MatrixRequest,
  reuseCachedProfile = false
): UserProfile | undefined => {
  const fetchProfile = useCallback(async (): Promise<UserProfile> => {
    const response = await request(
      getProfile({
        pathParams: { userId },
      })
    );

    const [, profile] = await parseMatrixResp<
      GetProfileOK & {
        'chat.commet.profile_banner'?: unknown;
        'm.banner_url'?: unknown;
        'm.tz'?: unknown;
        'us.cloke.msc4175.tz'?: unknown;
        'moe.sable.app.bio'?: unknown;
        'chat.commet.profile_bio'?: unknown;
        'io.fsky.nyx.pronouns': unknown;
        'm.pronouns': unknown;
        'm.biography': unknown;
        'gay.fomx.biography': unknown;
      }
    >(response);

    const pronouns = profile?.['m.pronouns'] ?? profile?.['io.fsky.nyx.pronouns'];
    const bio = profile?.['m.biography'] ?? profile?.['gay.fomx.biography'];
    const bioText = ObjectReader.array(bio, 'm.text');

    const plainBio = bioText?.find((i) => ObjectReader.string(i, 'mimetype') !== 'text/html');
    const htmlBio = bioText?.find((i) => ObjectReader.string(i, 'mimetype') === 'text/html');
    const commet = profile?.['chat.commet.profile_bio'];
    const rawBio = profile?.['moe.sable.app.bio'];
    const legacyHtml =
      (typeof rawBio === 'string' ? rawBio : ObjectReader.string(rawBio, 'formatted_body')) ||
      (typeof commet === 'string' ? commet : ObjectReader.string(commet, 'formatted_body'));
    const formattedBody =
      ObjectReader.string(htmlBio, 'body') ?? (plainBio ? undefined : legacyHtml);
    const bioBody =
      ObjectReader.string(plainBio, 'body') ??
      (formattedBody
        ? new DOMParser().parseFromString(sanitizeCustomHtml(formattedBody), 'text/html').body
            .textContent
        : ObjectReader.string(commet, 'body'));
    return {
      extended: Object.fromEntries(
        Object.entries(profile ?? {}).filter(([key]) => !knownProfileFields.has(key))
      ),
      avatarUrl: profile?.avatar_url || undefined,
      displayName: profile?.displayname || undefined,
      bannerUrl: (
        ObjectReader.string(profile, 'm.banner_url') ??
        ObjectReader.string(profile, 'chat.commet.profile_banner')
      )?.replace(/^"|"$/g, ''),
      timezone: (
        ObjectReader.string(profile, 'm.tz') ?? ObjectReader.string(profile, 'us.cloke.msc4175.tz')
      )?.replace(/^["']|["']$/g, ''),
      pronouns: Array.isArray(pronouns)
        ? pronouns?.map((p) => ({
            grammaticalGender: ObjectReader.string(p, 'grammatical_gender'),
            language: ObjectReader.string(p, 'language'),
            summary: typeof p === 'string' ? p : ObjectReader.string(p, 'summary'),
          }))
        : undefined,
      biography:
        bioBody || formattedBody
          ? {
              body: bioBody ?? '',
              formattedBody,
            }
          : undefined,
    };
  }, [request, userId]);

  const { data } = useQuery({
    queryKey: ['profile', userId],
    queryFn: fetchProfile,
    staleTime: reuseCachedProfile ? Infinity : 0,
    gcTime: 5 * 60 * 1000,
    refetchOnMount: reuseCachedProfile ? true : 'always',
  });

  return data;
};

export const useUserProfile = (userId: string): UserProfile | undefined => {
  const ct = useClient();

  return useUserProfileRequest(userId, ct.requestAuthJSON);
};

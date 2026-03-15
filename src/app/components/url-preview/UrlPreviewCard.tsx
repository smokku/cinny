/*
Cinny Project
Copyright 2021-present Ajay Bura
SPDX-License-Identifier: AGPL-3.0-only
https://cinny.in

Please see LICENSE file in root of repository for full details.
*/

import React, { useCallback, useEffect, useState } from 'react';
import { Box, Spinner, Text, as, color } from 'folds';
import { getPreviewUrl, GetPreviewUrlOK } from 'neurone/lib/api/matrix/client/v1/media';
import { parseMatrixResp, printMatrixError } from 'neurone/lib/matrix-request';
import { ObjectReader } from 'neurone/lib/utils';
import { ImageOverlay } from '../ImageOverlay';
import { AsyncStatus, useAsyncCallback } from '../../hooks/useAsyncCallback';
import { useSetting } from '../../state/hooks/settings';
import { UrlPreviewSize } from '../../state/settings';
import {
  URL_PREVIEW_IMG_MAX_HEIGHT,
  UrlPreview,
  UrlPreviewContent,
  UrlPreviewDescription,
  UrlPreviewImg,
} from './UrlPreview';
import { tryDecodeURIComponent } from '../../utils/dom';
import { useMediaAuthentication } from '../../hooks/useMediaAuthentication';
import { useClient } from '../../hooks/useClient';
import { mxcToHttp } from '../../../client/mxcToHttp';
import { ImageViewer } from '../image-viewer';
import { onEnterOrSpace } from '../../utils/keyboard';

const linkStyles = { color: color.Success.Main };

export const UrlPreviewCard = as<'div', { url: string; ts: number }>(
  ({ url, ts, ...props }, ref) => {
    const ct = useClient();
    const useAuthentication = useMediaAuthentication();
    const [viewer, setViewer] = useState(false);
    const [urlPreviewSize] = useSetting('urlPreviewSize');
    const [previewStatus, loadPreview] = useAsyncCallback(
      useCallback(async () => {
        const resp = await ct.requestAuthJSON(
          getPreviewUrl({
            searchParams: {
              url,
              ts,
            },
          })
        );
        const [err, result] = await parseMatrixResp<GetPreviewUrlOK>(resp);
        if (err) {
          throw new Error(printMatrixError(err));
        }
        return result;
      }, [url, ts, ct])
    );
    useEffect(() => {
      loadPreview();
    }, [loadPreview]);

    const renderContent = (prev: GetPreviewUrlOK) => {
      const ogImage = ObjectReader.string(prev, 'og:image');

      const thumbUrl =
        ogImage &&
        mxcToHttp(ct.session.baseUrl, ogImage, useAuthentication).thumbnail({
          width: 256,
          height: 256,
          method: 'scale',
        });

      const imgUrl = ogImage && mxcToHttp(ct.session.baseUrl, ogImage, useAuthentication).url();

      const ogHeight = ObjectReader.number(prev, 'og:image:height');
      const effectiveSize =
        !thumbUrl || (typeof ogHeight === 'number' && ogHeight < URL_PREVIEW_IMG_MAX_HEIGHT)
          ? UrlPreviewSize.Compact
          : urlPreviewSize;
      const isBig = effectiveSize !== UrlPreviewSize.Compact;
      const direction = isBig ? 'Column' : 'Row';
      const title = ObjectReader.string(prev, 'og:title');
      const description = ObjectReader.string(prev, 'og:description');
      const siteName = ObjectReader.string(prev, 'og:site_name');

      return (
        <Box direction={direction} grow="Yes" style={{ height: '100%' }}>
          {thumbUrl && (
            <Box
              as="a"
              href={url}
              target="_blank"
              rel="noreferrer"
              onClick={(evt) => {
                if (evt.ctrlKey || evt.metaKey || evt.shiftKey || evt.altKey) return;
                evt.preventDefault();
                setViewer(true);
              }}
              onKeyDown={onEnterOrSpace(() => setViewer(true))}
            >
              <UrlPreviewImg
                urlPreviewSize={effectiveSize}
                src={thumbUrl}
                alt={title || url}
                title={title}
              />
            </Box>
          )}
          {imgUrl && (
            <ImageOverlay
              src={imgUrl}
              alt={title ?? imgUrl}
              viewer={viewer}
              requestClose={() => {
                setViewer(false);
              }}
              renderViewer={(p) => <ImageViewer {...p} />}
            />
          )}
          <UrlPreviewContent gap={isBig ? '0' : undefined}>
            <Text
              style={linkStyles}
              truncate
              as="a"
              href={url}
              target="_blank"
              rel="noreferrer"
              size="T200"
              priority="300"
            >
              {siteName ? `${siteName} | ` : null}
              {tryDecodeURIComponent(url)}
            </Text>
            <Text truncate priority="400">
              <b>{title}</b>
            </Text>
            <Text size="T200" priority="300">
              <UrlPreviewDescription>{description}</UrlPreviewDescription>
            </Text>
          </UrlPreviewContent>
        </Box>
      );
    };

    return (
      <UrlPreview {...props} ref={ref}>
        {previewStatus.status === AsyncStatus.Success && renderContent(previewStatus.data)}
        {previewStatus.status === AsyncStatus.Error && renderContent({})}
        {(previewStatus.status === AsyncStatus.Loading ||
          previewStatus.status === AsyncStatus.Idle) && (
          <Box grow="Yes" alignItems="Center" justifyContent="Center">
            <Spinner variant="Secondary" size="400" />
          </Box>
        )}
      </UrlPreview>
    );
  }
);

export { ScrollWithArrows as UrlPreviewHolder } from '../ScrollWithArrows';

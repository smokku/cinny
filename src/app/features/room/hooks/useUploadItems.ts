/*
Cinny Project
Copyright 2021-present Ajay Bura
SPDX-License-Identifier: AGPL-3.0-only
https://cinny.in

Please see LICENSE file in root of repository for full details.
*/

import { useAtom, useStore } from 'jotai';
import { useCallback } from 'react';
import {
  composerToUploadItemsAtom,
  getComposerId,
  roomUploadContentToUploadAtom,
  UploadItem,
  UploadMetadata,
} from '../../../state/room/roomInputDrafts';
import { useRoom } from '../../../hooks/useRoom';
import { UploadContent } from '../../../utils/matrix';
import { Upload, UploadStatus } from '../../../state/upload';

export const useUploadItems = (threadId?: string) => {
  const roomId = useRoom();
  const store = useStore();
  const itemsAtom = composerToUploadItemsAtom(getComposerId(roomId, threadId));
  const [uploadItems, setUploadItems] = useAtom(itemsAtom);

  const updateUploadMetadata = useCallback(
    (item: UploadItem, metadata: UploadMetadata) => {
      setUploadItems({
        type: 'REPLACE',
        item,
        replacement: { ...item, metadata },
      });
    },
    [setUploadItems]
  );

  const removeUploadItem = useCallback(
    (fileOrFiles: UploadContent | UploadContent[]) => {
      const files = Array.isArray(fileOrFiles) ? fileOrFiles : [fileOrFiles];
      setUploadItems({
        type: 'DELETE',
        item: store.get(itemsAtom).filter((item) => files.includes(item.file)),
      });
      files.forEach((f) => roomUploadContentToUploadAtom.remove(f));
    },
    [store, itemsAtom, setUploadItems]
  );

  const addUploadItems = useCallback(
    (items: UploadItem[]) => {
      setUploadItems({
        type: 'PUT',
        item: items,
      });
    },
    [setUploadItems]
  );

  const dropUploads = (uploads: Upload[]) => {
    uploads.forEach((upload) => {
      if (upload.status === UploadStatus.Loading) {
        upload.abortController.abort();
      }
    });
    removeUploadItem(uploads.map((upload) => upload.file));
  };

  return {
    uploadItems,
    addUploadItems,
    removeUploadItem,
    updateUploadMetadata,
    dropUploads,
  };
};

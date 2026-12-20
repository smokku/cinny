import React, { ReactNode } from 'react';
import { Box } from 'folds';
import { IGalleryContent, IGalleryItem } from '../../../types/matrix/common';
import { ScrollWithArrows } from '../ScrollWithArrows';
import * as css from './MGallery.css';

function galleryItemToContent(item: IGalleryItem) {
  const { itemtype, ...rest } = item;
  return { ...rest, msgtype: itemtype };
}

type MGalleryProps = {
  content: IGalleryContent;
  renderItem: (content: ReturnType<typeof galleryItemToContent>) => ReactNode;
  renderCaption?: () => ReactNode;
};

export function MGallery({ content, renderItem, renderCaption }: MGalleryProps) {
  return (
    <Box direction="Column">
      <ScrollWithArrows>
        {content.itemtypes.map((item, index) => (
          <div
            // eslint-disable-next-line react/no-array-index-key
            key={`${item.url ?? item.file?.url ?? item.itemtype}:${index}`}
            className={css.GalleryItem}
          >
            {renderItem(galleryItemToContent(item))}
          </div>
        ))}
      </ScrollWithArrows>
      {renderCaption?.()}
    </Box>
  );
}

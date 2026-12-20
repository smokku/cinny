import { globalStyle, style } from '@vanilla-extract/css';
import { toRem } from 'folds';
import { AttachmentBox } from './attachment/Attachment.css';

export const GalleryItem = style({
  width: toRem(300),
  flexShrink: 0,
});

globalStyle(`${GalleryItem} .${AttachmentBox}`, {
  maxHeight: toRem(200),
});

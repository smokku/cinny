import { style } from '@vanilla-extract/css';
import { config, color } from 'folds';

export const ForumThreadItem = style({
  paddingBottom: config.space.S200,
  borderRadius: config.radii.R400,
  backgroundColor: color.SurfaceVariant.Container,
  cursor: 'pointer',
});

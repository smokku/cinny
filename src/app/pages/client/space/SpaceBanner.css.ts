import { globalStyle, style } from '@vanilla-extract/css';

export const Container = style({ position: 'relative', flexShrink: 0 });
export const Picture = style({
  display: 'block',
  width: '100%',
  aspectRatio: '16 / 9',
  objectFit: 'cover',
});

export const Header = style({});
globalStyle(`${Picture} + ${Header}`, {
  position: 'absolute',
  insetInline: 0,
  top: 0,
  border: 0,
  color: 'white',
  background: 'linear-gradient(to bottom, rgba(0,0,0,.92), transparent)',
  textShadow: '0 1px 3px #000',
});
globalStyle(`${Picture} + ${Header} button`, {
  color: 'inherit',
  backgroundColor: 'transparent',
});
globalStyle(`${Picture} + ${Header} button:is(:hover, :focus-visible, [aria-pressed=true])`, {
  backgroundColor: 'rgba(0,0,0,.5)',
});

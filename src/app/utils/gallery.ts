import { ObjectReader } from 'neurone/lib/utils';
import { GALLERY_MSGTYPE, IGalleryContent, IGalleryItem, MsgType } from '../../types/matrix/common';
import { sanitizeText } from './sanitize';

const unescapeHtml = (html: string): string =>
  html
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&');

const isGalleryItem = (value: unknown): value is IGalleryItem => {
  const itemType = ObjectReader.string(value, 'itemtype');
  return [MsgType.Image, MsgType.Video, MsgType.Audio, MsgType.File].some(
    (type) => type === itemType
  );
};

export const readGallery = (content: object): IGalleryContent => ({
  msgtype: GALLERY_MSGTYPE,
  body: ObjectReader.string(content, 'body') ?? '',
  format: ObjectReader.string(content, 'format'),
  formatted_body: ObjectReader.string(content, 'formatted_body'),
  itemtypes: ObjectReader.array(content, 'itemtypes')?.filter(isGalleryItem) ?? [],
});

/**
 * Text listing the gallery items, so clients without MSC4274 support
 * still show that the message contains media.
 */
const getGalleryFallbackLines = (items: IGalleryItem[]): string[] =>
  items.map((item) => `[${item.itemtype}: ${item.filename ?? item.body ?? 'file'}]`);

export const getGalleryBody = (items: IGalleryItem[], caption?: string): string =>
  [...(caption ? [caption] : []), ...getGalleryFallbackLines(items)].join('\n');

export const getGalleryFormattedBody = (items: IGalleryItem[], formattedCaption: string): string =>
  [formattedCaption, ...getGalleryFallbackLines(items).map(sanitizeText)].join('<br>');

// The fork lists type and filename. Sable lists filename and MXC URL (or "file").
const getFallbackLines = (items: IGalleryItem[]): Set<string> =>
  new Set([
    ...getGalleryFallbackLines(items),
    ...items.flatMap((item) => [
      `[${item.itemtype}: ${item.body ?? 'file'}]`,
      `[${item.filename ?? item.itemtype}: ${item.url ?? 'file'}]`,
    ]),
  ]);

const stripFallbackFromBody = (body: string, fallbacks: Set<string>): string =>
  body
    .split('\n')
    .filter((line) => !fallbacks.has(line.trim()))
    .join('\n')
    .trim();

const stripFallbackFromFormattedBody = (html: string, fallbacks: Set<string>): string => {
  // Keep the separators so the remaining markup stays untouched.
  const parts = html.split(/(<br\s*\/?>|\n)/i);
  const kept: string[] = [];
  for (let i = 0; i < parts.length; i += 2) {
    if (!fallbacks.has(unescapeHtml(parts[i]).trim())) {
      if (kept.length > 0) kept.push(parts[i - 1]);
      kept.push(parts[i]);
    }
  }
  return kept.join('').replace(/^(\s|<br\s*\/?>)+|(\s|<br\s*\/?>)+$/gi, '');
};

/**
 * MSC4274 uses body as the gallery caption.
 * Returns the content with item fallback lines removed, or undefined when there is no caption.
 */
export const getGalleryCaptionContent = (content: IGalleryContent): IGalleryContent | undefined => {
  const fallbacks = getFallbackLines(content.itemtypes);
  const body = stripFallbackFromBody(content.body ?? '', fallbacks);
  if (!body) return undefined;

  const formattedBody =
    content.format === 'org.matrix.custom.html' && typeof content.formatted_body === 'string'
      ? stripFallbackFromFormattedBody(content.formatted_body, fallbacks)
      : undefined;

  return {
    ...content,
    body,
    format: formattedBody ? content.format : undefined,
    formatted_body: formattedBody || undefined,
  };
};

export const getGalleryPreview = (content: IGalleryContent): string => {
  const caption = getGalleryCaptionContent(content)?.body;
  if (caption) return caption;
  const count = content.itemtypes.length;
  return `Gallery (${count} ${count === 1 ? 'item' : 'items'})`;
};

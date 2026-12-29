import FRAMING from './product-photo-trims.json';

/** Set to false to show every product photo as uploaded. */
const TRIM_PHOTOS = true;

/**
 * How to frame a Shopify product photo so the product fills about the same
 * share of a card as every other one. Over half the photos are mostly empty
 * white, so the product came out tiny; a few have no white at all, so it ran
 * to the card's edge.
 *
 * What to do with each is measured ahead of time by
 * scripts/measure-product-photos.mjs, which writes a list of:
 *
 *   [left, top, width, height]         crop to this, in the photo's pixels
 *   [left, top, width, height, scale]  crop, then draw it this much smaller
 *   scale                              just draw it this much smaller
 *
 * Shopify's image service does the cropping (`crop=region`). A photo that isn't
 * in the list — added since, or fine as it is — comes back unchanged. So does a
 * replaced one: the list goes by file name and version.
 *
 * Use it through components/ProductPhoto.jsx.
 *
 * @template {{url?: string, width?: number | null, height?: number | null}} T
 * @param {T} image - Shopify Image
 * @returns {{photo: T, scale?: number}}
 */
export function trimPhoto(image) {
  if (!TRIM_PHOTOS || !image?.url) return {photo: image};

  const url = new URL(image.url);
  const name = url.pathname.split('/').pop();
  const framing = FRAMING[`${name}?v=${url.searchParams.get('v')}`];
  if (!framing) return {photo: image};
  if (typeof framing === 'number') return {photo: image, scale: framing};

  const [left, top, width, height, scale] = framing;
  url.searchParams.set('crop', 'region');
  url.searchParams.set('crop_left', String(left));
  url.searchParams.set('crop_top', String(top));
  url.searchParams.set('crop_width', String(width));
  url.searchParams.set('crop_height', String(height));
  return {
    photo: {...image, url: url.toString(), width, height, uploadWidth: image.width},
    scale,
  };
}

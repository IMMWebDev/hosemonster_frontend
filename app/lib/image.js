/**
 * Props for Hydrogen's <Image> that keep small Shopify uploads sharp.
 *
 * Two things went wrong with a small file (the BigBoy's 365px gauge close-up):
 *
 *  1. Hydrogen builds its srcset as 200, 400, 600… px and drops every width
 *     larger than the source — so a 365px file was offered ONLY at 200px, and
 *     the browser stretched that to fill the frame. A file this small is
 *     offered up to exactly its own width, so the browser gets the real thing.
 *
 *  2. Shopify's CDN re-encodes every image to WebP. A second lossy pass over a
 *     file that's already small and compressed shows as blotches; the same
 *     file looks clean on the WordPress site, which serves it untouched.
 *     `format=pjpg` makes the CDN send it as JPEG. Only for JPEGs — a PNG
 *     would lose its transparency — and only small ones: large photos are
 *     scaled down, where WebP's re-encode doesn't show and keeps them light.
 */

/** At or under this width a file is offered at its own size, as itself. */
const SMALL = 1200;

/**
 * Sizes about 200px apart, like Hydrogen's own, but counted back from the full
 * width so the last one is exactly that — Hydrogen's stop short of it. The
 * small ones are for thumbnails, which would otherwise load the whole file.
 *
 * @param {number} width
 */
function sizesUpTo(width) {
  const intervals = Math.max(1, Math.round(width / 200));
  const incrementSize = Math.floor(width / intervals);
  return {
    intervals,
    incrementSize,
    startingWidth: width - incrementSize * (intervals - 1),
    placeholderWidth: Math.min(width, SMALL),
  };
}

/** Widths a full-screen photo is offered at, besides its own. */
const FULL_SCREEN = [600, 1000, 1600, 2400];

/** The widest Shopify's CDN will resize to. */
const CDN_MAX = 5760;

/**
 * `src` and `srcSet` for a Shopify photo shown full screen (the photo viewer),
 * up to its own width so it stays sharp zoomed in. A small file has no srcset:
 * it's served at its own size, as itself, for the reasons above.
 *
 * @param {{url: string, width?: number | null}} image - Shopify Image
 * @returns {{src: string, srcSet?: string}}
 */
export function fullScreenSources(image) {
  const {loader} = sharpImageProps(image);
  const at = (width) => loader({src: image.url, width});
  const own = Math.min(image.width ?? 0, CDN_MAX);
  if (own <= SMALL) return {src: at(own || undefined)};

  const widths = [...FULL_SCREEN.filter((width) => width < own), own];
  return {
    src: at(1000),
    srcSet: widths.map((width) => `${at(width)} ${width}w`).join(', '),
  };
}

/**
 * @param {{url?: string, width?: number | null, uploadWidth?: number | null}} image
 *   Shopify Image. `uploadWidth` is the file's own width when `width` is only
 *   a crop of it (lib/trim-photo.js).
 * @returns {{srcSetOptions?: object, loader: Function}}
 */
export function sharpImageProps(image) {
  const width = image?.width ?? null;
  const url = image?.url ?? '';
  const cropped = /[?&]crop_width=/.test(url);
  const upload = image?.uploadWidth ?? width;
  const small = upload != null && upload <= SMALL;
  const jpeg = /\.jpe?g(\?|$)/i.test(url);

  return {
    ...(width && (small || cropped) ? {srcSetOptions: sizesUpTo(width)} : {}),
    loader: ({src, width: w, height: h, crop}) => {
      const at = new URL(src);
      if (w) at.searchParams.set('width', String(Math.round(w)));
      // A crop already has its shape, and Hydrogen's crop=center would replace
      // it.
      if (!cropped) {
        if (h) at.searchParams.set('height', String(Math.round(h)));
        if (crop && (w || h)) at.searchParams.set('crop', crop);
      }
      if (small && jpeg) at.searchParams.set('format', 'pjpg');
      return at.toString();
    },
  };
}

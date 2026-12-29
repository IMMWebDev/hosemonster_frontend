/**
 * Measures where the product is in every Shopify product photo and writes how
 * to frame each one to app/lib/product-photo-trims.json: cropped closer when
 * there's a lot of empty white around it, drawn a little smaller when there's
 * none. app/lib/trim-photo.js reads it, for product cards, thumbnails and the
 * kit builder. The photos in Shopify aren't touched.
 *
 *   npm run measure-photos
 *
 * Run it after adding or replacing product photos, then commit the JSON. A
 * photo that isn't in it shows as uploaded. Needs the store's public address
 * and token from .env, which the npm script loads.
 */
import {existsSync, readFileSync, writeFileSync} from 'node:fs';
import {inflateSync} from 'node:zlib';

const OUT = new URL('../app/lib/product-photo-trims.json', import.meta.url);

/** Photos are measured at this width; enough to place an edge within ~0.3%. */
const MEASURE_AT = 400;
/** A pixel this light in all three colours is background. */
const WHITE = 245;
/** White left around the product, as a share of its longer side. */
const MARGIN = 0.12;
/**
 * Product along more than this share of an edge of the photo: it's a scene
 * with a background, or cut off by the frame, so it keeps its own framing.
 */
const RUNS_OFF = 0.2;
/** Never crop below this many pixels (px, longer side): it would go soft. */
const MIN_SIDE = 600;
/** Leave a photo alone unless its product would show at least this much bigger… */
const MIN_GAIN = 1.08;
/** …or needs to be at least this much smaller. */
const MAX_SCALE = 0.97;

const {PUBLIC_STORE_DOMAIN, PUBLIC_STOREFRONT_API_TOKEN} = process.env;
if (!PUBLIC_STORE_DOMAIN || !PUBLIC_STOREFRONT_API_TOKEN) {
  throw new Error('No store settings found. Run this with: npm run measure-photos');
}

const photos = await allPhotos();
if (!photos.size) throw new Error('The store returned no product photos.');

// What the last run found, for any photo that can't be fetched this time.
const previous = existsSync(OUT) ? JSON.parse(readFileSync(OUT, 'utf8')) : {};
const framing = {};
let failed = 0;

const queue = [...photos.values()];
await Promise.all(
  Array.from({length: 8}, async () => {
    for (let photo = queue.shift(); photo; photo = queue.shift()) {
      try {
        const found = await measure(photo);
        if (found) framing[photo.key] = found;
      } catch (error) {
        failed += 1;
        if (previous[photo.key]) framing[photo.key] = previous[photo.key];
        console.warn(`Couldn't measure ${photo.key}: ${error.message}`);
      }
    }
  }),
);

const sorted = Object.keys(framing).sort();
writeFileSync(
  OUT,
  `{\n${sorted.map((key) => `  ${JSON.stringify(key)}: ${JSON.stringify(framing[key])}`).join(',\n')}\n}\n`,
);
const cropped = sorted.filter((key) => Array.isArray(framing[key])).length;
console.warn(
  `${photos.size} photos: ${cropped} cropped closer, ${sorted.length - cropped} given space, ${photos.size - sorted.length} left alone.`,
);
if (failed) {
  console.warn(`${failed} couldn't be measured and keep what they had. Run it again.`);
  process.exitCode = 1;
}

/** Every product photo in the store, by the key trim-photo.js looks up. */
async function allPhotos() {
  const found = new Map();
  let after = null;
  do {
    const response = await fetch(
      `https://${PUBLIC_STORE_DOMAIN}/api/2026-04/graphql.json`,
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'X-Shopify-Storefront-Access-Token': PUBLIC_STOREFRONT_API_TOKEN,
        },
        body: JSON.stringify({
          query: `query ($after: String) {
            products(first: 100, after: $after) {
              pageInfo { hasNextPage endCursor }
              nodes { images(first: 50) { nodes { url width height } } }
            }
          }`,
          variables: {after},
        }),
      },
    );
    const {data, errors} = await response.json();
    if (!data) throw new Error(JSON.stringify(errors));
    for (const product of data.products.nodes) {
      for (const {url, width, height} of product.images.nodes) {
        if (!width || !height) continue;
        const {pathname, searchParams} = new URL(url);
        const key = `${pathname.split('/').pop()}?v=${searchParams.get('v')}`;
        found.set(key, {key, url, width, height});
      }
    }
    const {hasNextPage, endCursor} = data.products.pageInfo;
    after = hasNextPage ? endCursor : null;
  } while (after);
  return found;
}

/**
 * How to frame one photo, in the forms trim-photo.js lists, or null to leave it
 * alone. All sizes here are in the photo's own pixels.
 */
async function measure({url, width, height}) {
  const small = new URL(url);
  small.searchParams.set('width', String(MEASURE_AT));
  small.searchParams.set('format', 'png');
  const response = await fetch(small);
  if (!response.ok) throw new Error(`the image service answered ${response.status}`);
  const image = decodePng(Buffer.from(await response.arrayBuffer()));
  const found = productBounds(image);
  if (!found || found.runsOff) return null;

  const scale = width / image.width;
  const [left, top, right, bottom] = found.margins.map((margin) => margin * scale);
  const product = {width: width - left - right, height: height - top - bottom};
  const margin = MARGIN * Math.max(product.width, product.height);

  // As much of that margin as the photo has, the same on opposite sides so the
  // product is centred.
  const across = Math.min(left, right, margin);
  const down = Math.min(top, bottom, margin);
  let crop = {width: product.width + 2 * across, height: product.height + 2 * down};
  const grow = Math.max(
    1,
    Math.min(MIN_SIDE, Math.max(width, height)) / Math.max(crop.width, crop.height),
  );
  crop = {
    width: Math.min(width, crop.width * grow),
    height: Math.min(height, crop.height * grow),
  };
  const box = [
    place(left + product.width / 2, crop.width, width),
    place(top + product.height / 2, crop.height, height),
    crop.width,
    crop.height,
  ].map(Math.floor);

  const worthIt = fit(crop) / fit({width, height}) >= MIN_GAIN;
  if (!worthIt) crop = {width, height};

  // What the photo couldn't give in margin, drawing it smaller does.
  const ideal = {width: product.width + 2 * margin, height: product.height + 2 * margin};
  const shrink = Math.round((fit(ideal) / fit(crop)) * 1000) / 1000;
  const needsSpace = shrink <= MAX_SCALE;

  if (worthIt) return needsSpace ? [...box, shrink] : box;
  return needsSpace ? shrink : null;
}

/** How big something is drawn when it's fitted into the cards' 4:3 frame. */
function fit({width, height}) {
  return Math.min(4 / width, 3 / height);
}

/** Where a length centred on `centre` starts, kept inside 0–max. */
function place(centre, length, max) {
  return Math.min(max - length, Math.max(0, centre - length / 2));
}

/**
 * The white left, above, right and below everything that isn't white, and
 * whether the product runs off the photo.
 */
function productBounds({width, height, pixels}) {
  const isProduct = (x, y) => {
    const at = (y * width + x) * 3;
    return pixels[at] < WHITE || pixels[at + 1] < WHITE || pixels[at + 2] < WHITE;
  };
  let left = width;
  let top = height;
  let right = -1;
  let bottom = -1;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (!isProduct(x, y)) continue;
      if (x < left) left = x;
      if (x > right) right = x;
      if (y < top) top = y;
      if (y > bottom) bottom = y;
    }
  }
  if (right < 0) return null;

  const longestRun = (length, at) => {
    let longest = 0;
    let run = 0;
    for (let i = 0; i < length; i += 1) {
      run = at(i) ? run + 1 : 0;
      longest = Math.max(longest, run);
    }
    return longest / length;
  };
  return {
    margins: [left, top, width - 1 - right, height - 1 - bottom],
    runsOff: [
      longestRun(width, (x) => isProduct(x, 0)),
      longestRun(width, (x) => isProduct(x, height - 1)),
      longestRun(height, (y) => isProduct(0, y)),
      longestRun(height, (y) => isProduct(width - 1, y)),
    ].some((run) => run > RUNS_OFF),
  };
}

/** An 8-bit PNG as RGB on white. Just enough of the format for Shopify's. */
function decodePng(file) {
  let width = 0;
  let height = 0;
  let type = 0;
  let palette = null;
  let alphas = null;
  const parts = [];
  for (let at = 8; at < file.length; ) {
    const length = file.readUInt32BE(at);
    const name = file.toString('latin1', at + 4, at + 8);
    const chunk = file.subarray(at + 8, at + 8 + length);
    if (name === 'IHDR') {
      width = chunk.readUInt32BE(0);
      height = chunk.readUInt32BE(4);
      type = chunk[9];
      if (chunk[8] !== 8 || chunk[12]) throw new Error('an unusual kind of PNG');
    } else if (name === 'PLTE') palette = chunk;
    else if (name === 'tRNS') alphas = chunk;
    else if (name === 'IDAT') parts.push(chunk);
    at += length + 12;
  }

  const channels = {0: 1, 2: 3, 3: 1, 4: 2, 6: 4}[type];
  const row = width * channels;
  const data = inflateSync(Buffer.concat(parts));
  const raw = Buffer.alloc(row * height);
  for (let y = 0; y < height; y += 1) {
    const filter = data[y * (row + 1)];
    for (let i = 0; i < row; i += 1) {
      const a = i >= channels ? raw[y * row + i - channels] : 0;
      const b = y ? raw[(y - 1) * row + i] : 0;
      const c = y && i >= channels ? raw[(y - 1) * row + i - channels] : 0;
      let add = 0;
      if (filter === 1) add = a;
      else if (filter === 2) add = b;
      else if (filter === 3) add = (a + b) >> 1;
      else if (filter === 4) {
        const p = a + b - c;
        const [pa, pb, pc] = [Math.abs(p - a), Math.abs(p - b), Math.abs(p - c)];
        add = pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      }
      raw[y * row + i] = data[y * (row + 1) + 1 + i] + add;
    }
  }

  const pixels = Buffer.alloc(width * height * 3);
  for (let i = 0; i < width * height; i += 1) {
    const at = i * channels;
    let rgb = [raw[at], raw[at], raw[at]];
    let alpha = 255;
    if (type === 2 || type === 6) rgb = [raw[at], raw[at + 1], raw[at + 2]];
    if (type === 3) {
      rgb = [0, 1, 2].map((n) => palette[raw[at] * 3 + n]);
      alpha = alphas?.[raw[at]] ?? 255;
    }
    if (type === 4) alpha = raw[at + 1];
    if (type === 6) alpha = raw[at + 3];
    rgb.forEach((value, n) => {
      pixels[i * 3 + n] = Math.round((value * alpha + 255 * (255 - alpha)) / 255);
    });
  }
  return {width, height, pixels};
}

/**
 * The Kit Finder module's lookups: a typed number to a size, and a size's SKU
 * to the product URL that opens with that variant picked.
 */

/**
 * "1,000", "1 000", "1k" and "1000 GPM" all mean 1000. Null for anything that
 * isn't one number above zero: a range ("750-1000") or a second figure
 * ("1500 @ 100") can't be read safely, and a guess could name the wrong kit.
 *
 * @param {string} value
 * @returns {number | null}
 */
export function parseAmount(value) {
  const text = String(value ?? '').replace(/[,\s]/g, '');
  const match = text.match(/^(\d+\.?\d*)(k?)(?:gpm)?$/i);
  if (!match) return null;
  const amount = Number.parseFloat(match[1]) * (match[2] ? 1000 : 1);
  return amount > 0 ? amount : null;
}

/**
 * Usable rows, smallest first, however they were ordered in the CMS.
 *
 * @template {{upTo?: number, result?: string}} T
 * @param {T[]} [sizes]
 * @returns {T[]}
 */
export function sortedSizes(sizes) {
  return (sizes ?? [])
    .filter((size) => Number(size?.upTo) > 0 && size.result)
    .sort((a, b) => a.upTo - b.upTo);
}

/**
 * The smallest size that covers the amount, or null past the largest.
 *
 * @template {{upTo: number}} T
 * @param {T[]} sizes - from sortedSizes
 * @param {number} amount
 * @returns {T | null}
 */
export function sizeFor(sizes, amount) {
  return sizes.find((size) => amount <= size.upTo) ?? null;
}

/**
 * "?Select+Bundle=FPTK1000&…" for the variant with this SKU, the same query
 * the product page writes when an option is picked. Empty when there's no SKU
 * or the product no longer has it: the product still opens.
 *
 * @param {{variants?: {nodes?: Array<{sku?: string, selectedOptions?: Array<{name: string, value: string}>}>}}} product
 * @param {string | null} [sku]
 */
export function variantSearch(product, sku) {
  const wanted = sku?.trim().toLowerCase();
  if (!wanted) return '';
  const variant = product?.variants?.nodes?.find(
    (node) => node.sku?.trim().toLowerCase() === wanted,
  );
  const options = variant?.selectedOptions ?? [];
  if (options.length === 0) return '';
  return `?${new URLSearchParams(options.map(({name, value}) => [name, value]))}`;
}

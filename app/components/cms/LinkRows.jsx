import CmsLink from '~/components/cms/CmsLink';
import RaisedMarks from '~/components/cms/RaisedMarks';
import {linkDestination} from '~/lib/cms-links';
import {productRefFor} from '~/lib/module-products';
import {useProductPath} from '~/lib/product-urls';
import styles from './LinkRows.module.css';

/**
 * A card's list of links (utilities.list-link) as divided rows, in Numbered
 * Link Cards and Equipment Cards — a row per link, navy text, the chevron
 * pinned right: long product names wrap inside their row, and every row is a
 * full-width tap target.
 *
 * A link is either a product or anything else. A product link carries only a
 * reference; its name and URL come from Shopify, resolved by the route loader
 * with the Product Cards lookup (lib/module-products), so `products` arrives
 * keyed by the reference. A reference Shopify doesn't know hides its row.
 *
 * Call it in the module, so a card can drop its label when no link is left.
 *
 * @param {Record<string, {handle: string, title: string}>} [products]
 * @returns {(items?: Array<object> | null) => Array<{key: string | number, link: object}>}
 */
export function useListLinks(products = {}) {
  const pathFor = useProductPath();

  /**
   * A plain link object CmsLink can render, or null when it goes nowhere.
   * Products: Shopify's name (unless Link Text overrides it) and URL.
   */
  const resolve = (item) => {
    const ref = productRefFor(item);
    if (ref) {
      const product = products[ref];
      if (!product) return null;
      return {
        linkText: item.linkText?.trim() || product.title,
        linkUrl: pathFor(product.handle),
        openNewTab: item.openNewTab,
      };
    }
    return item?.linkText?.trim() && linkDestination(item) ? item : null;
  };

  return (items) =>
    (items ?? [])
      .map((item, i) => ({key: item?.id ?? i, link: resolve(item)}))
      .filter(({link}) => link);
}

/**
 * @param {{
 *   links: ReturnType<ReturnType<typeof useListLinks>>,
 *   trackRole: string,
 *   className?: string,
 * }} props - `trackRole` is the card's; each row adds "-link-1", "-link-2"…
 *   `className` goes on the list, for a caller that sets it in columns.
 */
export default function LinkRows({links, trackRole, className = ''}) {
  return (
    <ul className={`${styles.list} ${className}`.trim()}>
      {links.map(({key, link}, i) => (
        <li key={key} className={styles.row}>
          <CmsLink
            link={link}
            className={styles.rowLink}
            trackRole={`${trackRole}-link-${i + 1}`}
          >
            <span className={styles.rowText}>
              <RaisedMarks text={link.linkText} />
            </span>
            <svg
              className={styles.chevron}
              width="7"
              height="12"
              viewBox="-12 -12 682 1229"
              aria-hidden="true"
              focusable="false"
            >
              <polygon
                points="0,0 225,0 658,602 225,1205 0,1205 423,602"
                fill="currentColor"
                stroke="currentColor"
                strokeWidth="24"
                strokeLinejoin="round"
              />
            </svg>
          </CmsLink>
        </li>
      ))}
    </ul>
  );
}

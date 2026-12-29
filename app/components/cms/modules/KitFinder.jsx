import {useEffect, useId, useRef, useState} from 'react';
import CmsLink from '~/components/cms/CmsLink';
import RaisedMarks from '~/components/cms/RaisedMarks';
import {linkDestination} from '~/lib/cms-links';
import {parseAmount, sizeFor, sortedSizes, variantSearch} from '~/lib/kit-finder';
import {productRefFor} from '~/lib/module-products';
import {useProductPath} from '~/lib/product-urls';
import {useTrackId, useTrackingRoot} from '~/lib/tracking';
import styles from './KitFinder.module.css';

/**
 * Kit Finder module — sprint-06 hifi_prebuilttestkits.html, "What size pump
 * are you testing?".
 *
 * A navy card: copy on the left, and a white panel on the right where the
 * visitor types one number. The answer (how many hose streams, and the kit
 * that covers it) updates as they type.
 *
 * The answers are a table in Strapi, not a formula. Kits come in fixed sizes,
 * so the right one is the smallest whose `upTo` covers the number. The kit is
 * a Shopify product; its URL is resolved here so it can't go stale, and a
 * `sku` opens it with that variant already picked.
 *
 * @param {{
 *   data: {
 *     heading?: string,
 *     body?: string,
 *     inputLabel?: string,
 *     unit?: string,
 *     placeholder?: string,
 *     resultLabel?: string,
 *     emptyText?: string,
 *     sizes?: Array<{id?: number, upTo?: number, result?: string, productRef?: string, sku?: string}>,
 *     linkText?: string,
 *     overMaxText?: string,
 *     overMaxLink?: object | null,
 *   },
 *   products?: Record<string, object>,
 * }} props
 */
export default function KitFinder({data, products = {}}) {
  const trackingRoot = useTrackingRoot();
  const trackId = useTrackId();
  const pathFor = useProductPath();
  const inputId = useId();
  const inputRef = useRef(/** @type {HTMLInputElement | null} */ (null));
  const [value, setValue] = useState('');

  // Typed before the page's JavaScript arrived, or refilled by the browser on
  // Back: keep it, or the next render wipes it.
  useEffect(() => {
    if (inputRef.current?.value) setValue(inputRef.current.value);
  }, []);

  const {
    heading,
    body,
    inputLabel,
    unit,
    placeholder,
    resultLabel,
    emptyText,
    linkText,
    overMaxText,
    overMaxLink,
  } = data ?? {};
  const sizes = sortedSizes(data?.sizes);

  if (!heading || sizes.length === 0) return null;

  const amount = parseAmount(value);
  const size = amount === null ? null : sizeFor(sizes, amount);
  const overMax = amount !== null && !size;
  const product = size ? products[productRefFor(size)] : null;

  return (
    <section {...trackingRoot} className={styles.section}>
      <div className={styles.inner}>
        <div className={styles.card}>
          <div className={styles.copy}>
            <h2 className={styles.heading} data-reveal style={{'--reveal-i': 0}}>
              <RaisedMarks text={heading} />
            </h2>
            {body ? (
              <p className={styles.body} data-reveal style={{'--reveal-i': 1}}>
                {body}
              </p>
            ) : null}
          </div>

          <div className={styles.panel} data-reveal style={{'--reveal-i': 2}}>
            <div className={styles.field}>
              <label htmlFor={inputId} className={styles.label}>
                {inputLabel}
                {/* The unit is drawn at the far end of the field; here it's
                    part of the name, so it's read with the label. */}
                {unit ? <span className="sr-only"> ({unit})</span> : null}
              </label>
              {/* text + inputMode, not type="number": a number field changes
                  its value when the page is scrolled over it, and rejects
                  "1,000". */}
              <input
                ref={inputRef}
                id={inputId}
                type="text"
                inputMode="numeric"
                autoComplete="off"
                maxLength={9}
                className={styles.input}
                placeholder={placeholder || undefined}
                value={value}
                onChange={(event) => setValue(event.target.value)}
                data-track-id={trackId('size-input')}
              />
              {unit ? (
                <span className={styles.unit} aria-hidden="true">
                  {unit}
                </span>
              ) : null}
            </div>

            <div className={styles.result}>
              {/* Only the answer is announced, not the link beside it. Always
                  mounted: a live region inserted already holding text is not
                  read out. */}
              <div className={styles.answer} role="status">
                {resultLabel ? (
                  <p className={styles.resultLabel}>{resultLabel}</p>
                ) : null}
                {size ? (
                  <Result text={size.result} />
                ) : (
                  <p className={styles.message}>
                    {overMax
                      ? overMaxText || 'No pre-built kit covers that size.'
                      : emptyText}
                  </p>
                )}
              </div>

              {product ? (
                <CmsLink
                  link={{
                    linkText: linkText || 'View the matching kit',
                    linkUrl: `${pathFor(product.handle)}${variantSearch(product, size.sku)}`,
                  }}
                  className={styles.link}
                  trackRole="kit-link"
                >
                  {linkText || 'View the matching kit'}
                  <Arrow />
                </CmsLink>
              ) : null}
              {overMax && overMaxLink?.linkText && linkDestination(overMaxLink) ? (
                <CmsLink
                  link={overMaxLink}
                  className={styles.link}
                  trackRole="over-max-link"
                >
                  {overMaxLink.linkText}
                  <Arrow />
                </CmsLink>
              ) : null}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

/** "3 hose streams", with the leading number picked out. */
function Result({text}) {
  const [, number, rest] = String(text ?? '').match(/^(\d[\d,]*)?(.*)$/s) ?? [];
  return (
    <p className={styles.resultText}>
      {number ? <span className={styles.number}>{number}</span> : null}
      {rest}
    </p>
  );
}

function Arrow() {
  return (
    <svg
      className={styles.arrow}
      width="16"
      height="12"
      viewBox="0 0 16 12"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M1 6h13M9.5 1.5 14 6l-4.5 4.5" />
    </svg>
  );
}

import {useRouteLoaderData} from 'react-router';
import CmsLink from '~/components/cms/CmsLink';
import LinkRows, {useListLinks} from '~/components/cms/LinkRows';
import RaisedMarks from '~/components/cms/RaisedMarks';
import {linkDestination} from '~/lib/cms-links';
import {strapiMedia} from '~/lib/strapi-media';
import {useTrackingRoot} from '~/lib/tracking';
import styles from './NumberedLinkCards.module.css';

/**
 * Numbered Link Cards module — sprint-05 hifi_hmuhub.html, "How a flow test
 * runs".
 *
 * A full-bleed navy band: eyebrow, heading and copy, then a row of white
 * cards, each a numbered stage with a title, a small label and a list of
 * links, and an optional button under the row.
 *
 * The links are a divided list, each a product or anything else: LinkRows,
 * shared with Equipment Cards.
 *
 * A card can carry a sentence under its title, and one can be marked "You are
 * in this step" (sprint-06 hifi_monsterhardware.html).
 *
 * The cards lift on hover, as the comp draws them, but they aren't links:
 * the rows are the targets, and a row only reacts when the pointer is on it.
 * The lift lives on an inner wrapper so it doesn't fight the scroll-in
 * reveal, which owns the <li>'s transform and transitions.
 *
 * @param {{
 *   data: {
 *     eyebrow?: string,
 *     heading?: string,
 *     body?: string,
 *     cards?: Array<{
 *       id?: number,
 *       title?: string,
 *       description?: string,
 *       youAreHere?: boolean | null,
 *       label?: string,
 *       links?: Array<object>,
 *     }>,
 *     primaryCTA?: object | null,
 *     backgroundImage?: {url?: string} | null,
 *   },
 *   products?: Record<string, {handle: string, title: string}>,
 *   baseUrl?: string,
 * }} props
 */
export default function NumberedLinkCards({data, products = {}, baseUrl}) {
  const trackingRoot = useTrackingRoot();
  const linksFor = useListLinks(products);
  const watermark = useRouteLoaderData('root')?.cmsOptions?.watermark;
  const {eyebrow, heading, body, cards = [], primaryCTA} = data ?? {};
  if (!heading) return null;

  const backgroundUrl = strapiMedia(data.backgroundImage?.url, baseUrl);
  const watermarkUrl = strapiMedia(watermark?.url, baseUrl);
  const visibleCards = cards.filter((card) => card?.title);

  return (
    <section {...trackingRoot} className={styles.section}>
      {backgroundUrl ? (
        <img
          src={backgroundUrl}
          /* Decorative — the copy carries the meaning. */
          alt=""
          className={styles.backgroundImage}
          loading="lazy"
          decoding="async"
        />
      ) : null}
      <div className={styles.scrim} aria-hidden="true" />
      {watermarkUrl ? (
        <img
          src={watermarkUrl}
          alt=""
          className={styles.watermark}
          loading="lazy"
          decoding="async"
        />
      ) : null}

      <div className={styles.inner}>
        {eyebrow ? (
          <p className={styles.eyebrow} data-reveal style={{'--reveal-i': 0}}>
            {eyebrow}
          </p>
        ) : null}
        <h2 className={styles.heading} data-reveal style={{'--reveal-i': 1}}>
          <RaisedMarks text={heading} />
        </h2>
        {body ? (
          <p className={styles.body} data-reveal style={{'--reveal-i': 2}}>
            {body}
          </p>
        ) : null}

        {visibleCards.length > 0 ? (
          <ol className={styles.grid}>
            {visibleCards.map((card, i) => {
              const links = linksFor(card.links);
              return (
                <li
                  key={card.id ?? i}
                  className={styles.item}
                  data-reveal
                  style={{'--reveal-i': i + 3}}
                  aria-current={card.youAreHere ? 'step' : undefined}
                >
                  <div
                    className={
                      card.youAreHere
                        ? `${styles.card} ${styles.current}`
                        : styles.card
                    }
                  >
                    <div className={styles.numberRow}>
                      {/* The <ol> already announces the position. */}
                      <span className={styles.number} aria-hidden="true">
                        {String(i + 1).padStart(2, '0')}
                      </span>
                      {card.youAreHere ? (
                        <p className={styles.currentBadge}>
                          <Pin />
                          You are in this step
                        </p>
                      ) : null}
                    </div>
                    <h3 className={styles.title}>
                      <RaisedMarks text={card.title} />
                    </h3>
                    {card.description ? (
                      <p className={styles.description}>{card.description}</p>
                    ) : null}

                    {links.length > 0 ? (
                      <div className={styles.links}>
                        {card.label ? (
                          <p className={styles.label}>{card.label}</p>
                        ) : null}
                        <LinkRows links={links} trackRole={`card-${i + 1}`} />
                      </div>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ol>
        ) : null}

        {primaryCTA?.linkText && linkDestination(primaryCTA) ? (
          <div className={styles.actions} data-reveal>
            <CmsLink
              link={primaryCTA}
              className={`btn btn--primary ${styles.cta}`}
              trackRole="primary-cta"
            />
          </div>
        ) : null}
      </div>
    </section>
  );
}

/** A map pin, for "You are in this step". */
function Pin() {
  return (
    <svg
      width="10"
      height="12"
      viewBox="0 0 10 12"
      fill="currentColor"
      aria-hidden="true"
      focusable="false"
    >
      <path
        fillRule="evenodd"
        d="M5 0a5 5 0 0 0-5 5c0 3.6 5 7 5 7s5-3.4 5-7a5 5 0 0 0-5-5Zm0 6.9a1.9 1.9 0 1 1 0-3.8 1.9 1.9 0 0 1 0 3.8Z"
      />
    </svg>
  );
}

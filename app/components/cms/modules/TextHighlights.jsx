import CmsLink from '~/components/cms/CmsLink';
import UiIcon from '~/components/icons/UiIcon';
import {linkDestination} from '~/lib/cms-links';
import {strapiMedia, strapiSrcSet, warnMissingAlt} from '~/lib/strapi-media';
import {useTrackingRoot} from '~/lib/tracking';
import styles from './TextHighlights.module.css';

/**
 * Text & Highlights module — Smart Monster collection hifi
 * (sprint-04/hifi_smartmonstercollection.html, "It fits what you already own").
 *
 * A two-column band: an intro lockup on the left (eyebrow, heading, paragraph,
 * a bold takeaway line, a red-dotted list) beside a grid of short labelled
 * notes on the right, each sitting under a rule.
 *
 * Sibling of Text & Media — same left-hand lockup, proof points instead of a
 * picture. Everything but the heading is optional: with no highlights the
 * intro runs the full width (sprint-05 hifi_hydrantflowtesting.html, "Your
 * result gives the hydrant a class"), with no bullets it is just heading and
 * copy.
 *
 * `highlightStyle` "cards" draws the notes as white bordered cards, and
 * `background` "grey" tints the band (sprint-06 hifi_prebuilttestkits.html,
 * "We make what's in the box").
 *
 * @param {{
 *   data: {
 *     eyebrow?: string,
 *     heading?: string,
 *     body?: string,
 *     takeaway?: string,
 *     bullets?: Array<{id: number, label: string}>,
 *     highlights?: Array<{id: number, label: string, body?: string}>,
 *     highlightStyle?: 'lines' | 'cards' | null,
 *     image?: {url?: string, alternativeText?: string, width?: number, height?: number} | null,
 *     link?: object | null,
 *     background?: 'white' | 'grey' | null,
 *   },
 *   baseUrl?: string,
 * }} props
 */
export default function TextHighlights({data, baseUrl}) {
  const trackingRoot = useTrackingRoot();
  const {
    eyebrow,
    heading,
    body,
    takeaway,
    bullets = [],
    highlights = [],
    highlightStyle,
    image,
    link,
    background,
  } = data ?? {};

  if (!heading) return null;

  /*
   * Blank lines in the CMS become real paragraphs, the same way Text & Media
   * does it. Rendering one <p> with `white-space: pre-line` would let the type
   * scale dictate the gap between them; a margin in CSS does not.
   */
  const paragraphs = (body ?? '')
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean);

  // Only the non-defaults get a class. Modules saved before these fields
  // existed come back null, which means the defaults: white, and lines.
  const backgroundClass = background === 'grey' ? styles.grey : '';
  const highlightsClass = highlightStyle === 'cards' ? styles.cards : '';
  const imageUrl = strapiMedia(image?.url, baseUrl);
  if (imageUrl) warnMissingAlt(image, 'Text & Highlights image');
  const hasLink = Boolean(link?.linkText && linkDestination(link));

  return (
    <section
      {...trackingRoot}
      className={`${styles.section} ${backgroundClass}`.trim()}
    >
      <div
        className={
          imageUrl ? `${styles.inner} ${styles.withImage}` : styles.inner
        }
      >
        {/* A photo takes the left column (sprint-06 hifi_monsterhardware.html);
            everything else then stacks in the right one, by CSS. */}
        {imageUrl ? (
          <img
            src={imageUrl}
            srcSet={strapiSrcSet(image, baseUrl)}
            sizes="(max-width: 1099px) 95vw, 660px"
            alt={image.alternativeText ?? ''}
            width={image.width}
            height={image.height}
            className={styles.photo}
            loading="lazy"
            decoding="async"
            data-reveal="left"
          />
        ) : null}
        <div className={styles.copy}>
          {eyebrow ? (
            <p className={styles.eyebrow} data-reveal style={{'--reveal-i': 0}}>
              {eyebrow}
            </p>
          ) : null}

          <h2 className={styles.heading} data-reveal style={{'--reveal-i': 0}}>
            {heading}
          </h2>

          {paragraphs.length > 0 ? (
            <div className={styles.body} data-reveal style={{'--reveal-i': 1}}>
              {paragraphs.map((para, i) => (
                <p key={`para-${i}`}>{para}</p>
              ))}
            </div>
          ) : null}

          {takeaway ? (
            <p className={styles.takeaway} data-reveal style={{'--reveal-i': 2}}>
              {takeaway}
            </p>
          ) : null}

          {bullets.length > 0 ? (
            /*
             * `role="list"` is not redundant. The red dot is drawn by a
             * pseudo-element rather than a marker, so `list-style: none` is
             * required — and that silently strips list semantics in Safari.
             * The role puts them back.
             */
            <ul
              className={styles.bullets}
              role="list"
              data-reveal
              style={{'--reveal-i': 2}}
            >
              {bullets.map((item, i) => (
                <li className={styles.bullet} key={item.id ?? i}>
                  {item.label}
                </li>
              ))}
            </ul>
          ) : null}
        </div>

        {highlights.length > 0 ? (
          <div className={`${styles.highlights} ${highlightsClass}`.trim()}>
            {highlights.map((item, i) => (
              <div
                className={styles.highlight}
                key={item.id ?? i}
                data-reveal
                style={{'--reveal-i': i + 3}}
              >
                <h3 className={styles.highlightLabel}>{item.label}</h3>
                {item.body ? (
                  <p className={styles.highlightBody}>{item.body}</p>
                ) : null}
              </div>
            ))}
          </div>
        ) : null}

        {hasLink ? (
          <div className={styles.linkRow}>
            <CmsLink link={link} className={styles.link} trackRole="link">
              {link.linkText}
              <UiIcon name="chevron" className={styles.linkIcon} />
            </CmsLink>
          </div>
        ) : null}
      </div>
    </section>
  );
}

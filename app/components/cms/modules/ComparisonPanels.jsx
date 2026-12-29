import CmsLink from '~/components/cms/CmsLink';
import RaisedMarks from '~/components/cms/RaisedMarks';
import ModelViewer from '~/components/three/ModelViewer';
import UiIcon from '~/components/icons/UiIcon';
import {linkDestination} from '~/lib/cms-links';
import {strapiMedia, strapiSrcSet, warnMissingAlt} from '~/lib/strapi-media';
import {useTrackingRoot} from '~/lib/tracking';
import styles from './ComparisonPanels.module.css';

/**
 * Comparison Panels module — sprint-06 hifi_monsterhardware.html, "Why a
 * Pitotless Nozzle® instead of a pitot tube".
 *
 * Two options side by side in one frame: the left one grey with a cross
 * beside each point, the right one navy with ticks. Each can have a 3D model
 * over its text that the visitor can turn, or a picture, which also stands in
 * for the model where 3D isn't available.
 *
 * @param {{
 *   data: {
 *     heading?: string,
 *     headerLink?: object | null,
 *     leftPanel?: object | null,
 *     rightPanel?: object | null,
 *   },
 *   baseUrl?: string,
 * }} props
 */
export default function ComparisonPanels({data, baseUrl}) {
  const trackingRoot = useTrackingRoot();
  const {heading, headerLink, leftPanel, rightPanel} = data ?? {};
  if (!heading) return null;
  const hasLink = Boolean(headerLink?.linkText && linkDestination(headerLink));

  return (
    <section {...trackingRoot} className={styles.section}>
      <div className={styles.inner}>
        <div className={styles.head} data-reveal style={{'--reveal-i': 0}}>
          <h2 className={styles.heading}>
            <RaisedMarks text={heading} />
          </h2>
          {hasLink ? (
            <CmsLink
              link={headerLink}
              className={styles.headerLink}
              trackRole="header-link"
            >
              {headerLink.linkText}
              <UiIcon name="chevron" className={styles.headerLinkIcon} />
            </CmsLink>
          ) : null}
        </div>

        <div className={styles.panels} data-reveal style={{'--reveal-i': 1}}>
          <Panel panel={leftPanel} baseUrl={baseUrl} />
          <Panel panel={rightPanel} baseUrl={baseUrl} recommended />
        </div>
      </div>
    </section>
  );
}

/**
 * @param {{
 *   panel?: {
 *     heading?: string,
 *     image?: {url?: string, alternativeText?: string, width?: number, height?: number} | null,
 *     model?: 'handheld-pitot' | 'pitotless-nozzle' | null,
 *     points?: Array<{id: number, title: string, description?: string}>,
 *   } | null,
 *   baseUrl?: string,
 *   recommended?: boolean,
 * }} props
 */
function Panel({panel, baseUrl, recommended = false}) {
  if (!panel?.heading) return null;
  const {heading, image, model} = panel;
  const points = (panel.points ?? []).filter((point) => point?.title);
  const imageUrl = strapiMedia(image?.url, baseUrl);
  if (imageUrl) warnMissingAlt(image, 'Comparison Panels image');
  const picture = imageUrl ? (
    <img
      src={imageUrl}
      srcSet={strapiSrcSet(image, baseUrl)}
      sizes="(max-width: 899px) 95vw, 670px"
      alt={image.alternativeText ?? ''}
      width={image.width}
      height={image.height}
      className={styles.image}
      loading="lazy"
      decoding="async"
    />
  ) : null;

  return (
    <div
      className={
        recommended ? `${styles.panel} ${styles.recommended}` : styles.panel
      }
    >
      {model ? (
        <div className={styles.media}>
          <ModelViewer
            model={model}
            label={`3D model: ${heading}`}
            trackRole={recommended ? 'right-model' : 'left-model'}
          >
            {picture}
          </ModelViewer>
        </div>
      ) : (
        picture
      )}
      <div className={styles.text}>
        <h3 className={styles.panelHeading}>
          <RaisedMarks text={heading} />
        </h3>
        {points.length > 0 ? (
          // role="list": list-style: none strips list semantics in Safari.
          <ul className={styles.points} role="list">
            {points.map((point, i) => (
              <li key={point.id ?? i} className={styles.point}>
                {/* Decorative: each point says whether it's good or bad. */}
                <span className={styles.mark}>
                  <UiIcon name={recommended ? 'check' : 'close'} size={14} />
                </span>
                <div>
                  <p className={styles.pointTitle}>{point.title}</p>
                  {point.description ? (
                    <p className={styles.pointBody}>{point.description}</p>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        ) : null}
      </div>
    </div>
  );
}

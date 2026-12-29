import {useId} from 'react';
import {Link, useSearchParams} from 'react-router';
import coverUrl from '~/assets/download-cover.jpg';
import RaisedMarks from '~/components/cms/RaisedMarks';
import RichCopy from '~/components/cms/RichCopy';
import {DOWNLOAD_CATEGORY_PARAM, fileDetails} from '~/lib/downloads';
import {strapiMedia, strapiSrcSet} from '~/lib/strapi-media';
import {useTrackId, useTrackingRoot} from '~/lib/tracking';
import {useDetailsAnimation} from '~/lib/use-details-animation';
import styles from './DownloadLibrary.module.css';

/**
 * Download Library module — sprint-06 hifi_flowchartsdownloads.html, the
 * filters and every band of files under them.
 *
 * Nothing is picked in the module: the route loader fetches the whole library
 * (lib/downloads.js getModuleDownloads) and hands it down as
 * `downloadLibrary` — sections (the bands, and the filters), each with groups
 * (rows that open), each with its downloads.
 *
 * The filter lives in the URL (?category=user-guides), so Back undoes it and
 * another page can link straight to one kind of file. The buttons are links,
 * so they work before the page's script loads; after that the routes skip
 * their loader for them (lib/module-filters), and a change is instant. A
 * section the filter leaves out is hidden rather than removed, so the rows a
 * visitor opened are still open when they come back to it.
 *
 * Files open in a new tab, as on the old site: a PDF viewer has its own save
 * button, and the page is still there afterwards.
 *
 * @param {{
 *   data: {heading?: string},
 *   downloadLibrary?: Awaited<ReturnType<typeof import('~/lib/downloads').getModuleDownloads>>,
 *   baseUrl?: string,
 * }} props
 */
export default function DownloadLibrary({data, downloadLibrary, baseUrl}) {
  const trackingRoot = useTrackingRoot();
  const trackId = useTrackId();
  const filterLabelId = useId();
  const [searchParams] = useSearchParams();

  if (!downloadLibrary || downloadLibrary.total === 0) return null;
  const {sections, total} = downloadLibrary;
  const heading = data?.heading?.trim();

  // The filter, read from the URL; anything that isn't a real section is All.
  const wanted = searchParams.get(DOWNLOAD_CATEGORY_PARAM);
  const active = sections.find((s) => s.slug === wanted) ?? null;
  const files = active ? active.files : total;

  /** The search string for a filter, other params kept. */
  const searchFor = (slug) => {
    const params = new URLSearchParams(searchParams);
    if (slug) params.set(DOWNLOAD_CATEGORY_PARAM, slug);
    else params.delete(DOWNLOAD_CATEGORY_PARAM);
    const query = params.toString();
    return query ? `?${query}` : '';
  };

  const filters = [
    {slug: null, name: 'All'},
    ...sections.map(({slug, name}) => ({slug, name})),
  ];

  return (
    <div {...trackingRoot} className={styles.library}>
      <div className={styles.inner}>
        <div className={styles.filters}>
          <div>
            {heading ? (
              <h2 className={styles.heading}>
                <RaisedMarks text={heading} />
              </h2>
            ) : null}
            {sections.length > 1 ? (
              <>
                <p id={filterLabelId} className={styles.filterLabel}>
                  Filter by type
                </p>
                <ul className={styles.chips} aria-labelledby={filterLabelId}>
                  {filters.map(({slug, name}) => (
                    <li key={slug ?? 'all'}>
                      <Link
                        to={{search: searchFor(slug)}}
                        preventScrollReset
                        className={styles.chip}
                        aria-current={
                          (active?.slug ?? null) === slug ? 'true' : undefined
                        }
                        data-track-id={trackId(`filter-${slug ?? 'all'}`)}
                      >
                        {name}
                      </Link>
                    </li>
                  ))}
                </ul>
              </>
            ) : null}
          </div>
          {/* Announced whole, so a screen reader hears what a filter did. The
              filter's name makes sure there's a change to announce when two
              filters hold the same number of files. */}
          <p className={styles.count} aria-live="polite" aria-atomic="true">
            {files} {files === 1 ? 'file' : 'files'}
            <span className="sr-only">, {active?.name ?? 'All'}</span>
          </p>
        </div>
      </div>

      {sections.map((section, i) => (
        <Section
          key={section.slug}
          section={section}
          hidden={Boolean(active) && active !== section}
          /* White, grey, white… down the page; a section on its own is white. */
          grey={!active && i % 2 === 1}
          baseUrl={baseUrl}
        />
      ))}
    </div>
  );
}

/**
 * One band: heading, copy, the groups, and an optional line under them.
 */
function Section({section, hidden, grey, baseUrl}) {
  const headingId = useId();
  const {heading, body, footnote, countLabel, files, groups} = section;

  return (
    <section
      className={`${styles.band} ${grey ? styles.grey : ''}`.trim()}
      aria-labelledby={headingId}
      hidden={hidden}
    >
      <div className={styles.inner}>
        <div className={styles.bandHead}>
          <h2 id={headingId} className={styles.heading}>
            <RaisedMarks text={heading} />
          </h2>
          {countLabel ? (
            <span className={styles.count}>
              {files} {countLabel}
            </span>
          ) : null}
        </div>
        <RichCopy html={body} className={styles.body} />
        <div className={styles.groups}>
          {groups.map((group, i) => (
            <Group
              key={group.slug}
              group={group}
              open={i === 0}
              baseUrl={baseUrl}
            />
          ))}
        </div>
        <RichCopy html={footnote} className={styles.footnote} />
      </div>
    </section>
  );
}

/**
 * A row that opens to its cards: a native <details>, so it works without
 * script and the browser's own find-in-page can open it.
 */
function Group({group, open, baseUrl}) {
  const trackId = useTrackId();
  const {detailsRef, panelRef, onSummaryClick} = useDetailsAnimation();
  const {slug, heading, coverLabel, downloads} = group;

  return (
    <details ref={detailsRef} className={styles.group} open={open}>
      <summary
        className={styles.summary}
        onClick={onSummaryClick}
        data-track-id={trackId(`group-${slug}`)}
      >
        <h3 className={styles.groupTitle}>
          {heading} ({downloads.length})
        </h3>
        {/* Decorative: <details> announces its own state. */}
        <span className={styles.toggle} aria-hidden="true">
          <svg width="12" height="12" viewBox="0 0 12 12" focusable="false">
            <line className={styles.toggleBar} x1="6" y1="1" x2="6" y2="11" />
            <line x1="1" y1="6" x2="11" y2="6" />
          </svg>
        </span>
      </summary>
      <div ref={panelRef} className={styles.panel}>
        <ul className={styles.grid}>
          {downloads.map((download) => (
            <li key={download.documentId ?? download.slug}>
              <DownloadCard
                download={download}
                coverLabel={coverLabel}
                baseUrl={baseUrl}
              />
            </li>
          ))}
        </ul>
      </div>
    </details>
  );
}

/**
 * One download. With a single file the whole card is the link; with a GPM and
 * an LPM chart the card holds a button for each.
 */
function DownloadCard({download, coverLabel, baseUrl}) {
  const trackId = useTrackId();
  const {name, slug, file, lpmFile} = download;
  const pair = Boolean(file?.url && lpmFile?.url);

  if (pair) {
    const units = [
      {unit: 'GPM', upload: file},
      {unit: 'LPM', upload: lpmFile},
    ];
    return (
      <div className={styles.card}>
        <Cover image={download.image} label={coverLabel} baseUrl={baseUrl} />
        <div className={`${styles.cardText} ${styles.withUnits}`}>
          <p className={styles.name}>{name}</p>
          <div className={styles.units}>
            {units.map(({unit, upload}) => (
              <a
                key={unit}
                href={strapiMedia(upload.url, baseUrl)}
                target="_blank"
                rel="noopener noreferrer"
                className={styles.unit}
                data-track-id={trackId(`download-${slug}-${unit}`)}
              >
                <span className="sr-only">{name}, </span>
                <span className={styles.unitName}>{unit}</span>{' '}
                <strong className={styles.action}>Download</strong>{' '}
                <span className={styles.details}>{fileDetails(upload)}</span>
                <span className="sr-only"> (opens in a new tab)</span>
              </a>
            ))}
          </div>
        </div>
      </div>
    );
  }

  const upload = file?.url ? file : lpmFile;
  const details = fileDetails(upload);
  return (
    <a
      href={strapiMedia(upload.url, baseUrl)}
      target="_blank"
      rel="noopener noreferrer"
      className={`${styles.card} ${styles.linked}`}
      data-track-id={trackId(`download-${slug}`)}
    >
      <Cover image={download.image} label={coverLabel} baseUrl={baseUrl} />
      <span className={styles.cardText}>
        <span className={styles.name}>{name}</span>{' '}
        <span className={styles.details}>
          <strong className={styles.action}>Download</strong>
          {details ? ` · ${details}` : null}
        </span>
        <span className="sr-only"> (opens in a new tab)</span>
      </span>
    </a>
  );
}

/**
 * The top of a card: the product photo, or the branded cover with the group's
 * word on it ("Catalog"). The photo's alt is empty on purpose: the card's name
 * is right under it, and one photo can serve several sizes, so its own alt
 * would name the wrong one. The word is read out: it's what tells the Dechlor
 * Demon brochure from the Dechlor Demon user guide in a list of links.
 */
function Cover({image, label, baseUrl}) {
  const url = strapiMedia(image?.url, baseUrl);
  if (url) {
    return (
      <span className={styles.media}>
        <img
          src={url}
          srcSet={strapiSrcSet(image, baseUrl)}
          sizes="(max-width: 599px) 90vw, (max-width: 899px) 45vw, 320px"
          alt=""
          width={image.width}
          height={image.height}
          className={styles.image}
          loading="lazy"
          decoding="async"
        />
      </span>
    );
  }
  return (
    <span className={`${styles.media} ${styles.cover}`}>
      <img
        src={coverUrl}
        alt=""
        width="800"
        height="600"
        className={styles.image}
        loading="lazy"
        decoding="async"
      />
      {label ? <span className={styles.coverLabel}>{label}</span> : null}
    </span>
  );
}

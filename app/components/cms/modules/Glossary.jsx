import {useRef} from 'react';
import CmsLink from '~/components/cms/CmsLink';
import UiIcon from '~/components/icons/UiIcon';
import {JsonLd} from '~/components/JsonLd';
import {linkDestination} from '~/lib/cms-links';
import {noteBodyHtml} from '~/lib/cms-note';
import {LETTERS, OTHER, termAnchor} from '~/lib/glossary';
import {glossaryJsonLd} from '~/lib/seo';
import {showWholeLink} from '~/lib/show-whole-link';
import {useTrackId, useTrackingRoot} from '~/lib/tracking';
import {useSectionInView} from '~/lib/use-section-in-view';
import styles from './Glossary.module.css';

/**
 * Glossary module — sprint-06 hifi_flowtestingterminology.html, the letters
 * and the terms under them.
 *
 * Nothing is picked in the module: the route loader fetches every term
 * (lib/glossary.js getModuleGlossary), sorted and grouped by letter, and hands
 * them down as `glossary`.
 *
 * "Jump to letter" stays on screen while the terms scroll under it, and the
 * letter being read stays filled in, as it is under the pointer. A letter
 * with no terms is shown greyed, as drawn, but it isn't a link and a screen
 * reader skips it. The links go through CmsLink, as every same-page jump on
 * the site: useHashScroll lands the letter under the bar and moves focus to it.
 *
 * Every term has an id (termAnchor), so any page can link straight to one.
 *
 * @param {{
 *   data: {heading?: string},
 *   glossary?: Awaited<ReturnType<typeof import('~/lib/glossary').getModuleGlossary>>,
 * }} props
 */
export default function Glossary({data, glossary}) {
  const trackingRoot = useTrackingRoot();
  const heading = data?.heading?.trim();
  const barRef = useRef(null);
  const current = useSectionInView(
    barRef,
    (glossary ?? []).map(({letter}) => letterAnchor(letter)),
    0, // some letters hold a single short term
  );

  if (!heading || !glossary?.length) return null;

  const withTerms = new Set(glossary.map(({letter}) => letter));
  const letters = withTerms.has(OTHER) ? [...LETTERS, OTHER] : LETTERS;

  return (
    <section {...trackingRoot} className={styles.section}>
      <JsonLd
        data={glossaryJsonLd({
          name: 'Flow Testing Glossary',
          terms: glossary.flatMap(({terms}) => terms),
        })}
      />

      <nav
        ref={barRef}
        className={styles.bar}
        data-sticky-bar=""
        aria-label="Jump to letter"
      >
        <div className={styles.inner}>
          {/* The nav's own name, drawn. */}
          <p className={styles.barLabel} aria-hidden="true">
            Jump to letter
          </p>
          {/* role="list": list-style: none strips list semantics in Safari. */}
          <ul className={styles.letters} role="list" onFocus={showWholeLink}>
            {letters.map((letter) =>
              withTerms.has(letter) ? (
                <li key={letter} className={styles.letterItem}>
                  <CmsLink
                    link={{
                      linkText: letter,
                      linkUrl: `#${letterAnchor(letter)}`,
                    }}
                    className={styles.letter}
                    inView={letterAnchor(letter) === current}
                    trackRole={letterAnchor(letter)}
                  />
                </li>
              ) : (
                <li
                  key={letter}
                  className={`${styles.letterItem} ${styles.noTerms}`}
                  aria-hidden="true"
                >
                  <span className={styles.letter}>{letter}</span>
                </li>
              ),
            )}
          </ul>
        </div>
      </nav>

      <div className={styles.inner}>
        <h2 className={styles.heading}>{heading}</h2>
        {glossary.map(({letter, terms}) => (
          <div key={letter} id={letterAnchor(letter)} className={styles.group}>
            <h3 className={styles.groupLetter}>
              <span aria-hidden="true">{letter}</span>
              <span className="sr-only">
                {letter === OTHER
                  ? 'Other terms'
                  : `Terms beginning with ${letter}`}
              </span>
            </h3>
            <dl className={styles.terms}>
              {terms.map((term) => (
                <Term key={term.documentId ?? term.slug} term={term} />
              ))}
            </dl>
          </div>
        ))}
      </div>
    </section>
  );
}

/** @param {string} letter */
function letterAnchor(letter) {
  return letter === OTHER ? 'letter-other' : `letter-${letter.toLowerCase()}`;
}

/**
 * One term: its name, then what it means — or the term to see instead.
 */
function Term({term: entry}) {
  const trackId = useTrackId();
  const {term, slug, abbreviation, definition, formula, link, seeTerm} = entry;
  const html = noteBodyHtml(definition, {
    trackId: (role) => trackId(`term-${slug}-${role}`),
  });
  const hasLink = Boolean(link?.linkText && linkDestination(link));

  return (
    <div id={termAnchor(entry)} className={styles.term}>
      <dt className={styles.name}>
        <span className={styles.nameText}>{term}</span>
        {abbreviation?.trim() ? (
          <>
            {' '}
            <span className={styles.abbreviation}>({abbreviation.trim()})</span>
          </>
        ) : null}
      </dt>
      <dd className={styles.definition}>
        {html ? (
          <div
            className={`${styles.copy} cms-note-body`}
            dangerouslySetInnerHTML={{__html: html}}
          />
        ) : null}
        {formula?.trim() ? (
          <p className={styles.formula}>{formula.trim()}</p>
        ) : null}
        {seeTerm?.slug ? (
          <p className={styles.copy}>
            <span aria-hidden="true">→ </span>See{' '}
            <CmsLink
              link={{
                linkText: seeTerm.term,
                linkUrl: `#${termAnchor(seeTerm)}`,
              }}
              className={styles.see}
              trackRole={`term-${slug}-see`}
            />
            .
          </p>
        ) : null}
        {hasLink ? (
          <CmsLink
            link={link}
            className={styles.link}
            trackRole={`term-${slug}-link`}
          >
            {link.linkText}
            <UiIcon name="chevron" className={styles.linkIcon} />
          </CmsLink>
        ) : null}
      </dd>
    </div>
  );
}

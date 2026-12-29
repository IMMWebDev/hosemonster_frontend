import CmsLink from '~/components/cms/CmsLink';
import RichCopy from '~/components/cms/RichCopy';
import UiIcon from '~/components/icons/UiIcon';
import {linkDestination} from '~/lib/cms-links';
import {noteBodyHtml} from '~/lib/cms-note';
import {useTrackId, useTrackingRoot} from '~/lib/tracking';
import styles from './TextNote.module.css';

/**
 * Text & Note module — sprint-06 hifi_hydrantflowcalculator.html, "What rated
 * capacity at 20 psi means".
 *
 * A heading over two columns: rich text on the left, and on the right a tinted
 * callout with an orange edge and an optional arrow link. With no callout the
 * text runs the full width.
 *
 * The body is rich text because the design mixes paragraphs with a list whose
 * items open in bold.
 *
 * @param {{
 *   data: {
 *     eyebrow?: string,
 *     heading?: string,
 *     body?: string,
 *     note?: {heading?: string, body?: string} | null,
 *     noteLink?: object | null,
 *     background?: 'white' | 'grey' | null,
 *   },
 * }} props
 */
export default function TextNote({data}) {
  const trackingRoot = useTrackingRoot();
  const trackId = useTrackId();
  const {eyebrow, heading, body, note, noteLink, background} = data ?? {};

  if (!heading) return null;

  const noteHtml = noteBodyHtml(note?.body, {leadIn: note?.heading, trackId});
  const hasLink = Boolean(noteLink?.linkText && linkDestination(noteLink));
  const hasNote = Boolean(noteHtml || hasLink);
  // Only "grey" gets a class; null (the default on older entries) is white.
  const backgroundClass = background === 'grey' ? styles.grey : '';

  return (
    <section
      {...trackingRoot}
      className={`${styles.section} ${backgroundClass}`.trim()}
    >
      <div className={styles.inner}>
        {eyebrow ? (
          <p className={styles.eyebrow} data-reveal style={{'--reveal-i': 0}}>
            {eyebrow}
          </p>
        ) : null}
        <h2 className={styles.heading} data-reveal style={{'--reveal-i': 0}}>
          {heading}
        </h2>

        <div className={hasNote ? `${styles.columns} ${styles.two}` : styles.columns}>
          <RichCopy html={body} data-reveal style={{'--reveal-i': 1}} />

          {hasNote ? (
            <div className={styles.note} data-reveal style={{'--reveal-i': 2}}>
              {noteHtml ? (
                <div
                  className={`${styles.noteBody} cms-note-body`}
                  dangerouslySetInnerHTML={{__html: noteHtml}}
                />
              ) : null}
              {hasLink ? (
                <CmsLink
                  link={noteLink}
                  className={styles.noteLink}
                  trackRole="note-link"
                >
                  {noteLink.linkText}
                  <UiIcon name="chevron" className={styles.noteLinkIcon} />
                </CmsLink>
              ) : null}
            </div>
          ) : null}
        </div>
      </div>
    </section>
  );
}

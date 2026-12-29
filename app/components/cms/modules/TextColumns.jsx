import RichCopy from '~/components/cms/RichCopy';
import {useTrackingRoot} from '~/lib/tracking';
import styles from './TextColumns.module.css';

/**
 * Text Columns module — sprint-06 hifi_pumptesthosecalculator.html, "How
 * friction loss affects fire hose flow" beside "Why one hose is never enough".
 *
 * Two or three short explanations side by side, each with its own heading and
 * rich text. They share the row equally and stack from tablet down.
 *
 * @param {{
 *   data: {
 *     columns?: Array<{id?: number, heading?: string, body?: string}>,
 *     background?: 'white' | 'grey' | null,
 *   },
 * }} props
 */
export default function TextColumns({data}) {
  const trackingRoot = useTrackingRoot();
  const {columns = [], background} = data ?? {};
  const visible = columns.filter((column) => column?.heading);
  if (visible.length === 0) return null;

  // Only "grey" gets a class; null is white.
  const backgroundClass = background === 'grey' ? styles.grey : '';

  return (
    <section
      {...trackingRoot}
      className={`${styles.section} ${backgroundClass}`.trim()}
    >
      <div className={styles.inner} style={{'--cols': Math.min(visible.length, 3)}}>
        {visible.map((column, i) => (
          <div
            key={column.id ?? column.heading}
            className={styles.column}
            data-reveal
            style={{'--reveal-i': i}}
          >
            <h2 className={styles.heading}>{column.heading}</h2>
            <RichCopy html={column.body} />
          </div>
        ))}
      </div>
    </section>
  );
}

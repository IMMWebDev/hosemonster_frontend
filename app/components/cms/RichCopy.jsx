import styles from './RichCopy.module.css';

/**
 * A module's rich-text body: CKEditor's paragraphs, lists, bold and links in
 * the site's section-copy style, with the orange dot on bullets. Authored by
 * trusted internal editors and rendered as-is, the same policy as the WYSIWYG
 * module, which is the one for a whole page of long-form copy.
 *
 * @param {{html?: string | null} & import('react').HTMLAttributes<HTMLDivElement>} props
 *   Anything besides `html` (data-reveal, style) goes on the wrapper.
 */
export default function RichCopy({html, className = '', ...rest}) {
  if (!html) return null;
  return (
    <div
      {...rest}
      className={`${styles.copy} ${className}`.trim()}
      dangerouslySetInnerHTML={{__html: html}}
    />
  );
}

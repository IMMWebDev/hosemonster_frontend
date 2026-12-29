import CmsLink from '~/components/cms/CmsLink';
import {showWholeLink} from '~/lib/show-whole-link';
import {slugify, useTrackingRoot} from '~/lib/tracking';
import styles from './JumpBar.module.css';

/**
 * Jump Bar module — sprint-06 hifi_nfpacompliance.html, the red bar of links
 * to the page's own sections, which stays on screen while the reader scrolls.
 *
 * Each link names a module by its Tracking ID, the same as a blog post's "On
 * this page" list. BlockManager hands down `anchors`, the HTML id behind each
 * name on the page (moduleAnchors in lib/tracking); a link to a module that
 * isn't there is left out rather than going nowhere, and with none left
 * there's no bar.
 *
 * The links go through CmsLink, as every same-page jump on the site: it keeps
 * the query string, and useHashScroll lands the section under the bar and
 * moves focus to it.
 *
 * @param {{
 *   data: {links?: Array<{id: number, label?: string, moduleTrackingId?: string}>},
 *   anchors?: Map<string, string>,
 * }} props
 */
export default function JumpBar({data, anchors}) {
  const trackingRoot = useTrackingRoot();
  const links = (data?.links ?? [])
    .map(({id, label, moduleTrackingId}) => ({
      key: id,
      label: label?.trim(),
      anchor: anchors?.get(slugify(moduleTrackingId)),
    }))
    .filter(({label, anchor}) => label && anchor);

  if (links.length === 0) return null;

  return (
    <nav {...trackingRoot} className={styles.bar} aria-label="On this page">
      {/* role="list": list-style: none strips list semantics in Safari. */}
      <ul className={styles.list} role="list" onFocus={showWholeLink}>
        {links.map(({key, label, anchor}, i) => (
          <li key={key ?? anchor} className={styles.item}>
            <CmsLink
              link={{linkText: label, linkUrl: `#${anchor}`}}
              className={styles.link}
              trackRole={`jump-${i + 1}`}
            />
          </li>
        ))}
      </ul>
    </nav>
  );
}

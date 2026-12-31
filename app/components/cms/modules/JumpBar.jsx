import {useEffect, useId, useRef, useState} from 'react';
import CmsLink from '~/components/cms/CmsLink';
import UiIcon from '~/components/icons/UiIcon';
import {showWholeLink} from '~/lib/show-whole-link';
import {slugify, useTrackId, useTrackingRoot} from '~/lib/tracking';
import {useSectionInView} from '~/lib/use-section-in-view';
import styles from './JumpBar.module.css';

/**
 * Jump Bar module — sprint-06 hifi_nfpacompliance.html, the red bar of links
 * to the page's own sections, which stays on screen while the reader scrolls.
 * The section being read is underlined.
 *
 * On phones and tablets, where the links don't fit side by side, the bar is a
 * button that names the section being read and opens the list under it.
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
  const trackId = useTrackId();
  const listId = useId();
  const barRef = useRef(null);
  const buttonRef = useRef(null);
  const [open, setOpen] = useState(false);

  const links = (data?.links ?? [])
    .map(({id, label, moduleTrackingId}) => ({
      key: id,
      label: label?.trim(),
      anchor: anchors?.get(slugify(moduleTrackingId)),
    }))
    .filter(({label, anchor}) => label && anchor);
  const current = useSectionInView(
    barRef,
    links.map(({anchor}) => anchor),
  );

  // Open: a press anywhere else closes it, and so does Escape. On the way up:
  // a finger that turns out to be scrolling the page never gets there.
  useEffect(() => {
    if (!open) return undefined;
    // Opened while the bar is still low on the screen: bring it to the top, so
    // there's room for the list under it.
    const bar = barRef.current;
    const list = bar.querySelector('ul').getBoundingClientRect();
    if (list.bottom > window.innerHeight) {
      window.scrollBy({top: bar.getBoundingClientRect().top});
    }
    const onPointerUp = (event) => {
      if (!barRef.current?.contains(event.target)) setOpen(false);
    };
    const onKeyDown = (event) => {
      if (event.key !== 'Escape') return;
      setOpen(false);
      buttonRef.current?.focus();
    };
    document.addEventListener('pointerup', onPointerUp);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerup', onPointerUp);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  if (links.length === 0) return null;

  // The first, if two links go to the same section.
  const currentIndex = links.findIndex(({anchor}) => anchor === current);

  return (
    <nav
      {...trackingRoot}
      ref={barRef}
      className={styles.bar}
      data-sticky-bar=""
      aria-label="On this page"
      // Tabbing out of the open list closes it.
      onBlur={({currentTarget, relatedTarget}) => {
        if (relatedTarget && !currentTarget.contains(relatedTarget)) {
          setOpen(false);
        }
      }}
    >
      <button
        ref={buttonRef}
        type="button"
        className={styles.toggle}
        aria-expanded={open}
        aria-controls={listId}
        onClick={() => setOpen(!open)}
        data-track-id={trackId('menu')}
      >
        <span className={styles.toggleText}>
          <span className={styles.toggleHint}>On This Page</span>
          <span className={styles.toggleLabel}>
            {links[currentIndex]?.label ?? 'Choose a Section'}
          </span>
        </span>
        <UiIcon name="chevron" className={styles.chevron} />
      </button>
      {/* role="list": list-style: none strips list semantics in Safari. */}
      <ul
        id={listId}
        className={`${styles.list} ${open ? styles.open : ''}`.trim()}
        role="list"
        onFocus={showWholeLink}
      >
        {links.map(({key, label, anchor}, i) => (
          <li key={key ?? anchor} className={styles.item}>
            <CmsLink
              link={{linkText: label, linkUrl: `#${anchor}`}}
              className={styles.link}
              inView={i === currentIndex}
              onClick={() => setOpen(false)}
              trackRole={`jump-${i + 1}`}
            />
          </li>
        ))}
      </ul>
    </nav>
  );
}

import {useEffect} from 'react';

/**
 * Page Down, Page Up and Space move the page by a screen, less a few lines so
 * the reader can find their place. The browser counts the whole screen, but
 * the site header and a sticky bar (`data-sticky-bar`: the Jump Bar, the
 * Glossary's letters) cover the top of it, and the lines behind them would go
 * by unread.
 *
 * `scroll-padding-top` is how a page tells the browser about that. Safari
 * doesn't look at it here, but does allow for anything `position: fixed` across
 * the top of the screen, so it gets an empty box of the same height instead.
 *
 * Either is there only while one of these keys is being handled. The padding
 * would otherwise be added to every scroll-margin-top on the site, and each
 * jump would stop short. The browser still does the scrolling, so a key that
 * means something else where it was pressed (a space in a form field) is
 * unaffected.
 *
 * Called once, in PageLayout.
 */
export function usePagingKeys() {
  useEffect(() => {
    const root = document.documentElement;
    const isSafari = 'GestureEvent' in window; // on a Mac, iPhone or iPad
    const box = document.createElement('div');
    box.style.cssText =
      'position: fixed; inset: 0 0 auto; pointer-events: none';
    let timer = 0;

    const clear = () => {
      window.clearTimeout(timer);
      root.style.removeProperty('scroll-padding-top');
      box.remove();
    };
    const onKeyDown = (event) => {
      const up = isPagingUp(event);
      if (up === null) return;
      const height = `${coveredHeight(up)}px`;
      if (isSafari) {
        box.style.height = height;
        document.body.append(box);
        box.getBoundingClientRect(); // lays it out, or it isn't counted yet
      } else {
        root.style.scrollPaddingTop = height;
      }
      // The scroll is worked out as soon as this event's listeners are done —
      // or, for Safari's Page Up and Page Down, a moment later.
      window.clearTimeout(timer);
      timer = window.setTimeout(clear, isSafari ? 200 : 0);
    };

    window.addEventListener('keydown', onKeyDown, {capture: true});
    return () => {
      window.removeEventListener('keydown', onKeyDown, {capture: true});
      clear();
    };
  }, []);
}

/**
 * @param {KeyboardEvent} event
 * @returns {boolean | null} null if it isn't one of these keys
 */
function isPagingUp({key, shiftKey, altKey}) {
  if (key === 'PageUp') return true;
  if (key === 'PageDown') return false;
  if (key === ' ') return shiftKey;
  // Option with an arrow is a Mac's Page Up and Page Down.
  if (altKey && key === 'ArrowUp') return true;
  if (altKey && key === 'ArrowDown') return false;
  return null;
}

/**
 * What will be covering the top of the screen after the move, in pixels. The
 * site header slides away on the way down, unless it holds the focus, and
 * comes back on the way up (use-header-scroll.js).
 *
 * @param {boolean} up
 */
function coveredHeight(up) {
  const bar = document.querySelector('[data-sticky-bar]')?.offsetHeight ?? 0;
  if (!up && !document.querySelector('[data-site-header]:focus-within')) {
    return bar;
  }
  const nav = getComputedStyle(document.documentElement).getPropertyValue(
    '--header-nav-h',
  );
  return bar + (parseFloat(nav) || 81);
}

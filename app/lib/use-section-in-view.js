import {useEffect, useRef, useState} from 'react';
import {useLocation, useNavigationType} from 'react-router';
import {findHashTarget, SETTLE_MS, STOP_EVENTS} from '~/lib/use-hash-scroll';

/**
 * Which of a page's sections the reader is in, for a sticky bar that links to
 * them: the last one whose top has passed a line below the bar. Anything
 * between two sections counts as the first of them; past the end of the last
 * one, or above the first, it's null.
 *
 * A jump — a click on the bar, or on any link into a section — answers with
 * where it's going from the start, not with everything it scrolls past.
 *
 * Measured on scroll rather than with an IntersectionObserver: the line moves
 * with the site header, which slides away, and an observer's margins can't.
 *
 * @param {import('react').RefObject<HTMLElement | null>} barRef
 * @param {string[]} ids the sections' HTML ids, in page order
 * @param {number} [lead] how far below the bar the line is, as a share of the
 *   screen left under it. 0 for sections shorter than that: jumping to one has
 *   to leave it the one in view, not the next.
 * @returns {string | null}
 */
export function useSectionInView(barRef, ids, lead = 0.25) {
  const location = useLocation();
  const navigationType = useNavigationType();
  const [current, setCurrent] = useState(null);
  const jumping = useRef(false);
  const key = ids.join(' ');

  useEffect(() => {
    let frame = 0;
    const measure = () => {
      frame = 0;
      if (!jumping.current) setCurrent(findSection(barRef.current, key, lead));
    };
    const schedule = () => {
      frame ||= requestAnimationFrame(measure);
    };

    measure();
    const bar = barRef.current;
    window.addEventListener('scroll', schedule, {passive: true});
    window.addEventListener('scrollend', schedule);
    window.addEventListener('resize', schedule);
    // The bar is still sliding into the site header's place as a scroll ends.
    bar?.addEventListener('transitionend', schedule);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('scrollend', schedule);
      window.removeEventListener('resize', schedule);
      bar?.removeEventListener('transitionend', schedule);
    };
  }, [barRef, key, lead]);

  // A jump. useHashScroll does the scrolling, from an effect further up the
  // tree, so it starts from wherever this one leaves the page. Back, Forward
  // and a fresh load are a POP: they're measured like any other scroll.
  useEffect(() => {
    if (navigationType === 'POP' || !location.hash) return undefined;
    const target = findHashTarget(location.hash);
    const section = target && getSections(key).find((s) => s.contains(target));
    if (!section) return undefined;

    jumping.current = true;
    setCurrent(section.id);

    // A long way off: go straight to a screen short of it and scroll the rest.
    const screen = window.innerHeight;
    const distance = target.getBoundingClientRect().top;
    if (Math.abs(distance) > 3 * screen) {
      window.scrollBy({
        top: distance - Math.sign(distance) * screen,
        behavior: 'instant',
      });
    }

    let frame = 0;
    let lastY = -1;
    let framesAtRest = 0;
    const cleanUp = () => {
      jumping.current = false;
      cancelAnimationFrame(frame);
      window.clearTimeout(timer);
      STOP_EVENTS.forEach((type) =>
        window.removeEventListener(type, finish, {capture: true}),
      );
    };
    const finish = () => {
      cleanUp();
      setCurrent(findSection(barRef.current, key, lead));
    };
    const tick = () => {
      framesAtRest = window.scrollY === lastY ? framesAtRest + 1 : 0;
      lastY = window.scrollY;
      const arrived =
        framesAtRest > 10 &&
        findSection(barRef.current, key, lead) === section.id;
      if (arrived) finish();
      else frame = requestAnimationFrame(tick);
    };

    // Until it lands, or the visitor takes over.
    const timer = window.setTimeout(finish, SETTLE_MS);
    STOP_EVENTS.forEach((type) =>
      window.addEventListener(type, finish, {passive: true, capture: true}),
    );
    frame = requestAnimationFrame(tick);
    return cleanUp;
  }, [location, navigationType, barRef, key, lead]);

  // The pointer stays on a link after clicking it, and its hover style would
  // too, looking like a second current section. `data-clicked` tells the bar's
  // stylesheet to drop it until the pointer is moved off the link. Not on
  // pointerleave: the bar slides with the site header, out from under a pointer
  // that hasn't moved and back again.
  useEffect(() => {
    const bar = barRef.current;
    let clicked = null;
    const release = () => {
      delete clicked?.dataset.clicked;
      clicked = null;
      document.removeEventListener('pointermove', onMove);
    };
    const onMove = ({target, movementX, movementY}) => {
      if ((movementX || movementY) && !clicked?.contains(target)) release();
    };
    const onClick = ({target}) => {
      release();
      const link = target.closest('a');
      if (!link?.matches(':hover')) return;
      clicked = link;
      link.dataset.clicked = '';
      document.addEventListener('pointermove', onMove, {passive: true});
    };
    bar?.addEventListener('click', onClick);
    return () => {
      release();
      bar?.removeEventListener('click', onClick);
    };
  }, [barRef, key]);

  // Where the bar's links scroll sideways, the current one stays on screen.
  // Only the row moves: scrollIntoView could move the page too.
  useEffect(() => {
    const link = barRef.current?.querySelector('[aria-current="location"]');
    const row = link?.closest('ul');
    if (!row || row.scrollWidth <= row.clientWidth) return;
    const {left, width} = link.getBoundingClientRect();
    const box = row.getBoundingClientRect();
    row.scrollBy({
      left: left + width / 2 - (box.left + box.width / 2),
      behavior: matchMedia('(prefers-reduced-motion: reduce)').matches
        ? 'auto'
        : 'smooth',
    });
  }, [barRef, current]);

  return current;
}

/** @param {string} key the sections' ids, joined by spaces */
function getSections(key) {
  return key
    .split(' ')
    .map((id) => document.getElementById(id))
    .filter(Boolean)
    .sort((a, b) =>
      a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1,
    );
}

/**
 * The id of the section at the line, as things stand.
 *
 * @param {HTMLElement | null} bar
 * @param {string} key
 * @param {number} lead
 * @returns {string | null}
 */
function findSection(bar, key, lead) {
  if (!bar) return null;
  const sections = getSections(key);
  // Where the bar sticks, not where it is: it may not have got there yet.
  const stuck = parseFloat(getComputedStyle(bar).top) + bar.offsetHeight;
  // The 8px: a jump can stop a pixel or so short.
  const line = stuck + 8 + (window.innerHeight - stuck) * lead;
  const passed = sections.filter(
    (section) => section.getBoundingClientRect().top <= line,
  );
  const section = passed.at(-1);
  if (!section) return null;
  const over =
    passed.length === sections.length &&
    section.getBoundingClientRect().bottom <= stuck;
  return over ? null : section.id;
}

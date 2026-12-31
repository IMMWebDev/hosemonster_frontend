import {useEffect, useRef, useState} from 'react';
import {useLocation, useNavigationType} from 'react-router';
import {findHashTarget, SETTLE_MS} from '~/lib/use-hash-scroll';

/**
 * Which of a page's sections the reader is in, for a sticky bar that links to
 * them: the last one whose top has passed a line below the bar. Anything
 * between two sections counts as the first of them; past the end of the last
 * one, or above the first, it's null.
 *
 * It follows the page only while the visitor is the one scrolling it. A jump —
 * a click on the bar, or on any link into a section — answers with where it's
 * going from the start and holds that until the page lands, so nothing it
 * passes is marked; Back, Forward and a fresh load wait for the page to come to
 * rest. Presses don't end the wait: the page glides on under them, and a bar
 * that moved in answer would move under the finger.
 *
 * The bar's other half is here too: a row of links that scrolls sideways keeps
 * the current one on screen, and a clicked link drops its hover style, which
 * would look like a second current section (`data-clicked`, on the bar).
 *
 * Measured on scroll rather than with an IntersectionObserver: near the end of
 * the page the answer depends on how far is left to scroll.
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
  const key = ids.join(' ');

  // The page is on its way somewhere by itself.
  const travelling = useRef(false);
  // Where the last jump ended. It stands until the page moves: at the foot of
  // the page the section jumped to can't get as far as the line.
  const landed = useRef(/** @type {{id: string, y: number} | null} */ (null));
  const pressed = useRef(false);

  useEffect(() => {
    let frame = 0;
    const read = () => {
      frame = 0;
      const bar = barRef.current;
      if (!bar || travelling.current) return;
      if (landed.current && !isStillThere(landed.current)) landed.current = null;
      setCurrent(landed.current?.id ?? findSection(bar, key, lead));
      if (!pressed.current) showCurrentLink(bar, {onlyIfHidden: true});
    };
    const schedule = () => {
      frame ||= requestAnimationFrame(read);
    };

    read();
    window.addEventListener('scroll', schedule, {passive: true});
    window.addEventListener('resize', schedule);
    // Fonts and images arriving move the sections without a scroll.
    const observer = new ResizeObserver(schedule);
    observer.observe(document.body);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
      observer.disconnect();
    };
  }, [barRef, key, lead]);

  // The page travelling. useHashScroll does the scrolling of a jump, from an
  // effect further up the tree, so it starts from wherever this one leaves it.
  useEffect(() => {
    const isJump = navigationType !== 'POP';
    const target = isJump ? findHashTarget(location.hash) : null;
    const section =
      target && getSections(key).find((candidate) => candidate.contains(target));
    if (isJump && !section) return undefined;

    const root = document.documentElement;
    const offTarget = () =>
      target.getBoundingClientRect().top -
      (parseFloat(getComputedStyle(target).scrollMarginTop) || 0);

    travelling.current = true;
    landed.current = null;
    if (section) {
      setCurrent(section.id);
      // Keeps the site header out of the way (useHeaderScroll).
      root.dataset.sectionJump = '';
      // A long way off: go straight to a screen short of it, scroll the rest.
      const distance = offTarget();
      const screen = window.innerHeight;
      if (Math.abs(distance) > 3 * screen) {
        window.scrollBy({
          top: distance - Math.sign(distance) * screen,
          behavior: 'instant',
        });
      }
    }

    let frame = 0;
    let lastY = window.scrollY;
    let framesAtRest = 0;
    let restingSince = performance.now();
    let nearest = Infinity;

    const cleanUp = () => {
      travelling.current = false;
      delete root.dataset.sectionJump;
      cancelAnimationFrame(frame);
      window.clearTimeout(timer);
    };
    const finish = () => {
      cleanUp();
      const y = window.scrollY;
      const arrived =
        section && (Math.abs(offTarget()) <= 4 || y >= maxScroll() - 2);
      landed.current = arrived ? {id: section.id, y} : null;
      setCurrent(
        landed.current?.id ?? findSection(barRef.current, key, lead),
      );
    };
    const tick = (now) => {
      if (window.scrollY === lastY) {
        framesAtRest += 1;
      } else {
        lastY = window.scrollY;
        framesAtRest = 0;
        restingSince = now;
      }
      const atRest = framesAtRest > 6 && now - restingSince > 150;
      // Getting further away: the visitor has taken over.
      const off = section ? Math.abs(offTarget()) : 0;
      nearest = Math.min(nearest, off);
      if (atRest || off > nearest + 120) finish();
      else frame = requestAnimationFrame(tick);
    };

    const timer = window.setTimeout(finish, SETTLE_MS);
    frame = requestAnimationFrame(tick);
    return cleanUp;
  }, [location, navigationType, barRef, key, lead]);

  // A press on the bar. While it's down the row stays put, or the links would
  // slide under it and it would land on a neighbour.
  useEffect(() => {
    const bar = barRef.current;
    if (!bar) return undefined;
    let clicked = null;

    const onPointerDown = () => {
      pressed.current = true;
    };
    const onPointerEnd = () => {
      pressed.current = false;
    };
    const onClick = ({target}) => {
      clicked = target.closest('a');
      if (clicked) bar.dataset.clicked = '';
    };
    // Hover comes back once a mouse is moved off the clicked link. Not on
    // pointerleave, as the bar slides out from under a pointer that hasn't
    // moved; and not for a finger, which leaves the link it tapped hovered.
    const onPointerMove = ({target, pointerType, movementX, movementY}) => {
      if (!clicked || pointerType === 'touch') return;
      if ((!movementX && !movementY) || clicked.contains(target)) return;
      clicked = null;
      delete bar.dataset.clicked;
    };

    bar.addEventListener('pointerdown', onPointerDown);
    bar.addEventListener('click', onClick);
    window.addEventListener('pointerup', onPointerEnd);
    window.addEventListener('pointercancel', onPointerEnd);
    window.addEventListener('pointermove', onPointerMove, {passive: true});
    return () => {
      bar.removeEventListener('pointerdown', onPointerDown);
      bar.removeEventListener('click', onClick);
      window.removeEventListener('pointerup', onPointerEnd);
      window.removeEventListener('pointercancel', onPointerEnd);
      window.removeEventListener('pointermove', onPointerMove);
    };
  }, [barRef, key]);

  useEffect(() => {
    if (barRef.current && !pressed.current) showCurrentLink(barRef.current);
  }, [barRef, current]);

  return current;
}

/** @param {{id: string, y: number}} landed */
function isStillThere({id, y}) {
  const rect = document.getElementById(id)?.getBoundingClientRect();
  return (
    Boolean(rect) &&
    Math.abs(window.scrollY - y) <= 2 &&
    rect.top < window.innerHeight &&
    rect.bottom > 0
  );
}

function maxScroll() {
  return document.documentElement.scrollHeight - window.innerHeight;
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
  // Under the bar at its lowest, below the site header, whether or not the
  // header is showing: it comes and goes with every change of direction, and
  // the answer would flick back and forth with it.
  const root = getComputedStyle(document.documentElement);
  const header = parseFloat(root.getPropertyValue('--header-nav-h')) || 81;
  const under = header + bar.offsetHeight + 8;
  let line = under + (window.innerHeight - under) * lead;
  // The foot of the page: what's on screen is as far as it goes.
  if (window.scrollY >= maxScroll() - 2) line = window.innerHeight;

  const passed = sections.filter(
    (section) => section.getBoundingClientRect().top <= line,
  );
  const section = passed.at(-1);
  if (!section) return null;
  const over =
    passed.length === sections.length &&
    section.getBoundingClientRect().bottom <= bar.offsetHeight;
  return over ? null : section.id;
}

/**
 * Slides a row of links that scrolls sideways so the current one is in the
 * middle. Only the row moves: scrollIntoView could move the page too.
 *
 * @param {HTMLElement} bar
 * @param {{onlyIfHidden?: boolean}} [options]
 */
function showCurrentLink(bar, {onlyIfHidden = false} = {}) {
  const link = bar.querySelector('[aria-current="location"]');
  const row = link?.closest('ul');
  if (!row || row.scrollWidth <= row.clientWidth) return;
  const {left, right, width} = link.getBoundingClientRect();
  const box = row.getBoundingClientRect();
  if (onlyIfHidden && left < window.innerWidth && right > 0) return;
  row.scrollBy({
    left: left + width / 2 - (box.left + box.width / 2),
    behavior: matchMedia('(prefers-reduced-motion: reduce)').matches
      ? 'auto'
      : 'smooth',
  });
}

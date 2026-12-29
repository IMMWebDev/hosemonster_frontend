import {useCallback, useEffect, useRef, useState} from 'react';
import {useIsomorphicLayoutEffect} from '~/lib/use-isomorphic-layout-effect';

/** How far a photo zooms: this many times the size it's fitted at… */
const MAX_ZOOM = 2.5;
/** …but only when its file has at least this much more to show than that. */
const MIN_GAIN = 1.2;
/** A second click this soon (ms) is the rest of a double-click, not a new one. */
export const DOUBLE_CLICK = 350;
/** Mouse travel (px) that makes a press a drag rather than a click. */
const DRAG_SLOP = 4;
/** Mouse travel (px) sideways that moves on to the next photo. */
const SWIPE = 50;
/** One arrow-key press moves a zoomed photo this share of the screen. */
const KEY_PAN = 0.25;

/**
 * @typedef {{width: number, fx: number, fy: number, x: number, y: number}} Zoom
 * The zoomed width in px, and the point that stays put: `fx`/`fy` across the
 * photo (0–1), `x`/`y` on the screen.
 */

/**
 * Zoom for the photo viewer: click or tap a photo to see it closer, at that
 * point; drag, swipe or scroll to look around; click again to go back.
 *
 * A zoomed photo is just a wider photo in a slide that scrolls (see
 * .slide[data-zoomed]), so looking around it is the browser's own scrolling —
 * momentum and all on a phone. Only dragging with a mouse is done here,
 * because browsers don't: it moves a zoomed photo, and otherwise swipes to the
 * next one (`onSwipe`).
 *
 * It never goes past the file's own pixels: a photo that's already on screen
 * at about its full size can't zoom (`canZoom`), rather than going soft.
 *
 * @param {{
 *   enabled: boolean,
 *   isOpen: boolean,
 *   index: number,
 *   slides: Array<{width?: number}>,
 *   trackRef: import('react').RefObject<HTMLDivElement>,
 *   onSwipe: (step: -1 | 1) => void,
 * }} options
 */
export function usePhotoZoom({
  enabled,
  isOpen,
  index,
  slides,
  trackRef,
  onSwipe,
}) {
  const [zoom, setZoom] = useState(/** @type {Zoom | null} */ (null));
  const [canZoom, setCanZoom] = useState(false);
  // Where the photo was before the last change, for the glide to start from.
  const fromRef = useRef(/** @type {DOMRect | null} */ (null));
  const changedAtRef = useRef(0);
  const dragRef = useRef(
    /** @type {{x: number, y: number, left: number, top: number, moved: boolean} | null} */ (
      null
    ),
  );
  const draggedRef = useRef(false);
  const zoomedRef = useRef(false);
  zoomedRef.current = zoom !== null;

  const parts = useCallback(() => {
    const slide = /** @type {HTMLElement | undefined} */ (
      trackRef.current?.children[index]
    );
    const photo = slide?.querySelector('figure');
    const image = photo?.querySelector('img');
    return slide && photo && image ? {slide, photo, image} : null;
  }, [index, trackRef]);

  /** The width this photo zooms to from `fitted`, or 0 when it can't. */
  const zoomedWidth = useCallback(
    (/** @type {number} */ fitted) => {
      const width = Math.min(slides[index]?.width ?? 0, fitted * MAX_ZOOM);
      return fitted > 0 && width >= fitted * MIN_GAIN ? width : 0;
    },
    [index, slides],
  );

  const measure = useCallback(() => {
    const fitted = parts()?.photo.getBoundingClientRect().width ?? 0;
    setCanZoom(zoomedWidth(fitted) > 0);
  }, [parts, zoomedWidth]);

  // Every opening starts un-zoomed. On open rather than on close, so the photo
  // doesn't jump back to size while the viewer fades out.
  useIsomorphicLayoutEffect(() => {
    if (isOpen) setZoom(null);
  }, [isOpen]);

  /*
   * Whether the photo showing can zoom depends on the room it has, so it's
   * measured when the viewer appears (the observer's first call, before the
   * first paint), when another photo comes up, and when the screen changes
   * size — which also ends a zoom, since its numbers were for the old size.
   */
  useEffect(() => {
    const track = trackRef.current;
    if (!enabled || !isOpen || !track) return undefined;
    const observer = new ResizeObserver(() => {
      if (zoomedRef.current) setZoom(null);
      else measure();
    });
    observer.observe(track);
    return () => observer.disconnect();
  }, [enabled, isOpen, measure, trackRef]);

  /*
   * After a change, before it paints: scroll so the point clicked is still
   * under the pointer, then glide from the old size to the new. The image
   * moves, not its <figure>: the figure's box is what the slide scrolls, and
   * scaling that would shrink the scroll range mid-glide and lose the place.
   */
  useIsomorphicLayoutEffect(() => {
    if (!enabled) return;
    const now = parts();
    const from = fromRef.current;
    fromRef.current = null;
    if (!now) return;
    const {slide, photo, image} = now;

    if (zoom) {
      slide.scrollTo({left: 0, top: 0, behavior: 'instant'});
      const start = photo.getBoundingClientRect();
      slide.scrollTo({
        left: start.left + zoom.fx * start.width - zoom.x,
        top: start.top + zoom.fy * start.height - zoom.y,
        behavior: 'instant',
      });
    } else {
      measure();
    }

    if (!from) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const to = photo.getBoundingClientRect();
    image.getAnimations().forEach((animation) => animation.cancel());
    image.animate(
      [
        {
          transformOrigin: '0 0',
          transform: `translate(${from.left - to.left}px, ${from.top - to.top}px) scale(${from.width / to.width})`,
        },
        {transformOrigin: '0 0', transform: 'none'},
      ],
      {duration: 260, easing: 'ease-in-out'},
    );
    // Only a zoom in or out; `parts` and `measure` change with the photo.
  }, [zoom]);

  /**
   * In at `point` (screen coordinates; the middle of the photo without one),
   * or back out.
   *
   * @param {{x: number, y: number}} [point]
   */
  function toggle(point) {
    const now = parts();
    if (!now) return;
    // A double-click zooms once, not in and straight back out.
    const time = performance.now();
    if (point && time - changedAtRef.current < DOUBLE_CLICK) return;

    const rect = now.image.getBoundingClientRect();
    if (zoom) {
      fromRef.current = rect;
      setZoom(null);
    } else {
      const width = zoomedWidth(now.photo.getBoundingClientRect().width);
      if (!width) return;
      const x = point?.x ?? rect.left + rect.width / 2;
      const y = point?.y ?? rect.top + rect.height / 2;
      fromRef.current = rect;
      setZoom({
        width,
        fx: (x - rect.left) / rect.width,
        fy: (y - rect.top) / rect.height,
        x,
        y,
      });
    }
    changedAtRef.current = time;
  }

  /**
   * Arrow keys look around a zoomed photo.
   *
   * @param {string} key
   * @returns {boolean} whether the key was one of them
   */
  function pan(key) {
    const step = {
      ArrowLeft: [-1, 0],
      ArrowRight: [1, 0],
      ArrowUp: [0, -1],
      ArrowDown: [0, 1],
    }[key];
    const slide = parts()?.slide;
    if (!step || !slide) return false;
    slide.scrollBy({
      left: step[0] * slide.clientWidth * KEY_PAN,
      top: step[1] * slide.clientHeight * KEY_PAN,
    });
    return true;
  }

  /** Whether the click now arriving is the end of a drag. Asking clears it. */
  function endedDrag() {
    const dragged = draggedRef.current;
    draggedRef.current = false;
    return dragged;
  }

  /*
   * Dragging with a mouse. Touch and pen scroll for themselves. Every press is
   * followed, zoomed or not, so the click that ends a drag isn't taken for one
   * on the photo. The pointer is only captured once it's a drag, so a plain
   * click still lands where it was made.
   */
  const dragHandlers = {
    /** @param {import('react').PointerEvent<HTMLElement>} event */
    onPointerDown(event) {
      draggedRef.current = false;
      const slide = parts()?.slide;
      if (!slide || event.pointerType !== 'mouse' || event.button !== 0) return;
      if (event.ctrlKey) return; // A Mac's right-click.
      dragRef.current = {
        x: event.clientX,
        y: event.clientY,
        left: slide.scrollLeft,
        top: slide.scrollTop,
        moved: false,
      };
    },
    /** @param {import('react').PointerEvent<HTMLElement>} event */
    onPointerMove(event) {
      const drag = dragRef.current;
      const slide = parts()?.slide;
      if (!drag || !slide) return;
      // Released somewhere we never heard about it: a menu, another window.
      if (!(event.buttons & 1)) {
        dragRef.current = null;
        return;
      }
      const dx = event.clientX - drag.x;
      const dy = event.clientY - drag.y;
      if (!drag.moved) {
        if (Math.hypot(dx, dy) < DRAG_SLOP) return;
        drag.moved = true;
        draggedRef.current = true;
        event.currentTarget.setPointerCapture(event.pointerId);
      }
      if (!zoom) return;
      slide.scrollTo({
        left: drag.left - dx,
        top: drag.top - dy,
        behavior: 'instant',
      });
    },
    /** @param {import('react').PointerEvent<HTMLElement>} event */
    onPointerUp(event) {
      const drag = dragRef.current;
      dragRef.current = null;
      if (!drag?.moved || zoom) return;
      const dx = event.clientX - drag.x;
      const dy = event.clientY - drag.y;
      if (Math.abs(dx) >= SWIPE && Math.abs(dx) > Math.abs(dy)) {
        onSwipe(dx < 0 ? 1 : -1);
      }
    },
    onPointerCancel() {
      dragRef.current = null;
    },
  };

  return {
    zoomed: zoom !== null,
    width: zoom?.width,
    canZoom,
    toggle,
    pan,
    endedDrag,
    dragHandlers: enabled ? dragHandlers : undefined,
  };
}

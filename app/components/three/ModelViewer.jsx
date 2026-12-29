import {useEffect, useRef, useState} from 'react';
import {useTrackId} from '~/lib/tracking';
import styles from './ModelViewer.module.css';

/**
 * A 3D model that turns slowly and can be dragged round, or turned with the
 * arrow keys — sprint-06 hifi_monsterhardware.html, in Comparison Panels.
 *
 * three.js is only fetched when the model is close to the screen, and only
 * draws while it's on it. The model turns until someone turns it or presses
 * pause (motion that never ends needs a way to stop it, WCAG 2.2.2); with
 * reduced motion it starts still.
 *
 * Until it's there, and wherever the browser can't show 3D or stops being able
 * to, `children` — a picture — stands in its place.
 *
 * @param {{
 *   model: 'handheld-pitot' | 'pitotless-nozzle',
 *   label: string,
 *   trackRole: string,
 *   children?: import('react').ReactNode,
 * }} props - `label` names it for screen readers
 */
export default function ModelViewer({model, label, trackRole, children}) {
  const trackId = useTrackId();
  const stageRef = useRef(/** @type {HTMLDivElement | null} */ (null));
  const viewerRef = useRef(/** @type {any} */ (null));
  // Whether the visitor stopped it, so it stays stopped if it has to reload.
  const stoppedRef = useRef(false);
  const [ready, setReady] = useState(false);
  const [spinning, setSpinning] = useState(false);

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage || typeof IntersectionObserver === 'undefined') return undefined;
    let gone = false;
    let onScreen = false;
    let loading = false;

    const unload = () => {
      viewerRef.current?.dispose();
      viewerRef.current = null;
      setReady(false);
    };

    const load = async () => {
      loading = true;
      try {
        const {showModel} = await import(
          '~/components/three/pitot-models.client'
        );
        if (gone) return;
        const spin =
          !stoppedRef.current &&
          !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        viewerRef.current = showModel(stage, {
          model,
          spin,
          onTurn: () => {
            stoppedRef.current = true;
            setSpinning(false);
          },
          onLost: () => {
            unload();
            loading = false; // it may work again next time it's scrolled to
          },
        });
        viewerRef.current.setRunning(onScreen);
        setSpinning(spin);
        setReady(true);
      } catch (error) {
        // No WebGL, or the download failed: the picture stays.
        console.warn('3D model not shown:', error);
      }
    };

    const observer = new IntersectionObserver(
      ([entry]) => {
        onScreen = entry.isIntersecting;
        viewerRef.current?.setRunning(onScreen);
        if (onScreen && !loading) load();
      },
      {rootMargin: '200px'},
    );
    observer.observe(stage);

    return () => {
      gone = true;
      observer.disconnect();
      unload();
    };
  }, [model]);

  useEffect(() => {
    viewerRef.current?.setSpin(spinning);
  }, [spinning]);

  return (
    <div className={ready ? `${styles.viewer} ${styles.ready}` : styles.viewer}>
      {ready ? null : children}
      <div
        ref={stageRef}
        className={styles.stage}
        {...(ready
          ? {
              role: 'img',
              tabIndex: 0,
              'aria-label': `${label}. Use the arrow keys to turn it.`,
              'data-track-id': trackId(trackRole),
            }
          : null)}
      />
      {ready ? (
        <>
          <p className={styles.hint} aria-hidden="true">
            Drag to rotate
          </p>
          <button
            type="button"
            className={styles.toggle}
            aria-pressed={!spinning}
            aria-label={`Pause ${label}`}
            onClick={() => {
              stoppedRef.current = spinning;
              setSpinning(!spinning);
            }}
            data-track-id={trackId(`${trackRole}-pause-toggle`)}
          >
            <svg
              viewBox="0 0 16 16"
              width="14"
              height="14"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.75"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
              focusable="false"
            >
              {/* What a press will do, as on the hero's badge. */}
              <path d={spinning ? 'M6 4v8M10 4v8' : 'M5.5 3.5v9l7-4.5z'} />
            </svg>
          </button>
        </>
      ) : null}
    </div>
  );
}

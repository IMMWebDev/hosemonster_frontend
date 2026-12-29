import {useEffect, useId, useRef, useState} from 'react';
import {
  RATED_PSI,
  axisTicks,
  curvePoints,
  flowAt,
  pressureAxisMax,
} from '~/lib/hydrant-flow';
import styles from './FlowCurve.module.css';

/** How long a reading stays up after a tap, in ms. */
const TAP_READING = 3000;

/** The axes before there's a result: a grid with no numbers on it. */
const EMPTY_LINES = [0, 25, 50, 75, 100];

/**
 * The hydrant calculator's flow curve: pressure against flow, with the test
 * point, the 20 psi line and the rated capacity on it. Drawn here rather than
 * with a chart library, which the old page loaded from Google.
 *
 * Only the lines are SVG, stretched to the box (preserveAspectRatio="none")
 * with strokes that don't stretch. Every dot and label is HTML placed by
 * percentage, so text stays the same size on a phone as on a desktop, and it
 * all renders on the server without measuring anything.
 *
 * Hovering or dragging reads off the curve at whole psi, as the old chart did.
 * The caption says in words what the picture shows, for everyone.
 *
 * @param {{result: ReturnType<typeof import('~/lib/hydrant-flow').rateHydrant> | null}} props
 */
export default function FlowCurve({result}) {
  const captionId = useId();
  const gradientId = useId();
  const [hoverPsi, setHoverPsi] = useState(/** @type {number | null} */ (null));
  const fade = useRef(/** @type {ReturnType<typeof setTimeout> | undefined} */ (undefined));
  useEffect(() => () => clearTimeout(fade.current), []);

  const maxPsi = result ? pressureAxisMax(result.staticPsi) : 100;
  const maxGpm = result ? flowAt(0, result) : 100;
  const x = (gpm) => Math.min(100, (gpm / maxGpm) * 100);
  const y = (psi) => 100 - (psi / maxPsi) * 100;
  const place = (gpm, psi) => ({left: `${x(gpm)}%`, top: `${y(psi)}%`});

  const psiTicks = result ? axisTicks(maxPsi, 6) : [];
  const gpmTicks = result ? axisTicks(maxGpm, 6) : [];
  const line = result
    ? curvePoints(result)
        .map(({gpm, psi}, i) => `${i ? 'L' : 'M'}${x(gpm).toFixed(2)} ${y(psi).toFixed(2)}`)
        .join('')
    : '';

  // The whole psi whose flow is under the pointer.
  const readAt = (event) => {
    if (!result) return;
    clearTimeout(fade.current);
    const box = event.currentTarget.getBoundingClientRect();
    const gpm = ((event.clientX - box.left) / box.width) * maxGpm;
    const {staticPsi, residualPsi, testFlow} = result;
    const share = Math.max(0, gpm) / testFlow;
    const psi = staticPsi - (staticPsi - residualPsi) * Math.pow(share, 1 / 0.54);
    setHoverPsi(Math.round(Math.min(staticPsi, Math.max(0, psi))));
  };
  // A mouse leaves when it leaves; a finger "leaves" the moment it lifts, so
  // the reading stays long enough to be read.
  const leave = (event) => {
    clearTimeout(fade.current);
    if (event.pointerType === 'mouse') setHoverPsi(null);
    else fade.current = setTimeout(() => setHoverPsi(null), TAP_READING);
  };
  // Held to the current curve: the readings can change while it's shown.
  const read =
    result && hoverPsi !== null ? Math.min(hoverPsi, result.staticPsi) : null;

  return (
    <>
      <div className={styles.head}>
        <h2 className={styles.title}>Flow curve</h2>
        <ul className={styles.legend} role="list">
          <li>
            <span className={styles.keyLine} />
            Available flow
          </li>
          <li>
            <span className={`${styles.dot} ${styles.testDot}`} />
            Test point
          </li>
          <li>
            <span className={`${styles.dot} ${styles.ratedDot}`} />
            Rated at {RATED_PSI} psi
          </li>
        </ul>
      </div>

      <div
        className={styles.chart}
        role="img"
        aria-label="Flow curve chart"
        aria-describedby={captionId}
      >
        <p className={styles.axisY}>Pressure (PSI)</p>
        <div
          className={styles.plot}
          onPointerDown={readAt}
          onPointerMove={readAt}
          onPointerLeave={leave}
          onPointerCancel={leave}
        >
          <svg
            className={styles.lines}
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            aria-hidden="true"
            focusable="false"
          >
            <defs>
              <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" className={styles.fillTop} />
                <stop offset="1" className={styles.fillBottom} />
              </linearGradient>
            </defs>
            {(result ? psiTicks.map(y) : EMPTY_LINES).map((at) => (
              <line key={at} x1="0" x2="100" y1={at} y2={at} className={styles.grid} />
            ))}
            {result ? (
              <>
                <path d={`${line}L100 100L0 100Z`} fill={`url(#${gradientId})`} />
                <line
                  x1="0"
                  x2="100"
                  y1={y(RATED_PSI)}
                  y2={y(RATED_PSI)}
                  className={styles.ratedLine}
                />
                <path d={line} className={styles.curve} />
              </>
            ) : null}
          </svg>

          {result ? (
            <>
              {psiTicks.map((psi) => (
                <span key={psi} className={styles.tickY} style={{top: `${y(psi)}%`}}>
                  {psi}
                </span>
              ))}
              {gpmTicks.map((gpm) => (
                <span key={gpm} className={styles.tickX} style={{left: `${x(gpm)}%`}}>
                  {format(gpm)}
                </span>
              ))}
              <span className={styles.ratedLineLabel} style={{top: `${y(RATED_PSI)}%`}}>
                {RATED_PSI} PSI
              </span>
              <Point
                className={styles.testDot}
                style={place(result.testFlow, result.residualPsi)}
                share={x(result.testFlow)}
                // Under its point when the test ran below the 20 psi line, so
                // the two labels can't meet.
                below={result.residualPsi < RATED_PSI}
                label={`${format(result.testFlow)} GPM at ${result.residualPsi} psi`}
                quiet={read !== null}
              />
              <Point
                className={styles.ratedDot}
                style={place(result.ratedFlow, RATED_PSI)}
                share={x(result.ratedFlow)}
                below={result.residualPsi >= RATED_PSI}
                label={`${format(result.ratedFlow)} GPM at ${RATED_PSI} psi`}
                quiet={read !== null}
              />
              {read !== null ? (
                <>
                  <span
                    className={styles.crosshair}
                    style={{left: `${x(flowAt(read, result))}%`, top: `${y(read)}%`}}
                  />
                  <Point
                    className={styles.readDot}
                    style={place(flowAt(read, result), read)}
                    share={x(flowAt(read, result))}
                    label={`${read} psi / ${format(flowAt(read, result))} GPM`}
                  />
                </>
              ) : null}
            </>
          ) : (
            <p className={styles.empty}>Run a calculation to plot your flow curve</p>
          )}
        </div>
        <p className={styles.axisX}>Flow (GPM)</p>
      </div>

      <p id={captionId} className={styles.caption}>
        {result
          ? `Pressure falls from ${result.staticPsi} psi at zero flow, passes your test point of ${format(result.testFlow)} GPM at ${result.residualPsi} psi, and ${result.residualPsi < RATED_PSI ? 'had crossed' : 'crosses'} the ${RATED_PSI} psi line at ${format(result.ratedFlow)} GPM.`
          : 'Enter your readings above to plot the curve.'}
      </p>
    </>
  );
}

/**
 * A dot with its label. The curve always falls to the right, so the space
 * above a point is clear on its right, and the space below it on its left:
 * the label goes there, and shifts back only as far as the chart's edge makes
 * it (FlowCurve.module.css, from `share`, the point's 0–100 position).
 *
 * @param {{className: string, style: object, share: number, label: string, below?: boolean, quiet?: boolean}} props
 */
function Point({className, style, share, label, below = false, quiet = false}) {
  return (
    <span className={styles.point} style={style}>
      <span className={`${styles.dot} ${className}`} />
      <span
        className={`${styles.pointLabel} ${below ? styles.below : ''}`.trim()}
        style={{'--share': share}}
        hidden={quiet}
      >
        {label}
      </span>
    </span>
  );
}

/** @param {number} value */
function format(value) {
  return value.toLocaleString('en-US');
}

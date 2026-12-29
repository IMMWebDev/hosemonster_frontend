/**
 * The hydrant flow test formula: from a static pressure, a residual pressure
 * and the flow measured between them, what the hydrant can deliver at 20 psi.
 *
 *   Q = Qf × (Ps − P)^0.54 ÷ (Ps − Pr)^0.54        (NFPA 291, AWWA M17)
 *
 * This is the previous website's calculator (hydrant_flow_test_calc.js), kept
 * to the same numbers on purpose: customers have used that page for years, so
 * the same readings must give the same answer here. Two details that look like
 * mistakes are part of that:
 *   - the pressure ratio is rounded to 3 decimals BEFORE it's multiplied by
 *     the flow, which can move a large result by a GPM or two;
 *   - readings are whole numbers; a decimal is cut off, not rounded.
 */

/** The pressure a hydrant's capacity is rated at. */
export const RATED_PSI = 20;

/** Below this pressure drop, in percent, the calculator flags it as low. */
export const LOW_DROP_PERCENT = 10;

/**
 * @typedef {{staticPsi: number, residualPsi: number, testFlow: number}} Readings
 */

/**
 * A typed reading as a whole number, or null when it isn't one. "1,000" is
 * 1000 and "85.7" is 85.
 *
 * @param {string} value
 * @returns {number | null}
 */
export function parseReading(value) {
  const text = String(value ?? '').replace(/[,\s]/g, '');
  return /^\d+(\.\d*)?$/.test(text) ? Number.parseInt(text, 10) : null;
}

/**
 * Flow in GPM at a given residual pressure.
 *
 * @param {number} psi
 * @param {Readings} readings
 */
export function flowAt(psi, {staticPsi, residualPsi, testFlow}) {
  const ratio = (
    Math.pow(staticPsi - psi, 0.54) / Math.pow(staticPsi - residualPsi, 0.54)
  ).toFixed(3);
  return Math.round(testFlow * Number(ratio));
}

/**
 * NFPA 291 hydrant class and marking color, from the rated capacity.
 *
 * @param {number} gpm
 * @returns {{name: string, color: string, swatch: string}}
 */
export function hydrantClass(gpm) {
  if (gpm >= 1500) return {name: 'AA', color: 'Light Blue', swatch: '#45beea'};
  if (gpm >= 1000) return {name: 'A', color: 'Green', swatch: '#35b146'};
  if (gpm >= 500) return {name: 'B', color: 'Orange', swatch: '#ff8c00'};
  return {name: 'C', color: 'Red', swatch: '#ff0000'};
}

/**
 * What's wrong with a set of readings, by field, or null when they can be
 * calculated. The old page had no checks and showed "NaN" for these.
 *
 * @param {{staticPsi: number | null, residualPsi: number | null, testFlow: number | null}} readings
 * @returns {{staticPsi?: string, residualPsi?: string, testFlow?: string} | null}
 */
export function readingErrors({staticPsi, residualPsi, testFlow}) {
  const errors = {};
  if (staticPsi === null) errors.staticPsi = 'Enter the static pressure as a number.';
  else if (staticPsi <= RATED_PSI) {
    errors.staticPsi = `Static pressure has to be above ${RATED_PSI} PSI to rate the hydrant.`;
  }
  if (residualPsi === null) {
    errors.residualPsi = 'Enter the residual pressure as a number.';
  } else if (staticPsi !== null && residualPsi >= staticPsi) {
    errors.residualPsi = 'Residual pressure should be lower than static.';
  }
  if (testFlow === null) errors.testFlow = 'Enter the test flow as a number.';
  else if (testFlow === 0) errors.testFlow = 'Test flow has to be above 0 GPM.';
  return Object.keys(errors).length > 0 ? errors : null;
}

/**
 * The full result for valid readings.
 *
 * @param {Readings} readings
 */
export function rateHydrant(readings) {
  const {staticPsi, residualPsi} = readings;
  const ratedFlow = flowAt(RATED_PSI, readings);
  const dropPercent = Math.round(((residualPsi - staticPsi) / staticPsi) * 100 * -1);
  return {
    ...readings,
    ratedFlow,
    hydrantClass: hydrantClass(ratedFlow),
    dropPercent,
    lowDrop: dropPercent < LOW_DROP_PERCENT,
  };
}

/** The chart's pressure axis: the static pressure plus 20, up to the next 10. */
export function pressureAxisMax(staticPsi) {
  return 10 * Math.ceil((staticPsi + 20) / 10);
}

/**
 * The curve as points for drawing, evenly spaced along the flow axis so it
 * stays smooth where it's steep. Unrounded; the readouts use flowAt.
 *
 * @param {Readings} readings
 * @param {number} [steps]
 * @returns {Array<{gpm: number, psi: number}>}
 */
export function curvePoints(readings, steps = 80) {
  const {staticPsi, residualPsi, testFlow} = readings;
  const maxFlow = testFlow * Math.pow(staticPsi / (staticPsi - residualPsi), 0.54);
  return Array.from({length: steps + 1}, (_, i) => {
    const gpm = (maxFlow * i) / steps;
    const psi = staticPsi - (staticPsi - residualPsi) * Math.pow(gpm / testFlow, 1 / 0.54);
    return {gpm, psi: Math.max(0, psi)};
  });
}

/**
 * Round axis values from 0 to at most `max`, about `count` of them.
 *
 * @param {number} max
 * @param {number} count
 */
export function axisTicks(max, count) {
  const rough = max / count;
  const unit = Math.pow(10, Math.floor(Math.log10(rough)));
  const step = [1, 2, 2.5, 5, 10].map((n) => n * unit).find((n) => n >= rough);
  const ticks = [];
  for (let value = 0; value <= max; value += step) ticks.push(value);
  return ticks;
}

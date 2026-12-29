/**
 * How many hose lines a fire pump test needs, and the flow through each.
 *
 * The test has to reach 150% of the pump's rated capacity. That flow is split
 * across 1, 2, 3… lines until the pressure left at the test header covers what
 * each line uses up: the angle valve, the hose's friction loss and the flow
 * device's velocity pressure.
 *
 * This is the previous website's calculator (pump_test_hose_calc.js), kept to
 * the same numbers on purpose, with its flow devices, minimum flows and hose
 * rules. Where it differs, it's only in what happens around the maths: "1,000"
 * is read as 1000, and a setup no number of lines can cover gets a message
 * instead of "invalid hoses flowing NaN GPM".
 *
 * One known gap is carried over: the BigBoy has a 750 GPM minimum in the old
 * file, but a typo there ("HMMBB4") meant it was never applied. It isn't
 * applied here either, so results match; set `minFlow: 750` below to turn it on.
 */

/** The test runs at 150% of the rated capacity… */
export const TEST_FLOW_FACTOR = 1.5;
/** …where the pump must still hold 65% of its rated pressure. */
const TEST_PRESSURE_FACTOR = 0.65;
/** psi per foot of water. */
const PSI_PER_FOOT = 0.433;
/** An angle hose valve costs as much as this many feet of its hose. */
const ANGLE_VALVE_FEET = 35;
/** The most lines it will try. */
export const MAX_LINES = 20;

/**
 * `bore`: the nozzle's inside diameter, inches. `minFlow`: the lowest flow it
 * reads accurately, GPM. `minHose`: the smallest hose it connects to, inches.
 */
export const FLOW_DEVICES = [
  {value: 'PN1.125', label: '1⅛″ Pitotless Nozzle®', bore: 1.125, minFlow: 84},
  {value: 'HMNI1.125', label: '1⅛″ Nozzle Insert', bore: 1.125, minFlow: 118},
  {value: 'PN1.75', label: '1¾″ Pitotless Nozzle®', bore: 1.75, minFlow: 250},
  {value: 'HMNI1.75', label: '1¾″ Nozzle Insert', bore: 1.75, minFlow: 282},
  {value: 'PN2', label: '2″ Pitotless Nozzle®', bore: 2, minFlow: 500},
  {value: 'HM2H', label: '2½″ Hose Monster®', bore: 2.5, minFlow: 553},
  {value: 'HMBB4', label: 'BigBoy Hose Monster®', bore: 3.05, minHose: 4},
  {value: 'HM4', label: '4″ Hose Monster®', bore: 3.376, minFlow: 1074, minHose: 4},
  {value: 'HM4H', label: '4½″ Hose Monster®', bore: 3.559, minFlow: 1047, minHose: 4.5},
  {value: 'PBM4', label: '4″ Pump Bypass Meter', bore: 2.48},
  {value: 'PBM6', label: '6″ Pump Bypass Meter', bore: 4.2},
];

export const HOSE_DIAMETERS = [
  {value: '2.5', label: '2½″'},
  {value: '3', label: '3″'},
  {value: '4', label: '4″'},
  {value: '4.5', label: '4½″'},
  {value: '5', label: '5″'},
  {value: '6', label: '6″'},
];

export const YES_NO = [
  {value: 'yes', label: 'Yes'},
  {value: 'no', label: 'No'},
];

/**
 * A typed number, or null when it isn't one. Commas and spaces are ignored,
 * and any of the dashes a phone might insert counts as a minus sign.
 *
 * @param {string} value
 * @returns {number | null}
 */
export function parseNumber(value) {
  const text = String(value ?? '')
    .replace(/[,\s]/g, '')
    .replace(/^[−–—]/, '-');
  return /^-?(\d+\.?\d*|\.\d+)$/.test(text) ? Number(text) : null;
}

/** Hazen-Williams, C = 130: psi lost per foot of hose. */
function frictionPerFoot(gpm, hoseInches) {
  return (
    (4.52 * Math.pow(gpm, 1.85)) /
    (Math.pow(130, 1.85) * Math.pow(hoseInches, 4.87))
  );
}

/**
 * @param {{
 *   ratedGpm: number,
 *   ratedPsi: number,
 *   suctionPsi: number,
 *   elevationFeet: number,
 *   frictionPsi: number,
 *   angleValves: boolean,
 *   device: string,
 *   hoseInches: number,
 *   hoseFeet: number,
 * }} setup
 * @returns {{
 *   testFlow: number,
 *   lines: number | null,
 *   flowPerLine: number | null,
 *   problem: null | {field: 'hoseDiameter' | 'flowDevice' | null, message: string},
 * }} `problem` is why there's no usable answer; a `field` of null is the whole
 *   setup rather than one input.
 */
export function sizePumpTest(setup) {
  const device = FLOW_DEVICES.find(({value}) => value === setup.device);
  const testFlow = TEST_FLOW_FACTOR * setup.ratedGpm;

  const pressureAtHeader =
    TEST_PRESSURE_FACTOR * setup.ratedPsi +
    setup.suctionPsi -
    setup.frictionPsi -
    PSI_PER_FOOT * setup.elevationFeet;
  const kFactor = 28.348 * Math.pow(device.bore, 2);
  // The old file only charges for the valve on 2½″ and 3″ hose.
  const valveFeet =
    setup.angleValves && [2.5, 3].includes(setup.hoseInches) ? ANGLE_VALVE_FEET : 0;

  const pressureNeeded = (gpm) => {
    const perFoot = frictionPerFoot(gpm, setup.hoseInches);
    return (
      valveFeet * perFoot +
      Math.pow(gpm / kFactor, 2) +
      perFoot * setup.hoseFeet
    );
  };

  let lines = null;
  for (let n = 1; n <= MAX_LINES && lines === null; n += 1) {
    if (pressureAtHeader > pressureNeeded(testFlow / n)) lines = n;
  }
  const flowPerLine = lines === null ? null : testFlow / lines;

  // In the old file's order: the hose first, then the device's range.
  let problem = null;
  if (device.minHose && setup.hoseInches < device.minHose) {
    const size = HOSE_DIAMETERS.find(({value}) => Number(value) === device.minHose);
    problem = {
      field: 'hoseDiameter',
      message: `The ${device.label} needs ${size.label} hose or wider.`,
    };
  } else if (lines === null) {
    problem = {
      field: null,
      message: `These numbers don’t leave enough pressure for the test, even across ${MAX_LINES} lines. Check the pressures, or try wider or shorter hose.`,
    };
  } else if (device.minFlow && flowPerLine < device.minFlow) {
    problem = {
      field: 'flowDevice',
      message: `Each line would carry ${formatFlow(flowPerLine)} GPM, below the ${device.minFlow} GPM this device can read. Pick a smaller nozzle.`,
    };
  }

  return {testFlow, lines, flowPerLine, problem};
}

/** Whole GPM; rounded down, so 249.6 never reads as "250, below 250". */
function formatFlow(gpm) {
  return Math.floor(gpm).toLocaleString('en-US');
}

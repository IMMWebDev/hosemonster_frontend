import Blank from '~/components/calculators/Blank';
import CalculatorField from '~/components/calculators/CalculatorField';
import CopyResult from '~/components/calculators/CopyResult';
import {useCalculator} from '~/components/calculators/useCalculator';
import CmsLink from '~/components/cms/CmsLink';
import {linkDestination} from '~/lib/cms-links';
import {
  FLOW_DEVICES,
  HOSE_DIAMETERS,
  TEST_FLOW_FACTOR,
  YES_NO,
  parseNumber,
  sizePumpTest,
} from '~/lib/pump-test';
import {useTrackId, useTrackingRoot} from '~/lib/tracking';
import styles from '~/components/calculators/Calculator.module.css';

/**
 * The nine inputs, in order, with the design's wording as the fallback. `min`
 * is the lowest value that makes sense and `above` one it has to exceed;
 * without either, a negative is fine. `keypad` is for the two that can need a
 * minus: suction from a tank below the pump, and devices below it.
 */
const FIELDS = [
  {key: 'ratedCapacity', role: 'capacity-input', label: 'Rated Capacity (GPM)', name: 'the rated capacity', above: 0},
  {key: 'ratedPressure', role: 'rated-psi-input', label: 'Rated PSI at Rated GPM (PSI)', name: 'the rated pressure', above: 0},
  {key: 'suctionPressure', role: 'suction-input', label: 'Suction Pressure at {flow} Flow (PSI)', name: 'the suction pressure', keypad: 'text'},
  {key: 'elevation', role: 'elevation-input', label: 'Elevation of flow devices above or below pump (Feet)', name: 'the elevation, or 0 if they’re level', keypad: 'text'},
  {key: 'frictionLoss', role: 'friction-input', label: 'Total friction loss from pump to test header at 150% flow (PSI)', name: 'the friction loss', min: 0},
  {key: 'angleValves', role: 'angle-valves-select', label: 'Are the hoses connected to angle hose valves on the test header?', options: YES_NO},
  {key: 'flowDevice', role: 'flow-device-select', label: 'Flow Device', options: FLOW_DEVICES},
  {key: 'hoseDiameter', role: 'hose-diameter-select', label: 'Hose diameter (Inches)', options: HOSE_DIAMETERS},
  {key: 'hoseLength', role: 'hose-length-input', label: 'Hose Length (Feet)', name: 'the hose length', above: 0},
];

const EMPTY = Object.fromEntries(FIELDS.map(({key}) => [key, '']));

/** @param {typeof EMPTY} values */
function evaluate(values) {
  /** @type {Record<string, string>} */
  const errors = {};
  /** @type {Record<string, number>} */
  const n = {};
  for (const {key, name, options, min, above} of FIELDS) {
    if (options) {
      if (!values[key]) errors[key] = 'Pick one from the list.';
      continue;
    }
    n[key] = parseNumber(values[key]);
    if (n[key] === null) errors[key] = `Enter ${name}.`;
    else if (above !== undefined && n[key] <= above) {
      errors[key] = `This has to be above ${above}.`;
    } else if (min !== undefined && n[key] < min) {
      errors[key] = `This can’t be below ${min}.`;
    }
  }
  if (Object.keys(errors).length > 0) return {result: null, errors};

  const {problem, ...answer} = sizePumpTest({
    ratedGpm: n.ratedCapacity,
    ratedPsi: n.ratedPressure,
    suctionPsi: n.suctionPressure,
    elevationFeet: n.elevation,
    frictionPsi: n.frictionLoss,
    angleValves: values.angleValves === 'yes',
    device: values.flowDevice,
    hoseInches: Number(values.hoseDiameter),
    hoseFeet: n.hoseLength,
  });
  if (!problem) return {result: answer};
  return problem.field
    ? {result: null, errors: {[problem.field]: problem.message}}
    : {result: null, message: problem.message};
}

/**
 * Pump Calculator module — sprint-06 hifi_pumptesthosecalculator.html.
 *
 * The working fire pump test hose calculator: how many hose lines it takes to
 * reach 150% of a pump's rating, and the flow through each. The maths is
 * lib/pump-test.js, the previous site's formula number for number; this is the
 * form, the answer and the red card beside it. When it calculates is
 * useCalculator's.
 *
 * @param {{
 *   data: Record<string, any> & {
 *     formHeading?: string,
 *     buttonLabel?: string,
 *     resultHeading?: string,
 *     resultNote?: string,
 *     ctaHeading?: string,
 *     ctaBody?: string,
 *     primaryCTA?: object | null,
 *     disclaimer?: string,
 *   },
 * }} props Each field's wording is under its key in FIELDS, as
 *   {label, placeholder, hint}.
 */
export default function PumpCalculator({data}) {
  const trackingRoot = useTrackingRoot();
  const trackId = useTrackId();
  const {ran, values, result, message, fieldProps, onSubmit, submitProps} =
    useCalculator(EMPTY, evaluate);
  const {
    formHeading,
    buttonLabel,
    resultHeading,
    resultNote,
    ctaHeading,
    ctaBody,
    primaryCTA,
    disclaimer,
  } = data ?? {};

  // {flow} in a label: 150% of the rating typed so far.
  const rated = parseNumber(values.ratedCapacity);
  const testFlow =
    rated > 0
      ? `${(TEST_FLOW_FACTOR * rated).toLocaleString('en-US')} GPM`
      : '150%';
  const labelFor = ({key, label}) =>
    (data?.[key]?.label || label).replace('{flow}', testFlow);

  const lines = result?.lines;
  const flow = result ? Math.round(result.flowPerLine).toLocaleString('en-US') : null;
  const notes = (resultNote ?? '')
    .split(/\n\s*\n/)
    .map((text) => text.trim())
    .filter(Boolean);

  const copyText = result
    ? [
        ...FIELDS.map((field) => {
          const value = values[field.key];
          const picked = field.options?.find((option) => option.value === value);
          return `${labelFor(field).replace(/\s*:\s*$/, '')}: ${picked?.label ?? value}`;
        }),
        `Lines required: ${lines}`,
        `Flow per line: ${flow} GPM`,
      ].join('\n')
    : null;

  return (
    <section
      {...trackingRoot}
      className={styles.section}
      aria-label={formHeading ? undefined : 'Calculator'}
    >
      <div className={`${styles.inner} ${styles.columns}`}>
        <form className={styles.form} onSubmit={onSubmit} noValidate>
          {formHeading ? <h2 className={styles.cardHeading}>{formHeading}</h2> : null}
          <div className={styles.fields}>
            {FIELDS.map((field) => (
              <CalculatorField
                key={field.key}
                {...fieldProps(field.key)}
                label={labelFor(field)}
                placeholder={data?.[field.key]?.placeholder}
                hint={data?.[field.key]?.hint}
                options={field.options}
                inputMode={field.keypad ?? 'decimal'}
                trackingId={trackId(field.role)}
              />
            ))}
          </div>
          <p className={styles.formNote}>All fields marked * are required.</p>
          <button
            {...submitProps}
            className="btn btn--primary"
            data-track-id={trackId('calculate')}
          >
            {buttonLabel || 'Calculate'}
          </button>
          {/* About the setup as a whole, so no field can carry it. The result
              card says it too, and is what gets announced. */}
          <p className={styles.formError}>{message}</p>
        </form>

        <div className={styles.side}>
          <div className={`${styles.results} ${styles.compact}`}>
            {resultHeading ? (
              <h2 className={styles.cardHeading}>{resultHeading}</h2>
            ) : null}
            {/* The answer as a sentence, worded as the old page had it; it's
                also what a screen reader hears when the numbers change. */}
            <p className={styles.resultText} role="status">
              {result
                ? `This pump test will require ${lines} hose ${lines === 1 ? 'line' : 'lines'} flowing ${flow} GPM each.`
                : ran
                  ? message || 'No result yet. Check the fields marked in red.'
                  : 'Run the numbers to see the result.'}
            </p>

            <dl className={styles.pair}>
              <div>
                <dt>Lines required</dt>
                <dd className={styles.figure}>{lines ?? <Blank />}</dd>
                <dd className={styles.resultText}>
                  how many hose lines it takes to reach test flow
                </dd>
              </div>
              <div>
                <dt>Flow per line</dt>
                <dd className={styles.figure}>{flow ?? <Blank />}</dd>
                <dd className={styles.resultText}>GPM through each one</dd>
              </div>
            </dl>

            {notes.map((text) => (
              <p key={text} className={styles.resultText}>
                {text}
              </p>
            ))}
            <CopyResult
              text={copyText}
              className={styles.copy}
              trackingId={trackId('copy-result')}
            />
          </div>

          {ctaHeading ? (
            <div className={styles.promo}>
              <h2 className={styles.promoHeading}>{ctaHeading}</h2>
              {ctaBody ? <p className={styles.promoBody}>{ctaBody}</p> : null}
              {primaryCTA?.linkText && linkDestination(primaryCTA) ? (
                <CmsLink
                  link={primaryCTA}
                  className={`btn btn--inverse ${styles.promoButton}`}
                  trackRole="primary-cta"
                />
              ) : null}
            </div>
          ) : null}

          {disclaimer ? <p className={styles.formNote}>{disclaimer}</p> : null}
        </div>
      </div>
    </section>
  );
}

import Blank from '~/components/calculators/Blank';
import CalculatorField from '~/components/calculators/CalculatorField';
import CopyResult from '~/components/calculators/CopyResult';
import FlowCurve from '~/components/calculators/FlowCurve';
import {useCalculator} from '~/components/calculators/useCalculator';
import {parseReading, rateHydrant, readingErrors} from '~/lib/hydrant-flow';
import {useTrackId, useTrackingRoot} from '~/lib/tracking';
import styles from '~/components/calculators/Calculator.module.css';

/** The three inputs, in order, with the design's wording as the fallback. */
const FIELDS = [
  {
    key: 'staticPsi',
    cms: 'staticPressure',
    role: 'static-input',
    label: 'Static Pressure (PSI)',
  },
  {
    key: 'residualPsi',
    cms: 'residualPressure',
    role: 'residual-input',
    label: 'Residual Pressure (PSI)',
  },
  {
    key: 'testFlow',
    cms: 'testFlow',
    role: 'flow-input',
    label: 'Total Test Flow Rate (GPM)',
  },
];

const EMPTY = {staticPsi: '', residualPsi: '', testFlow: ''};

/** @param {typeof EMPTY} values */
function evaluate(values) {
  const readings = {
    staticPsi: parseReading(values.staticPsi),
    residualPsi: parseReading(values.residualPsi),
    testFlow: parseReading(values.testFlow),
  };
  const errors = readingErrors(readings);
  if (errors) return {result: null, errors};
  return {
    result: rateHydrant(readings),
    // Show what was used: a decimal is cut off, so the field says so.
    values: {
      staticPsi: String(readings.staticPsi),
      residualPsi: String(readings.residualPsi),
      testFlow: String(readings.testFlow),
    },
  };
}

/**
 * Hydrant Calculator module — sprint-06 hifi_hydrantflowcalculator.html.
 *
 * The working hydrant flow test calculator. The maths is lib/hydrant-flow.js,
 * the previous site's formula number for number; this is the form, the answer
 * and the curve around it. When it calculates is useCalculator's.
 *
 * @param {{
 *   data: {
 *     heading?: string,
 *     staticPressure?: {label?: string, placeholder?: string, hint?: string} | null,
 *     residualPressure?: {label?: string, placeholder?: string, hint?: string} | null,
 *     testFlow?: {label?: string, placeholder?: string, hint?: string} | null,
 *     buttonLabel?: string,
 *     resultNote?: string,
 *   },
 * }} props
 */
export default function HydrantCalculator({data}) {
  const trackingRoot = useTrackingRoot();
  const trackId = useTrackId();
  const {result, fieldProps, onSubmit, submitProps} = useCalculator(EMPTY, evaluate);
  const {heading, buttonLabel, resultNote} = data ?? {};

  return (
    <section
      {...trackingRoot}
      className={styles.section}
      aria-label={heading ? undefined : 'Calculator'}
    >
      <div className={styles.inner}>
        {heading ? <h2 className={styles.heading}>{heading}</h2> : null}

        <div className={styles.columns}>
          <form className={styles.form} onSubmit={onSubmit} noValidate>
            {FIELDS.map(({key, cms, role, label}) => (
              <CalculatorField
                key={key}
                {...fieldProps(key)}
                label={data?.[cms]?.label || label}
                placeholder={data?.[cms]?.placeholder}
                hint={data?.[cms]?.hint}
                trackingId={trackId(role)}
              />
            ))}
            <p className={styles.formNote}>All fields marked * are required.</p>
            <button
              {...submitProps}
              className="btn btn--primary"
              data-track-id={trackId('calculate')}
            >
              {buttonLabel || 'Calculate'}
            </button>
          </form>

          <Results result={result} note={resultNote} trackId={trackId} />
        </div>

        <figure className={styles.chartCard}>
          <FlowCurve result={result} />
        </figure>
      </div>
    </section>
  );
}

/**
 * @param {{
 *   result: ReturnType<typeof rateHydrant> | null,
 *   note?: string,
 *   trackId: (role: string) => string | undefined,
 * }} props
 */
function Results({result, note, trackId}) {
  const gpm = result?.ratedFlow.toLocaleString('en-US');

  return (
    <div className={styles.results}>
      {/* One sentence for a screen reader, instead of the whole card being
          re-read tile by tile. Always mounted: a live region inserted already
          holding text isn't announced. */}
      <p className="sr-only" role="status">
        {result
          ? `${gpm} GPM at 20 psi. Class ${result.hydrantClass.name}, marking color ${result.hydrantClass.color}. Pressure drop ${result.dropPercent}%${result.lowDrop ? ', which is low' : ''}.`
          : ''}
      </p>

      <dl>
        <dt>GPM at 20 psi</dt>
        <dd className={styles.headline}>{gpm ?? <Blank />}</dd>
      </dl>

      <dl className={styles.tiles}>
        <div className={styles.tile}>
          <dt>Class</dt>
          <dd className={styles.tileValue}>{result?.hydrantClass.name ?? <Blank />}</dd>
        </div>
        <div className={styles.tile}>
          <dt>Marking color</dt>
          <dd className={`${styles.tileValue} ${styles.tileWord}`}>
            {result ? (
              <>
                <span
                  className={styles.swatch}
                  style={{backgroundColor: result.hydrantClass.swatch}}
                  aria-hidden="true"
                />
                {result.hydrantClass.color}
              </>
            ) : (
              <Blank />
            )}
          </dd>
        </div>
        <div className={styles.tile}>
          <dt>% Pressure drop</dt>
          <dd className={styles.tileValue}>
            {result ? (
              <>
                {result.dropPercent}%
                {result.lowDrop ? <span className={styles.flag}>Low</span> : null}
              </>
            ) : (
              <Blank />
            )}
          </dd>
        </div>
      </dl>

      <div className={styles.resultsFoot}>
        <p className={styles.resultNote}>
          {result
            ? note || 'Based on your readings.'
            : 'Enter your readings to see the result.'}
        </p>
        <CopyResult text={copyText(result)} trackingId={trackId('copy-result')} />
      </div>
    </div>
  );
}

/** @param {ReturnType<typeof rateHydrant> | null} result */
function copyText(result) {
  if (!result) return null;
  const {staticPsi, residualPsi, testFlow, ratedFlow, dropPercent} = result;
  return (
    `Static ${staticPsi} PSI, residual ${residualPsi} PSI, test flow ${testFlow} GPM. ` +
    `GPM at 20 psi: ${ratedFlow}. Class: ${result.hydrantClass.name}. ` +
    `Marking color: ${result.hydrantClass.color}. Pressure drop: ${dropPercent}%.`
  );
}

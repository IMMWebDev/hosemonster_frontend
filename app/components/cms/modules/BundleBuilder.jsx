import {Fragment, useEffect, useId, useMemo, useReducer, useRef, useState} from 'react';
import {BUNDLE_ATTRIBUTE, toCartLine} from '~/lib/cart-lines';
import {useSearchParams} from 'react-router';
import {CartForm, Money} from '@shopify/hydrogen';
import CmsLink from '~/components/cms/CmsLink';
import {useAside} from '~/components/Aside';
import Drawer from '~/components/Drawer';
import UiIcon from '~/components/icons/UiIcon';
import ProductPhoto from '~/components/ProductPhoto';
import {
  OVER_MAX,
  REVIEW_LABEL,
  URL_PARAM,
  answerItems,
  buildModel,
  choiceAvailability,
  choicePrice,
  cleanName,
  computeBundle,
  decodeState,
  encodeState,
  picked,
  previewChoice,
  repairAnswers,
  rowFor,
  rowLabel,
} from '~/lib/bundle-builder';
import {useTrackId, useTrackingRoot} from '~/lib/tracking';
import {strapiSized} from '~/lib/strapi-media';
import {useDetailsAnimation} from '~/lib/use-details-animation';
import styles from './BundleBuilder.module.css';

/** The full-screen bundle, for the pinned bar's aria-controls. */
const BUNDLE_SHEET_ID = 'kit-bundle';

/**
 * Bundle Builder module — a step-by-step configurator (the Fire Pump Test
 * Bundle Builder first).
 *
 * The steps, choices and product rules live in a Strapi `bundle-builder`
 * entry this module points at; products, variants and prices come live from
 * Shopify (fetched by the route through getModuleProducts). The logic — lines,
 * quantities, which choices are possible, which variant each product uses —
 * is all in ~/lib/bundle-builder.js; this file is only the interface.
 *
 * Layout, following the configurator patterns shoppers already know (Apple,
 * Dell, Trek):
 *  - One step at a time under a single-row stepper (a progress bar above the
 *    step title on narrower screens).
 *  - "Your bundle" beside the step (full screen on narrow ones, opened from
 *    the kit case on the pinned bar): what's been
 *    picked, grouped by step with an Edit link each, the running total, what's
 *    left to choose, and Start over — reset lives with the thing it clears.
 *  - The step's Next button says where it goes, and when it can't be pressed
 *    the line beside it says what's still needed.
 *  - The last step reviews the whole bundle and adds it to the cart in one go.
 * Nothing is chosen for the visitor. Each choice shows what it adds and costs
 * for the chosen pump; anything that can't combine with an earlier answer is
 * shown disabled with the reason rather than silently dropped.
 *
 * The configuration is written to the page URL (`?bundle=…`) as it changes, so
 * a built bundle can be bookmarked or sent to someone, and survives a reload.
 *
 * @param {{
 *   data: {eyebrow?: string, heading?: string, body?: string, builder?: object},
 *   products?: Record<string, object>,
 * }} props
 */
export default function BundleBuilder({data, products = {}, baseUrl}) {
  const trackingRoot = useTrackingRoot();
  const trackId = useTrackId();
  const builder = data?.builder;
  const model = useMemo(() => buildModel(builder), [builder]);
  const [searchParams] = useSearchParams();
  const {open} = useAside();

  const [state, dispatch] = useReducer(
    (current, action) => reduce(current, action, model, products),
    null,
    () =>
      repairAnswers(model, decodeState(searchParams.get(URL_PARAM), model), products),
  );

  const stepCount = model.steps.length;
  const [step, setStep] = useState(0);
  // A bundle opened from a shared link has its answers already: every step up
  // to the first unfinished one (or the review, if none) is reachable at once.
  const [furthest, setFurthest] = useState(() => {
    const open = model.steps.findIndex(
      (s) => !s.questions.every((q) => questionAnswered(q, state, model, products)),
    );
    return open === -1 ? stepCount : open;
  });
  const interacted = useRef(Boolean(searchParams.get(URL_PARAM)));
  const headingRef = useRef(null);
  const progressRef = useRef(null);
  // The step the effect below last acted on. A "first render" flag doesn't
  // survive StrictMode, which runs mount effects twice in dev: the second run
  // scrolled every fresh page load down to the builder.
  const prevStep = useRef(step);

  const bundle = useMemo(
    () => computeBundle(model, state, products),
    [model, state, products],
  );

  // Keep the URL in step with the configuration, without a navigation — a
  // navigation would re-run the page loader on every click. History state is
  // passed through untouched: React Router keeps its own keys in it.
  useEffect(() => {
    if (!interacted.current) return;
    const url = new URL(window.location.href);
    url.searchParams.set(URL_PARAM, encodeState(state));
    window.history.replaceState(window.history.state, '', url);
  }, [state]);

  // A new step: bring the row of steps to the top of the view, with the new
  // step under it, so you see where you've got to. Only when it isn't all in
  // view already — it's gone off the top (Next pressed at the bottom of a long
  // step), or the step's heading is well down the page (Next pressed with the
  // hero still showing). Focus moves to the heading, so keyboard and
  // screen-reader users start there.
  useEffect(() => {
    if (prevStep.current === step) return;
    prevStep.current = step;
    const heading = headingRef.current;
    if (!heading) return;
    const steps = progressRef.current;
    const clear = steps ? parseFloat(getComputedStyle(steps).scrollMarginTop) : 0;
    if (
      steps &&
      (steps.getBoundingClientRect().top < clear - 1 ||
        heading.getBoundingClientRect().top > window.innerHeight * 0.6)
    ) {
      steps.scrollIntoView({block: 'start'});
    }
    heading.focus({preventScroll: true});
  }, [step]);

  if (!builder || stepCount === 0) return null;

  const act = (action) => {
    interacted.current = true;
    dispatch(action);
  };

  const goTo = (n) => {
    const next = Math.max(0, Math.min(stepCount, n));
    setStep(next);
    setFurthest((f) => Math.max(f, next));
  };

  const started =
    state.gpm != null ||
    (state.touched ?? []).length > 0 ||
    Object.keys(state.overrides ?? {}).length > 0;

  // Back to a blank builder: every answer cleared and ?bundle= taken off the
  // URL, so a reload or a shared link doesn't bring the old bundle back. False
  // if they thought better of it.
  const restart = () => {
    if (!window.confirm('Clear all your choices and start over?')) return false;
    interacted.current = false;
    dispatch({type: 'reset'});
    const url = new URL(window.location.href);
    url.searchParams.delete(URL_PARAM);
    window.history.replaceState(window.history.state, '', url);
    setFurthest(0);
    if (step === 0) headingRef.current?.focus();
    else setStep(0);
    return true;
  };

  const isReview = step === stepCount;
  const hasIntro = Boolean(data.eyebrow || data.heading || data.body);
  const current = model.steps[step];
  const stepComplete = (s) =>
    model.steps[s].questions.every((q) => questionAnswered(q, state, model, products));
  const titles = [...model.steps.map((s) => s.title), REVIEW_LABEL];
  const blocker = isReview ? null : stepBlocker(current, state, model, products);
  const canLeave = !isReview && !blocker && stepComplete(step);
  // The pinned bar goes a step at a time, so nobody misses the add-ons at the
  // end, and to the review from the last step — or from any step once they've
  // been there, so changing one answer doesn't mean stepping through the rest.
  const reviewNext =
    step === stepCount - 1 || (furthest === stepCount && bundle.complete);
  const itemCount = `${bundle.items.length} ${bundle.items.length === 1 ? 'item' : 'items'}`;
  const override = (entryKey, variantId) => act({type: 'override', entryKey, variantId});

  return (
    <section {...trackingRoot} className={styles.section}>
      <div className={styles.inner}>
        {hasIntro ? (
          <div className={styles.intro}>
            {data.eyebrow ? <p className={styles.eyebrow}>{data.eyebrow}</p> : null}
            {data.heading ? <h2 className={styles.heading}>{data.heading}</h2> : null}
            {data.body ? <p className={styles.body}>{data.body}</p> : null}
          </div>
        ) : null}
        {/* Under a hero that already says it, nothing is shown — but the
            steps' headings still need one to sit under. */}
        {data.heading ? null : <h2 className="sr-only">{model.name}</h2>}

        <nav
          ref={progressRef}
          className={styles.progress}
          aria-label="Bundle builder steps"
          style={{'--steps': titles.length}}
        >
          <ol className={styles.progressList}>
            {titles.map((title, i) => {
              const done = i < stepCount && stepComplete(i) && i < furthest;
              const reachable = i <= furthest;
              return (
                <li key={title + i} data-reached={reachable ? '' : undefined}>
                  <button
                    type="button"
                    className={styles.progressStep}
                    data-state={i === step ? 'current' : done ? 'done' : 'todo'}
                    aria-current={i === step ? 'step' : undefined}
                    disabled={!reachable}
                    onClick={() => goTo(i)}
                    data-track-id={trackId(i === stepCount ? 'step-review' : `step-${i + 1}`)}
                  >
                    <span className={styles.progressNumber} aria-hidden="true">
                      {done && i !== step ? <CheckIcon /> : i + 1}
                    </span>
                    <span className={styles.progressLabel}>{title}</span>
                    {done ? <span className="sr-only">, completed</span> : null}
                  </button>
                </li>
              );
            })}
          </ol>
        </nav>

        <div className={styles.layout} data-review={isReview ? '' : undefined}>
          {/* Its own row, so the step's choices and the summary beside them start
              level under it. */}
          <div className={styles.stepHead}>
            <p className={styles.stepCount}>
              {isReview ? 'Last step' : `Step ${step + 1} of ${stepCount}`}
            </p>
            <h3 className={styles.stepTitle} ref={headingRef} tabIndex={-1}>
              {isReview ? 'Review your bundle' : current.title}
            </h3>
            {!isReview && current.description ? (
              <p className={styles.stepDescription}>{current.description}</p>
            ) : null}
          </div>

          <div className={styles.main}>
            {isReview ? (
              <ReviewList
                model={model}
                gpm={state.gpm}
                items={bundle.items}
                onOverride={override}
                onEdit={goTo}
              />
            ) : (
              <div className={styles.questions}>
                {current.questions.map((q) => (
                  <Question
                    key={q.key}
                    q={q}
                    qIndex={model.questions.indexOf(q)}
                    model={model}
                    state={state}
                    products={products}
                    baseUrl={baseUrl}
                    act={act}
                  />
                ))}
              </div>
            )}

            {/* Why Next can't be pressed yet, rather than a dead button. The live
                region stays mounted so the change is announced; the visible
                line only takes up room when there's something to say. */}
            <span className="sr-only" aria-live="polite">
              {blocker ? `${blocker} to continue` : null}
            </span>
            {/* Wide screens; the pinned bar has these on narrow ones. */}
            <div className={styles.nav}>
              {step > 0 ? (
                <button
                  type="button"
                  className={`btn btn--tertiary ${styles.navBack}`}
                  onClick={() => goTo(step - 1)}
                  data-track-id={trackId('prev-step')}
                >
                  Back
                </button>
              ) : null}
              {blocker ? (
                <p className={styles.navHint} aria-hidden="true">
                  {blocker} to continue
                </p>
              ) : null}
              {!isReview ? (
                <button
                  type="button"
                  className={`btn btn--primary ${styles.navNext}`}
                  disabled={!canLeave}
                  onClick={() => goTo(step + 1)}
                  data-track-id={trackId('next-step')}
                >
                  {step === stepCount - 1 ? 'Review Bundle' : `Next: ${titles[step + 1]}`}
                </button>
              ) : null}
            </div>
          </div>

          <div className={styles.side}>
            <Summary
              review={isReview}
              model={model}
              bundle={bundle}
              state={state}
              currentStep={step}
              onAdd={() => open('cart')}
              onEdit={goTo}
              onReview={() => goTo(stepCount)}
              onRestart={started ? restart : null}
            />
          </div>
        </div>

        {/* Narrow screens: a bar pinned to the bottom of the view has a kit
            case, which opens the bundle and its total, then Back and the way
            on — Next, then Review, then the cart. It stands in for the summary beside the step
            and the Next button under it, so it says what that would: why it
            can't be pressed yet. */}
        <div className={styles.mobileBar}>
          {isReview ? null : (
            <button
              type="button"
              className={styles.barBundle}
              onClick={() => open('bundle')}
              aria-haspopup="dialog"
              aria-controls={BUNDLE_SHEET_ID}
              data-track-id={trackId('view-bundle')}
            >
              <UiIcon name="kit" size={24} />
              {bundle.items.length ? (
                <span className={styles.barCount} aria-hidden="true">
                  {bundle.items.length}
                </span>
              ) : null}
              <span className="sr-only">
                View your bundle{bundle.items.length ? `, ${itemCount}` : ''}
              </span>
            </button>
          )}
          {/* The hint is announced from the step's own live region. */}
          <p className={styles.barLabel} aria-hidden={blocker ? 'true' : undefined}>
            {blocker ??
              (!isReview
                ? `Step ${step + 1} of ${stepCount}`
                : bundle.complete
                  ? itemCount
                  : choicesLeft(bundle))}
          </p>
          {step > 0 ? (
            <button
              type="button"
              className={`btn btn--tertiary ${styles.barBack}`}
              onClick={() => goTo(step - 1)}
              data-track-id={trackId('mobile-prev-step')}
            >
              <UiIcon name="back" size={20} />
              <span className={styles.barBackLabel}>Back</span>
            </button>
          ) : null}
          {isReview ? (
            <AddBundle
              model={model}
              bundle={bundle}
              onAdd={() => open('cart')}
              trackRole="mobile-add-to-cart"
              short
            />
          ) : (
            <button
              type="button"
              className="btn btn--primary"
              onClick={() => goTo(reviewNext ? stepCount : step + 1)}
              disabled={!canLeave}
              data-track-id={trackId(reviewNext ? 'mobile-review' : 'mobile-next-step')}
            >
              {reviewNext ? 'Review' : 'Next'}
            </button>
          )}
        </div>
        <BundleSheet
          model={model}
          bundle={bundle}
          gpm={state.gpm}
          onEdit={goTo}
          onRestart={started ? restart : null}
        />
      </div>
    </section>
  );
}

/* -------------------------------------------------------------------------- */
/* State                                                                        */
/* -------------------------------------------------------------------------- */

/**
 * @param {object} current
 * @param {object} action
 * @param {ReturnType<typeof buildModel>} model
 * @param {Record<string, object>} products
 */
function reduce(current, action, model, products) {
  const touched = new Set(current.touched ?? []);
  let next = current;

  switch (action.type) {
    case 'rating':
      next = {...current, gpm: action.gpm};
      break;
    case 'choose':
      touched.add(action.key);
      next = {
        ...current,
        answers: {...current.answers, [action.key]: action.choice},
        touched: [...touched],
      };
      break;
    case 'toggle': {
      touched.add(action.key);
      const list = picked(current.answers, action.key);
      const answer = list.includes(action.choice)
        ? list.filter((c) => c !== action.choice)
        : [...list, action.choice].sort((a, b) => a - b);
      next = {
        ...current,
        answers: {...current.answers, [action.key]: answer},
        touched: [...touched],
      };
      break;
    }
    case 'override':
      return {
        ...current,
        overrides: {...current.overrides, [action.entryKey]: action.variantId},
      };
    case 'reset':
      next = decodeState(null, model);
      break;
    default:
      return current;
  }
  return repairAnswers(model, next, products);
}

/**
 * @param {object} q
 * @param {object} state
 * @param {ReturnType<typeof buildModel>} model
 * @param {Record<string, object>} products
 */
function questionAnswered(q, state, model, products) {
  if (q.questionType === 'pumpRating') return Boolean(rowFor(model, state.gpm));
  // A picked product with an option still to choose (a gauge's PSI range)
  // leaves the question open, optional or not.
  const qIndex = model.questions.indexOf(q);
  if (answerItems(model, state, products, qIndex).some((i) => i.choosable)) return false;
  if (q.isRequired === false) return true;
  return picked(state.answers, q.key).length > 0;
}

/**
 * What the visitor still has to do on this step before Next, in words — or
 * null when the step is done.
 *
 * @param {object} step
 * @param {object} state
 * @param {ReturnType<typeof buildModel>} model
 * @param {Record<string, object>} products
 * @returns {string | null}
 */
function stepBlocker(step, state, model, products) {
  for (const q of step.questions) {
    if (questionAnswered(q, state, model, products)) continue;
    // Over the table's top rating: the step shows the contact message instead.
    if (q.questionType === 'pumpRating') {
      return state.gpm === OVER_MAX ? null : 'Choose your pump rating';
    }
    const open = answerItems(model, state, products, model.questions.indexOf(q)).find(
      (i) => i.choosable,
    );
    return open
      ? `Choose the ${open.pendingOption.toLowerCase()}`
      : `Choose ${q.title.toLowerCase()}`;
  }
  return null;
}

/**
 * "5 choices left" — questions not answered plus product options not chosen.
 *
 * @param {ReturnType<typeof computeBundle>} bundle
 */
function choicesLeft(bundle) {
  const n = bundle.missing.length + bundle.toChoose.length;
  return `${n} ${n === 1 ? 'choice' : 'choices'} left`;
}

/* -------------------------------------------------------------------------- */
/* Questions                                                                    */
/* -------------------------------------------------------------------------- */

/**
 * @param {{q: object, qIndex: number, model: object, state: object, products: object, baseUrl?: string, act: Function}} props
 */
function Question({q, qIndex, model, state, products, baseUrl, act}) {
  const fieldsetRef = useRef(null);
  const trackId = useTrackId();
  if (q.questionType === 'pumpRating') {
    return <PumpRating q={q} model={model} state={state} act={act} />;
  }

  const multiple = q.selection === 'multiple';
  const chosen = picked(state.answers, q.key);
  const availability = q.choices.map((_, c) =>
    choiceAvailability(model, state, products, qIndex, c),
  );
  // Options of the picked products that nothing else sets — the visitor
  // chooses them here, where they picked the product. Items still waiting on
  // a later question (the thread) get theirs once it's answered.
  const pickers = answerItems(model, state, products, qIndex).filter(
    (i) => i.freeOptions.length > 0 && (i.choosable || !i.pendingOption),
  );

  // Pills can't hold a reason the way a card does, so the reasons are listed
  // once under the group — visible without hover, and readable in order.
  const chipReasons = {};
  if (q.questionType === 'variant') {
    q.choices.forEach((choice, c) => {
      const {available, reason} = availability[c];
      if (available || !reason) return;
      (chipReasons[reason] ??= []).push(choice.label);
    });
  }

  // What each pick would really do — priced after later answers are repaired,
  // with any change to them spelled out on the card.
  const previews = q.choices.map((_, c) =>
    q.questionType === 'product' && availability[c].available
      ? previewChoice(model, state, products, qIndex, c)
      : null,
  );
  const photos = q.choices.map((choice, c) => choiceImage(choice, previews[c]?.res, products));
  // What "No Elbow" goes without: the question's first product.
  const without = photos.find(Boolean) ?? null;

  return (
    <fieldset className={styles.question} ref={fieldsetRef} tabIndex={-1}>
      <legend className={styles.legend}>
        <span className={styles.questionTitle}>{q.title}</span>
        {q.badge ? <span className={styles.badge}>{q.badge}</span> : null}
        {q.isRequired === false && !q.badge ? (
          <span className={styles.badgeQuiet}>Optional</span>
        ) : null}
      </legend>

      <Info text={q.infoBubble} trackRole={`details-toggle-${keyRole(q.key)}`} />

      <div
        className={
          q.questionType === 'variant' ? styles.chipGroup : styles.choiceGrid
        }
      >
        {q.choices.map((choice, c) => {
          const selected = chosen.includes(c);
          const preview = previews[c];

          const onChange = () =>
            multiple
              ? act({type: 'toggle', key: q.key, choice: c})
              : act({type: 'choose', key: q.key, choice: c});

          return q.questionType === 'variant' ? (
            <VariantChip
              key={choice.id ?? c}
              name={q.key}
              choice={choice}
              selected={selected}
              availability={availability[c]}
              onChange={onChange}
              trackRole={`choice-${keyRole(q.key)}-${c + 1}`}
            />
          ) : (
            <ChoiceCard
              key={choice.id ?? c}
              name={q.key}
              multiple={multiple}
              choice={choice}
              selected={selected}
              availability={availability[c]}
              res={preview?.res ?? null}
              photo={photos[c]}
              without={without}
              baseUrl={baseUrl}
              changes={selected ? [] : (preview?.changes ?? [])}
              onChange={onChange}
              trackRole={`choice-${keyRole(q.key)}-${c + 1}`}
            />
          );
        })}
      </div>

      {Object.keys(chipReasons).length ? (
        <ul className={styles.chipReasons} role="list">
          {Object.entries(chipReasons).map(([reason, labels]) => (
            <li key={reason}>
              {labels.join(', ')}: {reason.charAt(0).toLowerCase() + reason.slice(1)}
            </li>
          ))}
        </ul>
      ) : null}

      {pickers.length ? (
        <div className={styles.pickers}>
          {pickers.map((item) => (
            <OptionPicker
              key={item.entryKey}
              item={item}
              onChange={(variantId) =>
                act({type: 'override', entryKey: item.entryKey, variantId})
              }
              trackRole={`option-${keyRole(item.entryKey)}`}
            />
          ))}
        </div>
      ) : null}

      {q.isRequired === false && !multiple && chosen.length > 0 ? (
        <button
          type="button"
          className={styles.textButton}
          onClick={() => {
            act({type: 'choose', key: q.key, choice: null});
            // The button disappears with the selection; keep focus in the
            // question rather than dropping it to the top of the page.
            fieldsetRef.current?.focus();
          }}
          data-track-id={trackId(`clear-${keyRole(q.key)}`)}
        >
          Clear Selection
        </button>
      ) : null}

      {q.helpLink ? (
        <p className={styles.helpLink}>
          <CmsLink
            link={q.helpLink}
            className={styles.link}
            trackRole={`help-${keyRole(q.key)}`}
          />
        </p>
      ) : null}
    </fieldset>
  );
}

/**
 * @param {{q: object, model: object, state: object, act: Function}} props
 */
function PumpRating({q, model, state, act}) {
  const id = useId();
  const trackId = useTrackId();
  const max = model.rows[model.rows.length - 1];
  const overLabel =
    model.overMaxLabel ||
    (model.overMaxMessage && max ? `More than ${rowLabel(max)}` : '');

  return (
    <div className={styles.question}>
      <label htmlFor={id} className={styles.legend}>
        <span className={styles.questionTitle}>{q.title}</span>
        {q.badge ? <span className={styles.badge}>{q.badge}</span> : null}
      </label>
      <Info text={q.infoBubble} trackRole={`details-toggle-${keyRole(q.key)}`} />

      <select
        id={id}
        className={styles.select}
        data-track-id={trackId('pump-rating')}
        value={state.gpm ?? ''}
        onChange={(e) => {
          const v = e.target.value;
          act({type: 'rating', gpm: v === '' ? null : v === OVER_MAX ? OVER_MAX : Number(v)});
        }}
      >
        <option value="">Choose your pump’s rated capacity</option>
        {model.rows.map((r) => (
          <option key={r.pumpGpm} value={r.pumpGpm}>
            {rowLabel(r)}
          </option>
        ))}
        {overLabel ? <option value={OVER_MAX}>{overLabel}</option> : null}
      </select>

      {/* Always mounted: a live region inserted already holding text is not
          announced, so the first rating picked used to be read out as
          nothing. */}
      <div aria-live="polite">
        <PumpResult model={model} gpm={state.gpm} />
      </div>
    </div>
  );
}

/**
 * What the pump's rating works out to — how many test lines, and the flow each
 * carries — or, for a pump past the table, how to get help. Under the menu it's
 * chosen from, and on the review step, where `showRating` puts the rating
 * itself in front.
 *
 * @param {{model: object, gpm: number | 'over' | null, showRating?: boolean}} props
 */
function PumpResult({model, gpm, showRating = false}) {
  const row = rowFor(model, gpm);

  if (gpm === OVER_MAX) {
    return (
      <div className={styles.overMax}>
        {model.overMaxMessage ? <p>{model.overMaxMessage}</p> : null}
        {model.overMaxLink ? (
          <CmsLink
            link={model.overMaxLink}
            className="btn btn--secondary"
            trackRole="over-max-cta"
          />
        ) : null}
      </div>
    );
  }
  if (!row) return null;

  return (
    <div className={styles.readout}>
      {showRating ? (
        <p className={styles.readoutLines}>
          <strong>{rowLabel(row)}</strong> pump
        </p>
      ) : null}
      <p className={styles.readoutLines}>
        <strong>{row.lines}</strong> test {row.lines === 1 ? 'line' : 'lines'}
      </p>
      <ul className={styles.readoutFlows} role="list">
        {row.flowPerLine100 ? (
          <li>
            100% test: {row.streams100 ?? row.lines} of {row.lines} flowing at{' '}
            {row.flowPerLine100} GPM each
          </li>
        ) : null}
        {row.flowPerLine150 ? (
          <li>
            150% test: all {row.lines} flowing at {row.flowPerLine150} GPM each
          </li>
        ) : null}
      </ul>
    </div>
  );
}

/**
 * The client's "info bubble". A native disclosure: it works before hydration,
 * is keyboard- and screen-reader-friendly out of the box, and on a phone opens
 * in place rather than as a hover tooltip nobody can reach. It slides open, as
 * the site's other disclosures do (useDetailsAnimation).
 *
 * @param {{text?: string, trackRole?: string}} props
 */
function Info({text, trackRole}) {
  const trackId = useTrackId();
  const {detailsRef, panelRef, onSummaryClick} = useDetailsAnimation();
  if (!text) return null;
  return (
    <details ref={detailsRef} className={styles.info}>
      <summary
        className={styles.infoToggle}
        onClick={onSummaryClick}
        data-track-id={trackId(trackRole)}
      >
        <InfoIcon />
        <span>Why This Matters</span>
      </summary>
      <div ref={panelRef} className={styles.infoPanel}>
        <p className={styles.infoText}>{text}</p>
      </div>
    </details>
  );
}

/**
 * @param {{
 *   name: string, multiple: boolean, choice: object, selected: boolean,
 *   availability: {available: boolean, reason: string},
 *   res: ReturnType<typeof resolveChoice> | null, photo?: object | null,
 *   without?: object | null,
 *   baseUrl?: string, onChange: () => void, trackRole?: string,
 * }} props
 */
function ChoiceCard({name, multiple, choice, selected, availability, res, photo, without, baseUrl, changes = [], onChange, trackRole}) {
  const trackId = useTrackId();
  const disabled = !availability.available;
  const price = res ? choicePrice(res) : null;
  // Whenever more than one of anything goes in, spell out "2 × $807" under the
  // total, so it isn't read as the price of one.
  const breakdown =
    price?.total != null && res.items.some((i) => i.quantity > 1)
      ? res.items.filter((i) => i.quantity)
      : null;
  // "Coming soon" is usually the badge too — don't say it twice.
  const showReason = disabled && !(choice.comingSoon && choice.badge);

  return (
    <label
      className={styles.card}
      data-selected={selected ? '' : undefined}
      data-disabled={disabled ? '' : undefined}
    >
      <input
        type={multiple ? 'checkbox' : 'radio'}
        name={name}
        className={styles.hiddenInput}
        checked={selected}
        disabled={disabled}
        onChange={onChange}
        data-track-id={trackId(trackRole)}
      />
      <ChoiceMedia
        choice={choice}
        product={photo}
        without={!disabled && !price ? without : null}
        baseUrl={baseUrl}
      />
      <span className={styles.cardBody}>
        <span className={styles.cardTitleRow}>
          <span className={styles.cardTitle}>{choice.label}</span>
          {choice.badge ? (
            <span className={styles.badge}>{choice.badge}</span>
          ) : null}
        </span>
        {choice.description ? (
          <span className={styles.cardDescription}>{choice.description}</span>
        ) : null}
        <span className={styles.cardPrice}>
          {disabled ? (
            showReason ? <span className={styles.reason}>{availability.reason}</span> : null
          ) : !price ? (
            'Nothing added'
          ) : price.total == null ? (
            <span className={styles.muted}>Price depends on your pump rating</span>
          ) : (
            <>
              {price.from ? 'From ' : 'Adds '}
              <Price amount={price.total} currencyCode={price.currencyCode} />
              {breakdown ? (
                <span className={styles.cardBreakdown}>
                  {breakdown.map((i, k) => (
                    <Fragment key={i.entryKey}>
                      {k ? ' + ' : ''}
                      {i.quantity} × <Price amount={unitPrice(i)} currencyCode={price.currencyCode} />
                    </Fragment>
                  ))}
                </span>
              ) : null}
            </>
          )}
        </span>
        {changes.length ? (
          <span className={styles.cardChanges}>{changes.join('. ')}</span>
        ) : null}
      </span>
      <span className={styles.check} aria-hidden="true">
        <CheckIcon />
      </span>
    </label>
  );
}

/**
 * The photo of the first product a choice adds, or null. A choice that can't be
 * picked right now resolves to nothing, but still has its product to show.
 *
 * @param {object} choice
 * @param {ReturnType<typeof resolveChoice> | null | undefined} res
 * @param {Record<string, object>} products
 */
function choiceImage(choice, res, products) {
  const first = res?.items?.[0];
  return (
    first?.variant?.image ??
    first?.product?.featuredImage ??
    products[choice.products?.[0]?.productHandle?.trim()]?.featuredImage ??
    null
  );
}

/**
 * The top of a choice's card. Never blank, which looked broken:
 *
 *   - the product it adds;
 *   - else the choice's own photo from Strapi ("Open Atmosphere"), edge to edge;
 *   - else, for a choice that adds nothing ("No Elbow"), what it goes without,
 *     faded, under a "none" sign;
 *   - else — not out yet, no photo — the brand's mark.
 *
 * @param {{choice: object, product: object | null, without: object | null, baseUrl?: string}} props
 */
function ChoiceMedia({choice, product, without, baseUrl}) {
  const own = product ? undefined : strapiSized(choice.image, baseUrl, 700);
  const photo = product ?? (own ? null : without);
  return (
    <span
      className={styles.cardMedia}
      data-kind={product ? 'product' : own ? 'photo' : without ? 'none' : 'missing'}
      aria-hidden="true"
    >
      {photo ? (
        <ProductPhoto
          image={photo}
          sizes="(min-width: 700px) 340px, 112px"
          alt=""
          className={styles.cardImage}
          style={{width: '100%', height: '100%'}}
        />
      ) : null}
      {own ? <img src={own} alt="" className={styles.cardPhoto} loading="lazy" /> : null}
      {!product && !own ? (
        <span className={without ? styles.cardNone : styles.cardFlame}>
          {without ? <UiIcon name="none" size={56} /> : null}
        </span>
      ) : null}
    </span>
  );
}

/**
 * @param {{name: string, choice: object, selected: boolean, availability: object, onChange: () => void, trackRole?: string}} props
 */
function VariantChip({name, choice, selected, availability, onChange, trackRole}) {
  const trackId = useTrackId();
  const disabled = !availability.available;
  return (
    <label
      className={styles.chip}
      data-selected={selected ? '' : undefined}
      data-disabled={disabled ? '' : undefined}
    >
      <input
        type="radio"
        name={name}
        className={styles.hiddenInput}
        checked={selected}
        disabled={disabled}
        onChange={onChange}
        data-track-id={trackId(trackRole)}
      />
      <span>{choice.label}</span>
    </label>
  );
}

/* -------------------------------------------------------------------------- */
/* Summary + cart                                                               */
/* -------------------------------------------------------------------------- */

/**
 * The bundle's items under the step that added them, in step order.
 *
 * @param {object} model
 * @param {object[]} items
 * @returns {Array<{step: number, title: string, items: object[]}>}
 */
function groupByStep(model, items) {
  const groups = [];
  for (const item of items) {
    // Entry keys start with the step index ("2.0:1:0").
    const step = Number(String(item.entryKey).split('.')[0]);
    let group = groups.find((g) => g.step === step);
    if (!group) {
      group = {step, title: model.steps[step]?.title ?? '', items: []};
      groups.push(group);
    }
    group.items.push(item);
  }
  return groups.sort((x, y) => x.step - y.step);
}

/** What the bundle is called in the cart: the builder and the pump's rating. */
function bundleName(model, row) {
  return row ? `${model.name} · ${rowLabel(row)}` : model.name;
}

/**
 * The step's name with a link back to it — the quickest way to change one
 * answer, and on narrow screens (no stepper) the way to jump back.
 *
 * @param {{as: 'h4' | 'h5', group: {step: number, title: string}, onEdit?: (step: number) => void}} props
 */
function GroupHead({as: Title, group, onEdit}) {
  const trackId = useTrackId();
  return (
    <div className={styles.groupHead}>
      <Title className={styles.groupTitle}>{group.title}</Title>
      {onEdit ? (
        <button
          type="button"
          className={styles.editLink}
          onClick={() => onEdit(group.step)}
          data-track-id={trackId(`edit-step-${group.step + 1}`)}
        >
          Edit<span className="sr-only"> {group.title}</span>
        </button>
      ) : null}
    </div>
  );
}

/**
 * The review step: the pump and what it calls for, then everything in the
 * bundle with its photo, laid out as the cart's lines are, where each product
 * option can still be set or changed. The total and Add to cart stay beside it in the Summary, where they've been all
 * along.
 *
 * @param {{
 *   model: object, gpm: number | 'over' | null, items: object[],
 *   onOverride: Function, onEdit: (step: number) => void,
 * }} props
 */
function ReviewList({model, gpm, items, onOverride, onEdit}) {
  const groups = groupByStep(model, items);
  const pumpStep = model.steps.findIndex((s) =>
    s.questions.some((q) => q.questionType === 'pumpRating'),
  );
  const pump =
    gpm != null && pumpStep >= 0
      ? {step: pumpStep, title: model.steps[pumpStep].title}
      : null;
  if (!groups.length && !pump) {
    return <p className={styles.empty}>Your choices will appear here as you build.</p>;
  }
  return (
    <div className={styles.review}>
      {pump ? (
        <div className={styles.reviewGroup}>
          <GroupHead as="h4" group={pump} onEdit={onEdit} />
          <div className={styles.reviewPump}>
            <PumpResult model={model} gpm={gpm} showRating />
          </div>
        </div>
      ) : null}
      {groups.map((group) => (
        <div key={group.step} className={styles.reviewGroup}>
          <GroupHead as="h4" group={group} onEdit={onEdit} />
          <ul className={styles.items} role="list">
            {group.items.map((item) => (
              <ReviewItem key={item.entryKey} item={item} onOverride={onOverride} />
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}

/**
 * "1,500 GPM pump · 6 test lines", or what to do to get one.
 *
 * @param {object | null} row
 * @param {number | string | null} gpm
 */
function bundleMeta(row, gpm) {
  if (row) {
    return `${rowLabel(row)} pump · ${row.lines} test ${row.lines === 1 ? 'line' : 'lines'}`;
  }
  return gpm === OVER_MAX
    ? 'Custom bundle — contact us'
    : 'Choose your pump rating to see quantities';
}

/**
 * The subtotal, what's left to choose, and anything that can't be bought
 * online. Beside the steps a count is enough (the stepper shows where); the
 * review spells each one out (`spellOut`).
 *
 * @param {{bundle: ReturnType<typeof computeBundle>, spellOut?: boolean}} props
 */
function Totals({bundle, spellOut = false}) {
  const {items, subtotal, currencyCode, unavailable, missing, toChoose} = bundle;
  const stillToChoose = [
    ...missing.map((q) => q.title),
    ...toChoose.map((i) => `${i.pendingOption} for ${i.displayTitle ?? i.product.title}`),
  ];

  return (
    <>
      <div className={styles.subtotal}>
        <span>Subtotal</span>
        <strong>
          <Price amount={subtotal} currencyCode={currencyCode} />
        </strong>
      </div>

      {stillToChoose.length ? (
        <p className={styles.status}>
          {spellOut ? `Still to choose: ${stillToChoose.join(', ')}.` : `${choicesLeft(bundle)}.`}
          {items.some((i) => i.pendingOption)
            ? ' “From” prices aren’t in the subtotal until they’re final.'
            : ''}
        </p>
      ) : null}

      {unavailable.length ? (
        <p className={styles.notice}>
          {unavailable.length === 1 ? '1 item' : `${unavailable.length} items`} can’t be
          bought online yet and won’t be added to the cart
          {spellOut ? `: ${unavailable.map((i) => i.product.title).join(', ')}` : ''}. Contact us
          to order {unavailable.length === 1 ? 'it' : 'them'}.
        </p>
      ) : null}
    </>
  );
}

/**
 * The whole bundle over the whole screen, on a phone or tablet: opened from
 * the kit case on the pinned bar, closed with its ×, Escape or Back. The same
 * list as the review, to read rather than change — Edit goes to the step.
 *
 * @param {{
 *   model: object, bundle: ReturnType<typeof computeBundle>,
 *   gpm: number | string | null, onEdit: (step: number) => void,
 *   onRestart: (() => boolean) | null,
 * }} props
 */
function BundleSheet({model, bundle, gpm, onEdit, onRestart}) {
  const {close} = useAside();
  return (
    <Drawer type="bundle" id={BUNDLE_SHEET_ID} label="Your bundle" full>
      <Drawer.Head title="Your bundle" meta={bundleMeta(bundle.row, gpm)} />
      <Drawer.Body className={styles.sheetBody}>
        <ReviewList
          model={model}
          gpm={gpm}
          items={bundle.items}
          onEdit={(step) => {
            // close, not the drawer's own dismiss: that hands focus back to
            // the bar, and it belongs on the step.
            close();
            onEdit(step);
          }}
        />
      </Drawer.Body>
      <Drawer.Foot className={styles.sheetFoot}>
        <Totals bundle={bundle} />
        {onRestart ? (
          <StartOver
            onClick={() => {
              if (onRestart()) close();
            }}
          />
        ) : null}
      </Drawer.Foot>
    </Drawer>
  );
}

/**
 * The running bundle, beside every step: what's in it so far, the total and
 * Add to cart. On the review step (`review`) the list is the step itself, so
 * this is just the total — and it spells out anything still in the way.
 *
 * @param {{
 *   review?: boolean, model: object, bundle: ReturnType<typeof computeBundle>,
 *   state: object, currentStep: number, onAdd: Function,
 *   onEdit: (step: number) => void, onReview?: Function, onRestart?: Function | null,
 * }} props
 */
function Summary({
  review = false,
  model,
  bundle,
  state,
  currentStep,
  onAdd,
  onEdit,
  onReview,
  onRestart,
}) {
  const trackId = useTrackId();
  const {row, items, complete} = bundle;
  const groups = review ? [] : groupByStep(model, items);
  const meta = bundleMeta(row, state.gpm);

  return (
    <div
      className={styles.summary}
      role="region"
      aria-label="Your bundle"
    >
      <div className={styles.summaryHead}>
        <div className={styles.summaryTitleRow}>
          <h4 className={styles.summaryTitle}>Your bundle</h4>
          {onRestart ? <StartOver onClick={onRestart} /> : null}
        </div>
        <p className={styles.summaryMeta}>{meta}</p>
      </div>

      {groups.length ? (
        <div className={styles.groups}>
          {groups.map((group) => (
            <div key={group.step} className={styles.group}>
              <GroupHead
                as="h5"
                group={group}
                onEdit={group.step === currentStep ? undefined : onEdit}
              />
              <ul className={styles.items} role="list">
                {group.items.map((item) => (
                  <SummaryItem key={item.entryKey} item={item} />
                ))}
              </ul>
            </div>
          ))}
        </div>
      ) : review ? null : (
        <p className={styles.empty}>Your choices will appear here as you build.</p>
      )}

      <Totals bundle={bundle} spellOut={review} />

      <AddBundle model={model} bundle={bundle} onAdd={onAdd} trackRole="add-to-cart" />

      {!review && complete && onReview ? (
        <button
          type="button"
          className={styles.textButton}
          onClick={onReview}
          data-track-id={trackId('review')}
        >
          Review the Full Bundle
        </button>
      ) : null}
    </div>
  );
}

/**
 * Add the whole bundle to the cart: one LinesAdd, each line tagged with the
 * bundle it came from so it reads as a set in the cart and in the order. Items
 * Shopify won't sell online are left out, and the Summary lists them — sending
 * them would fail the whole request. One shared fetcher key, so the summary's
 * button and the pinned bar's (`short`) see the same add in flight.
 *
 * @param {{
 *   model: object, bundle: ReturnType<typeof computeBundle>, onAdd: Function,
 *   trackRole: string, short?: boolean,
 * }} props
 */
function AddBundle({model, bundle, onAdd, trackRole, short = false}) {
  const trackId = useTrackId();
  /*
   * toCartLine carries the product into selectedVariant, which is what
   * Hydrogen's optimistic cart draws the line from while the request is in
   * flight — without it every line logs an error and the drawer opens empty.
   */
  const lines = bundle.items
    .filter((i) => !i.pendingOption && i.variant.availableForSale)
    .map((i) =>
      toCartLine({
        product: i.product,
        variant: i.variant,
        quantity: i.quantity,
        attributes: [{key: BUNDLE_ATTRIBUTE, value: bundleName(model, bundle.row)}],
      }),
    );

  return (
    <CartForm
      route="/cart"
      fetcherKey="bundle-builder-add"
      inputs={{lines}}
      action={CartForm.ACTIONS.LinesAdd}
    >
      {(fetcher) => {
        const problems = [
          ...(fetcher.data?.errors ?? []),
          ...(fetcher.data?.warnings ?? []),
        ];
        const label = short ? 'Add to Cart' : 'Add Bundle to Cart';
        return (
          <>
            <button
              type="submit"
              className={`btn btn--primary ${styles.addButton}`}
              disabled={!bundle.complete || lines.length === 0 || fetcher.state !== 'idle'}
              onClick={onAdd}
              data-track-id={trackId(trackRole)}
            >
              {fetcher.state !== 'idle' ? 'Adding…' : label}
            </button>
            {!short && fetcher.state === 'idle' && problems.length ? (
              <p className={styles.notice} role="alert">
                Some items couldn’t be added:{' '}
                {problems.map((p) => p.message).filter(Boolean).join(' ')}
              </p>
            ) : null}
          </>
        );
      }}
    </CartForm>
  );
}

/**
 * One product option to choose — a gauge's PSI range, whether the tach comes
 * calibrated. Starts on "Choose …": nothing is picked for the visitor.
 *
 * @param {{item: object, onChange: (variantId: string) => void, trackRole?: string}} props
 */
function OptionPicker({item, onChange, trackRole}) {
  const id = useId();
  const names = item.freeOptions.map(cleanName).join(', ');
  return (
    <div className={styles.picker}>
      <label htmlFor={id} className={styles.pickerLabel}>
        {names} <span className={styles.muted}>for {item.displayTitle ?? item.product.title}</span>
      </label>
      <VariantSelect
        id={id}
        item={item}
        className={styles.select}
        onChange={onChange}
        trackRole={trackRole}
      />
    </div>
  );
}

/**
 * @param {{id: string, item: object, className: string, onChange: (variantId: string) => void, trackRole?: string}} props
 */
function VariantSelect({id, item, className, onChange, trackRole}) {
  const trackId = useTrackId();
  const names = item.freeOptions.map((n) => cleanName(n).toLowerCase());
  const label = (v) =>
    v.selectedOptions
      .filter((o) => names.includes(cleanName(o.name).toLowerCase()))
      .map((o) => o.value)
      .join(' / ') || v.title;
  return (
    <select
      id={id}
      className={className}
      data-track-id={trackId(trackRole)}
      value={item.choosable ? '' : item.variant.id}
      onChange={(e) => onChange(e.target.value)}
    >
      {item.choosable ? (
        <option value="" disabled>
          Choose {names.join(', ')}
        </option>
      ) : null}
      {item.candidates.map((v) => (
        <option key={v.id} value={v.id}>
          {label(v)}
        </option>
      ))}
    </select>
  );
}

/** The variant's own name, when it has one worth showing. */
function variantName(item) {
  const {title} = item.variant;
  return title && title !== 'Default Title' ? title : '';
}

/**
 * A line in the running summary.
 *
 * @param {{item: object}} props
 */
function SummaryItem({item}) {
  const variant = variantName(item);
  return (
    <li className={styles.item}>
      <span className={styles.itemQty}>{item.quantity}×</span>
      <span className={styles.itemBody}>
        <span className={styles.itemTitle}>{item.displayTitle ?? item.product.title}</span>
        {/* "Choose …" only when it can be chosen now (a PSI range, right in the
            step). An item waiting on a later step just shows its "from" price —
            a prompt it can't act on yet read as being stuck. */}
        {item.choosable ? (
          <span className={styles.itemVariant}>Choose {item.pendingOption.toLowerCase()}</span>
        ) : !item.pendingOption && variant ? (
          <span className={styles.itemVariant}>{variant}</span>
        ) : null}
        <Unavailable item={item} />
      </span>
      <ItemPrice item={item} />
    </li>
  );
}

/**
 * A line on the review step: the product's photo, what it is and how many, and
 * a menu for any option that's open or was chosen here.
 *
 * @param {{item: object, onOverride: Function}} props
 */
function ReviewItem({item, onOverride}) {
  const id = useId();
  const image = item.variant.image ?? item.product.featuredImage;
  const variant = variantName(item);
  const canChange =
    Boolean(onOverride) &&
    item.freeOptions?.length > 0 &&
    (item.choosable || !item.pendingOption);

  return (
    <li className={styles.reviewItem}>
      <span className={styles.reviewPhoto}>
        {image?.url ? (
          <ProductPhoto
            image={image}
            alt=""
            sizes="96px"
            className={styles.cardImage}
            style={{width: '100%', height: '100%'}}
          />
        ) : null}
      </span>
      <span className={styles.itemBody}>
        <span className={styles.itemTitle}>{item.displayTitle ?? item.product.title}</span>
        {!canChange && !item.pendingOption && variant ? (
          <span className={styles.itemVariant}>{variant}</span>
        ) : null}
        {!canChange && item.choosable && item.pendingOption ? (
          <span className={styles.itemVariant}>
            {cleanName(item.pendingOption)}: not chosen yet
          </span>
        ) : null}
        <span className={styles.reviewQty}>Qty {item.quantity}</span>
        {canChange ? (
          <span className={styles.itemOption}>
            <label htmlFor={id} className={styles.itemOptionLabel}>
              {item.freeOptions.map(cleanName).join(', ')}
            </label>
            <VariantSelect
              id={id}
              item={item}
              className={styles.itemSelect}
              onChange={(variantId) => onOverride(item.entryKey, variantId)}
              trackRole={`review-option-${keyRole(item.entryKey)}`}
            />
          </span>
        ) : null}
        <Unavailable item={item} />
      </span>
      <ItemPrice item={item} />
    </li>
  );
}

/** @param {{item: object}} props */
function Unavailable({item}) {
  return !item.pendingOption && !item.variant.availableForSale ? (
    <span className={styles.itemUnavailable}>Currently unavailable online</span>
  ) : null;
}

/**
 * The line's total, and one unit's price under it when there's more than one.
 * "From" while the item isn't settled (it waits on the thread, say): the lowest
 * it can come to.
 *
 * @param {{item: object}} props
 */
function ItemPrice({item}) {
  const unit = unitPrice(item);
  const currencyCode = item.variant.price?.currencyCode;
  return (
    <span className={styles.itemPrice}>
      <span>
        {item.pendingOption ? <span className={styles.muted}>From </span> : null}
        <Price amount={unit * item.quantity} currencyCode={currencyCode} />
      </span>
      {item.quantity > 1 ? (
        <span className={styles.itemEach}>
          {item.pendingOption ? 'from ' : ''}
          <Price amount={unit} currencyCode={currencyCode} /> each
        </span>
      ) : null}
    </span>
  );
}

/* -------------------------------------------------------------------------- */
/* Small pieces                                                                 */
/* -------------------------------------------------------------------------- */

/**
 * A model key as the 1-based part of a tracking role: question "1.0" → "2-1"
 * (step 2, question 1); item "1.0:2:0" → "2-1-3-1" (…, choice 3, product 1).
 * Positions, not labels, so editors renaming a choice don't break a tag.
 *
 * @param {string} key
 */
function keyRole(key) {
  return String(key)
    .split(/[.:]/)
    .map((n) => Number(n) + 1)
    .join('-');
}

/**
 * One unit's price. For an item not settled yet (it waits on the thread), the
 * lowest it can be — what a "from" price is built on.
 *
 * @param {object} item - a resolved bundle item
 */
function unitPrice(item) {
  return item.pendingOption
    ? Math.min(...item.candidates.map((v) => Number(v.price?.amount ?? Infinity)))
    : Number(item.variant.price?.amount ?? 0);
}

/** @param {{amount: number | string, currencyCode?: string}} props */
function Price({amount, currencyCode = 'USD'}) {
  return (
    <Money
      as="span"
      withoutTrailingZeros
      data={{amount: String(Number(amount) || 0), currencyCode}}
    />
  );
}

/** @param {{onClick: () => void}} props */
function StartOver({onClick}) {
  const trackId = useTrackId();
  return (
    <button
      type="button"
      className={styles.restart}
      onClick={onClick}
      data-track-id={trackId('reset')}
    >
      <RestartIcon />
      Start Over
    </button>
  );
}

function RestartIcon() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M2.5 8a5.5 5.5 0 1 0 1.6-3.9" />
      <path d="M2.5 2.5v3h3" />
    </svg>
  );
}

function CheckIcon() {
  return (
    <svg viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M3 8.5 6.5 12 13 4.5" />
    </svg>
  );
}

function InfoIcon() {
  return (
    <svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" aria-hidden="true">
      <circle cx="8" cy="8" r="6.25" />
      <path d="M8 7.25v4M8 4.9v.1" />
    </svg>
  );
}

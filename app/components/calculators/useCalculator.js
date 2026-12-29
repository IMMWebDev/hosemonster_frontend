import {useEffect, useRef, useState} from 'react';

/**
 * The form behaviour the calculators share.
 *
 * Calculate or Enter runs the numbers. From then on, changing a reading runs
 * them again when the field loses focus (a dropdown, as soon as it's picked),
 * so what's on screen never belongs to different readings, and an error clears
 * once it's fixed. On a failed submit, focus goes to the first field that
 * needs attention.
 *
 * @template R
 * @param {Record<string, string>} initial - every field, in the form's order
 * @param {(values: Record<string, string>) => {
 *   result: R | null,
 *   errors?: Record<string, string>,
 *   message?: string,
 *   values?: Record<string, string>,
 * }} evaluate - `message` is an error about the setup as a whole; `values`
 *   replaces what's in the fields, to show what was actually used
 */
export function useCalculator(initial, evaluate) {
  const nodes = useRef(/** @type {Record<string, HTMLElement | null>} */ ({}));
  // True while the submit button is held down: see `submitProps`.
  const pressing = useRef(false);
  // A recalculation held back by that press, still owed if it isn't a click.
  const owed = useRef(false);
  const [values, setValues] = useState(initial);
  const [outcome, setOutcome] = useState(
    /** @type {{ran: boolean, result: R | null, errors: Record<string, string>, message: string}} */ ({
      ran: false,
      result: null,
      errors: {},
      message: '',
    }),
  );

  /*
   * The page is usable before its JavaScript arrives, and a browser refills a
   * form on Back. Either way the fields can hold text this state never saw,
   * and the next render would wipe it: take it over instead.
   */
  useEffect(() => {
    const typed = Object.entries(nodes.current)
      .map(([key, node]) => [key, /** @type {HTMLInputElement} */ (node)?.value])
      .filter(([, value]) => value);
    if (typed.length > 0) {
      setValues((current) => ({...current, ...Object.fromEntries(typed)}));
    }
  }, []);

  const run = (current) => {
    const {result, errors = {}, message = '', values: used} = evaluate(current);
    setOutcome({ran: true, result, errors, message});
    if (used) setValues(used);
    return errors;
  };

  // The press on the button ended without a click.
  const release = () => {
    pressing.current = false;
    if (owed.current) {
      owed.current = false;
      run(values);
    }
  };

  return {
    ...outcome,
    values,

    /** @param {string} key */
    fieldProps: (key) => ({
      ref: (node) => {
        nodes.current[key] = node;
      },
      value: values[key],
      error: outcome.errors[key],
      /** `settled`: the change is a finished choice, not a keystroke. */
      onChange: (value, settled = false) => {
        const next = {...values, [key]: value};
        setValues(next);
        if (settled && outcome.ran) run(next);
      },
      onBlur: () => {
        if (!outcome.ran) return;
        if (pressing.current) owed.current = true;
        else run(values);
      },
    }),

    onSubmit: (event) => {
      event.preventDefault();
      pressing.current = false;
      owed.current = false;
      const errors = run(values);
      const first = Object.keys(initial).find((key) => errors[key]);
      if (first) nodes.current[first]?.focus();
    },

    /*
     * Pressing the button blurs the field first. Recalculating there can
     * change the height of an error, moving the button out from under the
     * pointer before it's released, and the click is lost. The submit is about
     * to run the numbers anyway; if the pointer slides off instead, `release`
     * does.
     */
    submitProps: {
      type: /** @type {const} */ ('submit'),
      onPointerDown: () => {
        pressing.current = true;
      },
      onPointerLeave: release,
      onPointerCancel: release,
    },
  };
}

import {forwardRef, useId} from 'react';
import styles from './Calculator.module.css';

/**
 * One labelled input in a calculator: label, field, hint, and its error when
 * the value can't be used. The error replaces the hint and is tied to the
 * field, so a screen reader hears it when focus lands there. With `options`
 * it's a dropdown.
 *
 * type="text" with a numeric keypad, not type="number": a number field changes
 * its value when the page is scrolled over it, and rejects "1,000".
 */
const CalculatorField = forwardRef(
  /**
   * @param {{
   *   label: string,
   *   placeholder?: string | null,
   *   hint?: string | null,
   *   value: string,
   *   error?: string,
   *   options?: Array<{value: string, label: string}>,
   *   inputMode?: 'numeric' | 'decimal' | 'text',
   *   onChange: (value: string, settled?: boolean) => void,
   *   onBlur?: () => void,
   *   trackingId?: string,
   * }} props `inputMode` picks the phone keypad: "text" for a number that can
   *   be negative, since the iPhone's numeric keypads have no minus.
   * @param {import('react').Ref<HTMLInputElement | HTMLSelectElement>} ref
   */
  function CalculatorField(
    {
      label,
      placeholder,
      hint,
      value,
      error,
      options,
      inputMode = 'numeric',
      onChange,
      onBlur,
      trackingId,
    },
    ref,
  ) {
    const id = useId();
    const noteId = `${id}-note`;
    const note = error || hint;
    const shared = {
      id,
      required: true,
      value,
      onBlur,
      'aria-invalid': error ? true : undefined,
      'aria-describedby': note ? noteId : undefined,
      'data-track-id': trackingId,
    };

    return (
      <div className={styles.field}>
        <label htmlFor={id} className={styles.label}>
          {label}{' '}
          <span className={styles.required} aria-hidden="true">
            *
          </span>
        </label>
        {options ? (
          <select
            {...shared}
            ref={/** @type {import('react').Ref<HTMLSelectElement>} */ (ref)}
            className={styles.select}
            onChange={(event) => onChange(event.target.value, true)}
          >
            <option value="">{placeholder || 'Select'}</option>
            {options.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        ) : (
          <input
            {...shared}
            ref={/** @type {import('react').Ref<HTMLInputElement>} */ (ref)}
            type="text"
            inputMode={inputMode}
            autoComplete="off"
            maxLength={7}
            className={styles.input}
            placeholder={placeholder || undefined}
            onChange={(event) => onChange(event.target.value)}
          />
        )}
        {note ? (
          <p id={noteId} className={error ? styles.error : styles.hint}>
            {note}
          </p>
        ) : null}
      </div>
    );
  },
);

export default CalculatorField;

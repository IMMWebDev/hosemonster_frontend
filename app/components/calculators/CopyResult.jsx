import {useEffect, useState} from 'react';

/**
 * Copies a calculator's readings and answer as text, for pasting into a report
 * or a message. Off until there's an answer.
 *
 * @param {{text: string | null, label?: string, className?: string, trackingId?: string}} props
 */
export default function CopyResult({
  text,
  label = 'Copy Result',
  className = '',
  trackingId,
}) {
  const [message, setMessage] = useState('');

  // Back to the button's own label after a moment.
  useEffect(() => {
    if (!message) return undefined;
    const timer = setTimeout(() => setMessage(''), 2000);
    return () => clearTimeout(timer);
  }, [message]);

  const copy = async () => {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setMessage('Copied');
    } catch {
      // Blocked by the browser, or an insecure page: nothing was copied.
      setMessage('Couldn’t Copy');
    }
  };

  return (
    <button
      type="button"
      className={`btn btn--secondary-on-orange ${className}`.trim()}
      onClick={copy}
      disabled={!text}
      data-track-id={trackingId}
    >
      <span aria-live="polite">{message || label}</span>
    </button>
  );
}

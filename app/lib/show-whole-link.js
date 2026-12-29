/**
 * onFocus for a list of links that scrolls sideways (Jump Bar, the Glossary's
 * letters). Tabbing to a half-visible link leaves it cut off: browsers only
 * scroll to what's fully out of view. Keyboard focus only — moving the list
 * under a mouse press would lose the click.
 *
 * @param {import('react').FocusEvent<HTMLElement>} event
 */
export function showWholeLink({target}) {
  if (!target.matches(':focus-visible')) return;
  target.scrollIntoView({block: 'nearest', inline: 'nearest'});
}

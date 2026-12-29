import {CacheNone} from '@shopify/hydrogen';
import {LINK_POPULATE} from '~/lib/cms-links';

/**
 * Glossary terms (the Glossary Terms collection type) for the Glossary module.
 */

/** Upper bound for the glossary: one request, headroom rather than a page
 * size — 59 terms today. */
const MAX_TERMS = 500;

export const LETTERS = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'];

/** Terms that start with anything else ("20 psi"), listed after Z. */
export const OTHER = '#';

/**
 * A term's HTML id, for links to it. Prefixed so a term can't take an id the
 * page already uses — "Main" would be the skip link's target.
 *
 * @param {{slug: string}} term
 */
export function termAnchor({slug}) {
  return `term-${slug}`;
}

/** The letter a term is listed under: its first, without any accent. */
function letterOf(term) {
  const first = term
    .trim()
    .normalize('NFKD')
    .replace(/[^a-z0-9]/gi, '')
    .charAt(0)
    .toUpperCase();
  return LETTERS.includes(first) ? first : OTHER;
}

/** Has something of its own to say. "<p></p>" is an editor cleared by hand. */
function hasCopy({definition, formula}) {
  return Boolean(
    definition?.replace(/<[^>]*>|&nbsp;|\s/g, '') || formula?.trim(),
  );
}

/** A to Z ignoring case and marks, numbers by value: NFPA 25, then NFPA 291. */
const byTerm = new Intl.Collator('en', {
  numeric: true,
  sensitivity: 'base',
}).compare;

/**
 * Every term, grouped by letter, when the modules include a Glossary; null
 * otherwise (no request made). A term with nothing to say yet — no
 * definition, no formula, no term to see that has one — is left out.
 *
 * Never throws: a Strapi failure hides the glossary rather than failing the
 * page.
 *
 * @param {{
 *   strapi: ReturnType<typeof import('~/lib/strapi').createStrapiClient>,
 *   modules?: Array<{__component: string}>,
 *   status?: 'published' | 'draft',
 * }} args
 * @returns {Promise<Array<{letter: string, terms: Array<object>}> | null>}
 */
export async function getModuleGlossary({
  strapi,
  modules,
  status = 'published',
}) {
  if (!modules?.some((m) => m.__component === 'module.glossary')) return null;

  try {
    const payload = await strapi.fetch(
      'glossary-terms',
      {
        fields: ['term', 'slug', 'abbreviation', 'definition', 'formula'],
        populate: {
          link: {populate: LINK_POPULATE},
          seeTerm: {fields: ['term', 'slug']},
        },
        status,
        pagination: {page: 1, pageSize: MAX_TERMS},
      },
      status === 'draft' ? {cacheStrategy: CacheNone()} : {},
    );

    const all = (payload?.data ?? []).filter((t) => t?.term?.trim() && t.slug);
    const defined = new Set(all.filter(hasCopy).map((t) => t.slug));
    const terms = all
      // A term to see that isn't on the page, or is the term itself, would be
      // a dead link.
      .map((t) =>
        t.seeTerm?.slug !== t.slug && defined.has(t.seeTerm?.slug)
          ? t
          : {...t, seeTerm: null},
      )
      .filter((t) => hasCopy(t) || t.seeTerm)
      .sort((a, b) => byTerm(a.term, b.term));

    return [...LETTERS, OTHER]
      .map((letter) => ({
        letter,
        terms: terms.filter((t) => letterOf(t.term) === letter),
      }))
      .filter((group) => group.terms.length > 0);
  } catch (error) {
    console.error('Strapi getModuleGlossary failed:', error);
    return null;
  }
}

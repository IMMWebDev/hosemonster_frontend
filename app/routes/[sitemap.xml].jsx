import {getSitemapIndex} from '@shopify/hydrogen';
import {loader as shopifySitemap} from './sitemap.$type.$page[.xml]';
import {loader as cmsSitemap} from './[sitemap-pages.xml]';

/**
 * The sitemap: every indexable URL on the site in one <urlset> — products,
 * collections, Shopify pages and the Strapi pages (Pages, Uses, Blogs).
 *
 * One list rather than an index of sitemaps. The site is a few hundred URLs at
 * most, far under the 50,000 a sitemap may hold, and a single list is what
 * people expect to see when they open /sitemap.xml or check it in Search
 * Console.
 *
 * Built from the per-type sitemaps, so every rule lives in one place:
 * sitemap.$type.$page[.xml].jsx (product URLs, collections only with a Strapi
 * page, no hreflang) and [sitemap-pages.xml].jsx (no noindexed pages, no
 * /search). Those URLs still work on their own.
 *
 * Shopify blogs and articles are left out: the blog lives in Strapi, and the
 * Hydrogen starter's /blogs routes are gone, so Shopify's auto-created "News"
 * blog would list a URL that 404s.
 *
 * @param {Route.LoaderArgs} args
 */
export async function loader({request, context}) {
  const {storefront} = context;

  // How many pages each Shopify type spans (250 URLs a page).
  const index = await (
    await getSitemapIndex({
      storefront,
      request,
      types: ['products', 'pages', 'collections'],
    })
  ).text();
  const shopifyPages = [
    ...index.matchAll(/\/sitemap\/([a-z]+)\/(\d+)\.xml/gi),
  ].map(([, type, page]) => ({type, page}));

  /*
   * One source failing drops only its own URLs, not the whole sitemap — and
   * the result is then cached briefly so the gap is filled on the next fetch
   * rather than a day later. The Strapi half already never throws.
   */
  let incomplete = false;
  const sitemaps = await Promise.all([
    ...shopifyPages.map((params) =>
      shopifySitemap({request, params, context})
        .then((r) => {
          if (!r.ok) throw new Error(`status ${r.status}`);
          return r.text();
        })
        .catch((error) => {
          console.error('[sitemap] Shopify sitemap failed:', params, error);
          incomplete = true;
          return '';
        }),
    ),
    cmsSitemap({request, context}).then((r) => r.text()),
  ]);

  // Every <url> entry, once — a URL listed by two sources is kept once.
  const seen = new Set();
  const entries = [];
  for (const xml of sitemaps) {
    for (const [entry] of xml.matchAll(/<url>[\s\S]*?<\/url>/g)) {
      const loc = entry.match(/<loc>([^<]*)<\/loc>/)?.[1]?.trim();
      if (!loc || seen.has(loc)) continue;
      seen.add(loc);
      entries.push(entry);
    }
  }

  const body = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${entries.join('\n')}
</urlset>`;

  return new Response(body, {
    status: 200,
    headers: {
      'Content-Type': 'application/xml',
      'Cache-Control': `max-age=${incomplete ? 60 * 5 : 60 * 60 * 24}`,
    },
  });
}

/** @typedef {import('./+types/[sitemap.xml]').Route} Route */

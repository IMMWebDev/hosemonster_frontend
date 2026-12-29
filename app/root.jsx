import {useEffect} from 'react';
import {Analytics, getShopAnalytics, useNonce} from '@shopify/hydrogen';
import {
  Outlet,
  useRouteError,
  isRouteErrorResponse,
  Links,
  Meta,
  Scripts,
  ScrollRestoration,
  useRouteLoaderData,
} from 'react-router';
import favicon from '~/assets/favicon.svg';
import {HEADER_QUERY} from '~/lib/fragments';
import {loadProductUrls} from '~/lib/product-urls';
import resetStyles from '~/styles/reset.css?url';
import tokenStyles from '~/styles/tokens.css?url';
import typographyStyles from '~/styles/typography.css?url';
import layoutStyles from '~/styles/layout.css?url';
import componentStyles from '~/styles/components.css?url';
import motionStyles from '~/styles/motion.css?url';
import appStyles from '~/styles/app.css?url';
import {PageLayout} from './components/PageLayout';
import NotFound from '~/components/cms/NotFound';
import {LINK_POPULATE} from '~/lib/cms-links';
import {JsonLd} from '~/components/JsonLd';
import {siteJsonLd, siteOrigin} from '~/lib/seo';

/**
 * Adobe Fonts (Typekit) kit serving the brand families, nimbus-sans-extended
 * and gopher.
 *
 * Hardcoded rather than an env var on purpose: a kit ID is public — it ships in
 * the page source — it is identical in every environment, and one Adobe project
 * covers every domain registered to it. An env var only added a step that,
 * if missed on Oxygen, silently drops the brand fonts in production.
 *
 * Adding WEIGHTS to the existing kit needs no change here; the ID is stable.
 * See app/styles/typography.css for the faces this kit must contain, and for
 * which ones it is currently missing.
 */
const TYPEKIT_KIT_ID = 'zny1qeh';

/**
 * BugHerd project key for the QA feedback sidebar.
 *
 * Public, like the Typekit ID — it ships in the page source, and BugHerd only
 * shows the sidebar to people signed in to the project, so it is not a secret.
 *
 * ⚠ This currently loads on EVERY environment, production included. BugHerd's
 * sidebar stays hidden from ordinary visitors, but the script is still fetched
 * and run for them. To restrict it to non-production, gate useBugHerd() (at
 * the bottom of this file) on an env flag rather than deleting this constant.
 */
const BUGHERD_API_KEY = 'qemlu54olb83vppojknrka';

/**
 * Google Tag Manager container. Public, like the IDs above.
 *
 * ⚠ The client's LIVE container — GA4, Google Ads, Bing, LinkedIn, HubSpot and
 * Clarity all run from it — and it loads on EVERY environment, so local and
 * staging visits are recorded too (draft previews are not). To restrict it,
 * gate useGoogleTagManager() (at the bottom of this file) on an env flag.
 *
 * A vendor added in GTM also has to be allowed by the Content Security Policy:
 * see TAG_MANAGER_HOSTS in app/entry.server.jsx.
 */
const GTM_CONTAINER_ID = 'GTM-MLX336M';

/**
 * The fallback title. Every page route sets its own, so this shows on the 404
 * and error pages, and on any route that has no meta of its own — which would
 * otherwise have no <title> at all.
 *
 * @type {Route.MetaFunction}
 */
export const meta = ({error}) => {
  if (!error) return [{title: 'Hose Monster'}];
  const notFound = isRouteErrorResponse(error) && error.status === 404;
  return [
    {title: notFound ? 'Page Not Found | Hose Monster®' : 'Error | Hose Monster®'},
    {name: 'robots', content: 'noindex, follow'},
  ];
};

/**
 * This is important to avoid re-fetching root queries on sub-navigations
 * @type {ShouldRevalidateFunction}
 */
export const shouldRevalidate = ({formMethod, currentUrl, nextUrl}) => {
  // revalidate when a mutation is performed e.g add to cart, login...
  if (formMethod && formMethod !== 'GET') return true;

  // revalidate when manually revalidating via useRevalidator
  if (currentUrl.toString() === nextUrl.toString()) return true;

  // Defaulting to no revalidation for root loader data to improve performance.
  // When using this feature, you risk your UI getting out of sync with your server.
  // Use with caution. If you are uncomfortable with this optimization, update the
  // line below to `return defaultShouldRevalidate` instead.
  // For more details see: https://remix.run/docs/en/main/route/should-revalidate
  return false;
};

/**
 * The main and reset stylesheets are added in the Layout component
 * to prevent a bug in development HMR updates.
 *
 * This avoids the "failed to execute 'insertBefore' on 'Node'" error
 * that occurs after editing and navigating to another page.
 *
 * It's a temporary fix until the issue is resolved.
 * https://github.com/remix-run/remix/issues/9242
 */
export function links() {
  return [
    {
      rel: 'preconnect',
      href: 'https://cdn.shopify.com',
    },
    {
      rel: 'preconnect',
      href: 'https://shop.app',
    },
    {rel: 'icon', type: 'image/svg+xml', href: favicon},
  ];
}

/**
 * @param {Route.LoaderArgs} args
 */
export async function loader(args) {
  // Start fetching non-critical data without blocking time to first byte
  const deferredData = loadDeferredData(args);

  // Await the critical data required to render initial state of the page
  const criticalData = await loadCriticalData(args);

  const {storefront, env} = args.context;

  return {
    ...deferredData,
    ...criticalData,
    publicStoreDomain: env.PUBLIC_STORE_DOMAIN,
    shop: getShopAnalytics({
      storefront,
      publicStorefrontId: env.PUBLIC_STOREFRONT_ID,
    }),
    consent: {
      checkoutDomain: env.PUBLIC_CHECKOUT_DOMAIN,
      storefrontAccessToken: env.PUBLIC_STOREFRONT_API_TOKEN,
      withPrivacyBanner: false,
      // localize the privacy banner
      country: args.context.storefront.i18n.country,
      language: args.context.storefront.i18n.language,
    },
  };
}

/**
 * Load data necessary for rendering content above the fold. This is the critical data
 * needed to render the page. If it's unavailable, the whole page should 400 or 500 error.
 * @param {Route.LoaderArgs}
 */
async function loadCriticalData({context, request}) {
  const {storefront, strapi} = context;

  // ⚠ This destructuring is positional — each name must line up with the same
  // index in the array below. Adding a fetch in the middle without moving its
  // name to the matching position silently hands one type's data to another.
  const [header, notFound, cmsHeader, cmsOptions, cmsFooter, productUrls] =
    await Promise.all([
    storefront.query(HEADER_QUERY, {
      cache: storefront.CacheLong(),
      variables: {
        headerMenuHandle: 'main-menu', // Adjust to your header menu handle
      },
    }),
    // CMS single types (Strapi). getSingle is CacheLong + null-safe, so these
    // are cheap cached subrequests that never throw. `notFound` feeds the
    // ErrorBoundary; `cmsHeader`/`cmsFooter` feed the site header/footer.
    strapi.getSingle('page-not-found'),
    // Explicit populate: `populate: '*'` only goes one level deep, which would
    // return the link components but NOT the `pageLink` relation nested inside
    // each one — internal page links would silently resolve to '#'.
    strapi.getSingle('header', {
      populate: {
        logo: true,
        utilityLinks: {populate: LINK_POPULATE},
        // Three levels: mainNav -> link / dropdownLinks -> pageLink. A nav item
        // WRAPS a utilities.link rather than redeclaring its fields, so adding
        // a relation to that one component (a new collection type, say) reaches
        // both the top-level item and every dropdown entry at once.
        mainNav: {
          populate: {
            link: {populate: LINK_POPULATE},
            dropdownLinks: {populate: LINK_POPULATE},
          },
        },
      },
    }),
    // Site-wide settings. Holds the newsletter band shown above the footer, so
    // that copy is edited once rather than per page.
    strapi.getSingle('option', {
      populate: {
        newsletter: {populate: {backgroundImage: true}},
        watermark: true,
        // The empty cart's copy and buttons (drawer and /cart page).
        emptyCart: {
          populate: {
            primaryCTA: {populate: LINK_POPULATE},
            secondaryCTA: {populate: LINK_POPULATE},
          },
        },
        // The site-wide ticker claims; a Ticker module with no items of its
        // own shows these.
        tickerItems: true,
      },
    }),
    // Three levels deep: footer → linkColumns → links → pageLink. `populate: '*'`
    // would stop at linkColumns and return them with no links at all.
    strapi.getSingle('footer', {
      populate: {
        logo: true,
        socialLinks: true,
        legalLinks: {populate: LINK_POPULATE},
        linkColumns: {populate: {links: {populate: LINK_POPULATE}}},
      },
    }),
    // Where each product lives (/collections/{c}/{p} or /products/{p}), for
    // every product link on the site — see lib/product-urls.js.
    loadProductUrls(context),
  ]);

  return {
    header,
    notFound,
    cmsHeader,
    cmsFooter,
    cmsOptions,
    // Only products whose collection has a page; the rest are /products/{p}.
    productPaths: productUrls.paths,
    // Public, account-level config the newsletter embed needs at render time.
    // These ship in the page source — never put a secret here.
    siteEnv: {
      hubspotPortalId: context.env.PUBLIC_HUBSPOT_PORTAL_ID,
      hubspotRegion: context.env.PUBLIC_HUBSPOT_REGION,
    },
    // Needed by strapiMedia() to resolve relative upload paths. Harmless with
    // the Cloudinary provider (absolute URLs pass through untouched), but
    // required if the upload provider is ever switched back to local.
    strapiBaseUrl: context.env.STRAPI_API_URL,
    // For absolute URLs in JSON-LD (breadcrumbs, the Organization). The
    // request's own origin, so each environment points at itself.
    siteOrigin: siteOrigin(request),
  };
}

/**
 * Load data for rendering content below the fold. This data is deferred and will be
 * fetched after the initial page load. If it's unavailable, the page should still 200.
 * Make sure to not throw any errors here, as it will cause the page to 500.
 * @param {Route.LoaderArgs}
 */
function loadDeferredData({context}) {
  const {customerAccount, cart} = context;

  // The Shopify FOOTER_QUERY used to be deferred here. The footer is now
  // entirely CMS-driven (Strapi `footer` single type, fetched in
  // loadCriticalData), so the query was firing on every page load with nothing
  // reading the result. Restore it here and in PageLayout if the Shopify footer
  // menu is ever needed again.
  return {
    cart: cart.get(),
    isLoggedIn: customerAccount.isLoggedIn(),
  };
}

/**
 * @param {{children?: React.ReactNode}}
 */
export function Layout({children}) {
  const nonce = useNonce();
  useGoogleTagManager();
  useBugHerd();

  return (
    /*
      The `js` class is added to this element by the inline script below, before
      hydration and by design. React never renders it, so it sees a class
      attribute it did not put there and warns "Extra attributes from the
      server". It leaves the class alone either way — the warning is the only
      effect — but an unexplained hydration warning invites someone to "fix" it
      by hardcoding className="js", which would apply the class with JS disabled
      and leave every motion.css reveal target permanently hidden.
    */
    <html lang="en" suppressHydrationWarning>
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width,initial-scale=1" />
        {/*
          Marks the document as JS-capable so app/styles/motion.css can hide
          reveal targets. Every rule there is gated on `html.js`, so if the
          bundle never runs the page simply renders with no animation instead of
          staying invisible. Inline and in <head> so it lands before first paint
          — a deferred script would flash the un-hidden content first.
        */}
        <script
          nonce={nonce}
          /*
            The nonce is UNAVOIDABLY different between server and client, and
            that is not a bug to fix — it is how nonces work.

            Browsers apply the nonce, then blank the content attribute so a page
            cannot read its own nonce back out and forge a trusted script. React
            hydrating this element therefore compares the DOM's "" against the
            value it just rendered and reports a prop mismatch on every load,
            then pointlessly writes the attribute back (CSP was already decided
            at parse time, so the write changes nothing).

            The nonce cannot simply be dropped the way it was on the BugHerd tag
            below: that one is external and cleared by host allowlist, while
            this is INLINE and the policy in app/entry.server.jsx admits inline
            scripts only via 'nonce-…'. Remove it and the script is blocked, the
            `js` class never lands, and every reveal in motion.css stays hidden
            forever.

            So the difference is declared expected instead. React then leaves
            the attribute alone.
          */
          suppressHydrationWarning
          /*
            The second half notes the visitor's first scroll, tap or keypress
            before React hydrates, so useHashScroll (app/lib/use-hash-scroll.js)
            doesn't drag someone who has already scrolled away from a #section
            back to it once hydration finishes.
          */
          dangerouslySetInnerHTML={{
            __html:
              "document.documentElement.classList.add('js');" +
              "['wheel','touchstart','pointerdown','keydown'].forEach(function(t){" +
              "addEventListener(t,function f(){window.__earlyUserInput=true;" +
              "removeEventListener(t,f,true)},{capture:true,passive:true})})",
          }}
        />
        {/*
          Adobe Fonts (Typekit) — see TYPEKIT_KIT_ID above. First in <head> so
          the request starts before our own sheets; the kit only declares
          @font-face and .tk-* helpers, so it cannot collide with anything
          below it.

          The crossOrigin preconnect is for the font FILES, not this stylesheet:
          font fetches are CORS requests and need their own connection, so
          warming it here saves a round trip once the CSS parses.
        */}
        <link
          rel="preconnect"
          href="https://use.typekit.net"
          crossOrigin="anonymous"
        />
        <link
          rel="stylesheet"
          href={`https://use.typekit.net/${TYPEKIT_KIT_ID}.css`}
        />
        {/* Load order matters: tokens → reset → typography → layout →
            components → app. tokens.css comes first because every other sheet
            consumes var(--*), and app.css comes last so page-specific rules can
            still override. */}
        <link rel="stylesheet" href={tokenStyles}></link>
        <link rel="stylesheet" href={resetStyles}></link>
        <link rel="stylesheet" href={typographyStyles}></link>
        <link rel="stylesheet" href={layoutStyles}></link>
        <link rel="stylesheet" href={componentStyles}></link>
        <link rel="stylesheet" href={motionStyles}></link>
        <link rel="stylesheet" href={appStyles}></link>
        <Meta />
        <Links />
      </head>
      <body>
        {children}
        <ScrollRestoration nonce={nonce} />
        <Scripts nonce={nonce} />
      </body>
    </html>
  );
}

export default function App() {
  /** @type {RootLoader} */
  const data = useRouteLoaderData('root');

  if (!data) {
    return <Outlet />;
  }

  return (
    <Analytics.Provider
      cart={data.cart}
      shop={data.shop}
      consent={data.consent}
    >
      {/* The Organization and WebSite, once per page. */}
      <JsonLd
        data={siteJsonLd({
          origin: data.siteOrigin,
          cmsHeader: data.cmsHeader,
          cmsFooter: data.cmsFooter,
          strapiBaseUrl: data.strapiBaseUrl,
        })}
      />
      <PageLayout {...data}>
        <Outlet />
      </PageLayout>
    </Analytics.Provider>
  );
}

export function ErrorBoundary() {
  const error = useRouteError();
  const rootData = useRouteLoaderData('root');
  let errorMessage = 'Unknown error';
  let errorStatus = 500;

  if (isRouteErrorResponse(error)) {
    errorMessage = error?.data?.message ?? error.data;
    errorStatus = error.status;
  } else if (error instanceof Error) {
    errorMessage = error.message;
  }

  // Render the CMS-driven 404 page for any 404 (global, like Next's
  // not-found.jsx), wrapped in the site header/footer. rootData is available
  // because 404s bubble up from child routes (the root loader succeeded); the
  // header needs Analytics.Provider + PageLayout, same as the normal shell. If
  // the root loader itself failed, render the bare 404 as a fallback.
  if (errorStatus === 404) {
    const notFound = <NotFound data={rootData?.notFound} />;
    return rootData ? (
      <Analytics.Provider
        cart={rootData.cart}
        shop={rootData.shop}
        consent={rootData.consent}
      >
        <PageLayout {...rootData}>{notFound}</PageLayout>
      </Analytics.Provider>
    ) : (
      notFound
    );
  }

  return (
    <div className="route-error">
      <h1>Oops</h1>
      <h2>{errorStatus}</h2>
      {errorMessage && (
        <fieldset>
          <pre>{errorMessage}</pre>
        </fieldset>
      )}
    </div>
  );
}

/**
 * Google Tag Manager, started once React has hydrated the page.
 *
 * Not <script> tags in <head>, for the same reason as BugHerd below: the
 * container's tags insert elements of their own, and any that landed before
 * hydration would make React discard the server HTML and re-render the page.
 *
 * `gtag('js', …)` is what starts the container — GTM turns it into the
 * gtm.js event its All Pages triggers wait for.
 */
function useGoogleTagManager() {
  useEffect(() => {
    // A draft preview's URL carries the preview secret, and tags send the URL.
    if (window.location.pathname === '/page-preview') return;
    if (document.querySelector('script[data-gtm]')) return;

    window.dataLayer = window.dataLayer || [];
    // Global, as in Google's snippet, so tags and the console can call it.
    window.gtag = function gtag() {
      // GTM only reads a real `arguments` object as a command; a rest-param
      // array is ignored.
      window.dataLayer.push(arguments);
    };
    window.gtag('js', new Date());

    const script = document.createElement('script');
    script.src = `https://www.googletagmanager.com/gtm.js?id=${GTM_CONTAINER_ID}`;
    script.async = true;
    script.dataset.gtm = '';
    document.head.appendChild(script);
  }, []);
}

/**
 * BugHerd QA sidebar, loaded once React has hydrated the page.
 *
 * Not a <script> in <head>: as an async tag it could run before hydration
 * and insert its own element into <body>. React then found markup it hadn't
 * rendered, threw away the server HTML and re-rendered the whole page in the
 * browser (minified React errors #418/#423), and BugHerd itself failed
 * reading its now-removed element ("reading 'shadowRoot'"). A race — fast,
 * cached loads usually won it — so it showed up on slower first visits.
 *
 * No CSP nonce needed: Hydrogen's policy allows the bugherd.com hosts
 * outright. It loads from www.bugherd.com and pulls its bundles from
 * sidebar.bugherd.com — hence the wildcard in app/entry.server.jsx.
 */
function useBugHerd() {
  useEffect(() => {
    if (document.querySelector('script[data-bugherd]')) return;
    const script = document.createElement('script');
    script.src = `https://www.bugherd.com/sidebarv2.js?apikey=${BUGHERD_API_KEY}`;
    script.async = true;
    script.dataset.bugherd = '';
    document.body.appendChild(script);
  }, []);
}

/** @typedef {LoaderReturnData} RootLoader */

/** @typedef {import('react-router').ShouldRevalidateFunction} ShouldRevalidateFunction */
/** @typedef {import('./+types/root').Route} Route */
/** @typedef {ReturnType<typeof useLoaderData<typeof loader>>} LoaderReturnData */

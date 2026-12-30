import {ServerRouter} from 'react-router';
import {isbot} from 'isbot';
import {renderToReadableStream} from 'react-dom/server';
import {createContentSecurityPolicy} from '@shopify/hydrogen';

/**
 * What the Google Tag Manager container (GTM_CONTAINER_ID in app/root.jsx)
 * loads, by directive. Read from the published container, version 34. A vendor
 * added in GTM later is blocked until its hosts are listed here — the console
 * names the host and the directive.
 */
const TAG_MANAGER_HOSTS = {
  script: [
    // Tag Manager, GA4 and Google Ads.
    'https://*.googletagmanager.com',
    'https://*.google-analytics.com',
    'https://www.googleadservices.com',
    'https://googleads.g.doubleclick.net',
    'https://pagead2.googlesyndication.com',
    'https://www.google.com',
    // GTM's YouTube trigger loads the player API when a video is on the page.
    'https://www.youtube.com',
    // Bing Ads, Microsoft Clarity, LinkedIn Insight.
    'https://bat.bing.com',
    'https://*.clarity.ms',
    'https://snap.licdn.com',
    // HubSpot tracking code: the loader, then the scripts it adds.
    'https://js.hs-scripts.com',
    'https://js.hs-analytics.net',
    'https://js.hs-banner.com',
    'https://js.hsadspixel.net',
    'https://js.hscollectedforms.net',
  ],
  connect: [
    'https://*.googletagmanager.com',
    'https://*.google-analytics.com',
    'https://analytics.google.com', // the wildcard doesn't cover the bare host
    'https://*.analytics.google.com',
    'https://*.g.doubleclick.net',
    'https://www.googleadservices.com',
    'https://pagead2.googlesyndication.com',
    'https://www.google.com',
    'https://google.com',
    'https://bat.bing.com',
    'https://bat.bing.net',
    'https://*.clarity.ms',
    'https://*.ads.linkedin.com',
    'https://*.hubapi.com',
    'https://*.hubspot.com',
    'https://*.hs-banner.com',
    'https://*.hscollectedforms.net',
  ],
  img: [
    'https://*.googletagmanager.com',
    'https://*.google-analytics.com',
    'https://*.g.doubleclick.net',
    'https://www.googleadservices.com',
    'https://pagead2.googlesyndication.com',
    'https://www.google.com',
    'https://google.com',
    'https://bat.bing.com',
    'https://bat.bing.net',
    'https://c.bing.com',
    'https://*.clarity.ms',
    'https://*.ads.linkedin.com',
    'https://*.hubspot.com',
  ],
  frame: ['https://www.googletagmanager.com', 'https://td.doubleclick.net'],
};

/**
 * @param {Request} request
 * @param {number} responseStatusCode
 * @param {Headers} responseHeaders
 * @param {EntryContext} reactRouterContext
 * @param {HydrogenRouterContextProvider} context
 */
export default async function handleRequest(
  request,
  responseStatusCode,
  responseHeaders,
  reactRouterContext,
  context,
) {
  const {nonce, header, NonceProvider} = createContentSecurityPolicy({
    shop: {
      checkoutDomain: context.env.PUBLIC_CHECKOUT_DOMAIN,
      storeDomain: context.env.PUBLIC_STORE_DOMAIN,
    },
    // Adobe Fonts (Typekit) serves the brand families, nimbus-sans-extended and
    // gopher. The kit stylesheet is fetched from use.typekit.net and the font
    // files it references are served from the same host, so both styleSrc and
    // fontSrc are required — without them the CSP blocks the fonts silently.
    // p.typekit.net is Adobe's usage-tracking pixel, which the kit also loads.
    // See app/styles/typography.css for how to wire up the kit itself.
    // ── IMPORTANT: how Hydrogen merges these ──────────────────────────────
    // Hydrogen only merges a custom directive with its defaults when that key
    // already exists in its defaults. Those keys are exactly:
    //   baseUri, defaultSrc, frameAncestors, styleSrc, connectSrc
    // For any OTHER key (imgSrc, fontSrc, …) there is nothing to merge with,
    // so the value below becomes the whole directive — and because a specific
    // directive overrides defaultSrc for that resource type, anything omitted
    // here gets BLOCKED. Listing only the new host silently broke every
    // Shopify product image. So imgSrc and fontSrc must restate the defaults.

    // Merged with defaults — safe to list only what is new.
    // p.typekit.net belongs here as well as in connectSrc: the kit stylesheet
    // opens with `@import url("https://p.typekit.net/p.css?…")`, and an @import
    // is fetched under style-src, not connect-src.
    styleSrc: [
      'https://use.typekit.net',
      'https://p.typekit.net',
      // BugHerd styles its injected sidebar.
      'https://*.bugherd.com',
      'https://www.bugherd.com',
    ],
    connectSrc: [
      'https://use.typekit.net',
      'https://p.typekit.net',
      // HubSpot forms: the form itself, field validation and submission.
      'https://forms.hsforms.com',
      'https://forms-na1.hsforms.com',
      'https://api.hsforms.com',
      // BugHerd posts feedback and polls for tasks.
      'https://*.bugherd.com',
      'https://www.bugherd.com',
      'wss://*.bugherd.com',
      /*
       * BugHerd's sidebar updates live over Pusher: a websocket to
       * ws-{cluster}.pusher.com, falling back to sockjs.pusher.com polling.
       * Blocked, it retries forever and fills the console with CSP errors.
       */
      'wss://*.pusher.com',
      'https://*.pusher.com',
      /*
       * BugHerd's sidebar bundles Bugsnag for its OWN crash reporting. Blocking
       * it does not break BugHerd, but it logs two CSP errors on every page
       * load — noise that would bury real errors during exactly the QA sessions
       * BugHerd is here to support. Remove these two if you would rather not
       * let a vendor's telemetry out.
       */
      'https://sessions.bugsnag.com',
      'https://notify.bugsnag.com',
      ...TAG_MANAGER_HOSTS.connect,
    ],

    /*
     * NOT merged — Hydrogen has no frameSrc default, so this becomes the whole
     * directive. Without it the YouTube embed in Text & Media falls back to
     * defaultSrc, which does not list YouTube, and the iframe is blocked with
     * nothing rendered and no error in the page.
     *
     * youtube-nocookie rather than youtube.com — see app/lib/youtube.js for
     * why. Both hosts are listed because YouTube redirects between them in
     * some regions.
     */
    frameSrc: [
      "'self'",
      'https://www.youtube-nocookie.com',
      'https://www.youtube.com',
      /*
       * BugHerd and HubSpot are listed in defaultSrc above, but that does NOT
       * cover them here: once frame-src exists it overrides default-src for
       * frames entirely, and there is no fallback. Both embed themselves in an
       * iframe, so both have to be repeated in this directive.
       *
       * BugHerd's sidebar is served from sidebar.bugherd.com. HubSpot's inline
       * form submits into a hidden frame on forms.hsforms.com; its iframe
       * embed, our fallback, is served from js.hsforms.net.
       */
      'https://*.bugherd.com',
      'https://www.bugherd.com',
      'https://js.hsforms.net',
      'https://forms.hsforms.com',
      'https://forms-na1.hsforms.com',
      ...TAG_MANAGER_HOSTS.frame,
    ],

    // NOT merged — must be complete.
    // Shopify CDN serves product and store imagery; Strapi media is uploaded
    // to Cloudinary behind the custom domain media.impactmit.com (the header
    // logo comes from there); localhost:1337 covers a local Strapi using the
    // default on-disk upload provider.
    imgSrc: [
      "'self'",
      'data:',
      'blob:', // BugHerd renders screenshot captures from blob URLs.
      'https://cdn.shopify.com',
      'https://shopify.com',
      'https://media.impactmit.com',
      'https://res.cloudinary.com',
      'http://localhost:1337',
      // YouTube poster frames, used when a video has no CMS image of its own.
      'https://i.ytimg.com',
      'https://*.bugherd.com',
      'https://www.bugherd.com',
      // HubSpot counts form loads and errors with a pixel.
      'https://*.hsforms.com',
      ...TAG_MANAGER_HOSTS.img,
    ],

    // NOT merged — must be complete. Adobe Fonts serves the brand families.
    fontSrc: [
      "'self'",
      'data:',
      'https://cdn.shopify.com',
      'https://use.typekit.net',
      'https://*.bugherd.com',
    ],

    /*
     * HubSpot forms are added to DEFAULT-SRC rather than a dedicated scriptSrc.
     * Two reasons, both about the merge rule above:
     *   1. defaultSrc IS one of Hydrogen's defaults, so these hosts are ADDED to
     *      what is already there instead of replacing it.
     *   2. Declaring scriptSrc would create it from scratch — and Hydrogen only
     *      appends the CSP nonce to scriptSrc when it exists, while its
     *      dev-only "http://localhost:*" allowance is added to defaultSrc only.
     *      A hand-rolled scriptSrc would therefore block Vite's own dev scripts
     *      and break HMR.
     * static.hsappstatic.net and hubspotusercontent serve the scripts of an
     * inline form; forms.hsforms.com receives the submission. js.hsforms.net is
     * the iframe embed, the fallback in app/components/HubSpotForm.jsx.
     * Turning on reCAPTCHA for a form in HubSpot needs Google's hosts too.
     */
    defaultSrc: [
      'https://static.hsappstatic.net',
      'https://*.hubspotusercontent-na1.net',
      'https://js.hsforms.net',
      'https://forms.hsforms.com',
      'https://forms-na1.hsforms.com',
      /*
       * BugHerd (QA feedback sidebar). Goes in defaultSrc for the same reason
       * as HubSpot above — declaring scriptSrc would break Vite's dev scripts.
       * sidebarv2.js injects further scripts, iframes and workers of its own,
       * so the host has to be allowed rather than relying on the nonce, which
       * only covers the one tag we render.
       */
      'https://www.bugherd.com',
      'https://bugherd.com',
      'https://*.bugherd.com',
      // Scripts from the Tag Manager container — here, not scriptSrc, for the
      // same reason.
      ...TAG_MANAGER_HOSTS.script,
    ],
  });

  const body = await renderToReadableStream(
    <NonceProvider>
      <ServerRouter
        context={reactRouterContext}
        url={request.url}
        nonce={nonce}
      />
    </NonceProvider>,
    {
      nonce,
      signal: request.signal,
      onError(error) {
        console.error(error);
        responseStatusCode = 500;
      },
    },
  );

  if (isbot(request.headers.get('user-agent'))) {
    await body.allReady;
  }

  responseHeaders.set('Content-Type', 'text/html');
  responseHeaders.set('Content-Security-Policy', header);

  return new Response(body, {
    headers: responseHeaders,
    status: responseStatusCode,
  });
}

/** @typedef {import('@shopify/hydrogen').HydrogenRouterContextProvider} HydrogenRouterContextProvider */
/** @typedef {import('react-router').EntryContext} EntryContext */

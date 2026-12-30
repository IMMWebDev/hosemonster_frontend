import {useRef} from 'react';
import {useLocation} from 'react-router';
import {useNonce} from '@shopify/hydrogen';
import {useIsomorphicLayoutEffect} from '~/lib/use-isomorphic-layout-effect';
import styles from './HubSpotForm.module.css';

/** Numbers each embed: HubSpot needs an id no other form on the page has. */
let embedCount = 0;

/**
 * Embeds a HubSpot form as plain HTML, so the site's own styles reach it.
 * Shared by the Newsletter card and the Text & Form module.
 *
 * This is HubSpot's "developer" embed: the same request and markup as its
 * loader (js.hsforms.net/forms/embed/developer/{portal}.js), which can't be
 * used itself. That one inserts the form's inline scripts without our CSP
 * nonce, so the browser blocks them, and it misses forms that arrive with a
 * client-side navigation.
 *
 * If that request fails, HubSpot's standard iframe embed takes over: it keeps
 * its HubSpot styling, but still collects submissions.
 *
 * The form loads as it nears the viewport. It brings its own copy of React,
 * which every page would otherwise pay for, as the newsletter is on them all.
 *
 * @param {{portalId: string, region: string, formId: string}} props
 */
export default function HubSpotForm({portalId, region, formId}) {
  const ref = useRef(null);
  const nonce = useNonce();
  // HubSpot notes the page's address once, as the form loads. The newsletter
  // stays mounted from page to page, so it reloads to report the right one.
  const {pathname} = useLocation();

  // A layout effect for its cleanup, which runs while the form is still in the
  // document: HubSpot's unmount looks for it there.
  useIsomorphicLayoutEffect(() => {
    const container = ref.current;
    const id = `hubspot-form-${++embedCount}`;
    const abort = new AbortController();

    const load = async () => {
      try {
        const html = await fetchForm({portalId, region, formId}, abort.signal);
        // What unmountIslandsForModule() finds the form by.
        container.dataset.hsModuleId = id;
        insertForm(container, html.replaceAll(ID_PLACEHOLDER, id), nonce);
      } catch (error) {
        if (abort.signal.aborted) return;
        console.error('HubSpot form: falling back to the iframe embed.', error);
        insertIframe(container, {portalId, region, formId});
      }
    };

    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        observer.disconnect();
        load();
      },
      {rootMargin: '600px'},
    );
    observer.observe(container);

    return () => {
      observer.disconnect();
      abort.abort();
      // Unmounts HubSpot's React root; dropping the markup alone leaks it.
      if (container.querySelector('[data-hs-island]')) {
        window.__islandRuntime?.unmountIslandsForModule(id);
      }
      container.replaceChildren();
      document.head
        .querySelectorAll(`style[data-hsf-style-namespace*="${id}-r"]`)
        .forEach((style) => style.remove());
    };
  }, [portalId, region, formId, nonce, pathname]);

  return <div ref={ref} className={styles.form} />;
}

const ID_PLACEHOLDER = '{{hs_form_instance_id_placeholder}}';

/** HubSpot's hosts carry the region everywhere but in North America. */
function regional(host, region) {
  return region && region !== 'na1' ? host.replace('.', `-${region}.`) : host;
}

async function fetchForm({portalId, region, formId}, signal) {
  const host = regional('forms.hsforms.com', region);
  const response = await fetch(
    `https://${host}/embed/v4/render-definition/ssr/${portalId}/${formId}`,
    {signal},
  );
  if (!response.ok) throw new Error(`HubSpot responded ${response.status}`);
  return response.text();
}

/** Scripts set through innerHTML never run, so each is swapped for a copy. */
function insertForm(container, html, nonce) {
  // HubSpot's reCAPTCHA badge defines a Roboto web font. Our font stack ends in
  // Roboto, so the browser would fetch it for the page, and the CSP blocks it.
  container.innerHTML = html.replace(/@font-face\s*\{[^}]*\}/g, '');
  container.querySelectorAll('script').forEach((inert) => {
    const script = document.createElement('script');
    for (const {name, value} of inert.attributes) {
      script.setAttribute(name, value);
    }
    script.nonce = nonce;
    script.textContent = inert.textContent;
    inert.replaceWith(script);
  });
  // Every form adds the same 60KB base stylesheet; one is enough.
  [...document.head.querySelectorAll('style[data-hsfc-id="BaseStyle"]')]
    .slice(1)
    .forEach((style) => style.remove());
}

function insertIframe(container, {portalId, region, formId}) {
  const frame = document.createElement('div');
  // The class and data attributes are what HubSpot's script looks for.
  frame.className = 'hs-form-frame';
  Object.assign(frame.dataset, {portalId, region, formId});
  const script = document.createElement('script');
  script.src = `https://${regional('js.hsforms.net', region)}/forms/embed/${portalId}.js`;
  container.replaceChildren(frame, script);
}

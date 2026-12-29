import {DOWNLOAD_CATEGORY_PARAM} from '~/lib/downloads';
import {VIDEO_EQUIPMENT_PARAM, VIDEO_SECTION_PARAM} from '~/lib/videos';

/** Filters that live in the URL but are applied in the browser. */
const CLIENT_FILTERS = [
  VIDEO_SECTION_PARAM,
  VIDEO_EQUIPMENT_PARAM,
  DOWNLOAD_CATEGORY_PARAM,
];

/**
 * True when the only thing that changed between two URLs is a Video Library's
 * or a Download Library's filters. The routes that can hold one return false
 * from shouldRevalidate then, so filtering stays in the browser — instant,
 * with the whole library already on the page — instead of re-running the
 * page's loader against Strapi on every change.
 *
 * @param {URL} currentUrl
 * @param {URL} nextUrl
 */
export function onlyModuleFiltersChanged(currentUrl, nextUrl) {
  if (currentUrl.pathname !== nextUrl.pathname) return false;
  if (currentUrl.search === nextUrl.search) return false;
  const rest = (url) => {
    const params = new URLSearchParams(url.search);
    CLIENT_FILTERS.forEach((name) => params.delete(name));
    params.sort();
    return params.toString();
  };
  return rest(currentUrl) === rest(nextUrl);
}

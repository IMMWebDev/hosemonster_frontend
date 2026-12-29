import {CacheNone} from '@shopify/hydrogen';

/**
 * Downloads (the Downloads collection type) for the Download Library module —
 * flow charts, user guides, catalogs, the price list and engineering specs.
 *
 * A download is a PDF, or a GPM and an LPM one, in a Download Group (a row
 * that opens), in a Download Section (a band, and a filter).
 */

const FILE_QUERY = {fields: ['url', 'ext', 'mime', 'size']};

/** Upper bound for the library: one request, headroom rather than a page
 * size — 50 downloads today. */
const MAX_DOWNLOADS = 500;

/** The library's filter in the URL: /…downloads?category=user-guides */
export const DOWNLOAD_CATEGORY_PARAM = 'category';

/** Sort Order (lowest first, empty last), then the given text. */
function byOrder(label) {
  return (a, b) => {
    const x = a.sortOrder ?? Number.MAX_SAFE_INTEGER;
    const y = b.sortOrder ?? Number.MAX_SAFE_INTEGER;
    return x - y || String(a[label]).localeCompare(String(b[label]));
  };
}

/** How many files a download holds: two for a GPM and LPM pair. */
function fileCount(download) {
  return (download.file?.url ? 1 : 0) + (download.lpmFile?.url ? 1 : 0);
}

/**
 * The whole library, section by section, when the modules include a Download
 * Library; null otherwise (no request made).
 *
 * Sections and groups with nothing published are left out. A download with no
 * group lands in a trailing "More downloads" section rather than disappearing.
 *
 * Never throws: a Strapi failure hides the library rather than failing the
 * page.
 *
 * @param {{
 *   strapi: ReturnType<typeof import('~/lib/strapi').createStrapiClient>,
 *   modules?: Array<{__component: string}>,
 *   status?: 'published' | 'draft',
 * }} args
 * @returns {Promise<{
 *   sections: Array<{
 *     slug: string, name: string, heading: string, body?: string,
 *     footnote?: string, countLabel?: string, files: number,
 *     groups: Array<{slug: string, heading: string, coverLabel?: string, downloads: Array<object>}>,
 *   }>,
 *   total: number,
 * } | null>}
 */
export async function getModuleDownloads({
  strapi,
  modules,
  status = 'published',
}) {
  if (!modules?.some((m) => m.__component === 'module.download-library')) {
    return null;
  }
  const opts = status === 'draft' ? {cacheStrategy: CacheNone()} : {};

  try {
    const [downloadPayload, sectionPayload] = await Promise.all([
      strapi.fetch(
        'downloads',
        {
          fields: ['name', 'slug', 'sortOrder'],
          populate: {
            file: FILE_QUERY,
            lpmFile: FILE_QUERY,
            image: true,
            group: {fields: ['slug']},
          },
          status,
          pagination: {page: 1, pageSize: MAX_DOWNLOADS},
        },
        opts,
      ),
      strapi.fetch(
        'download-sections',
        {
          fields: [
            'name',
            'slug',
            'heading',
            'body',
            'footnote',
            'countLabel',
            'sortOrder',
          ],
          populate: {
            groups: {fields: ['slug', 'heading', 'coverLabel', 'sortOrder']},
          },
          pagination: {page: 1, pageSize: 100},
        },
        opts,
      ),
    ]);

    const downloads = (downloadPayload?.data ?? [])
      .filter((d) => d?.name && fileCount(d) > 0)
      .sort(byOrder('name'));

    const placed = new Set();
    const inGroup = (group) => {
      const own = downloads.filter((d) => d.group?.slug === group.slug);
      own.forEach((d) => placed.add(d));
      return {
        slug: group.slug,
        heading: group.heading,
        coverLabel: group.coverLabel,
        downloads: own,
      };
    };

    const sections = [...(sectionPayload?.data ?? [])]
      .sort(byOrder('name'))
      .map((section) => ({
        slug: section.slug,
        name: section.name,
        heading: section.heading,
        body: section.body,
        footnote: section.footnote,
        countLabel: section.countLabel,
        groups: [...(section.groups ?? [])]
          .sort(byOrder('heading'))
          .map(inGroup)
          .filter((group) => group.downloads.length > 0),
      }))
      .filter((section) => section.groups.length > 0);

    const loose = downloads.filter((d) => !placed.has(d));
    if (loose.length > 0) {
      sections.push({
        slug: 'more-downloads',
        name: 'More',
        heading: 'More downloads',
        groups: [{slug: 'more', heading: 'Downloads', downloads: loose}],
      });
    }

    const counted = sections.map((section) => ({
      ...section,
      files: section.groups
        .flatMap((group) => group.downloads)
        .reduce((n, d) => n + fileCount(d), 0),
    }));

    return {
      sections: counted,
      total: counted.reduce((n, section) => n + section.files, 0),
    };
  } catch (error) {
    console.error('Strapi getModuleDownloads failed:', error);
    return null;
  }
}

/**
 * "PDF · 1.2 MB" from a Strapi file. Strapi gives the size in thousands of
 * bytes; shown the way Windows counts, 1024 to the KB.
 *
 * @param {{ext?: string, mime?: string, size?: number} | null | undefined} file
 */
export function fileDetails(file) {
  const type = (file?.ext || '').replace(/^\./, '').toUpperCase();
  const kb = (Number(file?.size) * 1000) / 1024;
  let size = '';
  if (kb > 0) {
    size =
      kb >= 1000
        ? `${(kb / 1024).toFixed(1)} MB`
        : `${Math.max(1, Math.round(kb))} KB`;
  }
  return [type, size].filter(Boolean).join(' · ');
}

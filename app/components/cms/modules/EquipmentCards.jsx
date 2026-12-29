import LinkRows, {useListLinks} from '~/components/cms/LinkRows';
import RaisedMarks from '~/components/cms/RaisedMarks';
import {strapiMedia, strapiSrcSet} from '~/lib/strapi-media';
import {useTrackingRoot} from '~/lib/tracking';
import styles from './EquipmentCards.module.css';

/**
 * Equipment Cards module — sprint-06 hifi_monsterhardware.html, "Our core
 * mechanical equipment".
 *
 * A row of white cards, each a type of equipment: a product cut-out shown
 * whole, a title, an optional badge, a description and the products in it.
 * Under them, optional panels of plain links ("The rest of the line"), in the
 * same rows and lined up with the cards. The comp runs those links on in a
 * line, which wrapped raggedly and left the shorter panel half empty.
 *
 * The cards aren't links, so they don't react to the pointer; the rows of
 * links in them do (LinkRows, shared with Numbered Link Cards).
 *
 * @param {{
 *   data: {
 *     eyebrow?: string,
 *     heading?: string,
 *     body?: string,
 *     background?: 'white' | 'grey' | null,
 *     cards?: Array<{
 *       id: number,
 *       title: string,
 *       image?: {url?: string, width?: number, height?: number} | null,
 *       badge?: string,
 *       description?: string,
 *       label?: string,
 *       links?: Array<object>,
 *     }>,
 *     linkGroups?: Array<{id: number, heading: string, links?: Array<object>}>,
 *   },
 *   products?: Record<string, {handle: string, title: string}>,
 *   baseUrl?: string,
 * }} props
 */
export default function EquipmentCards({data, products = {}, baseUrl}) {
  const trackingRoot = useTrackingRoot();
  const linksFor = useListLinks(products);
  const {eyebrow, heading, body, background} = data ?? {};
  if (!heading) return null;

  // Null (never saved with the field) is the default, grey.
  const backgroundClass = background === 'white' ? '' : styles.grey;
  const cards = (data.cards ?? []).filter((card) => card?.title);
  const groups = (data.linkGroups ?? [])
    .map((group) => ({
      ...group,
      links: linksFor(group?.links),
    }))
    .filter((group) => group.heading && group.links.length > 0);

  // How many of the three card columns a panel takes, so a row of panels is
  // always full: one panel takes all three; of two, the longer takes two.
  const spanOf = (index) => {
    if (groups.length === 1) return 3;
    if (groups.length > 2) return 1;
    const longer = groups[0].links.length > groups[1].links.length ? 0 : 1;
    return index === longer ? 2 : 1;
  };

  return (
    <section
      {...trackingRoot}
      className={`${styles.section} ${backgroundClass}`.trim()}
    >
      <div className={styles.inner}>
        {eyebrow ? (
          <p className={styles.eyebrow} data-reveal style={{'--reveal-i': 0}}>
            {eyebrow}
          </p>
        ) : null}
        <h2 className={styles.heading} data-reveal style={{'--reveal-i': 0}}>
          <RaisedMarks text={heading} />
        </h2>
        {body ? (
          <p className={styles.body} data-reveal style={{'--reveal-i': 1}}>
            {body}
          </p>
        ) : null}

        {cards.length > 0 ? (
          <div className={styles.grid}>
            {cards.map((card, i) => {
              const links = linksFor(card.links);
              const imageUrl = strapiMedia(card.image?.url, baseUrl);
              return (
                <div
                  key={card.id ?? i}
                  className={styles.card}
                  data-reveal
                  style={{'--reveal-i': i + 2}}
                >
                  {imageUrl ? (
                    <div className={styles.media}>
                      <img
                        src={imageUrl}
                        srcSet={strapiSrcSet(card.image, baseUrl)}
                        sizes="(max-width: 699px) 90vw, (max-width: 1099px) 45vw, 430px"
                        /* Decorative: the title right under it says what
                           it is. */
                        alt=""
                        width={card.image.width}
                        height={card.image.height}
                        className={styles.image}
                        loading="lazy"
                        decoding="async"
                      />
                    </div>
                  ) : null}
                  <div className={styles.cardText}>
                    <h3 className={styles.title}>
                      <RaisedMarks text={card.title} />
                    </h3>
                    {card.badge ? (
                      <p className={styles.badge}>{card.badge}</p>
                    ) : null}
                    {card.description ? (
                      <p className={styles.description}>{card.description}</p>
                    ) : null}
                    {links.length > 0 ? (
                      <div className={styles.links}>
                        {card.label ? (
                          <p className={styles.label}>{card.label}</p>
                        ) : null}
                        <LinkRows links={links} trackRole={`card-${i + 1}`} />
                      </div>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>
        ) : null}

        {groups.length > 0 ? (
          <div className={styles.groups}>
            {groups.map((group, g) => {
              const count = group.links.length;
              const span = spanOf(g);
              return (
                <div
                  key={group.id ?? g}
                  className={styles.group}
                  data-reveal
                  style={{
                    '--reveal-i': g,
                    '--span': span,
                    // Links run down each column, so the columns' length is
                    // what's set. On a tablet: two columns, or three links
                    // side by side.
                    '--rows': Math.ceil(count / span),
                    '--tablet-rows': count === 3 ? 1 : Math.ceil(count / 2),
                  }}
                >
                  <h3 className={styles.label}>{group.heading}</h3>
                  <LinkRows
                    links={group.links}
                    trackRole={`group-${g + 1}`}
                    className={styles.groupLinks}
                  />
                </div>
              );
            })}
          </div>
        ) : null}
      </div>
    </section>
  );
}

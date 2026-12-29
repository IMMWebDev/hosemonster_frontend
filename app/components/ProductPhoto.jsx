import {Image} from '@shopify/hydrogen';
import {sharpImageProps} from '~/lib/image';
import {trimPhoto} from '~/lib/trim-photo';

/**
 * A Shopify product photo on a card or as a thumbnail: framed so every product
 * fills about the same share of it (lib/trim-photo.js), and sharp when the
 * upload is small (lib/image.js). Everywhere that shows a product uses this,
 * except the product page, which shows the whole photo.
 *
 * The frame is the caller's: a class with `object-fit: contain`, and a `style`
 * for the size or ratio, because Hydrogen writes its own inline. Not the
 * `aspectRatio` prop — that also makes Shopify's CDN crop the file to it, which
 * cut the ends off photos of another shape.
 *
 * `alt` is used as given. Left to itself Hydrogen swaps an empty alt for the
 * photo's own, and a title beside it already names the product.
 *
 * @param {{
 *   image: {url: string, width?: number | null, height?: number | null},
 *   alt: string,
 *   sizes: string,
 *   className?: string,
 *   style?: import('react').CSSProperties,
 *   loading?: 'eager' | 'lazy',
 * }} props
 */
export default function ProductPhoto({image, alt, style, ...props}) {
  const {photo, scale} = trimPhoto(image);
  return (
    <Image
      {...props}
      data={{...photo, altText: null}}
      alt={alt}
      style={scale ? {...style, scale: String(scale)} : style}
      {...sharpImageProps(photo)}
    />
  );
}

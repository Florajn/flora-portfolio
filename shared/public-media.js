import { imageVariants } from "./public-image-variants.js?v=img2";

export const cardImageSizes = "(max-width: 767px) calc(100vw - 48px), (max-width: 1023px) 46vw, 425px";
export const detailImageSizes = "(max-width: 1170px) calc(100vw - 40px), 1130px";

export function isStaticContentHost(host = globalThis.location?.hostname ?? "") {
  return host === "www.flora-fxy.com" || host === "flora-fxy.com" || host.endsWith(".github.io");
}

function imageSources(src) {
  if (!src || !globalThis.location || !isStaticContentHost()) return;
  try {
    const address = new URL(src, globalThis.location.href);
    if (address.origin !== globalThis.location.origin) return;
    const path = decodeURIComponent(address.pathname);
    if (!Object.hasOwn(imageVariants, path)) return;
    const [originalWidth, ...alternatives] = imageVariants[path];
    const sources = alternatives.map(([width, name]) => ({ url: "/images/optimized/" + name, width }));
    if (sources.length === 1 && originalWidth > sources[0].width) {
      sources.push({ url: address.href, width: originalWidth });
    }
    return sources;
  } catch {
    return;
  }
}

export function publicImageProps(src, sizes = detailImageSizes) {
  const sources = imageSources(src);
  if (!sources) return { src };
  return {
    "data-original": src,
    srcSet: sources.map(({ url, width }) => url + " " + width + "w").join(", "),
    sizes,
    src: sources[0].url,
  };
}

export function publicVideoPoster(src) {
  return imageSources(src)?.at(-1).url || src;
}

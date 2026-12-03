import { readCatalogOrigins } from "./client";

/**
 * La dirección de las imágenes del catálogo.
 *
 * La API devuelve la dirección de las imágenes **tal y como la guardó**:
 *
 * - Con la storage local, es una ruta relativa (`/static/product-images/...`)
 *   porque los archivos los sirve la propia API.
 * - Con un bucket o un CDN, es una dirección absoluta de ese origen.
 *
 * Usada tal cual, la ruta relativa la busca el navegador en el origen de
 * *esta* web y sale un 404: la foto simplemente no aparece. Por eso hay que
 * resolverla antes de ponerla en un `src`.
 */

/**
 * Resuelve la dirección de una imagen del catálogo.
 *
 * @returns La dirección absoluta de la imagen, o `null` cuando no hay imagen
 *   o cuando la dirección apunta a un origen que no es el de la API ni el de
 *   la storage declarada.
 *
 *   `null` a propósito: una dirección de un tercero no se devuelve. Los
 *   archivos del catálogo vienen de la API, de la storage y de ningún otro
 *   sitio, así que la web no pone en sus páginas una dirección de un
 *   desconocido.
 */
export function resolveCatalogImageUrl(
  imageUrl: string | null | undefined,
): string | null {
  if (!imageUrl) {
    return null;
  }

  const path = imageUrl.trim();

  if (path.length === 0) {
    return null;
  }

  const { apiOrigin, storageOrigin } = readCatalogOrigins();

  // Una dirección sin esquema es una ruta de la API: se le pone su origen.
  if (!/^[a-z][a-z0-9+.-]*:/i.test(path)) {
    if (!apiOrigin) {
      return null;
    }

    return `${apiOrigin}${path.startsWith("/") ? "" : "/"}${path}`;
  }

  let url: URL;

  try {
    url = new URL(path);
  } catch {
    return null;
  }

  if (apiOrigin && url.origin === apiOrigin) {
    return url.toString();
  }

  if (storageOrigin && url.origin === storageOrigin) {
    return url.toString();
  }

  return null;
}

/**
 * La imagen principal de un producto.
 *
 * Cae en la primera por orden cuando el producto no tiene ninguna marcada
 * como principal, que es lo que suele ocurrir: la API las guarda ordenadas
 * y la primera es la que se enseña.
 */
export function primaryCatalogImage<
  T extends { images: { imageUrl: string; isPrimary: boolean; sortOrder: number }[] },
>(product: T): T["images"][number] | null {
  if (!product.images || product.images.length === 0) {
    return null;
  }

  const marked = product.images.find((image) => image.isPrimary);

  if (marked) {
    return marked;
  }

  return [...product.images].sort((a, b) => a.sortOrder - b.sortOrder)[0] ?? null;
}

/**
 * La dirección de la imagen principal de un producto, ya resuelta.
 */
export function primaryCatalogImageUrl<
  T extends { images: { imageUrl: string; isPrimary: boolean; sortOrder: number }[] },
>(product: T): string | null {
  const image = primaryCatalogImage(product);

  return image ? resolveCatalogImageUrl(image.imageUrl) : null;
}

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
 * El catálogo manda: si dice que la foto está en una dirección, la foto se
 * enseña. No hay lista de orígenes que mantener, así que cambiar de
 * alojamiento —de un CDN al bucket de la plataforma— no obliga a tocar la web
 * ni a redesplegar.
 *
 * @returns La dirección absoluta de la imagen, o `null` cuando no hay imagen
 *   o cuando la dirección no se puede entender.
 *
 *   Sólo se aceptan `http` y `https`: cualquier otro esquema —`data:`,
 *   `javascript:`— no es una imagen que se pueda enseñar en una web.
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

  const { apiOrigin } = readCatalogOrigins();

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

  // Sólo `http` y `https`: lo demás no es una imagen que se pueda enseñar.
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    return null;
  }

  return url.toString();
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

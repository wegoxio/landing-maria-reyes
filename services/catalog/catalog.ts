import { cacheLife } from "next/cache";

import { catalogFetch } from "./client";
import type {
  CatalogCategory,
  CatalogCategoryNode,
  CatalogCategoryQuery,
  CatalogPage,
  CatalogProduct,
  CatalogProductQuery,
} from "./types";

/**
 * La lectura del catálogo público.
 *
 * Cada función es una de las cuatro rutas de sólo lectura de la API de
 * Catálogo, con el caché de por medio.
 *
 * ## Por qué se cachean
 *
 * El catálogo cambia unas pocas veces al día —al publicar un producto, al
 * cambiar un precio—, así que la entrada se refresca cada minuto y se tira a
 * los cinco. Es lo bastante corto para que una obra publicada se vea pronto
 * y para que un catálogo que estaba caído se recupere solo en cuanto vuelve.
 *
 * El caché de Next es de memoria, así que en un despliegue *serverless* las
 * entradas calculadas durante la petición no sobreviven a ella. Eso no
 * importa aquí: como el catálogo no depende de la persona que visita, la
 * entrada se rellena al construir la página y se reutiliza desde entonces.
 *
 * ## Por qué se leen desde el servidor
 *
 * Dos razones, y las dos son de seguridad:
 *
 * 1. La clave de la API es una credencial de **lectura de toda la tienda**.
 *    Si la llamada saliera desde el navegador, la clave acabaría en el
 *    paquete de JavaScript, a la vista de cualquiera.
 * 2. Cuando la API no está en el dominio de la tienda, la llamada necesita
 *    falsificar el `Host`, y eso el navegador no lo permite.
 *
 * ## Por qué ninguna de ellas lanza
 *
 * Un fallo del catálogo **no puede tumbar la web**: la API es una
 * dependencia externa y puede estar caída, puede devolver un `500` o puede
 * tardar. Por eso el error se captura **dentro** del límite de caché y la
 * lectura devuelve `null`.
 *
 * El sitio del error importa: una función «use cache» que lanza durante la
 * compilación deja la página sin compilar, y capturarla fuera no sirve de
 * nada. Quien llama decide qué hacer con el `null`: esconder la sección, o
 * enseñar otra cosa.
 */

/**
 * El perfil de caché de las lecturas del catálogo.
 *
 * `stale`: lo que se sirve mientras se refresca en segundo plano.
 * `revalidate`: cada cuánto se refresca.
 * `expire`: cuándo deja de valer la entrada.
 *
 * El catálogo se refresca cada minuto: el estudio publica una obra y quiere
 * verla en la web sin esperar, y el coste son unas pocas peticiones por
 * minuto. La entrada se tira a los cinco, así que un catálogo que estaba
 * caído se recupera solo en cuanto vuelve.
 */
const CATALOG_CACHE_LIFE = { stale: 30, revalidate: 60, expire: 300 };

/**
 * Anota un fallo del catálogo.
 *
 * El aviso va al registro del servidor con el identificador de la petición,
 * que es lo único que se puede citar a quien mira el registro.
 */
function reportCatalogFailure(error: unknown): void {
  console.error("[catalogo] No se pudo leer el catálogo:", error);
}

/**
 * Los productos publicados de la tienda.
 *
 * La API sólo devuelve lo publicado: un producto sin publicar, una categoría
 * desactivada o una tienda suspendida sencillamente no aparecen, y no tienen
 * un código de error propio.
 *
 * @returns La página de productos, o `null` si el catálogo no se pudo leer.
 *
 *   Un `404` **no** significa que no haya productos: significa que la
 *   tienda no resolvió. Mirar el host y la clave antes de concluir que el
 *   catálogo está vacío.
 */
export async function getCatalogProducts(
  query: CatalogProductQuery = {},
): Promise<CatalogPage<CatalogProduct> | null> {
  "use cache";
  cacheLife(CATALOG_CACHE_LIFE);

  try {
    return await catalogFetch<CatalogPage<CatalogProduct>>("products", {
      query: toProductQuery(query),
    });
  } catch (error) {
    reportCatalogFailure(error);

    return null;
  }
}

/**
 * Un producto publicado, por su identificador.
 *
 * @returns El producto, o `null` si no está publicado, no existe o el
 *   catálogo no se pudo leer.
 *
 *   Ojo: un `404` del catálogo aparece tanto cuando el producto no está
 *   publicado como cuando la tienda no resolvió, así que hay que mirar el
 *   host y la clave antes de concluir que el producto no está.
 */
export async function getCatalogProduct(
  productId: string,
): Promise<CatalogProduct | null> {
  "use cache";
  cacheLife(CATALOG_CACHE_LIFE);

  try {
    return await catalogFetch<CatalogProduct>(
      `products/${encodeURIComponent(productId)}`,
    );
  } catch (error) {
    reportCatalogFailure(error);

    return null;
  }
}

/**
 * Un producto publicado, por su slug.
 *
 * La API pública sólo acepta el identificador en su ruta, pero la web
 * muestra los productos por su slug. La búsqueda por texto es la forma de
 * llegar al slug sin traer el catálogo entero: la API busca en el nombre, en
 * el slug y en el SKU, y aquí se descarta todo lo que no coincida exacto.
 *
 * @returns El producto, o `null` si no hay ninguno con ese slug o si el
 *   catálogo no se pudo leer.
 */
export async function getCatalogProductBySlug(
  slug: string,
): Promise<CatalogProduct | null> {
  "use cache";
  cacheLife(CATALOG_CACHE_LIFE);

  try {
    const page = await catalogFetch<CatalogPage<CatalogProduct>>("products", {
      query: { search: slug, limit: 50 },
    });

    return page.items.find((product) => product.slug === slug) ?? null;
  } catch (error) {
    reportCatalogFailure(error);

    return null;
  }
}

/**
 * Las categorías activas de la tienda.
 *
 * La API las devuelve en **plano**: una lista con el `parentId` de cada una.
 * Para el árbol está `getCatalogCategoryTree`.
 *
 * @returns La página de categorías, o `null` si el catálogo no se pudo leer.
 */
export async function getCatalogCategories(
  query: CatalogCategoryQuery = {},
): Promise<CatalogPage<CatalogCategory> | null> {
  "use cache";
  cacheLife(CATALOG_CACHE_LIFE);

  try {
    return await catalogFetch<CatalogPage<CatalogCategory>>("categories", {
      query: toCategoryQuery(query),
    });
  } catch (error) {
    reportCatalogFailure(error);

    return null;
  }
}

/**
 * Una categoría activa, por su identificador.
 *
 * @returns La categoría, o `null` si no está activa, no existe o el
 *   catálogo no se pudo leer.
 */
export async function getCatalogCategory(
  categoryId: string,
): Promise<CatalogCategory | null> {
  "use cache";
  cacheLife(CATALOG_CACHE_LIFE);

  try {
    return await catalogFetch<CatalogCategory>(
      `categories/${encodeURIComponent(categoryId)}`,
    );
  } catch (error) {
    reportCatalogFailure(error);

    return null;
  }
}

/**
 * Las categorías de la tienda, en árbol.
 *
 * La API devuelve la lista plana y el árbol se arma aquí: cada categoría se
 * cuelga de su `parentId`, y las que no cuelgan de ninguna son la raíz.
 *
 * Se piden hasta 100 categorías por página —el máximo que acepta la API— y
 * se sigue leyendo hacia atrás mientras la última página venga llena, así
 * que una tienda con más de 100 categorías sale entera.
 *
 * @returns El árbol de categorías, o `null` si el catálogo no se pudo leer.
 */
export async function getCatalogCategoryTree(): Promise<CatalogCategoryNode[] | null> {
  "use cache";
  cacheLife(CATALOG_CACHE_LIFE);

  try {
    const collected: CatalogCategory[] = [];
    const limit = 100;
    let page = 1;

    for (;;) {
      const result = await catalogFetch<CatalogPage<CatalogCategory>>(
        "categories",
        { query: { page, limit } },
      );

      collected.push(...result.items);

      if (result.items.length < limit || !result.meta.hasNextPage) {
        break;
      }

      page += 1;
    }

    return buildCategoryTree(collected);
  } catch (error) {
    reportCatalogFailure(error);

    return null;
  }
}

/**
 * Convierte la lista plana de categorías en un árbol.
 *
 * Una categoría cuyo padre no está en la lista se cuelga de la raíz: es
 * mejor mostrarla suelta que esconderla.
 */
function buildCategoryTree(categories: CatalogCategory[]): CatalogCategoryNode[] {
  const nodes = new Map<string, CatalogCategoryNode>();

  for (const category of categories) {
    nodes.set(category.id, { ...category, children: [] });
  }

  const roots: CatalogCategoryNode[] = [];

  for (const category of categories) {
    const node = nodes.get(category.id);

    if (!node) {
      continue;
    }

    const parent = category.parentId ? nodes.get(category.parentId) : undefined;

    if (parent) {
      parent.children.push(node);
      continue;
    }

    roots.push(node);
  }

  return roots;
}

/**
 * Traduce los filtros de los productos a los parámetros de la consulta.
 */
function toProductQuery(
  query: CatalogProductQuery,
): Record<string, string | number | boolean | undefined> {
  return {
    page: query.page,
    limit: query.limit,
    search: query.search,
    categoryId: query.categoryId,
    sku: query.sku,
    inStock: query.inStock,
    minPrice: query.minPrice,
    maxPrice: query.maxPrice,
    sortBy: query.sortBy,
    sortOrder: query.sortOrder,
  };
}

/**
 * Traduce los filtros de las categorías a los parámetros de la consulta.
 */
function toCategoryQuery(
  query: CatalogCategoryQuery,
): Record<string, string | number | boolean | undefined> {
  return {
    page: query.page,
    limit: query.limit,
    search: query.search,
    parentId: query.parentId,
  };
}

/**
 * Los tipos de la respuesta del catálogo público.
 *
 * Reflejan el contrato de la API de Catálogo (`/api/v1/public/catalog`).
 *
 * Dos cosas del contrato conviene tener presentes al usarlos:
 *
 * 1. Un producto trae **dentro** sus imágenes y sus categorías, para que la
 *    página se pinte con una sola llamada y sin pedir la foto aparte.
 * 2. Las fechas viajan como texto en ISO 8601, no como objetos `Date`: el
 *    JSON no tiene fecha. Se guardan como `string` y se parsean en el borde
 *    si hacen falta.
 */

import type { CatalogMetadata } from "./metadata";

/**
 * Una imagen de un producto.
 */
export interface CatalogImage {
  id: string;

  /** Producto al que pertenece la imagen. */
  productId: string;

  /**
   * Dirección de la imagen.
   *
   * Es **relativa** al origen de la API (`/static/product-images/...`) cuando
   * la storage es local, y absoluta cuando las imágenes viven en un bucket o
   * en un CDN. Hay que resolverla antes de usarla: ver `resolveCatalogImageUrl`.
   */
  imageUrl: string;

  /** Texto alternativo. `null` cuando no se escribió. */
  altText: string | null;

  /**
   * Pie de la imagen: el texto que se ve bajo la foto.
   *
   * `null` cuando no se escribió.
   */
  caption?: string | null;

  /** Orden dentro del producto. La primera es la que se enseña. */
  sortOrder: number;

  /** `true` cuando es la imagen principal del producto. */
  isPrimary: boolean;

  createdAt: string;
}

/**
 * Una categoría tal y como aparece **dentro** de un producto.
 *
 * Es un resumen: no lleva ni el árbol ni el número de productos. Para eso
 * está la lista de categorías.
 */
export interface CatalogProductCategory {
  id: string;
  name: string;
  slug: string;

  /** `true` cuando es la categoría principal del producto. */
  isPrimary: boolean;
}

/**
 * Un producto publicado de la tienda.
 */
export interface CatalogProduct {
  id: string;

  /** Tienda a la que pertenece. */
  websiteId: string;

  name: string;

  /** Identificador legible en la URL. Es único dentro de la tienda. */
  slug: string;

  sku: string | null;
  description: string | null;

  price: number;

  /** Precio tachado, cuando hay una oferta. `null` si no la hay. */
  compareAtPrice: number | null;

  /**
   * Moneda **de la tienda**, no la del visitante.
   *
   * El precio llega en la moneda con la que cobra la tienda: formatear el
   * número es cosa del cliente, cambiar la moneda no.
   */
  currencyCode: string;

  /**
   * Unidades disponibles.
   *
   * Es `null` cuando no se lleva la cuenta del stock. Ojo: `null` no es lo
   * mismo que cero — `null` significa "no lo sé", `0` significa "no queda
   * ninguna".
   */
  stockQuantity: number | null;

  /** `true` cuando el stock se descuenta al comprar. */
  trackInventory: boolean;

  isActive: boolean;
  isPublished: boolean;

  images: CatalogImage[];
  categories: CatalogProductCategory[];

  /**
   * Metadatos del producto: pares clave/valor con los datos que el producto
   * necesita y no tienen campo propio —la ficha técnica de una escultura,
   * por ejemplo—. `null` cuando el producto no tiene metadatos.
   *
   * Ver `metadata.ts` para las claves que usa esta web.
   */
  metadata?: CatalogMetadata | null;

  createdAt: string;
  updatedAt: string;
}

/**
 * Una categoría activa de la tienda.
 */
export interface CatalogCategory {
  id: string;
  websiteId: string;

  /** Categoría padre, o `null` si es de primer nivel. */
  parentId: string | null;

  name: string;
  slug: string;
  description: string | null;
  imageUrl: string | null;

  /** Orden dentro de su nivel. */
  sortOrder: number;

  isActive: boolean;

  /**
   * Metadatos de la categoría: pares clave/valor con los datos que la
   * categoría necesita y no tienen campo propio —el año de una serie
   * fotográfica, por ejemplo—. `null` cuando la categoría no tiene
   * metadatos.
   */
  metadata?: CatalogMetadata | null;

  /**
   * Número de productos publicados de la categoría.
   *
   * Lo calcula el servidor, así que la navegación puede pintar "12 productos"
   * sin una llamada por categoría.
   */
  productCount?: number;

  /**
   * Subcategorías.
   *
   * La API pública devuelve las categorías en **plano**: este campo sólo se
   * rellena si algún día el API decide devolver el árbol. Para construirlo
   * hoy, usa `getCatalogCategoryTree`.
   */
  children?: CatalogCategory[];

  createdAt: string;
  updatedAt: string;
}

/**
 * Los metadatos de paginación de una página.
 */
export interface CatalogPageMeta {
  page: number;
  limit: number;

  /** Número **total** de registros que cumplen el filtro, no el de la página. */
  total: number;

  totalPages: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
}

/**
 * Una página de registros con los metadatos que la describen.
 */
export interface CatalogPage<T> {
  items: T[];
  meta: CatalogPageMeta;
}

/**
 * Los campos por los que se puede ordenar una lista de productos.
 *
 * Son los mismos que acepta la API. Es una lista cerrada a propósito: el
 * API tiene su propia lista blanca y cualquier valor fuera de aquí se
 * rechaza con un `400`.
 */
export type CatalogProductSortField =
  | "name"
  | "price"
  | "sku"
  | "createdAt"
  | "updatedAt";

/**
 * Los filtros de la lista de productos.
 *
 * Todos son opcionales: sin filtros sale la primera página de 20, de más
 * recientes a más antiguos.
 */
export interface CatalogProductQuery {
  /** Página, empezando en 1. */
  page?: number;

  /** Registros por página. El API admite hasta 100. */
  limit?: number;

  /** Busca en el nombre, en el slug y en el SKU. */
  search?: string;

  /** Deja sólo los productos de esta categoría. */
  categoryId?: string;

  /** Deja sólo el producto con este SKU, sin distinguir mayúsculas. */
  sku?: string;

  /**
   * `true` deja sólo lo que se puede comprar ahora: los productos con stock
   * controlado que tienen unidades, y los que no lo controlan, porque no
   * tienen stock que se agote.
   */
  inStock?: boolean;

  minPrice?: number;
  maxPrice?: number;

  sortBy?: CatalogProductSortField;

  /** `ASC` o `DESC`. Por defecto, `DESC`. */
  sortOrder?: "ASC" | "DESC";
}

/**
 * Los filtros de la lista de categorías.
 */
export interface CatalogCategoryQuery {
  /** Página, empezando en 1. */
  page?: number;

  /** Registros por página. El API admite hasta 100. */
  limit?: number;

  /** Busca en el nombre y en el slug. */
  search?: string;

  /** Deja sólo las hijas de esta categoría. */
  parentId?: string;
}

/**
 * Una categoría con sus descendientes.
 *
 * Es la forma que consume la navegación: un árbol plano, sin `children`
 * dentro de `children` más allá del primer nivel de hijos.
 */
export interface CatalogCategoryNode extends CatalogCategory {
  children: CatalogCategoryNode[];
}

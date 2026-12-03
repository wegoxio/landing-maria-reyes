import { getCatalogCategoryTree, getCatalogProducts } from "./catalog";
import { isCatalogConfigured } from "./client";
import { primaryCatalogImage, primaryCatalogImageUrl } from "./images";
import { metadataValue } from "./metadata";
import type { CatalogCategory, CatalogCategoryNode, CatalogProduct } from "./types";
import { SCULPTURE_FALLBACK_ITEMS } from "@/components/project/sculptures/sculpture-data";
import type {
  SculptureItem,
  SculptureTechnicalSheet,
} from "@/components/project/sculptures/sculpture-types";
import { PHOTO_SERIES_FALLBACK, PHOTO_SERIES_INDEX_FALLBACK } from "@/components/project/photography/photography-data";
import type {
  GalleryPhoto,
  PhotoSeries,
  SeriesItem,
} from "@/components/project/photography/photography-types";

/**
 * La colección del estudio leída del catálogo.
 *
 * ## Cómo está ordenado el catálogo
 *
 * Las esculturas y las fotos son productos del catálogo, y el catálogo los
 * agrupa en categorías:
 *
 * ```
 * Categoría «esculturas»
 *   └─ Producto «Trespiral»   ← una escultura
 *
 * Categoría «fotografía»
 *   ├─ Categoría «Araya»      ← una serie
 *   │    └─ Producto «Araya 01»  ← una foto
 *   └─ Categoría «Paria»
 *        └─ Producto «Paria 01»  ← una foto
 * ```
 *
 * El nombre de la categoría del producto es el texto de la obra; su
 * descripción es el texto que se ve bajo el título; su imagen principal es
 * la foto de la pieza. Los metadatos del producto llevan la ficha técnica
 * de la escultura y la orientación de la foto (ver `metadata.ts`).
 *
 * En una serie, el nombre de la categoría es el título de la serie, su
 * descripción es el subtítulo y su metadato `year` es el año.
 *
 * ## El respaldo
 *
 * Un fallo del catálogo **no puede tumbar la web**. Si la API no está
 * configurada, está caída, no devuelve nada o el catálogo no está montado con
 * esta estructura, se pintan los datos de respaldo: los mismos de antes, en
 * el mismo orden y con el mismo aspecto.
 */

/**
 * Los slugs con los que el catálogo describe la colección del estudio.
 */
const SCULPTURES_CATEGORY_SLUG = "esculturas";
const PHOTOGRAPHY_CATEGORY_SLUG = "fotografia";

/**
 * Cuántos productos se piden de una vez.
 *
 * Es el máximo que acepta la API. Las series tienen muchas menos fotos que
 * eso, así que una página por serie basta.
 */
const PRODUCTS_LIMIT = 100;

/**
 * El orden de las fotos de una serie.
 *
 * Compara como lo haría una persona: los números dentro del texto cuentan,
 * así que «Araya 02» va antes que «Araya 10».
 */
const NATURAL_ORDER = new Intl.Collator("es", {
  numeric: true,
  sensitivity: "base",
});

/**
 * El contenido de la sección de fotografía.
 */
export interface PhotographyContent {
  /** Las series con sus fotos, en el orden en que se pintan. */
  series: PhotoSeries[];

  /** El índice de las series: el destino de cada galería. */
  index: SeriesItem[];

  /** El contador que se ve sobre el índice. */
  counterText: string;
}

/**
 * La colección de esculturas.
 *
 * @returns Las esculturas del catálogo, o las de respaldo si el catálogo no
 *   se puede leer o no trae la categoría de las esculturas.
 */
export async function getSculptureItems(): Promise<SculptureItem[]> {
  if (!isCatalogConfigured()) {
    console.warn(
      "[catalogo] El catálogo no está configurado: se pintan las esculturas de respaldo.",
    );

    return SCULPTURE_FALLBACK_ITEMS;
  }

  try {
    const tree = await getCatalogCategoryTree();

    if (!tree) {
      return SCULPTURE_FALLBACK_ITEMS;
    }

    const category = findCategoryBySlug(tree, SCULPTURES_CATEGORY_SLUG);

    if (!category) {
      console.warn(
        `[catalogo] No hay ninguna categoría «${SCULPTURES_CATEGORY_SLUG}»: se pintan las esculturas de respaldo.`,
      );

      return SCULPTURE_FALLBACK_ITEMS;
    }

    const page = await getCatalogProducts({
      categoryId: category.id,
      limit: PRODUCTS_LIMIT,
      sortBy: "createdAt",
      sortOrder: "ASC",
    });

    if (!page) {
      return SCULPTURE_FALLBACK_ITEMS;
    }

    const sculptures = page.items
      .map(toSculptureItem)
      .filter((item): item is SculptureItem => item !== null);

    if (sculptures.length === 0) {
      console.warn(
        "[catalogo] La categoría de las esculturas está vacía: se pintan las esculturas de respaldo.",
      );

      return SCULPTURE_FALLBACK_ITEMS;
    }

    return sculptures;
  } catch (error) {
    console.error(
      "[catalogo] No se pudo leer la colección de esculturas:",
      error,
    );

    return SCULPTURE_FALLBACK_ITEMS;
  }
}

/**
 * Las series fotográficas con sus fotos.
 *
 * @returns El contenido de la sección de fotografía, o el de respaldo si el
 *   catálogo no se puede leer o no trae la categoría de la fotografía.
 */
export async function getPhotographyContent(): Promise<PhotographyContent> {
  if (!isCatalogConfigured()) {
    console.warn(
      "[catalogo] El catálogo no está configurado: se pinta la galería de respaldo.",
    );

    return fallbackPhotography();
  }

  try {
    const tree = await getCatalogCategoryTree();

    if (!tree) {
      return fallbackPhotography();
    }

    const category = findCategoryBySlug(tree, PHOTOGRAPHY_CATEGORY_SLUG);

    if (!category) {
      console.warn(
        `[catalogo] No hay ninguna categoría «${PHOTOGRAPHY_CATEGORY_SLUG}»: se pinta la galería de respaldo.`,
      );

      return fallbackPhotography();
    }

    const series: PhotoSeries[] = [];

    for (const seriesCategory of category.children ?? []) {
      const photos = await readSeriesPhotos(seriesCategory);

      if (photos.length === 0) {
        continue;
      }

      series.push(toPhotoSeries(seriesCategory, photos));
    }

    if (series.length === 0) {
      console.warn(
        "[catalogo] La categoría de la fotografía no tiene series: se pinta la galería de respaldo.",
      );

      return fallbackPhotography();
    }

    return {
      series,
      index: toSeriesIndex(series),
      counterText: buildCounterText(series),
    };
  } catch (error) {
    console.error("[catalogo] No se pudo leer la galería de fotografía:", error);

    return fallbackPhotography();
  }
}

/**
 * La galería de respaldo.
 *
 * El contador se calcula con los mismos datos, para que el número de fotos
 * y de series siga siendo el de verdad.
 */
function fallbackPhotography(): PhotographyContent {
  return {
    series: PHOTO_SERIES_FALLBACK,
    index: PHOTO_SERIES_INDEX_FALLBACK,
    counterText: buildCounterText(PHOTO_SERIES_FALLBACK),
  };
}

/**
 * Busca una categoría por su slug, en cualquier nivel del árbol.
 *
 * La estructura del catálogo la monta quien lo llena, así que la categoría
 * puede estar donde sea: sólo importa que el slug sea el esperado.
 */
function findCategoryBySlug(
  nodes: CatalogCategoryNode[],
  slug: string,
): CatalogCategoryNode | null {
  for (const node of nodes) {
    if (node.slug === slug) {
      return node;
    }

    const found = findCategoryBySlug(node.children ?? [], slug);

    if (found) {
      return found;
    }
  }

  return null;
}

/**
 * Los productos de una serie, ordenados como se ven.
 *
 * El orden es el del nombre del producto: «Araya 02» va antes que «Araya
 * 10», que es como se ven las fotos hoy. La API ordena por texto —«Araya 10»
 * iría antes que «Araya 02»—, así que el orden se vuelve a poner aquí con una
 * comparación que entiende los números.
 */
async function readSeriesPhotos(
  seriesCategory: CatalogCategoryNode,
): Promise<GalleryPhoto[]> {
  const page = await getCatalogProducts({
    categoryId: seriesCategory.id,
    limit: PRODUCTS_LIMIT,
    sortBy: "name",
    sortOrder: "ASC",
  });

  if (!page) {
    return [];
  }

  return page.items
    .map((product) => toGalleryPhoto(product, seriesCategory.name))
    .filter((photo): photo is GalleryPhoto => photo !== null)
    .sort((a, b) => NATURAL_ORDER.compare(a.id, b.id));
}

/**
 * Un producto del catálogo como escultura.
 *
 * `null` cuando el producto no tiene imagen: una card sin foto no se
 * puede pintar.
 */
function toSculptureItem(product: CatalogProduct): SculptureItem | null {
  const imageSrc = primaryCatalogImageUrl(product);

  if (!imageSrc) {
    return null;
  }

  const technicalSheet = toTechnicalSheet(product.metadata);

  return {
    id: product.slug,
    category: "ESCULTURA",
    title: product.name,
    description: product.description ?? "",
    imageSrc,
    imageAlt: primaryImageAlt(product) ?? product.name,
    ...(technicalSheet ? { technicalSheet } : {}),
  };
}

/**
 * La ficha técnica de una escultura, leída de los metadatos.
 *
 * `undefined` cuando el producto no trae ninguno: la card se pinta sin
 * ficha, tal y como está hoy la de una pieza sin ficha.
 */
function toTechnicalSheet(
  metadata: CatalogProduct["metadata"],
): SculptureTechnicalSheet | undefined {
  const height = metadataValue(metadata, "height");
  const width = metadataValue(metadata, "width");
  const depth = metadataValue(metadata, "depth");
  const material = metadataValue(metadata, "material");
  const technique = metadataValue(metadata, "technique");
  const year = metadataValue(metadata, "year");

  if (
    !height &&
    !width &&
    !depth &&
    !material &&
    !technique &&
    !year
  ) {
    return undefined;
  }

  return {
    dimensions: { height, width, depth },
    material,
    technique,
    year,
  };
}

/**
 * Un producto del catálogo como foto de una serie.
 *
 * `null` cuando el producto no tiene imagen: una foto sin archivo no se
 * puede pintar.
 */
function toGalleryPhoto(
  product: CatalogProduct,
  seriesTitle: string,
): GalleryPhoto | null {
  const src = primaryCatalogImageUrl(product);

  if (!src) {
    return null;
  }

  const number = photoNumber(product.name);
  const orientation = metadataValue(product.metadata, "orientation");

  /*
   * El pie de foto es el que trae el catálogo, si lo trae: es el texto que
   * el estudio escribió para esa foto. Sólo cuando no hay ninguno se
   * construye con el título de la serie y el número.
   */
  const caption = metadataValue(product.metadata, "caption");

  return {
    id: product.slug,
    src,
    alt: primaryImageAlt(product) ?? `${seriesTitle} ${number}`,
    caption: caption ?? `${seriesTitle} · ${number}`,
    isVertical: orientation?.toLowerCase() === "vertical",
  };
}

/**
 * El número de una foto dentro de su serie.
 *
 * Se busca al final del nombre del producto —«Araya 01»→ `01`— y, si no lo
 * hay, se usa el orden en que llegaron.
 */
function photoNumber(name: string, fallback = "01"): string {
  const match = name.match(/(\d{1,3})\s*$/);

  return match ? match[1].padStart(2, "0") : fallback;
}

/**
 * El texto alternativo de la imagen principal de un producto.
 */
function primaryImageAlt(product: CatalogProduct): string | undefined {
  const image = primaryCatalogImage(product);

  return image?.altText ?? undefined;
}

/**
 * Una categoría del catálogo como serie de fotos.
 */
function toPhotoSeries(
  seriesCategory: CatalogCategory,
  photos: GalleryPhoto[],
): PhotoSeries {
  const year = metadataValue(seriesCategory.metadata, "year");

  return {
    id: seriesCategory.slug,
    title: seriesCategory.name,
    subtitle: seriesCategory.description ?? undefined,
    metaInfo: buildMetaInfo(year, photos.length),
    photos,
  };
}

/**
 * La línea de metadatos de una serie: el año y cuántas fotos tiene.
 *
 * `2026 · 8 IMÁGENES`.
 */
function buildMetaInfo(year: string | undefined, count: number): string {
  const images = `${count} ${count === 1 ? "IMAGEN" : "IMÁGENES"}`;

  return year ? `${year} · ${images}` : images;
}

/**
 * El índice de las series: el destino de cada galería.
 */
function toSeriesIndex(series: PhotoSeries[]): SeriesItem[] {
  return series.map((item) => ({
    id: item.id,
    name: item.title,
    href: `#${item.id}`,
  }));
}

/**
 * El contador que se ve sobre el índice.
 *
 * `120 imágenes · 10 series · Selecciona un destino para explorar la galería.`
 */
function buildCounterText(series: PhotoSeries[]): string {
  const photos = series.reduce((total, item) => total + item.photos.length, 0);

  return `${photos} imágenes · ${series.length} series · Selecciona un destino para explorar la galería.`;
}

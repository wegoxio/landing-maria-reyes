import { cacheLife } from "next/cache";

import { getCatalogCategoryTree, getCatalogProducts } from "./catalog";
import { isCatalogConfigured } from "./client";
import { fetchImageSize } from "./image-size";
import { primaryCatalogImage, primaryCatalogImageUrl, resolveCatalogImageUrl } from "./images";
import { metadataValue } from "./metadata";
import type {
  CatalogCategory,
  CatalogCategoryNode,
  CatalogImage,
  CatalogProduct,
} from "./types";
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
 *   │    └─ Producto «Araya»   ← una obra con sus fotos
 *   └─ Categoría «Paria»
 *        └─ Producto «Paria 01» ← una foto
 * ```
 *
 * Un producto puede traer **varias imágenes** —una obra con varias fotos— o
 * **una sola** —un producto por foto—. Las dos formas se leen igual: cada
 * imagen es una foto de la galería.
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
 * El perfil de caché de la colección del estudio.
 *
 * El catálogo cambia unas pocas veces al día, así que la entrada se refresca
 * cada minuto y se tira a los cinco: una obra publicada se ve pronto y un
 * catálogo que estaba caído se recupera solo.
 */
const CATALOG_CACHE_LIFE = { stale: 30, revalidate: 60, expire: 300 };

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
  "use cache";
  cacheLife(CATALOG_CACHE_LIFE);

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
  "use cache";
  cacheLife(CATALOG_CACHE_LIFE);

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

    /*
     * Las medidas de las fotos se leen **después** de todas las lecturas del
     * catálogo, y nunca antes.
     *
     * El orden importa: las lecturas del catálogo están cacheadas y React, al
     * prerenderizar, no admite una lectura cacheada que llegue cuando el
     * prerenderizado ya ha terminado. Si las medidas se leen por el medio, la
     * siguiente serie llega tarde y el prerenderizado falla.
     */
    const withSizes = await Promise.all(
      series.map((item) => withImageSizes(item.photos)),
    );

    const finalSeries = series.map((item, index) => ({
      ...item,
      photos: withSizes[index],
    }));

    return {
      series: finalSeries,
      index: toSeriesIndex(finalSeries),
      counterText: buildCounterText(finalSeries),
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
 * Los productos de una serie, aplanados en fotos.
 *
 * Un producto del catálogo puede traer **varias imágenes** —una obra con
 * varias fotos— o **una sola** —un producto por foto—. Aquí las dos formas
 * se leen igual: **cada imagen es una foto de la galería**.
 *
 * El orden es el de los productos y, dentro de cada producto, el de sus
 * imágenes. Como los pies llevan el número («Araya . 01»), ordenar por el pie
 * devuelve el orden natural: «Araya . 02» antes que «Araya . 10».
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

  const photos: GalleryPhoto[] = [];

  /** Las imágenes que no se han podido resolver. */
  let descartadas = 0;

  for (const product of page.items) {
    const images = [...product.images].sort((a, b) => a.sortOrder - b.sortOrder);

    for (const [index, image] of images.entries()) {
      const src = resolveCatalogImageUrl(image.imageUrl);

      if (!src) {
        descartadas += 1;

        continue;
      }

      const number =
        photoNumber(image.caption) ??
        photoNumber(product.name) ??
        String(index + 1).padStart(2, "0");

      const caption =
        image.caption?.trim() ||
        metadataValue(product.metadata, "caption")?.trim() ||
        `${seriesCategory.name} · ${number}`;

      photos.push({
        id: image.id,
        src,
        alt: image.altText?.trim() || caption,
        caption,
        isVertical: photoOrientation(image, product) === "vertical",
      });
    }
  }

  /*
   * Sólo se quedan fuera imágenes cuya dirección no se puede usar: vacía,
   * inválida o de un esquema que no es `http`/`https`. Cuando pasa, el motivo
   * se dice, porque si no parece que la galería está vacía sin explicación.
   */
  if (descartadas > 0) {
    console.warn(
      `[catalogo] ${descartadas} imágenes de «${seriesCategory.name}» tienen una dirección que la web no puede usar (vacía, inválida o de un esquema que no es http/https) y se han quedado fuera.`,
    );
  }

  return withImageSizes(
    photos.sort((a, b) =>
      NATURAL_ORDER.compare(a.caption ?? "", b.caption ?? ""),
    ),
  );
}

/**
 * Las medidas reales de cada foto.
 *
 * El catálogo no las guarda, así que se leen de la propia imagen. Con ellas la
 * foto se pinta con **su** proporción: una vertical se ve vertical, sin que
 * le corten un trozo para que encaje en un marco apaisado.
 *
 * Las medidas se piden de seis en seis: son peticiones de red y no hace falta
 * machacar al alojamiento con cien a la vez.
 *
 * Esto va **dentro** de la lectura cacheada de la colección, así que no es
 * una segunda lectura cacheada: es parte de la misma. Y si falla —porque la
 * imagen no se puede leer o porque el servicio va lento— se devuelve lo que
 * había, sin medidas. Una foto sin medidas es una foto recortada; una galería
 * que se cae y se convierte en el respaldo es mucho peor.
 */
async function withImageSizes(photos: GalleryPhoto[]): Promise<GalleryPhoto[]> {
  try {
    const BATCH = 6;
    const result: GalleryPhoto[] = [];

    for (let index = 0; index < photos.length; index += BATCH) {
      const batch = photos.slice(index, index + BATCH);
      const sizes = await Promise.all(
        batch.map((photo) => fetchImageSize(photo.src)),
      );

      batch.forEach((photo, position) => {
        const size = sizes[position];

        result.push(
          size ? { ...photo, width: size.width, height: size.height } : photo,
        );
      });
    }

    return result;
  } catch (error) {
    console.warn(
      "[catalogo] No se pudieron leer las medidas de las fotos: se pintan con la proporción de respaldo.",
      error,
    );

    return photos;
  }
}

/**
 * La orientación de una foto.
 *
 * Se busca primero en la propia imagen —su texto alternativo o su pie— y, si
 * no dice nada, en los metadatos del producto. Así una serie puede tener
 * fotos verticales y horizontales dentro del mismo producto: basta con
 * escribir «vertical» en el texto alternativo o en el pie de esa imagen.
 */
function photoOrientation(
  image: CatalogImage,
  product: CatalogProduct,
): string | undefined {
  const text = `${image.altText ?? ""} ${image.caption ?? ""}`.toLowerCase();

  if (text.includes("vertical")) {
    return "vertical";
  }

  if (text.includes("horizontal")) {
    return "horizontal";
  }

  return metadataValue(product.metadata, "orientation");
}

/**
 * El número de una foto, si aparece al final de un texto.
 *
 * «Araya . 01» → `01`; «Araya 10» → `10`; «Araya» → `undefined`.
 */
function photoNumber(text: string | null | undefined): string | undefined {
  const match = text?.match(/(\d{1,3})\s*$/);

  return match ? match[1].padStart(2, "0") : undefined;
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
 * El texto alternativo de la imagen principal de un producto.
 *
 * Un texto vacío **no** es un texto alternativo: se trata como si no lo
 * hubiera, para que quien lee la pantalla o el lector de pantalla reciba
 * siempre algo que describir.
 */
function primaryImageAlt(product: CatalogProduct): string | undefined {
  const alt = primaryCatalogImage(product)?.altText?.trim();

  return alt ? alt : undefined;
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
 * `96 imágenes · 10 series · Selecciona un destino para explorar la galería.`
 *
 * El número sale de los datos: ni las fotos ni las series están escritas a
 * mano, así que el contador no puede quedarse desfasado.
 */
function buildCounterText(series: PhotoSeries[]): string {
  const photos = series.reduce((total, item) => total + item.photos.length, 0);
  const seriesLabel = series.length === 1 ? "serie" : "series";

  return `${photos} imágenes · ${series.length} ${seriesLabel} · Selecciona un destino para explorar la galería.`;
}

/**
 * Los tipos de las series fotográficas.
 *
 * Los comparten la sección del índice, la galería y la capa que lee el
 * catálogo: un producto del catálogo se convierte en una foto, y una
 * categoría del catálogo, en una serie.
 */

/**
 * Una serie del índice: el nombre y el ancla de su galería.
 */
export interface SeriesItem {
  id: string;
  name: string;
  href: string; // Enlace hacia la serie o galería específica
}

/**
 * Una foto dentro de una serie.
 */
export interface GalleryPhoto {
  id: string;
  src: string;
  alt: string;
  caption?: string;
  isVertical?: boolean;
}

/**
 * Una serie con sus fotos.
 */
export interface PhotoSeries {
  id: string;
  title: string;
  subtitle?: string;
  metaInfo?: string;
  photos: GalleryPhoto[];
}

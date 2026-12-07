export interface GalleryPhoto {
  id: string;
  src: string;
  alt: string;
  caption?: string;
  isVertical?: boolean;
}

export interface PhotoSeries {
  id: string;
  title: string;
  subtitle?: string;
  metaInfo?: string;
  photos: GalleryPhoto[];
}

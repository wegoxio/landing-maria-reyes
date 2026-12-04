import "server-only";

import type { SculptureItem } from "@/components/project/sculptures/sculpture-types";
import type { PhotoSeries } from "@/components/project/photography/photography-types";
import sculptureFallback from "@/data/projects/sculptures.json";
import photographyFallback from "@/data/projects/photography.json";

type CatalogueField = {
  key: string;
  unit: string | null;
  value: string | boolean | null;
};

type CatalogueImage = {
  url: string;
  altText?: string;
  sortOrder: number;
};

type CatalogueProduct = {
  id: string;
  name: string;
  slug: string;
  description?: string;
  images: CatalogueImage[];
  fields: CatalogueField[];
};

type CatalogueResponse = {
  items: CatalogueProduct[];
  total: number;
};

const API_URL = process.env.CATALOGUER_API_URL ?? "https://api.catalog.wegox.io/api/v1";
const CHANNEL = process.env.CATALOGUER_CHANNEL ?? "projects";
const API_KEY = process.env.CATALOGUER_API_KEY;

function value(product: CatalogueProduct, key: string) {
  const field = product.fields.find((item) => item.key === key);
  if (field?.value === null || field?.value === undefined) return "";
  return `${field.value}${field.unit ? ` ${field.unit}` : ""}`;
}

async function catalogueProjects(categorySlug: "esculturas" | "fotografia") {
  if (!API_KEY) throw new Error("CATALOGUER_API_KEY is not configured");

  const query = new URLSearchParams({
    channel: CHANNEL,
    categorySlug,
    limit: "100",
    sortBy: "createdAt",
    sortDirection: "asc",
  });
  const response = await fetch(`${API_URL}/public/products?${query}`, {
    headers: { "X-Api-Key": API_KEY },
    next: { revalidate: 300, tags: ["cataloguer-projects", `cataloguer-${categorySlug}`] },
  });
  if (!response.ok) throw new Error(`Cataloguer returned ${response.status}`);
  const payload = (await response.json()) as CatalogueResponse;
  return payload.items;
}

export async function getSculptures(): Promise<SculptureItem[]> {
  try {
    const products = await catalogueProjects("esculturas");
    return products.map((product) => ({
      id: product.slug,
      category: "Escultura",
      title: product.name,
      description: product.description ?? "",
      imageSrc: [...product.images].sort((a, b) => a.sortOrder - b.sortOrder)[0]?.url ?? "",
      imageAlt: product.images[0]?.altText ?? product.name,
      technicalSheet: {
        dimensions: {
          height: value(product, "height"),
          width: value(product, "width"),
          depth: value(product, "depth"),
        },
        material: value(product, "material"),
        technique: value(product, "technique"),
        year: value(product, "year"),
      },
    }));
  } catch (error) {
    console.error("Unable to load sculptures from Cataloguer; using bundled fallback.", error);
    return sculptureFallback as SculptureItem[];
  }
}

export async function getPhotographySeries(): Promise<PhotoSeries[]> {
  try {
    const products = await catalogueProjects("fotografia");
    const fallbackBySlug = new Map(photographyFallback.map((series) => [series.id, series]));
    return products.map((product) => {
      const fallback = fallbackBySlug.get(product.slug);
      const verticalByIndex = fallback?.photos.map((photo) => Boolean(photo.isVertical)) ?? [];
      return {
        id: product.slug,
        title: product.name,
        subtitle: product.description || undefined,
        metaInfo: value(product, "year") || undefined,
        photos: [...product.images]
          .sort((a, b) => a.sortOrder - b.sortOrder)
          .map((image, index) => ({
            id: `${product.slug}-${index + 1}`,
            src: image.url,
            alt: image.altText ?? `${product.name}, fotografía ${index + 1}`,
            caption: `${product.name} · ${String(index + 1).padStart(2, "0")}`,
            isVertical: verticalByIndex[index] ?? false,
          })),
      };
    });
  } catch (error) {
    console.error("Unable to load photography from Cataloguer; using bundled fallback.", error);
    return photographyFallback as PhotoSeries[];
  }
}

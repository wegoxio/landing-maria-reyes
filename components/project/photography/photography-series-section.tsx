import React, { ReactNode } from "react";
import Link from "next/link";
import { RevealOnScroll } from "@/components/Animations/reveal-on-scroll";
import {
  BodyText,
  Eyebrow,
  LeadText,
  SectionTitle,
} from "@/components/Typography/typography";
import projectPages from "@/data/projects/pages.json";

import {
  PHOTO_SERIES_FALLBACK,
  PHOTO_SERIES_INDEX_FALLBACK,
} from "@/components/project/photography/photography-data";
import type { SeriesItem } from "@/components/project/photography/photography-types";

export type { SeriesItem } from "@/components/project/photography/photography-types";

interface PhotographySeriesSectionProps {
  id?: string;
  breadcrumb?: string; // Ej: "Inicio / Proyectos / Fotografía"
  title?: ReactNode[]; // Ej: "Series fotográficas"
  counterText?: string; // Ej: "120 imágenes · 10 series · Selecciona un destino para explorar la galería."
  items?: SeriesItem[];
}

/*
 * Los rótulos de la sección salen de `data/projects/pages.json`: son texto de
 * la página, no del catálogo, y así se editan en un solo sitio.
 */
const navigation = projectPages.photography.seriesNavigation;

/*
 * El contador del respaldo se calcula con los datos de respaldo, para que el
 * número de fotos y de series siga siendo el de verdad.
 */
const fallbackPhotos = PHOTO_SERIES_FALLBACK.reduce(
  (total, series) => total + series.photos.length,
  0,
);

const DEFAULT_LINES = [<span key="1">{navigation.title}</span>];

export function PhotographySeriesSection({
  id = navigation.id,
  breadcrumb = navigation.breadcrumb,
  title = DEFAULT_LINES,
  counterText = `${fallbackPhotos} imágenes · ${PHOTO_SERIES_FALLBACK.length} series · ${navigation.prompt}`,
  items = PHOTO_SERIES_INDEX_FALLBACK,
}: PhotographySeriesSectionProps) {
  return (
    <section id={id} className="w-full bg-white pt-12 pb-20 md:pt-16 md:pb-28">
      <div className="mx-auto w-full max-w-full px-6 md:px-11">
        <RevealOnScroll>
          <Eyebrow as="div" tone="muted" className="tracking-[0.18em]">
            {breadcrumb}
          </Eyebrow>
        </RevealOnScroll>

        <SectionTitle lines={title} className="mt-6" />

        <RevealOnScroll delayMs={60}>
          <LeadText tone="muted" className="mt-5">
            {counterText}
          </LeadText>
        </RevealOnScroll>

        <div className="mt-10 grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 md:mt-12">
          {items.map((item, index) => (
            <RevealOnScroll key={item.id} delayMs={80 + index * 40}>
              <Link
                href={item.href}
                className="group flex h-16 w-full items-center justify-center bg-paper-light rounded-2xl bg-black/2.5] px-5  transition-all duration-300 hover:bg-paper"
              >
                <BodyText
                  as="span"
                  tone="ink"
                  className="font-display font-light transition-colors duration-300 group-hover:text-rust"
                >
                  {item.name}
                </BodyText>
              </Link>
            </RevealOnScroll>
          ))}
        </div>
      </div>
    </section>
  );
}

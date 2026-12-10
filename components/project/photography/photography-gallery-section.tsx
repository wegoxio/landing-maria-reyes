import React from "react";
import Image from "next/image";
import { RevealImage } from "@/components/Animations/reveal-image";
import { RevealOnScroll } from "@/components/Animations/reveal-on-scroll";
import {
  Eyebrow,
  LeadText,
  MetaText,
  SectionTitle,
} from "@/components/Typography/typography";

import { PHOTO_SERIES_FALLBACK } from "@/components/project/photography/photography-data";
import type { PhotoSeries } from "@/components/project/photography/photography-types";

export type {
  GalleryPhoto,
  PhotoSeries,
} from "@/components/project/photography/photography-types";

interface PhotographyGallerySectionProps {
  series?: PhotoSeries[];
}

export function PhotographyGallerySection({
  series = PHOTO_SERIES_FALLBACK,
}: PhotographyGallerySectionProps) {
  return (
    <div className="w-full">
      {series.map((item, index) => {
        const isEven = index % 2 === 0;
        const backgroundClass = isEven ? "bg-paper-light" : "bg-white";

        const captionBgClass = isEven ? "bg-white" : "bg-paper-light";

        const captionColorClass = isEven ? "text-muted-brown" : "text-taupe";

        return (
          <section
            key={item.id}
            id={item.id}
            className={`w-full py-16 md:py-24 transition-colors duration-300 ${backgroundClass}`}
          >
            <div className="mx-auto w-full max-w-full px-6 md:px-11">
              {item.metaInfo && (
                <RevealOnScroll>
                  <Eyebrow as="p" tone="rust">
                    {item.metaInfo}
                  </Eyebrow>
                </RevealOnScroll>
              )}

              <SectionTitle
                lines={[<span key="title">{item.title}</span>]}
                className="mt-2"
              />

              {item.subtitle && (
                <RevealOnScroll delayMs={50}>
                  <LeadText className="mt-3 max-w-162.5">
                    {item.subtitle}
                  </LeadText>
                </RevealOnScroll>
              )}

              <div className="mt-10 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4 md:mt-12 items-start">
                {item.photos.map((photo, photoIndex) => {
                  const isVertical = photo.isVertical;

                  /*
                   * Con las medidas reales, el marco toma la proporción de la
                   * foto: una vertical se ve vertical y no recortada. Sin
                   * medidas —el respaldo, o una foto que no se ha podido
                   * leer— se usa la proporción de siempre.
                   */
                  const hasSize = Boolean(photo.width && photo.height);

                  return (
                    <div key={photo.id} className="group flex flex-col">
                      <RevealImage
                        className={`w-full bg-black/3 ${
                          hasSize ? "" : isVertical ? "aspect-3/4" : "aspect-4/3"
                        }`}
                        style={
                          hasSize
                            ? { aspectRatio: `${photo.width} / ${photo.height}` }
                            : undefined
                        }
                        delayMs={60 + (photoIndex % 4) * 40}
                      >
                        <Image
                          src={photo.src}
                          alt={photo.alt}
                          fill
                          sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 25vw"
                          className="object-cover transition-transform duration-700 group-hover:scale-105"
                        />
                      </RevealImage>

                      {photo.caption && (
                        <RevealOnScroll
                          delayMs={100 + (photoIndex % 4) * 40}
                          className={`px-4 py-3 ${captionBgClass} transition-colors duration-300`}
                        >
                          <MetaText
                            as="span"
                            tone="current"
                            className={`block font-label uppercase tracking-[0.15em] ${captionColorClass}`}
                          >
                            {photo.caption}
                          </MetaText>
                        </RevealOnScroll>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </section>
        );
      })}
    </div>
  );
}

"use client";

import React, { ReactNode } from "react";
import { RevealOnScroll } from "@/components/Animations/reveal-on-scroll";
import { GradientRule } from "@/components/Common/gradient-rule";
import { SculptureFlipCard } from "@/components/project/sculptures/sculpture-flip-card";
import { SCULPTURE_FALLBACK_ITEMS } from "@/components/project/sculptures/sculpture-data";
import type { SculptureItem } from "@/components/project/sculptures/sculpture-types";
import {
  Eyebrow,
  SectionTitle,
} from "@/components/Typography/typography";

export type { SculptureItem } from "@/components/project/sculptures/sculpture-types";

interface SculpturesGridSectionProps {
  id?: string;
  badge?: string;
  eyebrow?: string;
  lines?: ReactNode[];
  items?: SculptureItem[];
  gradientRule?: ReactNode;
}

/*
 * Los datos de cada ficha técnica vienen de los documentos originales del
 * estudio. `dimensions` guarda alto, ancho y profundidad por separado para
 * poder mostrarlos con su propia etiqueta al voltear la card.
 *
 * Cuando la colección llega del catálogo, la ficha técnica viene en los
 * metadatos del producto; el respaldo de abajo es el de antes de que el
 * catálogo fuera la fuente de verdad.
 */
const DEFAULT_LINES = [<span key="title">Colección de esculturas</span>];

export function SculpturesGridSection({
  id = "coleccion-esculturas",
  badge = "ESCULTURA · COLECCIÓN",
  eyebrow = "OBRA",
  lines = DEFAULT_LINES,
  items = SCULPTURE_FALLBACK_ITEMS,
  gradientRule,
}: SculpturesGridSectionProps) {
  return (
    <section id={id} className="w-full bg-paper-light pt-16 md:pt-20">
      <div className="mx-auto w-full max-w-full px-6 md:px-11">
        {badge && (
          <RevealOnScroll>
            <Eyebrow
              as="div"
              tone="ink"
              className="inline-flex items-center justify-center rounded-full border border-ink/20 px-5 py-2"
            >
              {badge}
            </Eyebrow>
          </RevealOnScroll>
        )}

        {eyebrow && (
          <RevealOnScroll delayMs={40}>
            <div className="mt-7 flex items-center gap-4">
              <Eyebrow as="p" tone="rust" className="whitespace-nowrap">
                {eyebrow}
              </Eyebrow>
              <GradientRule className="h-px! max-w-27.5" />
            </div>
          </RevealOnScroll>
        )}

        <RevealOnScroll delayMs={50}>
          <GradientRule className="h-2! mt-4 max-w-[150px] rounded-2xl" />
        </RevealOnScroll>

        <SectionTitle lines={lines} className="mt-8" />

        <div className="mt-12 grid grid-cols-1 gap-8 sm:grid-cols-2 lg:grid-cols-3 md:mt-16">
          {items.map((item, index) => (
            <SculptureFlipCard
              key={item.id || item.title}
              item={item}
              delayMs={80 + (index % 3) * 60}
            />
          ))}
        </div>
      </div>
      {gradientRule && (
        <RevealOnScroll delayMs={100}>
          <div className="mt-14 flex justify-center">{gradientRule}</div>
        </RevealOnScroll>
      )}
    </section>
  );
}

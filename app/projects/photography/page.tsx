import type { Metadata } from "next";
import { FooterSection } from "@/components/Footer/footer-section";
import { HeroSection } from "@/components/Hero/hero-section";
import { HeroShell } from "@/components/Hero/hero-shell";
import { PhotographyGallerySection } from "@/components/project/photography/photography-gallery-section";
import { PhotographySeriesSection } from "@/components/project/photography/photography-series-section";
import { pageMetadata } from "@/app/seo";
import projectPages from "@/data/projects/pages.json";
import { getPhotographyContent } from "@/services/catalog/collections";

const project = projectPages.photography;

export const metadata: Metadata = pageMetadata({
  ...project.metadata,
});

/*
 * Esta página **espera** al catálogo: las series y sus fotos son su
 * contenido, así que no hay nada que enseñar antes de leerlo.
 *
 * Sin esto, Next avisa en desarrollo de que la navegación a la ruta no puede
 * ser instantánea. La alternativa —envolver la lectura en un `<Suspense>`—
 * haría que la galería apareciese después del resto de la página, que es
 * justo lo que no se quiere en una landing.
 *
 * `instant = false` no cambia cómo se construye la página: sigue siendo
 * estática y sigue entregando el HTML entero.
 */
export const instant = false;

export default async function PhotographyPage() {
  /*
   * Las series y sus fotos vienen del catálogo. Si el catálogo no se puede
   * leer, se pinta la galería de respaldo: la página no se queda nunca vacía.
   */
  const { series, index, counterText } = await getPhotographyContent();

  return (
    <main className="flex min-h-screen w-full flex-col">
      <HeroShell />
      <HeroSection
        id={project.hero.id}
        tagline={project.hero.tagline}
        showTaglineLine={true}
        darkBackground={true}
        fullBackgroundImage={true}
        lightTaglineOnDark={true}
        lines={project.hero.lines.map((line) => (
          <span
            key={line.text}
            className={line.emphasis ? "italic text-white" : "text-white"}
          >
            {line.text}
          </span>
        ))}
        description={project.hero.description}
        imageSrc={project.hero.imageSrc}
        imageAlt={project.hero.imageAlt}
        actions={[
          {
            kind: "hash",
            href: project.hero.action.href as `#${string}`,
            label: project.hero.action.label,
            variant: "outline",
          },
        ]}
      />
      <PhotographySeriesSection items={index} counterText={counterText} />
      <PhotographyGallerySection series={series} />
      <FooterSection />
    </main>
  );
}

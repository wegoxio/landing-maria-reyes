import type { Metadata } from "next";
import { FooterSection } from "@/components/Footer/footer-section";
import { HeroSection } from "@/components/Hero/hero-section";
import { HeroShell } from "@/components/Hero/hero-shell";
import { PhotographyGallerySection } from "@/components/project/photography/photography-gallery-section";
import { PhotographySeriesSection } from "@/components/project/photography/photography-series-section";
import { pageMetadata } from "@/app/seo";
import { getPhotographyContent } from "@/services/catalog/collections";

export const metadata: Metadata = pageMetadata({
  path: "/projects/photography",
  title: "Fotografía",
  description:
    "Diez series fotográficas de María del Carmen Reyes: paisajes, encuentros y vida cotidiana vistas desde una mirada propia.",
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
        id="fotografia-hero"
        tagline="PROYECTOS · FOTOGRAFÍA"
        showTaglineLine={true}
        darkBackground={true}
        fullBackgroundImage={true}
        lightTaglineOnDark={true}
        lines={[
          <span key="1" className="text-white">
            Una mirada
          </span>,
          <span key="2" className="text-white">
            al mundo
          </span>,
          <span key="3" className="italic text-white">
            en imágenes
          </span>,
        ]}
        description="Paisajes, encuentros y vida cotidiana. Diez series para recorrer distintas formas de mirar el mundo."
        imageSrc="/images/project/photography/hero-photograph.jpg"
        imageAlt="Una mirada al mundo en imágenes"
        actions={[
          {
            kind: "hash",
            href: "#galeria",
            label: "Ver galería",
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

import type { Metadata } from "next";
import { HeroSection } from "@/components/Hero/hero-section";
import { GradientRule } from "@/components/Common/gradient-rule";
import { HeroShell } from "@/components/Hero/hero-shell";
import { BecomePartnerSection } from "@/components/BecomePartner/become-partner-section";
import { FooterSection } from "@/components/Footer/footer-section";
import { SculpturesGridSection } from "@/components/project/sculptures/sculptures-grid-section";
import { HeroMediaBand } from "@/components/Hero/hero-media-band";
import { SculptureDetailsSection } from "@/components/project/sculptures/sculpture-details-section";
import { SculptureFlipProvider } from "@/components/project/sculptures/sculpture-flip-context";
import { pageMetadata } from "@/app/seo";
import { getSculptureItems } from "@/services/catalog/collections";

export const metadata: Metadata = pageMetadata({
  path: "/projects/sculptures",
  title: "Esculturas",
  description:
    "Colección de esculturas de María del Carmen Reyes Garrido: volúmenes, curvas y vacíos que exploran la forma y su relación con la luz.",
});

/*
 * Esta página **espera** al catálogo: la colección de esculturas es su
 * contenido, así que no hay nada que enseñar antes de leerlo.
 *
 * Sin esto, Next avisa en desarrollo de que la navegación a la ruta no puede
 * ser instantánea. La alternativa —envolver la lectura en un `<Suspense>`—
 * haría que las esculturas apareciesen después del resto de la página, que es
 * justo lo que no se quiere en una landing.
 *
 * `instant = false` no cambia cómo se construye la página: sigue siendo
 * estática y sigue-entregando el HTML entero.
 */
export const instant = false;

export default async function SculpturesPage() {
  /*
   * La colección viene del catálogo. Si el catálogo no se puede leer, se
   * pintan las esculturas de respaldo: la página no se queda nunca vacía.
   */
  const items = await getSculptureItems();

  /*
   * El bloque de abajo es una pieza destacada con su propio texto, así que
   * sigue siendo el de siempre. Lo que sí cambia es la obra a la que lleva
   * el botón: la que el catálogo pone de relieves.
   */
  const featuredId =
    items.find((item) => item.id === "trespiral")?.id ??
    items[0]?.id ??
    "trespiral";

  return (
    <main className="flex min-h-screen w-full flex-col">
      <HeroShell />
      <HeroSection
        id="esculturas-hero"
        tagline="ESCULTURAS"
        showTaglineLine={true}
        lines={[
          <span key="1">Materia en</span>,
          <span key="2" className="italic text-rust">
            movimiento
          </span>,
        ]}
        description="Volúmenes, curvas y vacíos. Una colección de esculturas que explora la forma y su relación con la luz, presentada a través de suas distintas texturas y siluetas."
        imageSrc="/images/landing/hero-escultura.jpg"
        imageAlt="Escultura en tonos verdosos de María del Carmen Reyes Garrido"
        darkBackground={false}
        actions={[
          {
            kind: "hash",
            href: "#coleccion-esculturas",
            label: "Explorar esculturas",
            variant: "solid",
          },
        ]}
        className="rounded-sm!"
        gradientRule={<GradientRule className="h-3!" />}
      />
      {/*
        El proveedor mantiene el estado del volteado: las cards de la
        colección y el botón "Ver obra" de abajo necesitan hablar.
      */}
      <SculptureFlipProvider>
        <SculpturesGridSection
          items={items}
          gradientRule={<GradientRule className="h-3!" />}
        />
        <HeroMediaBand
          imageSrc="/images/landing/hero-escultura.jpg"
          imageAlt="Escultura de María del Carmen Reyes Garrido"
          gradientRule={<GradientRule className="h-3!" />}
        />
        <SculptureDetailsSection actionTargetId={featuredId} />
      </SculptureFlipProvider>
      <BecomePartnerSection />
      <FooterSection />
    </main>
  );
}

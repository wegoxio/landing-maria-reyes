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
import projectPages from "@/data/projects/pages.json";
import { getSculptureItems } from "@/services/catalog/collections";

const project = projectPages.sculptures;

export const metadata: Metadata = pageMetadata({
  ...project.metadata,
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
        id={project.hero.id}
        tagline={project.hero.tagline}
        showTaglineLine={true}
        lines={project.hero.lines.map((line) => (
          <span key={line.text} className={line.emphasis ? "italic text-rust" : undefined}>
            {line.text}
          </span>
        ))}
        description={project.hero.description}
        imageSrc={project.hero.imageSrc}
        imageAlt={project.hero.imageAlt}
        darkBackground={false}
        actions={[
          {
            kind: "hash",
            href: project.hero.action.href as `#${string}`,
            label: project.hero.action.label,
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
          imageSrc={project.mediaBand.imageSrc}
          imageAlt={project.mediaBand.imageAlt}
          gradientRule={<GradientRule className="h-3!" />}
        />
        <SculptureDetailsSection actionTargetId={featuredId} />
      </SculptureFlipProvider>
      <BecomePartnerSection />
      <FooterSection />
    </main>
  );
}

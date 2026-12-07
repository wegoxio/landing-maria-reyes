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
import { getSculptures } from "@/services/cataloguer/projects";

const project = projectPages.sculptures;

export const metadata: Metadata = pageMetadata({
  ...project.metadata,
});

export const instant = false;

export default async function SculpturesPage() {
  const sculptures = await getSculptures();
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
          items={sculptures}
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

import type { Metadata } from "next";
import { FooterSection } from "@/components/Footer/footer-section";
import { HeroSection } from "@/components/Hero/hero-section";
import { HeroShell } from "@/components/Hero/hero-shell";
import { PhotographyGallerySection } from "@/components/project/photography/photography-gallery-section";
import { PhotographySeriesSection } from "@/components/project/photography/photography-series-section";
import { pageMetadata } from "@/app/seo";
import projectPages from "@/data/projects/pages.json";
import { getPhotographySeries } from "@/services/cataloguer/projects";

const project = projectPages.photography;

export const metadata: Metadata = pageMetadata({
  ...project.metadata,
});

export const instant = false;

export default async function PhotographyPage() {
  const series = await getPhotographySeries();
  const navigationItems = series.map((item) => ({
    id: item.id,
    name: item.title,
    href: `#${item.id}`,
  }));
  const imageCount = series.reduce((total, item) => total + item.photos.length, 0);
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
      <PhotographySeriesSection
        items={navigationItems}
        counterText={`${imageCount} imágenes · ${series.length} series · ${project.seriesNavigation.prompt}`}
      />
      <PhotographyGallerySection series={series} />
      <FooterSection />
    </main>
  );
}

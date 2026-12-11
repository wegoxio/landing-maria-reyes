import type { NextConfig } from "next";

/**
 * El origen de la API.
 *
 * Se declara aparte porque es el origen que sirve las imágenes con ruta
 * relativa (`/static/product-images/...`): la web les pone este delante para
 * que el navegador las encuentre.
 */
function catalogApiOrigin(): URL[] {
  const origin = process.env.CATALOG_API_URL?.trim();

  if (!origin) {
    return [];
  }

  try {
    return [new URL(`${new URL(origin).origin}/**`)];
  } catch {
    console.warn(
      `[next.config] "${origin}" no es una dirección válida y se ha descartado de remotePatterns.`,
    );

    return [];
  }
}

const nextConfig: NextConfig = {
  experimental: {
    agentFeedback: true,
  },
  cacheComponents: true,
  partialPrefetching: true,
  images: {
    /*
     * `next/image` **no** descarga de direcciones privadas: lo hace para que
     * nadie convierta la web en un proxy contra la red interior (SSRF).
     *
     * En desarrollo el catálogo se sirve en `localhost`, así que sin esta
     * permiso las imágenes del catálogo salen rotas con un `400`. Por eso se
     * permite **sólo en desarrollo**: en producción el catálogo está en un
     * dominio público y la protección se queda puesta.
     */
    dangerouslyAllowLocalIP: process.env.NODE_ENV !== "production",
    remotePatterns: [
      /*
       * El catálogo manda: si dice que una foto está en una dirección, esa
       * foto se enseña. Las imágenes pueden vivir en un CDN hoy y en el bucket
       * de la plataforma mañana, así que se permite cualquier origen http(s)
       * en vez de una lista que hay que mantener al día.
       *
       * Las direcciones no vienen de quien visitante, sino del panel de la
       * tienda, así que el optimizador no se convierte en un proxy abierto. Y
       * lo que sigue bloqueando el acceso a la red interna es Next, no esta
       * lista.
       */
      { protocol: "https", hostname: "**" },
      { protocol: "http", hostname: "**" },
      ...catalogApiOrigin(),
    ],
  },
};

export default nextConfig;

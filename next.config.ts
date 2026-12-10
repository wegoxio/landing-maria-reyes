import type { NextConfig } from "next";

/**
 * Los orígenes remotos que `next/image` puede optimizar.
 *
 * Las imágenes del catálogo las sirve la API, o la storage cuando las hay.
 * `next/image` no acepta un origen que no esté declarado: lanza un error en
 * vez de fallar en silencio, así que hace falta declararlo.
 *
 * Los orígenes salen del entorno, que es donde la instalación dice dónde
 * vive cada cosa. Se declaran con `/**` porque las imágenes pueden estar en
 * cualquier carpeta de la storage.
 *
 * Del origen se queda **sólo el dominio y el puerto**: las imágenes no
 * cuelgan del prefijo de las rutas de la API (`/api/v1`), sino de la raíz
 * (`/static/product-images/...`), y un patrón con el prefijo dentro
 * rechazaría justo las imágenes que hay que enseñar.
 */
function catalogRemotePatterns(): URL[] {
  const origins = [
    process.env.CATALOG_API_URL,
    process.env.CATALOG_STORAGE_URL,
  ]
    .map((value) => value?.trim())
    .filter((value): value is string => Boolean(value));

  const patterns = new Map<string, URL>();

  for (const origin of origins) {
    try {
      const pattern = new URL(`${new URL(origin).origin}/**`);

      patterns.set(pattern.href, pattern);
    } catch {
      console.warn(
        `[next.config] "${origin}" no es una dirección válida y se ha descartado de remotePatterns.`,
      );
    }
  }

  return [...patterns.values()];
}

/**
 * El bucket donde el catálogo guarda las imágenes de los productos.
 *
 * Se declara fijo además de los orígenes del entorno: es el destino por
 * defecto del catálogo, así que tiene que funcionar aunque la instalación
 * no declare `CATALOG_STORAGE_URL`.
 */
const CATALOG_BUCKET_PATTERN = {
  protocol: "https",
  hostname: "cataloguer-products-bucket.s3.eu-north-1.amazonaws.com",
} as const;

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
    remotePatterns: [...catalogRemotePatterns(), CATALOG_BUCKET_PATTERN],
  },
};

export default nextConfig;

/**
 * Comprobación del catálogo público.
 *
 * Uso:
 *
 * ```bash
 * pnpm catalog:check
 * ```
 *
 * Habla con la API **exactamente igual** que la web (misma URL, misma
 * cabecera `x-api-key`, mismo `Host`) y dice una de estas cosas:
 *
 * - la clave no vale (401),
 * - la API está viva pero la tienda no tiene catálogo (404),
 * - el catálogo está publicado, y entonces cuenta cuántas series, fotos y
 *   esculturas vería la web con esos datos.
 *
 * Es la forma rápida de saber si lo que falla está en el panel de Catálogo o
 * en la web, sin tener que arrancar el sitio.
 */
import { readFileSync } from "node:fs";
import { request as httpsRequest } from "node:https";
import { request as httpRequest } from "node:http";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..");

/**
 * Los slugs de las dos categorías que la web busca.
 *
 * Si no existen con estos nombres, la web no encuentra nada y se queda con el
 * respaldo, aunque la API esté llena de datos.
 */
const SCULPTURES_CATEGORY = "esculturas";
const PHOTOGRAPHY_CATEGORY = "fotografia";

/**
 * Lee el fichero de entorno que hay en la raíz del proyecto.
 *
 * Se leen los pares `CLAVE=valor` y se ignoran los comentarios y las líneas
 * vacías. Las comillas y los comentarios al final de la línea también se
 * quitan, que es como las escribe la gente.
 */
function readEnvFile(name) {
  const path = join(root, name);

  let content;

  try {
    content = readFileSync(path, "utf8");
  } catch {
    return {};
  }

  const result = {};

  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();

    if (!line || line.startsWith("#")) {
      continue;
    }

    const separator = line.indexOf("=");

    if (separator === -1) {
      continue;
    }

    const key = line.slice(0, separator).trim();
    const value = line
      .slice(separator + 1)
      .trim()
      .replace(/^["']|["']$/g, "")
      .replace(/\s+#.*$/, "")
      .trim();

    result[key] = value;
  }

  return result;
}

const env = { ...readEnvFile(".env.local"), ...readEnvFile(".env") };

const baseUrl = env.CATALOG_API_URL?.replace(/\/+$/, "");
const apiKey = env.CATALOG_API_KEY;
const host = env.CATALOG_HOST?.trim();

/**
 * Una llamada a la API, con el mismo transporte que usa el cliente de la web:
 * `fetch` si no hay que forzar el `Host`, `node:https` si lo hay.
 */
function call(path) {
  return new Promise((resolve) => {
    const url = new URL(`${baseUrl}${path}`);
    const transport = url.protocol === "https:" ? httpsRequest : httpRequest;

    const request = transport(
      {
        protocol: url.protocol,
        hostname: url.hostname,
        port: url.port || (url.protocol === "https:" ? 443 : 80),
        path: `${url.pathname}${url.search}`,
        method: "GET",
        headers: {
          Accept: "application/json",
          "x-api-key": apiKey,
          ...(host ? { Host: host } : {}),
        },
        servername: url.hostname,
      },
      (response) => {
        const chunks = [];

        response.on("data", (chunk) => chunks.push(chunk));
        response.on("end", () => {
          const body = Buffer.concat(chunks).toString("utf8");

          let payload;

          try {
            payload = JSON.parse(body);
          } catch {
            payload = undefined;
          }

          resolve({ status: response.statusCode ?? 0, payload });
        });
      },
    );

    request.setTimeout(20_000, () => request.destroy(new Error("timeout")));
    request.on("error", (error) => resolve({ status: 0, error }));
    request.end();
  });
}

/**
 * Los datos de una respuesta, si la API respondió con el sobre de éxito.
 */
function dataOf(payload) {
  return payload?.success === true ? payload.data : undefined;
}

/**
 * Imprime el diagnóstico y dice qué hacer.
 */
function diagnose(status, payload, error) {
  if (status === 0) {
    console.error(`\n  ✗ No se pudo conectar con la API: ${error?.message ?? "sin detalle"}`);
    console.error("    Revisa CATALOG_API_URL y que el servicio esté levantado.");
    return;
  }

  if (status === 401) {
    console.error("\n  ✗ La API rechazó la clave (401).");
    console.error("    La clave no existe, está revocada, caducó o es de otra tienda.");
    console.error("    Genera una clave nueva en el panel de Catálogo, para la tienda");
    console.error("    que tiene verificado el dominio por el que llama la web.");
    return;
  }

  if (status === 404) {
    console.error("\n  ✗ La API respondió 404: no encontró el catálogo de esta tienda.");
    console.error("    O bien la tienda no tiene catálogo publicado, o bien el dominio");
    console.error("    por el que se llama no es un dominio verificado de esa tienda.");
    console.error("");
    console.error("    Para que la web muestre los datos, en el panel de Catálogo hace falta:");
    console.error(`      · una categoría activa con slug «${SCULPTURES_CATEGORY}»`);
    console.error(`      · una categoría activa con slug «${PHOTOGRAPHY_CATEGORY}»`);
    console.error("      · dentro de «fotografía», una subcategoría por serie");
    console.error("      · dentro de cada serie, un producto publicado por foto");
    console.error("      · dentro de «esculturas», un producto publicado por escultura");
    console.error("    Todo publicado: la API sólo devuelve lo publicado.");
    return;
  }

  if (status < 200 || status >= 300) {
    console.error(`\n  ✗ La API respondió ${status}: ${payload?.message ?? "sin detalle"}`);
    return;
  }
}

console.log("Catálogo público — comprobación");
console.log("------------------------------");
console.log(`  CATALOG_API_URL      ${baseUrl ?? "(sin definir)"}`);
console.log(`  CATALOG_API_KEY      ${apiKey ? `${apiKey.slice(0, 8)}…` : "(sin definir)"}`);
console.log(`  CATALOG_HOST         ${host || "(vacío: el host sale de la URL)"}`);
console.log(`  CATALOG_STORAGE_URL  ${env.CATALOG_STORAGE_URL || "(vacío: las imágenes las sirve la API)"}`);

const categories = await call("/public/catalog/categories?limit=100");

if (categories.status !== 200) {
  diagnose(categories.status, categories.payload, categories.error);
  process.exit(1);
}

console.log(`\n  ✓ La API responde (200).`);

const categoryPage = dataOf(categories.payload);
const items = categoryPage?.items ?? [];

/**
 * Busca una categoría por slug en cualquier nivel del árbol.
 *
 * La API devuelve las categorías **en plano**: cada una lleva su `parentId`.
 * El árbol se arma aquí, igual que lo hace `services/catalog/catalog.ts`.
 */
function findBySlug(nodes, slug) {
  for (const node of nodes) {
    if (node.slug === slug) {
      return node;
    }

    const found = findBySlug(node.children ?? [], slug);

    if (found) {
      return found;
    }
  }

  return null;
}

/**
 * Las categorías hijas de una categoría.
 */
function childrenOf(nodes, parentId) {
  return nodes.filter((node) => node.parentId === parentId);
}

const sculptures = findBySlug(items, SCULPTURES_CATEGORY);
const photography = findBySlug(items, PHOTOGRAPHY_CATEGORY);

console.log(`  · categorías en la tienda: ${items.length}`);
console.log(`  · «${SCULPTURES_CATEGORY}»: ${sculptures ? "sí" : "NO ESTÁ"}`);
console.log(`  · «${PHOTOGRAPHY_CATEGORY}»: ${photography ? "sí" : "NO ESTÁ"}`);

if (photography) {
  const series = childrenOf(items, photography.id);

  console.log(`  · series (subcategorías de «${PHOTOGRAPHY_CATEGORY}»): ${series.length}`);

  let totalFotos = 0;

  for (const serie of series) {
    const products = await call(
      `/public/catalog/products?categoryId=${encodeURIComponent(serie.id)}&limit=100`,
    );
    const page = dataOf(products.payload);
    const items = page?.items ?? [];

    /*
     * Un producto puede traer varias imágenes: cada imagen es una foto de la
     * galería. Las series sin productos no salen en la web.
     */
    const fotos = items.reduce((total, product) => total + (product.images?.length ?? 0), 0);

    totalFotos += fotos;

    console.log(
      `      ${String(serie.name).padEnd(28)} ${String(items.length).padStart(3)} productos · ${String(fotos).padStart(3)} fotos`,
    );
  }

  console.log(`      ${"TOTAL".padEnd(28)} ${"".padStart(3)}           · ${String(totalFotos).padStart(3)} fotos`);
}

if (sculptures) {
  const products = await call(
    `/public/catalog/products?categoryId=${encodeURIComponent(sculptures.id)}&limit=100`,
  );
  const page = dataOf(products.payload);

  console.log(`  · esculturas (productos de «${SCULPTURES_CATEGORY}»): ${page?.items?.length ?? 0}`);
}

console.log("\n  Si los números son 0, la web seguirá enseñando el respaldo: publica en el panel.");

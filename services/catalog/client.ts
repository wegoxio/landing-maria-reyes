import { request as httpRequest } from "node:http";
import { request as httpsRequest } from "node:https";
import type { IncomingHttpHeaders } from "node:http";

/**
 * El cliente del catálogo público.
 *
 * Habla con `GET /api/v1/public/catalog/*` de la API de Catálogo, que es de
 * **sólo lectura** y se autentica con la cabecera `x-api-key`.
 *
 * Hay una cosa que hace este cliente distinto de un `fetch` normal, y es lo
 * único que hay que entender para mantenerlo:
 *
 * **La tienda no viaja en la URL: viaja en la cabecera `Host`.**
 *
 * La API deduce la tienda del host de la petición, para que un storefront
 * pueda cambiar de dominio sin que haya que reconstruirlo. Eso significa que
 * la llamada tiene que llevar el host de la tienda, y que la respuesta sólo
 * llega si el host y la clave son de la misma tienda.
 *
 * `Host` es una cabecera prohibida en el navegador: el `fetch` la descarta en
 * silencio, y en Node también —se comprobó: `fetch` con `headers: { Host }`
 * llega al servidor con el host de la URL—. Por eso este cliente tiene dos
 * transportes:
 *
 * - `fetch`, cuando la API ya está servida en el dominio de la tienda. Es el
 *   caso de producción, y el `Host` no hay que mandarlo: es el de la URL.
 * - `node:http` / `node:https`, cuando la API vive en otro origen y hay que
 *   forzar el `Host`. Es el caso de desarrollo, y **sólo funciona desde el
 *   servidor**.
 *
 * Por eso la clave se lee de una variable de entorno sin el prefijo
 * `NEXT_PUBLIC_`: si este módulo acabara en el navegador, la clave no
 * existiría y el módulo se negaría a trabajar.
 */

/**
 * Cuánto se espera a la API antes de darse por perdida la llamada.
 */
const REQUEST_TIMEOUT_MS = 8_000;

/**
 * Los valores que se pueden mandar en la cadena de consulta.
 */
type QueryValue = string | number | boolean | undefined;

/**
 * La configuración del catálogo, leída del entorno.
 */
export interface CatalogConfig {
  /**
   * Dirección de la API **con el prefijo de las rutas**.
   *
   * Ejemplo: `http://localhost:3000/api/v1`. El prefijo se escribe una vez,
   * aquí, y el cliente lo añade a cada ruta: no se escribe a mano en ningún
   * sitio.
   */
  baseUrl: string;

  /** La clave de la tienda. Viaja en la cabecera `x-api-key`. */
  apiKey: string;

  /**
   * El host de la tienda, cuando la API no está servida en ese dominio.
   *
   * Vacío en producción, donde la API ya se sirve en el dominio de la tienda
   * y el `Host` sale solo de la URL.
   */
  host?: string;

  /**
   * El origen de las imágenes cuando viven fuera de la API (bucket o CDN).
   *
   * Vacío cuando la storage es local, y entonces las imágenes se sirven
   * desde el propio origen de la API.
   */
  storageOrigin?: string;
}

/**
 * Lo que devuelve un transporte antes de interpretar el cuerpo.
 */
interface RawResponse {
  status: number;
  headers: Record<string, string | undefined>;
  body: string;
}

/**
 * El fallo de una llamada al catálogo.
 *
 * El código de la API y el identificador de la petición: el identificador es
 * lo único que se puede citar a quien mira el registro del servidor cuando
 * algo falla.
 */
export class CatalogRequestError extends Error {
  /**
   * Estado HTTP de la respuesta. `undefined` cuando la llamada ni siquiera
   * llegó a la API.
   */
  readonly status?: number;

  /**
   * Código estable de la API (`UNAUTHORIZED`, `NOT_FOUND`,
   * `TOO_MANY_REQUESTS`...). `undefined` si la respuesta no lo traía.
   */
  readonly code?: string;

  /** Identificador de la petición, para citarlo en el registro del servidor. */
  readonly requestId?: string;

  /**
   * Segundos que hay que esperar antes de reintentar.
   *
   * Sólo lo manda la API cuando el límite de peticiones se pasa.
   */
  readonly retryAfterSeconds?: number;

  constructor(
    message: string,
    options: {
      status?: number;
      code?: string;
      requestId?: string;
      retryAfterSeconds?: number;
      cause?: unknown;
    } = {},
  ) {
    super(message, { cause: options.cause });

    this.name = "CatalogRequestError";
    this.status = options.status;
    this.code = options.code;
    this.requestId = options.requestId;
    this.retryAfterSeconds = options.retryAfterSeconds;
  }
}

/**
 * La envoltura que devuelve la API cuando todo va bien.
 */
interface ApiSuccessEnvelope<T> {
  success: true;
  data: T;
  meta?: Record<string, unknown>;
  timestamp: string;
}

/**
 * La envoltura que devuelve la API cuando algo falla.
 */
interface ApiErrorEnvelope {
  statusCode?: number;
  message?: string;
  error?: string;
  requestId?: string;
  success?: false;
  timestamp?: string;
  details?: {
    code?: string;
    path?: string;
    details?: unknown;
  };
}

/**
 * Lee la configuración del entorno.
 *
 * Falla en voz alta y pronto: una clave que no está es un problema de
 * despliegue, y callárselo convertiría cada llamada en un `401` que no
 * explica nada.
 */
function readConfig(): CatalogConfig {
  if (typeof window !== "undefined") {
    throw new CatalogRequestError(
      "El catálogo se lee desde el servidor: la clave de la API no puede llegar al navegador.",
    );
  }

  const baseUrl = process.env.CATALOG_API_URL?.trim();
  const apiKey = process.env.CATALOG_API_KEY?.trim();

  if (!baseUrl) {
    throw new CatalogRequestError("Falta la variable de entorno CATALOG_API_URL.");
  }

  if (!apiKey) {
    throw new CatalogRequestError("Falta la variable de entorno CATALOG_API_KEY.");
  }

  const host = process.env.CATALOG_HOST?.trim();
  const storageUrl = process.env.CATALOG_STORAGE_URL?.trim();

  return {
    baseUrl: baseUrl.replace(/\/+$/, ""),
    apiKey,
    host: host || undefined,
    storageOrigin: storageUrl ? (originOf(storageUrl) ?? undefined) : undefined,
  };
}

/**
 * El origen de una dirección, sin la ruta.
 *
 * `null` cuando la dirección no se puede entender.
 */
export function originOf(url: string): string | null {
  try {
    return new URL(url).origin;
  } catch {
    return null;
  }
}

/**
 * Construye la dirección de una ruta del catálogo.
 *
 * El prefijo de las rutas (`/api/v1`) vive dentro de `CATALOG_API_URL`, así
 * que aquí no se escribe: sale de la variable de entorno.
 */
function buildUrl(
  baseUrl: string,
  path: string,
  query?: Record<string, QueryValue>,
): URL {
  const url = new URL(`${baseUrl}/public/catalog/${path.replace(/^\/+/, "")}`);

  if (query) {
    for (const [key, value] of Object.entries(query)) {
      if (value === undefined) {
        continue;
      }

      url.searchParams.set(key, String(value));
    }
  }

  return url;
}

/**
 * Normaliza las cabeceras de `node:http` a un mapa plano.
 *
 * Los valores repetidos se unen con coma, como manda el RFC.
 */
function normalizeHeaders(headers: IncomingHttpHeaders): Record<string, string | undefined> {
  const result: Record<string, string | undefined> = {};

  for (const [key, value] of Object.entries(headers)) {
    result[key] = Array.isArray(value) ? value.join(", ") : value;
  }

  return result;
}

/**
 * La llamada normal, con `fetch`.
 *
 * Es el camino de producción: la API está en el dominio de la tienda y el
 * `Host` sale de la URL.
 */
async function sendWithFetch(
  url: URL,
  headers: Record<string, string>,
): Promise<RawResponse> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(url, { headers, signal: controller.signal });

    return {
      status: response.status,
      headers: Object.fromEntries(response.headers),
      body: await response.text(),
    };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * La llamada con el `Host` forzado.
 *
 * Es el camino de desarrollo, y el único que puede falsificar el host: por
 * eso usa `node:http` en vez de `fetch`, que descarta la cabecera sin avisar.
 */
function sendWithHostOverride(
  url: URL,
  headers: Record<string, string>,
  host: string,
): Promise<RawResponse> {
  const transport = url.protocol === "https:" ? httpsRequest : httpRequest;

  return new Promise<RawResponse>((resolve, reject) => {
    const request = transport(
      {
        protocol: url.protocol,
        hostname: url.hostname,
        port: url.port || (url.protocol === "https:" ? 443 : 80),
        path: `${url.pathname}${url.search}`,
        method: "GET",
        headers: { ...headers, Host: host },
      },
      (response) => {
        const chunks: Buffer[] = [];

        response.on("data", (chunk: Buffer) => {
          chunks.push(chunk);
        });

        response.on("end", () => {
          resolve({
            status: response.statusCode ?? 0,
            headers: normalizeHeaders(response.headers),
            body: Buffer.concat(chunks).toString("utf8"),
          });
        });
      },
    );

    request.setTimeout(REQUEST_TIMEOUT_MS, () => {
      request.destroy(
        new Error(`El catálogo no respondió en ${REQUEST_TIMEOUT_MS} ms.`),
      );
    });

    request.on("error", reject);
    request.end();
  });
}

/**
 * Envía la llamada con el transporte que hace falta.
 */
async function send(
  url: URL,
  headers: Record<string, string>,
  host?: string,
): Promise<RawResponse> {
  try {
    if (host) {
      return await sendWithHostOverride(url, headers, host);
    }

    return await sendWithFetch(url, headers);
  } catch (error) {
    if (error instanceof CatalogRequestError) {
      throw error;
    }

    const detail = error instanceof Error ? error.message : String(error);

    throw new CatalogRequestError(
      `No se pudo conectar con el catálogo: ${detail}`,
      { cause: error },
    );
  }
}

/**
 * Lee el cuerpo de la respuesta como JSON.
 *
 * Un cuerpo que no es JSON no es un fallo de la API: es una respuesta
 * inesperada, y se trata como tal más abajo.
 */
function parseBody(raw: string): unknown {
  if (raw.length === 0) {
    return undefined;
  }

  try {
    return JSON.parse(raw) as unknown;
  } catch {
    return undefined;
  }
}

/**
 * Los segundos que hay que esperar, según la cabecera `Retry-After`.
 */
function readRetryAfter(headers: Record<string, string | undefined>): number | undefined {
  const value = headers["retry-after"];
  const seconds = Number.parseInt(value ?? "", 10);

  return Number.isFinite(seconds) && seconds > 0 ? seconds : undefined;
}

/**
 * El identificador de la petición, de la cabecera o del cuerpo.
 */
function readRequestId(
  headers: Record<string, string | undefined>,
  body?: ApiErrorEnvelope,
): string | undefined {
  return headers["x-request-id"] ?? body?.requestId ?? undefined;
}

/**
 * Traduce un fallo de la API a un fallo de este cliente.
 *
 * El `404` del catálogo público es **deliberadamente ambiguo**: la API
 * contesta lo mismo cuando el host no es de nadie, cuando el dominio no
 * está comprobado, cuando la tienda está suspendida y cuando el producto no
 * está publicado. El mensaje lo dice, porque quien lee el error necesita
 * saber que la primera pregunta no es "¿existe el producto?" sino
 * "¿están bien el host y la clave?".
 */
function toRequestError(raw: RawResponse, payload: unknown): CatalogRequestError {
  const body = (payload ?? {}) as ApiErrorEnvelope;
  const code = body.details?.code;
  const apiMessage = body.message?.trim();

  let message: string;

  if (raw.status === 401) {
    message =
      apiMessage ??
      "El catálogo rechazó la clave de la API (401). Revisa CATALOG_API_KEY.";
  } else if (raw.status === 404) {
    message =
      apiMessage ??
      "El catálogo no encontró la tienda (404). Revisa CATALOG_HOST y que el dominio esté comprobado.";
  } else if (raw.status === 429) {
    message =
      apiMessage ??
      "El catálogo agotó el límite de peticiones de la tienda (429).";
  } else {
    message = apiMessage ?? `El catálogo respondió ${raw.status}.`;
  }

  return new CatalogRequestError(message, {
    status: raw.status,
    code,
    requestId: readRequestId(raw.headers, body),
    retryAfterSeconds: readRetryAfter(raw.headers),
  });
}

/**
 * Comprueba si un fallo es un `404` del catálogo.
 *
 * `true` no significa que el producto no exista: significa que la tienda no
 * resolvió, que el dominio no está comprobado, que la tienda está suspendida
 * o que el producto no está publicado. Son cuatro cosas distintas y la API
 * no las distingue a propósito.
 */
export function isCatalogNotFound(error: unknown): boolean {
  return (
    error instanceof CatalogRequestError && error.status === 404
  );
}

/**
 * Llama a una ruta del catálogo público y devuelve su `data`.
 *
 * @param path Ruta relativa a `/public/catalog`, por ejemplo `products`.
 * @param query Parámetros de la consulta. Los `undefined` no se envían.
 */
export async function catalogFetch<T>(
  path: string,
  options: { query?: Record<string, QueryValue> } = {},
): Promise<T> {
  const config = readConfig();
  const url = buildUrl(config.baseUrl, path, options.query);

  const raw = await send(
    url,
    {
      Accept: "application/json",
      "x-api-key": config.apiKey,
    },
    config.host,
  );

  const payload = parseBody(raw.body);

  if (raw.status < 200 || raw.status >= 300) {
    throw toRequestError(raw, payload);
  }

  const envelope = payload as ApiSuccessEnvelope<T> | undefined;

  if (!envelope || envelope.success !== true || envelope.data === undefined) {
    throw new CatalogRequestError(
      `El catálogo respondió con una forma inesperada (${raw.status}).`,
      {
        status: raw.status,
        requestId: readRequestId(raw.headers),
      },
    );
  }

  return envelope.data;
}

/**
 * La configuración que el resto del módulo necesita leer.
 *
 * Se expone aparte porque la resolución de las imágenes necesita el origen
 * de la API, y esa función no hace peticiones.
 */
export function readCatalogConfig(): CatalogConfig {
  return readConfig();
}

/**
 * Si el catálogo está configurado en esta instalación.
 *
 * No lanza a propósito: una instalación sin clave es una instalación **sin
 * catálogo**, y eso lo tiene que poder notar quien llama sin romperse.
 *
 * Sin la clave, cada lectura del catálogo acaba en un `401` que no explica
 * nada. Preguntar antes es más barato y más claro.
 */
export function isCatalogConfigured(): boolean {
  return Boolean(
    process.env.CATALOG_API_URL?.trim() && process.env.CATALOG_API_KEY?.trim(),
  );
}

/**
 * Los orígenes de la API y de la storage.
 *
 * A diferencia de `readCatalogConfig`, esto **no** exige la clave de la API:
 * resolver una dirección de imagen no es una llamada, y no tiene por qué
 * depender de un secreto que esa función no usa.
 */
export function readCatalogOrigins(): {
  apiOrigin: string | null;
  storageOrigin: string | null;
} {
  const baseUrl = process.env.CATALOG_API_URL?.trim();
  const storageUrl = process.env.CATALOG_STORAGE_URL?.trim();

  return {
    apiOrigin: baseUrl ? originOf(baseUrl) : null,
    storageOrigin: storageUrl ? originOf(storageUrl) : null,
  };
}

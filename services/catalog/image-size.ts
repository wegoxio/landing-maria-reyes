/**
 * Las medidas de una imagen del catálogo.
 *
 * El catálogo no guarda el ancho ni el alto de las fotos, pero la web los
 * necesita: una foto vertical tiene que verse **vertical**, con su
 * proporción, y no recortada dentro de un marco apaisado.
 *
 * Las medidas se leen de la propia imagen. Se pide sólo el principio del
 * archivo —con una petición por rango, que son unos pocos kilobytes— y se lee
 * la cabecera del formato, que es donde el alto y el ancho están escritos.
 *
 * Cuando la imagen no se puede leer, se devuelve `null` y la web sigue con su
 * proporción de respaldo: es mejor una foto recortada que una foto que no sale.
 */

/** Cuántos bytes se piden como máximo: la cabecera de cualquier formato está al principio. */
const HEADER_BYTES = 64 * 1024;

/** Cuánto se espera a la imagen antes de darla por perdida. */
const REQUEST_TIMEOUT_MS = 8_000;

/**
 * El ancho y el alto de una imagen, en píxeles.
 */
export interface ImageSize {
  width: number;
  height: number;
}

/**
 * Las medidas de una imagen del catálogo.
 *
 * @returns Las medidas, o `null` cuando no se han podido leer.
 */
export async function fetchImageSize(url: string): Promise<ImageSize | null> {
  try {
    const response = await fetch(url, {
      headers: { Range: `bytes=0-${HEADER_BYTES - 1}` },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });

    if (!response.ok) {
      return null;
    }

    const header = await readHead(response);

    return parseImageSize(header);
  } catch {
    return null;
  }
}

/**
 * Los primeros bytes de la respuesta.
 *
 * Si el servidor no entiende la petición por rango, contesta con el archivo
 * entero: se leen los primeros bytes y se cierra la conexión, que es lo que
 * interesa —la cabecera está al principio—.
 */
async function readHead(response: Response): Promise<Uint8Array> {
  const reader = response.body?.getReader();

  if (!reader) {
    return new Uint8Array();
  }

  const chunks: Uint8Array[] = [];
  let total = 0;

  try {
    while (total < HEADER_BYTES) {
      const { done, value } = await reader.read();

      if (done || !value) {
        break;
      }

      chunks.push(value);
      total += value.length;
    }
  } finally {
    await reader.cancel().catch(() => undefined);
  }

  const header = new Uint8Array(total);
  let offset = 0;

  for (const chunk of chunks) {
    header.set(chunk, offset);
    offset += chunk.length;
  }

  return header;
}

/**
 * Lee el ancho y el alto de la cabecera de una imagen.
 *
 * Se soportan los formatos que se usan en una galería: JPEG, PNG, GIF, WebP y
 * AVIF. Lo que no se reconoce devuelve `null`.
 */
export function parseImageSize(bytes: Uint8Array): ImageSize | null {
  if (bytes.length < 16) {
    return null;
  }

  return (
    parsePng(bytes) ??
    parseGif(bytes) ??
    parseJpeg(bytes) ??
    parseWebp(bytes) ??
    parseAvif(bytes)
  );
}

/** Los cuatro primeros bytes son la firma de cada formato. */
function startsWith(bytes: Uint8Array, signature: number[]): boolean {
  return signature.every((byte, index) => bytes[index] === byte);
}

/**
 * PNG: el ancho y el alto están en el primer bloque, `IHDR`.
 */
function parsePng(bytes: Uint8Array): ImageSize | null {
  if (!startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) {
    return null;
  }

  return { width: readUint32(bytes, 16), height: readUint32(bytes, 20) };
}

/**
 * GIF: el ancho y el alto están en la cabecera, en little endian.
 */
function parseGif(bytes: Uint8Array): ImageSize | null {
  if (
    !startsWith(bytes, [0x47, 0x49, 0x46, 0x38]) &&
    !startsWith(bytes, [0x47, 0x49, 0x46, 0x39])
  ) {
    return null;
  }

  return { width: readUint16(bytes, 6), height: readUint16(bytes, 8) };
}

/**
 * JPEG: hay que buscar el marcador de inicio de imagen, que es el que lleva
 * el alto y el ancho. Está al principio del archivo, pero no en un sitio fijo.
 */
function parseJpeg(bytes: Uint8Array): ImageSize | null {
  if (!startsWith(bytes, [0xff, 0xd8])) {
    return null;
  }

  let offset = 2;

  while (offset + 9 < bytes.length) {
    if (bytes[offset] !== 0xff) {
      offset += 1;

      continue;
    }

    const marker = bytes[offset + 1];

    // Marcadores que no llevan medidas: relleno, SOF de no admitidos.
    if (
      marker === 0xff ||
      marker === 0x01 ||
      (marker >= 0xd0 && marker <= 0xd9)
    ) {
      offset += 2;

      continue;
    }

    // SOF0..SOF15 salvo DHT (C4), JPG (C8) y DAC (CC).
    const isFrame =
      marker >= 0xc0 &&
      marker <= 0xcf &&
      marker !== 0xc4 &&
      marker !== 0xc8 &&
      marker !== 0xcc;

    if (isFrame) {
      return {
        height: readUint16(bytes, offset + 5),
        width: readUint16(bytes, offset + 7),
      };
    }

    // El resto de segmentos llevan su longitud: se salta el segmento entero.
    const length = readUint16(bytes, offset + 2);

    if (length < 2) {
      return null;
    }

    offset += 2 + length;
  }

  return null;
}

/**
 * WebP: el ancho y el alto dependen de la variante (con pérdida, sin pérdida
 * o extendida).
 */
function parseWebp(bytes: Uint8Array): ImageSize | null {
  if (!startsWith(bytes, [0x52, 0x49, 0x46, 0x46])) {
    return null;
  }

  if (startsWith(bytes.slice(8, 12), [0x57, 0x45, 0x42, 0x50])) {
    const variant = String.fromCharCode(...bytes.slice(12, 16));

    if (variant === "VP8 ") {
      // Con pérdida: el frame lleva 14 bits de ancho y 14 de alto.
      return {
        width: readUint16(bytes, 26) & 0x3fff,
        height: readUint16(bytes, 28) & 0x3fff,
      };
    }

    if (variant === "VP8L") {
      // Sin pérdida: los bits van empaquetados en 4 bytes.
      const bits = readUint32(bytes, 21);

      return {
        width: (bits & 0x3fff) + 1,
        height: ((bits >> 14) & 0x3fff) + 1,
      };
    }

    if (variant === "VP8X") {
      // Extendida: el lienzo va en 24 bits, más uno.
      return {
        width: readUint24(bytes, 24) + 1,
        height: readUint24(bytes, 27) + 1,
      };
    }
  }

  return null;
}

/**
 * AVIF y HEIF: las medidas están en la caja `ispe` del metadato.
 */
function parseAvif(bytes: Uint8Array): ImageSize | null {
  const marker = "ispe";

  for (let index = 0; index + 16 <= bytes.length; index += 1) {
    if (
      bytes[index] === marker.charCodeAt(0) &&
      bytes[index + 1] === marker.charCodeAt(1) &&
      bytes[index + 2] === marker.charCodeAt(2) &&
      bytes[index + 3] === marker.charCodeAt(3)
    ) {
      return {
        width: readUint32(bytes, index + 8),
        height: readUint32(bytes, index + 12),
      };
    }
  }

  return null;
}

/** Cuatro bytes, de mayor a menor. */
function readUint32(bytes: Uint8Array, offset: number): number {
  return (
    bytes[offset] * 0x1000000 +
    (bytes[offset + 1] << 16) +
    (bytes[offset + 2] << 8) +
    bytes[offset + 3]
  );
}

/** Dos bytes, de mayor a menor. */
function readUint16(bytes: Uint8Array, offset: number): number {
  return (bytes[offset] << 8) + bytes[offset + 1];
}

/** Tres bytes, de menor a mayor. */
function readUint24(bytes: Uint8Array, offset: number): number {
  return bytes[offset] + (bytes[offset + 1] << 8) + (bytes[offset + 2] << 16);
}

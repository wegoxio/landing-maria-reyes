/**
 * Los metadatos del catálogo.
 *
 * Un producto o una categoría pueden llevar **metadatos**: pares de clave y
 * valor con los datos que no tienen campo propio en el modelo del catálogo.
 *
 * La ficha técnica de una escultura es el caso claro: alto, ancho y
 * profundidad, material, técnica y año no caben en el nombre ni en la
 * descripción, así que viajan en los metadatos del producto.
 *
 * Las claves que usa esta web:
 *
 * | Clave         | Dónde        | Para qué                                   |
 * | ------------- | ------------ | ------------------------------------------ |
 * | `height`      | Producto     | Alto de la pieza                           |
 * | `width`       | Producto     | Ancho de la pieza                          |
 * | `depth`       | Producto     | Profundidad de la pieza                    |
 * | `material`    | Producto     | Material de la pieza                       |
 * | `technique`   | Producto     | Técnica de la pieza                        |
 * | `year`        | Producto     | Año de la pieza                            |
 * | `year`        | Categoría    | Año de la serie fotográfica                |
 * | `orientation` | Producto     | `vertical` para una foto en vertical       |
 * | `caption`     | Producto     | Texto del pie de foto                      |
 */

/**
 * Los metadatos de un producto o de una categoría.
 *
 * Los valores son texto: la web los muestra tal cual, y un año o una medida
 * no ganan nada por ser un número.
 */
export type CatalogMetadata = Record<string, string>;

/**
 * El valor de una clave de los metadatos.
 *
 * `undefined` cuando no está la clave, cuando el valor está vacío o cuando
 * los metadatos no vienen.
 */
export function metadataValue(
  metadata: CatalogMetadata | null | undefined,
  key: string,
): string | undefined {
  if (!metadata) {
    return undefined;
  }

  const value = metadata[key];

  if (typeof value !== "string") {
    return undefined;
  }

  const trimmed = value.trim();

  return trimmed.length > 0 ? trimmed : undefined;
}

# Catálogo público

Lectura del catálogo público de **Catálogo** (`/api/v1/public/catalog`) desde
esta web.

Es una API de **sólo lectura**: no escribe nada, no tiene sesión, y se
autentica con la clave de la tienda en la cabecera `x-api-key`.

---

## Las cuatro rutas

| Función                | Ruta de la API                          | Devuelve                      |
| ---------------------- | --------------------------------------- | ----------------------------- |
| `getCatalogProducts`   | `GET /public/catalog/products`          | Página de productos publicados |
| `getCatalogProduct`    | `GET /public/catalog/products/:id`      | Un producto publicado          |
| `getCatalogCategories` | `GET /public/catalog/categories`         | Página de categorías activas   |
| `getCatalogCategory`   | `GET /public/catalog/categories/:id`     | Una categoría activa          |

Dos comodidades sobre las rutas de la API:

- `getCatalogProductBySlug(slug)` — la API pública sólo acepta el
  identificador en la ruta, pero la web muestra los productos por su slug.
  Esta función busca por texto y descarta lo que no coincida exacto.
- `getCatalogCategoryTree()` — la API devuelve las categorías en plano. Esta
  función las convierte en árbol.

---

## Configuración

```bash
CATALOG_API_URL=http://localhost:3000/api/v1   # con el prefijo de las rutas
CATALOG_API_KEY=wgc_...                        # la clave de la tienda
CATALOG_HOST=tienda.com                        # sólo si la API no está ahí
```

Ninguna lleva el prefijo `NEXT_PUBLIC_`: la clave es una credencial de lectura
de **toda** la tienda y no puede acabar en el paquete del navegador.

`isCatalogConfigured()` dice si la instalación tiene catálogo. Sin la clave,
cada lectura acabaría en un `401` que no explica nada, así que la web lo
comprueba **antes** de preguntar.

---

## La regla que hay que conocer: la tienda viaja en el `Host`

La API deduce la tienda del **host** de la petición, no de la URL. No existe
ningún parámetro para elegir tienda. Es a propósito: así un storefront puede
cambiar de dominio sin que haya que reconstruirlo.

Por eso hacen falta **dos** condiciones a la vez:

1. El host es un dominio **verificado** de una tienda **activa**.
2. La clave es **de esa tienda**.

Si no se cumplen las dos, la respuesta es `404` — y es un `404`
deliberadamente ambiguo: la API contesta igual si el host no es de nadie, si
el dominio no está comprobado, si la tienda está suspendida o si el producto
no está publicado. **Un `404` no significa "el producto no existe"**: lo
primero que hay que mirar es el host y la clave.

> En local, el host es el de `CATALOG_HOST`, y tiene que ser un dominio
> **verificado** de la tienda a la que pertenece la clave. Si la tienda no
> tiene ninguno, la API no puede saber a qué tienda se le pregunta y
> contesta `404` por todo.

### Por qué el cliente tiene dos transportes

`Host` es una cabecera prohibida en el navegador. Y en Node el `fetch` también
la descarta — **en silencio, sin error**:

```
fetch(url, { headers: { Host: 'tienda.com' } })
  → el servidor recibe Host: 127.0.0.1:60199   ← la cabecera se perdió
```

Por eso `services/catalog/client.ts` elige:

| Situación                              | Transporte              | ¿Funciona en el navegador? |
| -------------------------------------- | ----------------------- | ------------------------- |
| La API está en el dominio de la tienda | `fetch`                 | Sí                        |
| La API está en otro origen             | `node:http` + `Host`    | **No**                    |

En producción, la API se sirve en el dominio de la tienda y `CATALOG_HOST`
queda vacío: el host sale solo de la URL.

En desarrollo, la API está en `localhost` y el dominio de la tienda no resuelve
ahí. `CATALOG_HOST` lleva el dominio, y el cliente lo manda con `node:http`
—lo que obliga a leer el catálogo **desde el servidor**.

---

## Uso

```tsx
import { getCatalogProducts } from "@/services/catalog/catalog";
import { primaryCatalogImageUrl } from "@/services/catalog/images";

export default async function ProductosPage() {
  const page = await getCatalogProducts({ limit: 12, sortBy: "createdAt" });

  if (!page) {
    return null;
  }

  return (
    <ul>
      {page.items.map((product) => (
        <li key={product.id}>
          <img src={primaryCatalogImageUrl(product) ?? ""} alt={product.name} />
          <span>{product.name}</span>
        </li>
      ))}
    </ul>
  );
}
```

---

## El caché

Cada lectura va con su propio perfil de caché: se refresca cada minuto y la
entrada se tira a los cinco. El estudio publica una obra y quiere verla en la
web sin esperar, y el coste son unas pocas peticiones por minuto.

El caché de Next es de memoria. En un despliegue *serverless* las entradas
calculadas durante la petición no sobreviven a ella, pero eso no afecta a una
lectura que no depende de quien visita: la entrada se rellena al construir la
página y se reutiliza desde entonces.

Para invalidar antes de tiempo habría que llamar a `revalidateTag`, y para
eso el catálogo tendría que exponer un webhook. De momento no lo hay.

---

## Las imágenes

La API devuelve la dirección de las imágenes tal y como la guardó:

- Storage local → ruta relativa (`/static/product-images/...`).
- Bucket o CDN → dirección absoluta de ese origen.

Una ruta relativa usada tal cual la busca el navegador en el origen de esta
web y sale un 404. Hay que resolverla: `resolveCatalogImageUrl` devuelve la
dirección absoluta, o `null` cuando no hay imagen o cuando apunta a un origen
que no es ni la API ni la storage declarada.

```tsx
import { primaryCatalogImageUrl } from "@/services/catalog/images";

const src = primaryCatalogImageUrl(product);
```

### El origen de las imágenes

No hay que declarar ningún origen: **el catálogo manda**. Si dice que una foto
está en una dirección, la web la enseña. Las imágenes pueden vivir en un CDN
hoy y en el bucket de la plataforma mañana, y la web no se entera.

Lo único que hay que resolver es la ruta relativa: cuando la API sirve los
archivos con una ruta (`/static/product-images/...`), hay que poner delante el
origen de la API, que es lo que hace `resolveCatalogImageUrl`.

### `next/image`

`next/image` **no** acepta un origen que no esté en `images.remotePatterns`:
lanza un error en vez de fallar en silencio. Como las imágenes del catálogo
pueden venir de cualquier sitio, `next.config.ts` permite cualquier origen
`http(s)` —con el patrón `hostname: "**"`— y declara además el origen de la
API, que es el que sirve las rutas relativas.

Las direcciones del catálogo no vienen de quien visitante, sino del panel de
la tienda, así que el optimizador no se convierte en un proxy abierto. Y lo
que sigue bloqueando el acceso a la red interior es Next: el optimizador no
descarga de direcciones privadas en producción.

---

## Los errores

`CatalogRequestError` lleva el estado, el código estable de la API, el
identificador de la petición y, cuando el límite de peticiones se pasa, los
segundos que hay que esperar.

| Estado | Qué significa                                                              |
| ------ | -------------------------------------------------------------------------- |
| `401`  | La clave no está, no existe, se revocó o caducó. Las cuatro son lo mismo.  |
| `404`  | La tienda no resolvió, o el producto no está publicado. Ver más arriba.    |
| `429`  | Se pasó el límite de la tienda (300/min por defecto). Trae `Retry-After`.  |

El identificador de la petición es lo único que se puede citar a quien mira
el registro del servidor:

```ts
import { isCatalogNotFound } from "@/services/catalog/client";

try {
  const product = await getCatalogProduct(id);
} catch (error) {
  if (isCatalogNotFound(error)) {
    // O no existe, o la tienda no resolvió. Mirar host y clave.
  }

  throw error;
}
```

### Un fallo del catálogo no puede tumbar la web

La API es una dependencia externa: puede estar caída, puede devolver un `500`,
puede tardar. En una landing page, lo razonable es que **la sección del
catálogo desaparezca y el resto de la página siga en pie**, no que la página
entera devuelva un error.

Por eso **las lecturas de `catalog.ts` no lanzan**: capturan el error y
devuelven `null`. Quien llama decide qué hacer con el `null`.

> El error se captura **dentro** del límite de caché a propósito. Una
> función «use cache» que lanza durante la compilación deja la página sin
> compilar, y capturarla fuera no arregla nada: la página ya está muerta.

```tsx
export default async function ProductosSection() {
  const page = await getCatalogProducts({ limit: 12 });

  if (!page || page.items.length === 0) {
    return null;
  }

  return <ul>{/* ... */}</ul>;
}
```

---

## La colección del estudio

`collections.ts` es la capa que convierte el catálogo en lo que ve la web: las
esculturas de `/projects/sculptures` y las series fotográficas de
`/projects/photography`.

### Cómo está ordenado el catálogo

Las esculturas y las fotos son **productos**, y el catálogo los agrupa en
**categorías**:

```
Categoría «esculturas»
  └─ Producto «Trespiral»        ← una escultura

Categoría «fotografía»
  ├─ Categoría «Araya»           ← una serie
  │    └─ Producto «Araya»       ← una obra con sus fotos
  └─ Categoría «Paria»
       └─ Producto «Paria 01»    ← una foto
```

Un producto puede traer **varias imágenes** —una obra con varias fotos— o
**una sola** —un producto por foto—. Las dos formas se leen igual: **cada
imagen de cada producto es una foto de la galería**. Una serie sin productos
no sale ni en el índice ni en la galería: la web solo enseña lo que hay.

| Lo que ve la web              | De dónde sale                                    |
| ------------------------------ | ------------------------------------------------ |
| Título de la obra o de la foto | `product.name`                                   |
| Texto bajo el título           | `product.description`                            |
| Foto                           | Cada imagen del producto                         |
| Pie de foto                    | El `caption` de la imagen                        |
| Texto alternativo de la foto   | El `altText` de la imagen, o el pie de foto       |
| Identificador y ancla          | `product.slug`                                   |
| Ficha técnica de la escultura  | Los metadatos del producto                       |
| Título de la serie             | El nombre de la categoría                        |
| Subtítulo de la serie          | La descripción de la categoría                   |
| Año de la serie                | El metadato `year` de la categoría               |
| Fotos de una serie             | Los productos de esa categoría, imagen a imagen  |
| Orientación de una foto        | El `altText` o el `caption` de la imagen, o el metadato `orientation` del producto |

El slug de las dos categorías tiene que ser `esculturas` y `fotografia`; se
buscan en cualquier nivel del árbol, así que la tienda puede colgar donde
quiera. Las fotos de una serie se piden por su categoría, y el orden es el del
pie de foto: «Araya . 02» va antes que «Araya . 10».

### La orientación de las fotos

La web lee **las medidas reales** de cada foto de la propia imagen —el ancho y
el alto están en la cabecera del archivo— y la pinta con esa proporción. Una
foto vertical se ve vertical y **completa**: no se recorta para encajar en un
marco apaisado. No hace falta marcar nada en el panel.

Cuando las medidas no se pueden leer, la foto usa la proporción de respaldo
(`orientation` del producto, o 4:3).

El metadato `orientation` del producto sigue valiendo para todas sus imágenes,
por si se quiere forzar una proporción sin tocar la foto.

### El pie de foto

El pie es el `caption` de la imagen (`Araya . 01`). Si una imagen no tiene
pie, la web lo construye con el nombre de la serie y el número que aparece al
final del texto: `Araya · 01`.

### Los metadatos

Un producto o una categoría pueden llevar **metadatos**: pares clave/valor
con los datos que no tienen campo propio. Los valores son texto.

| Clave         | Dónde     | Para qué                             |
| ------------- | --------- | ------------------------------------ |
| `height`      | Producto  | Alto de la pieza                     |
| `width`       | Producto  | Ancho de la pieza                    |
| `depth`       | Producto  | Profundidad de la pieza              |
| `material`    | Producto  | Material de la pieza                 |
| `technique`   | Producto  | Técnica de la pieza                  |
| `year`        | Producto  | Año de la pieza                      |
| `year`        | Categoría | Año de la serie fotográfica          |
| `orientation` | Producto  | `vertical` para una foto en vertical |
| `caption`     | Producto  | Texto del pie de foto                |

### El respaldo

Los datos que había en el código antes de que el catálogo fuera la fuente de
verdad siguen ahí, en `components/project/sculptures/sculpture-data.ts` y en
`components/project/photography/photography-data.ts`. Se usan **sólo** cuando
el catálogo no se puede leer o no viene con esta estructura: sin clave, con la
API caída, o con el catálogo vacío.

Mientras tanto, la web se ve exactamente igual que antes.

<img src="src/logo-completo.svg" width="180" alt="Mapocho, Santiago, Chile">

# Rescata el Mapocho

Un proyecto abierto para juntar ideas e información y recuperar el río Mapocho.
Sitio: [rescataelmapocho.cl](https://rescataelmapocho.cl)

## Cómo participar

- **Tienes una idea:** [propónla](../../issues/new?template=idea.yml).
- **Tienes un dato o viste un error:** [súbelo con su fuente](../../issues/new?template=dato.yml).
- **Quieres ayudar:** [cuéntanos en qué](../../issues/new?template=ayuda.yml).
- **Quieres votar:** ponle 👍 a las [ideas](../../issues?q=is%3Aissue+label%3Aidea) que te gusten.

**¿Sin cuenta de GitHub?** Escribe a contacto@rescataelmapocho.cl.

## Para quien administra

**Ideas.** Las nuevas entran con la etiqueta `por-revisar` y no se ven en el sitio. Se revisa que no sean spam ni ataques, no si estamos de acuerdo.

| Para | En la idea, en GitHub |
| --- | --- |
| Publicarla | Quita la etiqueta `por-revisar` |
| Mostrar que se está estudiando | Agrega `en-estudio` |
| Mostrar que ya partió | Agrega `en-marcha` |
| Mostrarla como lista | Agrega `lista` y ciérrala como completada |
| Rechazarla | Ciérrala como no planificada |

El sitio cambia solo, en segundos. Si el autor edita una idea publicada, vuelve a `por-revisar`.

**Datos e ideas sin cuenta.** Los formularios (`api/aporte.js`) crean una *issue* en un repositorio privado. Nada se publica solo: para publicar una idea, ponle la etiqueta `publicada` (también sirven `en-estudio`, `en-marcha` y `lista`). Los comentarios llegan igual, como «Comentario en…»: se ven solo con la etiqueta `publicada`. Quien aprieta «Puedo ayudar» llega como «Ayuda en…», con su contacto si lo dejó: con la etiqueta `publicada` suma uno a «personas ayudan» en esa idea, sin mostrar su mensaje ni su contacto. Los 👍 (`api/voto.js`) son referenciales. En Vercel hay que definir `APORTES_REPO` (dueño/nombre) y `APORTES_TOKEN` (clave con permiso *Issues* solo para ese repositorio).

**Agente de propuestas.** `herramientas/agente.mjs` analiza cada idea, comenta y pone `recomendada`, `repetida` o `descartar`. No publica. Se copia `herramientas/agente.yml` al repositorio privado como `.github/workflows/agente.yml` y ahí se definen las variables `IA_URL` e `IA_MODELO` y el secreto `IA_CLAVE`.

**Cambios a la página.** Llegan como *pull request*. Revisa la pestaña **Files changed**, aprueba y aprieta **Merge**: se publica en cerca de un minuto. Nadie más puede hacerlo.

**Visitas.** `api/visitas.js` suma una por navegador al día, sin cookies. Es un número referencial.

## Cambiar la página

La guía paso a paso está en [CONTRIBUTING.md](CONTRIBUTING.md). Todo cambio lo aprueba quien administra el proyecto antes de publicarse.

No necesitas saber programar para cambiar el contenido:

| Archivo | Qué contiene |
| --- | --- |
| `contenido/rio.json` | Puntos del río y su ubicación |
| `contenido/hitos.json` | Cronología |
| `contenido/otras.json` | Mediciones de municipios y del Gobierno de Santiago |
| `contenido/vida.json` | Flora y fauna: reportes, especies, lugares del mapa y monitoreos |
| `contenido/canales.json` | Mediciones de ACHIPIA en canales de riego. Las de la DGA llegan solas |
| `contenido/avisos.json` | A quién avisar según el problema |
| `contenido/tramos.json` y `contenido/fauna.json` | Tramos del río por comuna, y especies que se buscan en cada uno |
| `contenido/registros.json` | Registros de flora y fauna antes del derrame. Lo genera `npm run registros` desde [GBIF](https://www.gbif.org) |
| `contenido/mapa.json` | Trazado del río, de OpenStreetMap (ODbL) |
| `contenido/trazados.json` | El Maipo hasta el mar (OpenStreetMap) y los canales de riego (CNR). Lo genera `npm run trazados` |
| `contenido/frutas.json` | De qué región llegan las frutas y verduras a los mercados mayoristas. Es la copia de respaldo: `/api/frutas` le suma solo los boletines nuevos de [ODEPA](https://www.odepa.gob.cl/publicaciones/boletines/boletin-diario-de-precios-y-volumenes-de-frutas-en-mercados-mayoristas). Se rehace con `npm run frutas` |
| `contenido/comunas.json` | Límites oficiales de las 52 comunas de la Región Metropolitana para el mapa del río (DPA 2023). Lo genera `npm run comunas` |
| `contenido/productos.json` | Nuestra base de productos por código de barras: `"código": {"nombre": "…", "origenes": [{"comuna": "…", "fecha": "AAAA-MM-DD"}]}`. `origenes` puede faltar si solo se sabe el nombre. Se llena con lo que la gente manda de la etiqueta, después de revisarlo |
| `contenido/productos-abiertos.json` | Nombres de productos con código de barras chileno, para reconocerlos al escanear. Se actualiza con `npm run productos`. Datos de [Open Food Facts](https://world.openfoodfacts.org/), con licencia [ODbL](https://opendatacommons.org/licenses/odbl/1-0/): este archivo conserva esa licencia, no la MIT |
| `contenido/zonas.json` | Límites oficiales de regiones, provincias y comunas para el mapa de frutas (DPA 2023). Lo genera `npm run zonas` |

Para verla en tu computador, con Node 20 o superior:

```sh
npm run build
npx serve public
```

## De dónde salen los datos

| Dato | Fuente oficial | Cómo llega |
| --- | --- | --- |
| Metales del río | [Laboratorio Ambiental de la DGA](https://sniaqa.mop.gob.cl/informes-laboratorio-ambiental/) | `api/rio.js`, en vivo |
| Manganeso en San Enrique | SISS, en el [Reporte Mapocho](https://www.gob.cl/reportemapocho/) | A mano con `npm run siss`, porque gob.cl no acepta consultas desde servidores |
| Metales que reporta la empresa | [Expediente MP-016-2026 de la SMA](https://snifa.sma.gob.cl/MedidaProvisional/Ficha/536) | `npm run sma` copia el Excel original a `contenido/sma.json` |
| pH, caudal, conductividad y turbiedad | Estación DGA en Los Almendros | `api/rio.js`, desde la copia de [Minería Transparente](https://mineriatransparente.cl), porque el portal de la DGA pide captcha |

Los datos en vivo se guardan 10 minutos y se pueden usar desde cualquier sitio: `https://rescataelmapocho.cl/api/rio`. Si una fuente se cae, se muestra la copia de `contenido/respaldo.json` con su fecha (`npm run respaldo` la actualiza).

Los metales del mapa y sus máximos para riego (NCh 1333) están en `TOXICOS`, en `lib/rio.js`; su color, en `src/estilos.css`.

El lector de códigos usa [barcode-detector](https://github.com/Sec-ant/barcode-detector) (MIT, copia en `src/lector`) solo donde el navegador no trae uno propio, como en iPhone. La imagen se lee en el teléfono.

Los mapas usan [Leaflet](https://leafletjs.com) (BSD-2, copia en `src/leaflet`) con imágenes de OpenStreetMap. Los lugares del mapa de flora y fauna están en `lugares`, dentro de `contenido/vida.json`, con el mismo nombre que en `contenido/tramos.json`: `tipo` puede ser `investigacion`, `reporte` o `monitoreo`.

La línea de tiempo y el dibujo del río se inspiran en dos patrones de [open-ui](https://github.com/21ar/open-ui): `1732845544` y `1490070453`.

## Flora y fauna

Cada especie de `contenido/vida.json` tiene un `estado`: `sin-resultados`, `en-monitoreo`, `sin-efecto` o `afectada`. Solo se usa `afectada` o `sin-efecto` cuando lo dice un organismo oficial o un estudio, con su enlace. Un animal muerto sin causa determinada va en `reportes`, no como especie afectada.

## Reglas

1. Todo dato lleva fecha, unidad y el enlace a su fuente primaria: un organismo público, un tribunal, una universidad o un laboratorio. La prensa sirve para encontrar el documento, no para citarla. La construcción falla si la cronología cita otra cosa.
2. Los hechos en investigación se atribuyen a quien los afirma. No acusamos a personas.
3. Nadie debe entrar al río para sacar muestras para este proyecto.
4. Se discuten las ideas, no a quienes las proponen.

## Licencia

Código bajo licencia MIT. Los datos y documentos citados pertenecen a los organismos que los publican. El trazado del río es de OpenStreetMap (ODbL). La foto de portada es [Mapocho river, Santiago](https://commons.wikimedia.org/wiki/File:Mapocho_river,_Santiago_(24917523477).jpg), de Deensel, recortada, con licencia [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/). Las fotos de especies llevan su autor y licencia en la página, en `contenido/vida.json` y en `contenido/fauna.json`. Los conteos de `contenido/registros.json` vienen de GBIF: eBird tiene licencia CC BY 4.0 y las demás fuentes, CC BY-NC 4.0, que no permite uso comercial.

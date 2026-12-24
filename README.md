# Rescata el Mapocho

Un proyecto abierto para juntar ideas e información y recuperar el río Mapocho.
Sitio: [rescataelmapocho.cl](https://rescataelmapocho.cl)

## Cómo participar

- **Tienes una idea:** [propónla](../../issues/new?template=idea.yml).
- **Tienes un dato o viste un error:** [súbelo con su fuente](../../issues/new?template=dato.yml).
- **Quieres ayudar:** [cuéntanos en qué](../../issues/new?template=ayuda.yml).
- **Quieres votar:** ponle 👍 a las [ideas](../../issues?q=is%3Aissue+label%3Aidea) que te gusten.

Las ideas nuevas entran con la etiqueta `por-revisar`. Al quitarla, aparecen en el sitio. Se revisa que no sean spam ni ataques, no si estamos de acuerdo.

## Cambiar la página

La guía paso a paso está en [CONTRIBUTING.md](CONTRIBUTING.md). Todo cambio lo aprueba quien administra el proyecto antes de publicarse.

No necesitas saber programar para cambiar el contenido:

| Archivo | Qué contiene |
| --- | --- |
| `contenido/rio.json` | Puntos del río y su ubicación |
| `contenido/hitos.json` | Cronología |
| `contenido/mapa.json` | Trazado del río, de OpenStreetMap (ODbL) |

Para verla en tu computador, con Node 20 o superior:

```sh
npm run build
npx serve public
```

## De dónde salen los datos en vivo

`api/rio.js` lee cada 10 minutos los CSV que publica [Minería Transparente](https://mineriatransparente.cl) con las mediciones de la DGA en Los Almendros y los reportes de laboratorio entregados a la SMA. Si esa fuente se cae, la página muestra la copia de `contenido/respaldo.json`, siempre con su fecha. Para actualizar esa copia: `npm run respaldo`.

El mapa y la línea de tiempo se inspiran en dos patrones de [open-ui](https://github.com/21ar/open-ui): `1732845544` y `1490070453`.

## Reglas

1. Todo dato lleva fuente, fecha y unidad.
2. Los hechos en investigación se atribuyen a quien los afirma. No acusamos a personas.
3. Nadie debe entrar al río para sacar muestras para este proyecto.
4. Se discuten las ideas, no a quienes las proponen.

## Licencia

Código bajo licencia MIT. Las noticias y los estudios citados pertenecen a sus autores.

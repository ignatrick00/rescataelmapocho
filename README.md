# Rescata el Mapocho

Un proyecto abierto para juntar ideas, datos y recursos para recuperar el río Mapocho.
Sitio: [rescataelmapocho.cl](https://rescataelmapocho.cl)

## Cómo participar

- **Tienes una idea:** [propónla](../../issues/new?template=idea.yml).
- **Tienes un dato o viste un error:** [súbelo con su fuente](../../issues/new?template=dato.yml).
- **Quieres ayudar:** [cuéntanos en qué](../../issues/new?template=ayuda.yml).
- **Quieres votar:** ponle 👍 a las [ideas](../../issues?q=is%3Aissue+label%3Aidea) que te gusten.

Las ideas nuevas entran con la etiqueta `por-revisar`. Al quitarla, aparecen en el sitio. Se revisa que no sean spam ni ataques, no si estamos de acuerdo.

## Cambiar la página

No necesitas saber programar para cambiar el contenido:

| Archivo | Qué contiene |
| --- | --- |
| `contenido/rio.json` | Puntos del río y sus mediciones |
| `contenido/hitos.json` | Cronología |
| `contenido/finanzas.json` | Ingresos, gastos y pasos pendientes |

Para verla en tu computador, con Node 20 o superior:

```sh
npm run build
npx serve public
```

## Reglas

1. Todo dato lleva fuente, fecha y unidad.
2. Los hechos en investigación se atribuyen a quien los afirma. No acusamos a personas.
3. Nadie debe entrar al río para sacar muestras para este proyecto.
4. Se discuten las ideas, no a quienes las proponen.

## Plata

El proyecto todavía no recibe aportes. Cuando los reciba, cada ingreso y gasto se publicará en `contenido/finanzas.json`.

## Licencia

Código bajo licencia MIT. Las noticias y los estudios citados pertenecen a sus autores.

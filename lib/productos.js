// Ordena lo que viene de Open Food Facts: código → [nombre con marca y cantidad, 1 si no es una fruta ni una verdura].
const CULTIVO = /vegetable|fruit|legume|potato|salad|lettuce|tomato|berr(y|ies)|herb|corn|avocado|onion|garlic|carrot|bean|pea|olive|nuts|grape|apple|citrus|lemon|orange|spinach|cabbage|squash|mushroom|agaric|champi/;
// Solo se descarta lo que con seguridad no es un cultivo. Ante la duda, se pregunta de dónde viene.
const OTROS = new Set(['dairies', 'meats', 'meats-and-their-products', 'seafood', 'beverages', 'sweet-snacks', 'snacks', 'desserts', 'biscuits-and-cakes', 'breads', 'pastas', 'chocolates', 'confectioneries', 'alcoholic-beverages', 'dietary-supplements', 'sauces', 'pizzas', 'meals', 'breakfast-cereals'].map((c) => `en:${c}`));
const texto = (t) => (typeof t === 'string' ? t : '').replace(/[\s\p{Cc}]+/gu, ' ').trim();
const validador = (c) => (10 - [...c.slice(0, -1)].reverse().reduce((s, d, i) => s + d * (i % 2 ? 1 : 3), 0) % 10) % 10 === Number(c.at(-1));

export function limpiarProductos(filas) {
  const salida = {};
  for (const f of filas) {
    if (!/^780\d{10}$/.test(f.code) || !validador(f.code)) continue;
    const en = (l) => texto(f.product_name?.find((x) => x.lang === l)?.text);
    const que = en('es') || en('main'), marca = texto(f.brands?.split(',')[0]), cuanto = texto(f.quantity);
    if (que.length < 3 || !/\p{L}{3}/u.test(que) || /https?:|www\.|@/.test(que)) continue;
    const lleva = (parte) => que.toLowerCase().includes(parte.toLowerCase());
    const nombre = [que, marca && !lleva(marca) ? marca : '', /\d/.test(cuanto) && cuanto.length < 16 && !lleva(cuanto) ? cuanto : ''].filter(Boolean).join(', ').slice(0, 110);
    const clases = f.categories_tags ?? [];
    salida[f.code] = clases.some((c) => OTROS.has(c)) && !clases.some((c) => CULTIVO.test(c)) ? [nombre[0].toUpperCase() + nombre.slice(1), 1] : [nombre[0].toUpperCase() + nombre.slice(1)];
  }
  return Object.fromEntries(Object.entries(salida).sort(([a], [b]) => (a < b ? -1 : 1)));
}

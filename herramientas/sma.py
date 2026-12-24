#!/usr/bin/env python3
"""Saca los metales del último reporte diario que Anglo American entrega a la SMA.

Lee el expediente público MP-016-2026 en SNIFA, baja el anexo más reciente (unos 40 MB)
y copia los valores del Excel original a contenido/sma.json. Uso: npm run sma
"""
import datetime as dt, html, io, json, re, urllib.request, zipfile
import xml.etree.ElementTree as ET

SNIFA = 'https://snifa.sma.gob.cl'
PUNTOS = {'SF-AYL', 'RM-LA', 'Aguas arriba planta San Enrique'}
METALES = {'Cobre Total': 'cobre', 'Manganeso Total': 'manganeso',
           'Hierro Total': 'hierro', 'Cadmio Total': 'cadmio', 'Arsénico Total': 'arsenico'}
NS = '{http://schemas.openxmlformats.org/spreadsheetml/2006/main}'

def bajar(url):
    r = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0 (rescataelmapocho.cl)'})
    return urllib.request.urlopen(r, timeout=180).read()

def anexos():
    filas = re.findall(r'<tr[\s\S]*?</tr>', bajar(f'{SNIFA}/MedidaProvisional/Ficha/536').decode('utf8', 'ignore'))
    for f in reversed(filas):
        texto = html.unescape(re.sub(r'<[^>]+>', ' ', f))
        link = re.search(r'/General/Descargar/\d+', f)
        if link and re.search(r'(Adjunto|Anexos)', texto) and 'requerida' not in texto:
            yield SNIFA + link.group()

def filas(xlsx):
    z = zipfile.ZipFile(io.BytesIO(xlsx))
    textos = [''.join(t.text or '' for t in i.iter(NS + 't')) for i in ET.fromstring(z.read('xl/sharedStrings.xml'))]
    for hoja in sorted(n for n in z.namelist() if n.startswith('xl/worksheets/sheet')):
        cab = None
        for r in ET.fromstring(z.read(hoja)).iter(NS + 'row'):
            fila = {}
            for c in r.iter(NS + 'c'):
                v = c.find(NS + 'v')
                if v is not None:
                    fila[re.match(r'[A-Z]+', c.get('r')).group()] = textos[int(v.text)] if c.get('t') == 's' else v.text
            if cab is None:
                cab = fila
            else:
                yield {cab.get(k): v for k, v in fila.items()}

def main():
    for url in anexos():
        z = zipfile.ZipFile(io.BytesIO(bajar(url)))
        libro = [n for n in z.namelist() if re.search(r'Calidad Agua Superficial SF_\d+\.xlsx$', n)]
        if not libro:
            continue
        salida = {}
        for f in filas(z.read(libro[0])):
            if f.get('PuntoMonitoreo') in PUNTOS and f.get('Parametro') in METALES and f.get('Valor'):
                assert f['UnidadMedida'] == 'mg/L' and f['ValorTipo'] in ('Igual', 'Menor'), f
                cuando = dt.datetime(1899, 12, 30) + dt.timedelta(minutes=round(float(f['Fecha']) * 1440))
                punto = salida.setdefault(f['PuntoMonitoreo'], {'fecha': cuando.strftime('%Y-%m-%d %H:%M'), 'url': url})
                punto[METALES[f['Parametro']]] = {'valor': round(float(f['Valor']), 4), **({'bajo': True} if f['ValorTipo'] == 'Menor' else {})}
        assert set(salida) == PUNTOS, f'Faltan puntos: {PUNTOS - set(salida)}'
        with open('contenido/sma.json', 'w') as a:
            json.dump(salida, a, ensure_ascii=False, indent=2)
        print(url, json.dumps(salida, ensure_ascii=False))
        return
    raise SystemExit('No encontré ningún reporte con el Excel esperado')

main()

"""Uso: an2.py archivo...  Compara métodos contra el peso real de cada plato."""
import json, re, sys, math, statistics as st

BEB = re.compile(r'agua|bebida|gaseosa|coca|refresco|jugo|t[eé]\b|caf[eé]|limonada|sprite|fanta|infusi', re.I)
BV = {'coke', 'water', 'fanta', 'sprite', 'lemonade', 'black_tea', 'green_tea', 'apple_juice', 'tea_with_milk',
      'capuccino', 'multifruit', 'pomergranate_juice'}
S = r'"((?:[^"\\]|\\.)*)"'
N = r'(-?[\d.]+)'
F2 = re.compile(r'\[' + ','.join([S] + [N] * 6 + [S, S, S, S] + [N] * 4))
F3 = re.compile(r'\[' + ','.join([S, S] + [N] * 6 + [S, S, S, S] + [N] * 4))

filas = {}
for ruta in sys.argv[1:]:
    d = json.load(open(ruta))['result']
    m = json.loads(re.search(r'\n(\[\{.*\}\])\n', d, re.S).group(1))[0]
    for r in m['r']:
        filas[(r['c'], r['p'], r['i'])] = r


def leer(r):
    its = []
    x = r['x'] or ''
    if r['i'] == 3:
        for a in F3.findall(x):
            its.append(dict(n=a[0], rec=a[1], d=float(a[2]), pct=float(a[3]), h=float(a[4]), tam=float(a[5]), g=float(a[6]),
                            cant=float(a[7]), med=a[8], kcal=float(a[12]), en=a[11]))
    else:
        for a in F2.findall(x):
            its.append(dict(n=a[0], l=float(a[1]), a=float(a[2]), h=float(a[3]), den=float(a[4]), g=float(a[5]),
                            cant=float(a[6]), med=a[7], kcal=float(a[11]), en=a[10]))
    return its


def res(n, p):
    p = [(a, b) for a, b in p if a > 0 and b > 0]
    if len(p) < 3:
        return
    r = [a / b for a, b in p]
    e = [abs(x - 1) for x in r]
    print(f'  {n:34} n={len(p):2} sesgo x{st.median(r):.2f} suma x{sum(a for a,_ in p)/sum(b for _,b in p):.2f} '
          f'error mediano {100*st.median(e):3.0f}% medio {100*st.mean(e):3.0f}% dispersión {math.exp(st.pstdev([math.log(x) for x in r])):.2f}x')


if __name__ == '__main__':
    for c in sorted({k[0] for k in filas}):
        for i in sorted({k[2] for k in filas if k[0] == c}):
            print(f'== conjunto {c}, instrucciones {i}')
            med, dijo, kc = [], [], []
            for (cc, p, ii), r in sorted(filas.items()):
                if cc != c or ii != i:
                    continue
                it = leer(r)
                sol = [x for x in it if not BEB.search(x['n'])]
                real = sum(v['g'] for v in r['v'] if v['t'] not in BV)
                kreal = sum(v.get('kcal') or 0 for v in r['v'])
                if i == 3:
                    M = sum(math.pi / 4 * x['d'] ** 2 * x['pct'] / 100 * x['h'] * .8 for x in sol)
                else:
                    M = sum(x['l'] * x['a'] * x['h'] * x['den'] * .7 for x in sol)
                G = sum(x['g'] for x in sol)
                K = sum(x['g'] * x['kcal'] / 100 for x in it)
                med.append((M, real)); dijo.append((G, real))
                if kreal:
                    kc.append((K, kreal))
                print(f"{p:20} real {real:5.0f} medido {M:5.0f} dijo {G:5.0f}" + (f" | kcal real {kreal:5.0f} dijo {K:5.0f}" if kreal else '') +
                      '  ' + ' + '.join((f"{x['n'][:18]} {x['rec'][:2]}{x['d']:g} {x['pct']:g}% h{x['h']:g} T{x['tam']:g} c{x['cant']:g}={x['g']:g}" if i == 3 else
                                         f"{x['n'][:18]} {x['l']:g}x{x['a']:g}x{x['h']:g} c{x['cant']:g}{x['med'][:5]}={x['g']:g}") for x in it) +
                      '   REAL: ' + ' + '.join(f"{v['t'][:16]} {v['g']:g}" for v in r['v']))
            res('medido por código', med); res('lo que dijo', dijo); res('kcal', kc)

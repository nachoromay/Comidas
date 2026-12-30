# Fase 2: pregunta de cantidad, rango cuando la IA duda y corrección manual intacta.
import json, os, subprocess, sys, time, urllib.request
from playwright.sync_api import sync_playwright
os.environ['NO_PROXY']='localhost'
CAP='/tmp/capturas'; os.makedirs(CAP,exist_ok=True); URL='http://localhost:8080/comidas/'; CLAVE='local-solo-prueba'
op=urllib.request.build_opener(urllib.request.ProxyHandler({}))
def ctl(**k): return json.load(op.open(urllib.request.Request('http://localhost:54321/_control',json.dumps(k).encode(),method='POST')))
def sql(q): return subprocess.run(['psql','-h','/tmp/pgc','-p','5544','-U','postgres','-d','comidas','-Atc',q],capture_output=True,text=True).stdout.strip()
mal=[]
def ok(n,c,extra=''):
    print(('ok    ' if c else 'FALLA ')+n+(f'  [{extra}]' if extra!='' else ''),flush=True)
    if not c: mal.append(n)
from PIL import Image, ImageDraw, ImageFilter
im=Image.new('RGB',(3024,4032),(176,138,98)); d=ImageDraw.Draw(im); d.ellipse((262,766,2762,3266),fill=(245,245,240)); d.ellipse((562,1066,2462,2966),fill=(232,232,226))
import random; random.seed(3)
for _ in range(2600):
    x,y=random.gauss(1150,230),random.gauss(1900,330); d.ellipse((x,y,x+70,y+26),fill=(252,248,232),outline=(222,212,184))
d.rounded_rectangle((1560,1420,2180,2560),220,fill=(205,142,72)); [d.line((1580,1500+i*170,2160,1590+i*170),fill=(120,66,26),width=34) for i in range(6)]
im=im.filter(ImageFilter.GaussianBlur(3)); im.save('/tmp/plato.jpg',quality=95)
def entrar(p):
    p.fill('[name=email]','prueba@local.test'); p.fill('[name=clave]',CLAVE); p.click('#entrar button'); p.wait_for_selector('#resumen')
def huso(h):
    # zona horaria en la que ahora son las h, para probar la app a cualquier hora del día
    d=(h-time.gmtime().tm_hour)%24; d=d-24 if d>14 else d
    return 'Etc/GMT'+('-%d'%d if d>0 else '+%d'%-d if d<0 else '')
def nuevo(b,hora=9,**k):
    c=b.new_context(viewport={'width':393,'height':852},device_scale_factor=2,is_mobile=True,has_touch=True,locale='es-AR',timezone_id=huso(hora),**k); p=c.new_page()
    p.on('pageerror',lambda e: (print('   ERROR JS',e),mal.append(str(e)))); p.on('console',lambda m: print('   consola:',m.text[:160]) if m.type=='error' and 'ERR_' not in m.text else None); p.on('dialog',lambda x:x.accept()); return c,p
def hasta(p,js,timeout=30000):
    fin=time.time()+timeout/1000
    while time.time()<fin:
        try:
            if p.evaluate('()=>Boolean('+js+')'): return
        except Exception as e:
            if 'context was destroyed' not in str(e): raise
        p.wait_for_timeout(60)
    p.screenshot(path=CAP+'/error.png'); raise TimeoutError(js)
def fotear(p): p.set_input_files('#archivo','/tmp/plato.jpg'); p.wait_for_selector('[data-a=analizar]')

with sync_playwright() as pw:
    b=pw.chromium.launch(); c,p=nuevo(b); p.goto(URL); entrar(p)
    pollo=lambda: p.locator('.alimentos li:has-text("Pechuga")'); gr=lambda: pollo().locator('[data-gramos]').input_value()
    fotear(p); p.click('[data-a=analizar]'); p.wait_for_selector('#cuanto'); t=p.inner_text('#cuanto')
    ok('pregunta por lo que más calorías suma, en tazas','arroz' in t.lower() and all(x in t for x in ('½ taza','1 taza','1½ tazas','2 tazas')),t.replace(chr(10),' | '))
    p.screenshot(path=f'{CAP}/c1-pregunta.png'); ok('botones cómodos',all(e.bounding_box()['height']>=44 for e in p.locator('#cuanto button').all()))
    arroz=p.locator('.alimentos li:has-text("Arroz")'); g=lambda: arroz.locator('[data-gramos]').input_value()
    ok('muestra un rango cuando duda y no cuando está segura',arroz.locator('.rango').inner_text()=='Puede ser entre 200 y 395 g' and p.locator('.alimentos li:has-text("Salsa") .rango').count()==0,arroz.locator('.rango').inner_text()); ok('el total también lleva rango','entre' in p.inner_text('#ed-total'),p.inner_text('#ed-total').replace(chr(10),' '))
    p.click('#cuanto [data-n="2"]'); ok('2 tazas -> 320 g y se va la duda',g()=='320' and arroz.locator('.rango').count()==0 and '2 tazas' in arroz.inner_text(),g()); p.screenshot(path=f'{CAP}/c2-elegido.png')
    p.click('#cuanto [data-n="0.5"]'); ok('se puede cambiar de opinión',g()=='80' and p.locator('#cuanto [aria-pressed=true]').count()==1); p.click('[data-a=saltear-cuanto]'); ok('vuelve a lo que midió la foto',g()=='265' and arroz.locator('.rango').count()==1)
    p.click('[data-a=saltear-cuanto]'); ok('se puede saltear',p.locator('#cuanto').count()==0 and g()=='265')
    arroz.locator('[data-a=mas]').click(); ok('la corrección manual sigue igual',g()=='353,3' and arroz.locator('.rango').count()==0,g()); arroz.locator('[data-gramos]').fill('200'); p.wait_for_timeout(600)
    p.click('[data-a=guardar]'); hasta(p,"document.querySelector('.chapa.ok')"); ok('guarda lo corregido',sql("select string_agg(nombre||' '||gramos::int, ', ' order by orden) from comida_alimentos")=='Arroz blanco cocido 200, Pechuga de pollo a la plancha 200, Salsa criolla 45',sql("select string_agg(nombre||' '||gramos::int, ', ' order by orden) from comida_alimentos"))
    fotear(p); p.click('[data-a=analizar]'); p.wait_for_selector('#cuanto'); p.click('#cuanto [data-n="1.5"]'); p.wait_for_timeout(600); todos=lambda: [x.input_value() for x in p.locator('[data-gramos]').all()]; antes=todos(); p.reload(); p.wait_for_selector('[data-a=seguir-borrador]'); p.click('[data-a=seguir-borrador]'); p.wait_for_selector('#cuanto [aria-pressed=true]'); ok('la respuesta sobrevive si se cierra la app',todos()==antes and len(antes)==3 and '1½' in p.inner_text('#cuanto [aria-pressed=true]')); p.click('[data-a=guardar]'); hasta(p,"document.querySelectorAll('.chapa.ok').length==2")
    fotear(p); p.fill('#previa-texto','240 g de arroz'); p.click('[data-a=analizar]'); p.wait_for_selector('#editor'); ok('si ya escribiste los gramos no pregunta',p.locator('#cuanto').count()==0); p.click('[data-a=cancelar]')
    p.click('[data-a=escribir]'); p.fill('#previa-texto','arroz con pollo'); p.click('[data-a=analizar]'); p.wait_for_selector('#editor'); ok('por texto no pregunta',p.locator('#cuanto').count()==0); p.click('[data-a=cancelar]')
    b.close()
print('FALLAS:',mal or 'ninguna'); sys.exit(1 if mal else 0)

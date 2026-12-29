# Fase 1: cada límite muestra su mensaje y siempre se puede cargar a mano.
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
    # 1. límite diario con foto
    fotear(p); p.fill('#previa-texto','diario'); p.click('[data-a=analizar]'); p.wait_for_selector('#hoja .malo'); t=p.inner_text('#hoja .malo')
    ok('límite diario: dice cuál es y cuánto falta','Límite diario' in t and '19 minutos (a las ' in t,t)
    ok('la carga a mano pasa a ser el botón principal',p.inner_text('.pie-hoja .principal')=='Cargar a mano' and p.locator('.pie-hoja [data-a=analizar]').inner_text()=='Analizar de nuevo'); p.screenshot(path=f'{CAP}/l1-diario.png')
    ok('ningún botón queda chico',all(x['height']>=44 for x in [e.bounding_box() for e in p.locator('.pie-hoja button').all()]))
    p.click('[data-a=analizar]'); p.wait_for_timeout(100); p.wait_for_selector('#hoja .malo'); ok('Analizar de nuevo vuelve a intentar y conserva la nota','Límite diario' in p.inner_text('#hoja .malo') and p.input_value('#previa-texto')=='diario')
    p.click('[data-a=a-mano]'); p.wait_for_selector('#form-mano'); p.screenshot(path=f'{CAP}/l2-mano.png')
    for k,v in dict(nombre='Pechuga de pollo',gramos='180',kcal='165',prot='31',carb='0',gras='3,6').items(): p.fill(f'[name={k}]',v)
    p.click('#form-mano .principal'); p.wait_for_selector('.alimentos li'); p.click('[data-a=guardar]'); hasta(p,"document.querySelector('.chapa.ok')")
    ok('sin cupo se guarda a mano, con la foto',sql("select a.nombre||'|'||a.gramos::int||'|'||a.kcal::int||'|'||a.fuente||'|'||(c.foto is not null) from comidas c join comida_alimentos a on a.comida_id=c.id")=='Pechuga de pollo|180|297|manual|true',sql("select a.nombre||'|'||a.gramos||'|'||a.kcal||'|'||a.fuente||'|'||(c.foto is not null) from comidas c join comida_alimentos a on a.comida_id=c.id"))
    ok('un límite no te descuenta análisis',sql('select coalesce(max(cantidad),0) from analisis_uso')=='0')
    # 2. dejarla para más tarde
    fotear(p); p.fill('#previa-texto','diario'); p.click('[data-a=analizar]'); p.wait_for_selector('#hoja .malo'); p.click('[data-a=dejar-pendiente]'); hasta(p,"document.querySelector('.chapa.pend')"); t=p.inner_text('.fila:has(.chapa.pend)')
    ok('Más tarde: queda pendiente con el motivo','Límite diario' in t and 'Se reintenta solo' in t,t.replace(chr(10),' / ')); p.wait_for_timeout(700); p.screenshot(path=f'{CAP}/l3-pendiente.png')
    p.click('.fila:has(.chapa.pend)'); p.wait_for_selector('#editor'); ok('al tocar la pendiente se puede completar a mano',p.locator('[data-a=agregar]').count()==1); p.click('[data-a=agregar]'); p.click('[data-a=ag-mano]')
    for k,v in dict(nombre='Arroz',gramos='200',kcal='130',prot='2,7',carb='28',gras='0,3').items(): p.fill(f'[name={k}]',v)
    p.click('#form-mano .principal'); p.wait_for_selector('.alimentos li'); p.click('[data-a=guardar]'); hasta(p,"!document.querySelector('.chapa.pend')"); ok('y no se duplica',sql('select count(*) from comidas')=='2')
    # 3. límite por minuto
    p.click('[data-a=escribir]'); p.fill('#previa-texto','falla'); p.click('[data-a=analizar]'); p.wait_for_selector('#hoja .malo'); t=p.inner_text('#hoja .malo'); ok('límite por minuto: dice cuál es y cuánto falta','Límite por minuto' in t and 'Faltan 51 segundos' in t,t); ok('por minuto: Analizar sigue siendo el principal y está Cargar a mano',p.inner_text('.pie-hoja .principal')=='Analizar' and p.locator('.pie-hoja [data-a=a-mano]').count()==1); p.screenshot(path=f'{CAP}/l4-minuto.png')
    p.fill('#previa-texto','arroz con pollo'); p.click('[data-a=analizar]'); p.wait_for_selector('#editor'); ok('cuando hay cupo, analiza normal',p.locator('.alimentos li').count()==3); p.click('[data-a=cancelar]')
    # 4. tope propio
    sql('update analisis_uso set cantidad=20'); p.click('[data-a=escribir]'); p.fill('#previa-texto','arroz'); p.click('[data-a=analizar]'); p.wait_for_selector('#hoja .malo'); t=p.inner_text('#hoja .malo'); ok('tope de 20: dice cuál es y cuánto falta','20 análisis' in t and 'de nuevo en' in t,t); p.click('[data-a=a-mano]'); p.wait_for_selector('#form-mano'); ok('con el tope de 20 también se carga a mano',True); p.click('[data-a=ag-cerrar]'); p.click('[data-a=cancelar]'); sql('update analisis_uso set cantidad=0')
    p.click('[data-a=escribir]'); p.fill('#previa-texto','diario'); p.click('[data-a=analizar]'); p.wait_for_selector('#hoja .malo'); p.click('[data-a=a-mano]'); p.click('[data-a=ag-texto]'); p.fill('#ag-texto','diario'); p.click('[data-a=ag-buscar]'); p.wait_for_selector('#hoja2 .malo'); ok('al agregar un alimento también avisa','Límite diario' in p.inner_text('#hoja2 .malo') and p.locator('[data-a=ag-mano]').count()==1); p.click('[data-a=ag-cerrar]'); p.click('[data-a=cancelar]')
    # 5. la pendiente se analiza sola cuando se libera
    p.click('[data-a=escribir]'); p.fill('#previa-texto','cortito'); p.click('[data-a=analizar]'); p.wait_for_selector('#hoja .malo'); p.click('[data-a=dejar-pendiente]'); hasta(p,"document.querySelector('.chapa.pend')"); hasta(p,"document.querySelector('.chapa.rev')",90000); ok('cuando se libera el límite se analiza y guarda sola',sql('select count(*) from comidas')=='3')
    b.close()
print('FALLAS:',mal or 'ninguna'); sys.exit(1 if mal else 0)

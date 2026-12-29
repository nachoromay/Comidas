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
def nuevo(b,**k):
    c=b.new_context(viewport={'width':393,'height':852},device_scale_factor=2,is_mobile=True,has_touch=True,locale='es-AR',timezone_id='Europe/Madrid',**k); p=c.new_page()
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
def sumas(p): return p.evaluate("()=>({...document.querySelector('#resumen').dataset})")
with sync_playwright() as pw:
    b=pw.chromium.launch(args=['--no-proxy-server']); c,p=nuevo(b); p.goto(URL)
    p.wait_for_selector('#entrar'); p.screenshot(path=f'{CAP}/0-entrar.png')
    p.fill('[name=email]','prueba@local.test'); p.fill('[name=clave]','mala'); p.click('#entrar button'); p.wait_for_selector('.malo'); ok('contraseña mala avisa', 'no coinciden' in p.inner_text('#entrar-msj'))
    entrar(p); p.screenshot(path=f'{CAP}/1-vacio.png')
    # Foto -> análisis -> corrección -> guardar
    pedidos=[]; p.on('request',lambda r: pedidos.append(r.post_data) if 'analizar' in r.url and r.method=='POST' else None)
    fotear(p); p.fill('#previa-texto','con salsa criolla'); p.screenshot(path=f'{CAP}/2-foto.png'); p.click('[data-a=analizar]'); p.wait_for_selector('#editor')
    e=json.loads(pedidos[0]); ok('la foto sale como JPEG reducida', e['imagen'].startswith('data:image/jpeg;base64,/9j/') and len(e['imagen'])<450000, f"{len(e['imagen'])//1024} KB, original {os.path.getsize('/tmp/plato.jpg')//1024} KB")
    ok('USDA y estimado se distinguen', p.locator('.chapa.usda').count()==2 and p.locator('.chapa.est').count()==1); p.screenshot(path=f'{CAP}/3-revisar.png')
    t0=p.inner_text('#ed-total'); p.click('text=1 cucharada'); t1=p.inner_text('#ed-total'); ok('responder suma el aceite al instante', t0!=t1 and p.locator('.alimentos li').count()==4, t1.split('\n')[0])
    p.click('text=1 cucharadita'); ok('cambiar la respuesta reemplaza, no duplica', p.locator('.alimentos li').count()==4)
    li=p.locator('.alimentos li').first; li.locator('[data-a=menos]').click(); ok('1,5 → 1 taza ajusta gramos', li.locator('[data-gramos]').input_value()=='160', li.locator('.cant').inner_text())
    li.locator('[data-gramos]').fill('157,5'); ok('recalcula al escribir', '205 kcal' in li.locator('.vals').inner_text(), li.locator('.vals').inner_text())
    li.locator('[data-gramos]').fill(''); p.click('[data-a=guardar]'); ok('no deja guardar gramos vacíos', p.locator('#editor').count()==1); li.locator('[data-gramos]').fill('157,5')
    p.locator('.alimentos li').nth(2).locator('[data-a=quitar]').click(); ok('quitar alimento', p.locator('.alimentos li').count()==3)
    p.click('[data-a=agregar]'); p.fill('#ag-texto','una banana'); p.click('[data-a=ag-buscar]'); p.wait_for_selector('.alimentos li:nth-child(4)'); ok('agregar alimento por texto', 'Banana' in p.inner_text('.alimentos'))
    total=p.inner_text('#ed-total strong'); p.click('[data-a=guardar]'); p.wait_for_selector('.chapa.ok'); hasta(p,"document.querySelector('#aviso').innerText.includes('Guardado')"); p.wait_for_timeout(300)
    p.screenshot(path=f'{CAP}/4-hoy.png'); ok('el total de la pantalla es el que se corrigió', f"{int(sumas(p)['kcal'])}"==''.join(x for x in total if x.isdigit()), total)
    # 5. sumas: pantalla = suma de alimentos = cuenta de la base
    s=sumas(p); q=sql("select sum(kcal)||'|'||sum(prot)||'|'||sum(carb)||'|'||sum(gras) from comida_alimentos").split('|'); ok('5. suma del día = suma de los alimentos en la base', [float(s[k]) for k in ('kcal','prot','carb','gras')]==[float(x) for x in q], f'{s} / {q}')
    # 1. cerrar y abrir
    p.close(); p=c.new_page(); p.on('dialog',lambda x:x.accept()); p.goto(URL); p.wait_for_selector('.lista .chapa.ok'); ok('1. sigue ahí al cerrar y abrir, sin volver a entrar', sumas(p)==s)
    ok('las comidas guardadas no quedan en el teléfono', p.evaluate("new Promise(r=>{const o=indexedDB.open('comidas-pendientes');o.onsuccess=()=>{const s=o.result.transaction(['pendientes','borrador']);let a;s.objectStore('pendientes').count().onsuccess=e=>a=e.target.result;s.objectStore('borrador').count().onsuccess=e=>r(a+e.target.result)}})")==0)
    # 2. cerrar sesión y entrar desde otro navegador
    p.click('[data-a=ajustes]'); p.wait_for_selector('#form-metas'); p.screenshot(path=f'{CAP}/5-ajustes.png'); p.click('[data-a=salir]'); p.wait_for_selector('#entrar')
    ok('al salir no queda sesión', p.evaluate("localStorage.getItem('comidas-sesion')") is None)
    c2,p2=nuevo(b,color_scheme='dark'); p2.goto(URL); p2.wait_for_selector('#entrar'); entrar(p2); p2.wait_for_selector('.lista .chapa.ok'); ok('2. está en otro navegador con las mismas sumas', sumas(p2)==s); p2.screenshot(path=f'{CAP}/6-oscuro.png'); 
    # 3. sin internet
    p.goto(URL); entrar(p); p.wait_for_selector('.lista'); hasta(p,"navigator.serviceWorker.controller!==null"); ctl(guardados=0,registro=[]) ; ctl(caido=True); c.set_offline(True); p.wait_for_selector('.cinta')
    fotear(p); p.click('[data-a=analizar]'); p.wait_for_selector('#cinta-pend'); ok('sin internet dice Pendiente, no Guardado', p.locator('.chapa.pend').count()==1 and 'Pendiente' in p.inner_text('#aviso'))
    p.click('[data-a=escribir]'); p.click('[data-a=a-mano]'); 
    for k,v in dict(nombre='Yogur',gramos='200',kcal='61',prot='3,5',carb='4,7',gras='3,3').items(): p.fill(f'#form-mano [name={k}]',v)
    p.click('#form-mano button.principal'); p.wait_for_selector('.alimentos li'); p.click('[data-a=guardar]'); hasta(p,"document.querySelectorAll('.chapa.pend').length===2"); p.screenshot(path=f'{CAP}/7-pendiente.png')
    p.reload(); p.wait_for_selector('.lista'); ok('la app abre sin internet y conserva los 2 pendientes', p.locator('.chapa.pend').count()==2); p.screenshot(path=f'{CAP}/8-sin-internet.png')
    antes=int(sql('select count(*) from comidas')); ctl(caido=False,cortar=1); c.set_offline(False)
    hasta(p,"document.querySelectorAll('.chapa.pend').length===0 && document.querySelectorAll('.chapa.ok').length===3",timeout=70000); r=ctl()
    ok('3. se envían al reconectar, una sola vez cada una', int(sql('select count(*) from comidas'))==antes+2 and int(sql('select count(*)-count(distinct id) from comidas'))==0, f"2 comidas, {r['guardados']} envíos porque corté la respuesta del primero")
    ok('la foto pendiente se analizó y pide revisión', p.locator('.chapa.rev').count()==1 and int(sql('select count(*) from comida_alimentos'))==4+3+1)
    s=sumas(p); q=sql("select sum(kcal)||'|'||sum(prot)||'|'||sum(carb)||'|'||sum(gras) from comida_alimentos").split('|'); ok('5. las sumas siguen coincidiendo con 3 comidas',[float(s[k]) for k in ('kcal','prot','carb','gras')]==[float(x) for x in q],s['kcal'])
    # editar, borrar, deshacer
    p.click('.fila:has(.rev)'); p.wait_for_selector('#editor'); p.locator('[data-a=mas]').first.click(); p.click('[data-a=guardar]'); hasta(p,"!document.querySelector('.rev') && !document.querySelector('.chapa.pend')"); ok('editar no duplica', int(sql('select count(*) from comidas'))==antes+2)
    n=float(sumas(p)['kcal']); p.click('.fila:has-text("Yogur")'); p.click('[data-a=borrar]'); hasta(p,"document.querySelector('#aviso').innerText.includes('Comida borrada')"); ok('borrar la saca del día', float(sumas(p)['kcal'])==n-122); p.screenshot(path=f'{CAP}/9-deshacer.png')
    ok('borrar no elimina la fila', int(sql('select count(*) from comidas where borrada_en is not null'))==1); p.click('[data-a=deshacer]'); hasta(p,"document.querySelector('#aviso').innerText.includes('recuperada y guardada')"); ok('Deshacer la recupera', float(sumas(p)['kcal'])==n and int(sql('select count(*) from comidas where borrada_en is not null'))==0)
    # borrador
    fotear(p); p.click('[data-a=analizar]'); p.wait_for_selector('#editor'); p.wait_for_timeout(600); p.reload(); p.wait_for_selector('[data-a=seguir-borrador]'); p.click('[data-a=seguir-borrador]'); p.wait_for_selector('.alimentos li'); ok('si iPhone cierra la app en medio de una carga, se recupera', p.locator('.alimentos li').count()==3); p.click('[data-a=cancelar]'); p.wait_for_timeout(300)
    # errores de la IA y tope
    p.click('[data-a=escribir]'); p.fill('#previa-texto','falla'); p.click('[data-a=analizar]'); p.wait_for_selector('#hoja .malo'); ok('si la IA falla lo dice y no pierde el texto','límite' in p.inner_text('#hoja .malo') and p.input_value('#previa-texto')=='falla'); u=sql('select cantidad from analisis_uso')
    sql('update analisis_uso set cantidad=20'); p.click('[data-a=analizar]'); hasta(p,"document.querySelector('#hoja .malo')?.innerText.includes('20')"); ok('tope de 20 por día', True, p.inner_text('#hoja .malo')); p.click('[data-a=cancelar]')
    ok('un análisis fallido no descuenta', u=='4', f'contados {u}')
    # exportar
    p.click('[data-a=ajustes]'); p.fill('[name=kcal_max]','3700'); p.click('#form-metas button'); hasta(p,"document.querySelector('#metas-msj').innerText==='Guardado'"); ok('metas editables', sql('select kcal_max from ajustes')=='3700')
    p.evaluate("()=>{navigator.canShare=undefined}"); p.click('[data-a=exportar]'); p.wait_for_selector('[data-a=bajar]')
    for f in ('json','csv'):
        with p.expect_download() as dl: p.click(f'[data-f={f}]')
        dl.value.save_as(f'/tmp/copia.{f}')
    j=json.load(open('/tmp/copia.json')); filas=open('/tmp/copia.csv',encoding='utf-8-sig').read().strip().splitlines(); ok('exporta JSON y CSV completos', len(j['comidas'])==3 and len(filas)==1+sum(len(x['alimentos']) for x in j['comidas']) and all(x['foto'] or x['alimentos'][0]['nombre']=='Yogur' for x in j['comidas']), f"{len(filas)-1} alimentos"); print('   ',filas[1][:200])
    p.click('[data-a=cerrar-hoja]')
    # sesión vencida sin internet
    ctl(duracion=2); p.click('[data-a=ajustes]'); p.click('[data-a=salir]'); p.wait_for_selector('#entrar'); entrar(p); p.wait_for_timeout(2500); ctl(caido=True,duracion=3600); c.set_offline(True); p.reload(); p.wait_for_selector('.cabeza'); p.wait_for_timeout(1500); ok('con el acceso vencido y sin internet no te echa', p.locator('#entrar').count()==0)
    ctl(caido=False); c.set_offline(False); p.wait_for_selector('#resumen',timeout=30000); ok('y al volver internet renueva la sesión sola', True)
    # 4. sin sesión
    for t in ('comidas','comida_alimentos','ajustes','usda','analisis_uso'):
        try: est=op.open(urllib.request.Request(f'http://localhost:54321/rest/v1/{t}',headers={'apikey':'sb_publishable_local'})).status
        except urllib.error.HTTPError as e: est=e.code
        ok(f'4. sin sesión no se lee {t}', est==401, est)
    ch=p.evaluate("()=>[...document.querySelectorAll('button')].filter(b=>b.offsetParent).map(b=>b.getBoundingClientRect()).filter(r=>r.width<44||r.height<44).length"); ok('botones de 44 px o más', ch==0, ch); ok('sin desborde horizontal', p.evaluate('document.documentElement.scrollWidth<=innerWidth'))
    b.close()
print('\nFALLAS:',mal if mal else 'ninguna'); sys.exit(bool(mal))

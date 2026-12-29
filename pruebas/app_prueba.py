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
    t0=p.inner_text('#ed-total'); p.click('text=1 cucharada'); t1=p.inner_text('#ed-total'); ok('IA elige la sección por la hora (9 h: desayuno)', p.locator('[data-a=tipo][aria-pressed=true]').inner_text()=='Desayuno')
    ok('responder suma el aceite al instante', t0!=t1 and p.locator('.alimentos li').count()==4, t1.split('\n')[0])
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
    p.click('[data-a=ajustes]'); p.wait_for_selector('#form-metas'); p.click('[data-a=salir]'); p.wait_for_selector('#entrar')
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
    p.click('[data-a=ajustes]'); ok('metas nuevas por defecto', sql('select kcal,prot,prot_min,carb,gras,gras_min,kcal_min,kcal_max from ajustes')=='3400|160|140|490|90|65|3250|3550'); p.fill('[name=kcal]','3700'); p.click('#form-metas button'); ok('avisa si los macros no cierran con las calorías','No cierra' in p.inner_text('#metas-msj')); p.fill('[name=carb]','565'); p.click('#form-metas button'); hasta(p,"document.querySelector('#metas-msj').innerText==='Guardado'"); ok('metas editables', sql('select kcal,carb,kcal_max from ajustes')=='3700|565|3850'); sql('update ajustes set kcal=3400,carb=490,kcal_min=3250,kcal_max=3550')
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
    for t in ('comidas','comida_alimentos','ajustes','usda','analisis_uso','platos','pesos'):
        try: est=op.open(urllib.request.Request(f'http://localhost:54321/rest/v1/{t}',headers={'apikey':'sb_publishable_local'})).status
        except urllib.error.HTTPError as e: est=e.code
        ok(f'4. sin sesión no se lee {t}', est==401, est)
    ch=p.evaluate("()=>[...document.querySelectorAll('button')].filter(b=>b.offsetParent).map(b=>b.getBoundingClientRect()).filter(r=>r.width<44||r.height<44).length"); ok('botones de 44 px o más', ch==0, ch); ok('sin desborde horizontal', p.evaluate('document.documentElement.scrollWidth<=innerWidth'))
    # ───── Versión 2: secciones, repetir, recetas, guardar con conexión lenta, plan y peso ─────
    sql('delete from comidas; delete from platos; delete from pesos; delete from analisis_uso'); c.close(); c2.close()
    c,p=nuevo(b,9); p.goto(URL); entrar(p); p.screenshot(path=f'{CAP}/A-manana.png',full_page=True)
    ok('5 secciones en orden', p.locator('.sec h2').all_inner_texts()==['Desayuno','Almuerzo','Merienda','Snacks','Cena'])
    ok('muestra primero lo que falta', 'te faltan' in p.inner_text('.lead') and '3.400' in p.inner_text('.cifra.kcal') and '160' in p.inner_text('.cifra.prot'))
    ok('sugeridos del plan', [x.split(':')[1].strip() for x in p.locator('.sec header .tenue').all_inner_texts()]==['650 kcal, 30 g prot.','950 kcal, 45 g prot.','750 kcal, 35 g prot.','350 kcal, 10 g prot.','700 kcal, 40 g prot.'])
    p.click('#sec-snacks [data-a=mas-en]'); p.wait_for_selector('.menu'); p.screenshot(path=f'{CAP}/B-menu.png'); p.click('.menu [data-a=escribir]'); ok('el + de Snacks carga en Snacks', p.locator('[data-a=tipo][aria-pressed=true]').inner_text()=='Snacks')
    p.fill('#previa-texto','una banana'); p.click('[data-a=analizar]'); p.wait_for_selector('#editor'); p.click('[data-a=tipo][data-t=desayuno]'); p.click('[data-a=guardar]'); p.wait_for_selector('#sec-desayuno .chapa.ok'); ok('se puede cambiar de sección antes de guardar', sql('select tipo from comidas')=='desayuno')
    # repetir
    p.click('nav [data-a=ver-repetir]'); p.wait_for_selector('#repetir [data-a=repetir]'); t0=time.time(); p.click('#repetir [data-a=repetir]'); hasta(p,"document.querySelector('#aviso').innerText.includes('Guardado en Desayuno')"); ok('repetir con un toque', sql('select count(*) from comidas')=='2' and sql('select count(distinct id) from comida_alimentos')=='2', '%.1f s'%(time.time()-t0))
    p.click('[data-a=deshacer]'); hasta(p,"document.querySelector('#aviso').innerText.includes('la saqué')"); ok('deshacer lo repetido', sql('select count(*) from comidas where borrada_en is null')=='1')
    # receta
    p.click('nav [data-a=ver-repetir]'); p.click('[data-a=nueva-receta]'); p.fill('#re-nombre','Fideos con crema y pollo'); p.fill('#previa-texto','receta: 500 g de fideos, 200 ml de crema, 2 pechugas'); p.click('[data-a=analizar]'); p.wait_for_selector('#pl-rinde')
    for _ in range(3): p.click('[data-a=rinde-mas]')
    if p.locator('[data-a=tipo][aria-pressed=true]').count(): p.locator('[data-a=tipo][aria-pressed=true]').click()
    p.click('[data-a=tipo][data-t=almuerzo]'); tot=p.inner_text('#ed-total'); p.screenshot(path=f'{CAP}/C-receta.png'); p.click('[data-a=guardar-plato]'); p.wait_for_selector('#repetir .doble .lado'); ok('receta guardada con sus porciones', sql('select nombre,porciones,tipo from platos')=='Fideos con crema y pollo|4.00|almuerzo' and 'por porción' in tot, tot.split('\n')[0])
    p.screenshot(path=f'{CAP}/D-repetir.png'); p.click('[data-a=tipo-repetir][data-t=almuerzo]'); p.click('#repetir .fila:has-text("Fideos")'); p.wait_for_selector('#sec-almuerzo .chapa.ok'); g=sql("select string_agg(gramos::text,',' order by orden) from comida_alimentos a join comidas c on c.id=a.comida_id where c.nombre like 'Fideos%'"); ok('carga una porción, no la receta entera', g=='125.0,50.0,100.0', g)
    ok('la comida lleva el nombre del plato', 'Fideos con crema y pollo' in p.inner_text('#sec-almuerzo')); s=sumas(p); q=sql("select sum(a.kcal),sum(a.prot) from comida_alimentos a join comidas c on c.id=a.comida_id where c.borrada_en is null").split('|'); ok('las sumas siguen coincidiendo', [float(s['kcal']),float(s['prot'])]==[float(x) for x in q], q)
    p.click('nav [data-a=ver-repetir]'); p.click('[data-a=editar-plato]'); p.click('[data-a=borrar-plato]'); hasta(p,"document.querySelector('#aviso').innerText.includes('Plato borrado')"); p.click('[data-a=deshacer]'); hasta(p,"document.querySelector('#aviso').innerText.includes('Plato recuperado')"); ok('borrar plato y deshacer', sql('select count(*) from platos where borrado_en is null')=='1')
    p.click('#sec-almuerzo .fila'); p.click('[data-a=a-plato]'); p.fill('#pl-nombre','Mi almuerzo'); p.click('[data-a=guardar-plato]'); p.wait_for_selector('#repetir'); ok('guardar una comida como plato', sql("select count(*) from platos where nombre='Mi almuerzo'")=='1'); p.click('[data-a=cerrar-hoja]')
    # guardar con conexión lenta (la falla que marcaste)
    def mano(n,k='100'):
        p.click('nav [data-a=escribir]'); p.click('[data-a=a-mano]')
        for a,v in dict(nombre=n,gramos='100',kcal=k,prot='10',carb='10',gras='2').items(): p.fill(f'#form-mano [name={a}]',v)
        p.click('#form-mano button.principal'); p.wait_for_selector('.alimentos li')
    n0=int(sql('select count(*) from comidas')); ctl(demora=8000); mano('Lenta uno'); p.click('[data-a=guardar]'); p.wait_for_selector('.chapa.pend'); mano('Lenta dos'); t0=time.time(); p.click('[data-a=guardar]'); hasta(p,"!document.querySelector('#editor')"); dt=time.time()-t0
    ok('Guardar responde al toque aunque la anterior siga enviándose', dt<1, '%.2f s, antes 9,3 s'%dt); ctl(demora=0); hasta(p,"document.querySelectorAll('.chapa.pend').length===0",40000); ok('y las dos quedan guardadas una sola vez', int(sql('select count(*) from comidas'))==n0+2)
    p.click('nav [data-a=escribir]'); p.click('[data-a=a-mano]'); p.click('[data-a=ag-cerrar]'); p.click('[data-a=cancelar]')
    # exceso
    mano('Mucho','900'); p.locator('[data-gramos]').fill('400'); p.click('[data-a=guardar]'); p.wait_for_selector('#aviso-exceso'); ok('avisa arriba de 3.700 kcal', '3.700' in p.inner_text('#aviso-exceso')); p.screenshot(path=f'{CAP}/E-exceso.png'); c.close()
    # merienda baja: son las 17 y no cargaste casi nada
    sql('delete from comidas'); c,p=nuevo(b,17); p.goto(URL); entrar(p); p.wait_for_selector('#facil'); ok('a la merienda, si venís bajo, sugiere algo fácil', p.locator('#facil [data-a=facil]').count()==3, p.inner_text('#facil strong')); p.screenshot(path=f'{CAP}/F-merienda.png',full_page=True)
    sug=p.locator('.sec header .tenue').all_inner_texts(); ok('lo salteado se reparte entre merienda, snacks y cena', sug[0]==sug[1]=='Sin cargar' and '1.130' in sug[2] and '1.050' in sug[4], sug)
    p.click('#facil [data-a=facil] >> nth=0'); p.wait_for_selector('#editor'); p.click('[data-a=guardar]'); p.wait_for_selector('#sec-merienda .chapa.ok'); ok('el batido se guarda en merienda', sql("select tipo||sum(a.kcal) from comidas c join comida_alimentos a on a.comida_id=c.id group by tipo")=='merienda538' and p.locator('#facil').count()==0)
    # peso
    for d,k in ((21,'79.0'),(19,'79.2'),(14,'79.1'),(16,'79.1'),(3,'79.3'),(1,'79.2')): sql(f"insert into pesos(user_id,fecha,kg) select id, (now() at time zone 'UTC')::date-{d}, {k} from auth.users")
    p.click('[data-a=ajustes]'); p.fill('[name=kg]','79,4'); p.click('#form-peso button'); hasta(p,"document.querySelector('#aviso').innerText.includes('Peso guardado')"); p.screenshot(path=f'{CAP}/G-peso.png'); p.click('[data-a=cerrar-hoja]'); p.wait_for_selector('#ajuste'); ok('subís lento: propone +150 y espera tu confirmación', '490 a 528' in p.inner_text('#ajuste') and sql('select kcal from ajustes')=='3400', p.inner_text('#ajuste .tenue')); p.screenshot(path=f'{CAP}/H-ajuste.png')
    p.click('[data-a=aceptar-ajuste]'); hasta(p,"!document.querySelector('#ajuste')"); ok('al aceptar cambia la meta y no insiste', sql('select kcal,carb,kcal_min,kcal_max from ajustes')=='3550|528|3400|3700'); c.close()
    c,p=nuevo(b,22,color_scheme='dark'); p.goto(URL); entrar(p); p.wait_for_selector('#sin-lugar'); p.screenshot(path=f'{CAP}/I-noche.png',full_page=True); ok('de noche no pide recuperar todo en la cena', '1.100' in p.inner_text('#sec-cena header'), p.inner_text('#sec-cena header .tenue'))
    for w in (320,430):
        p.set_viewport_size({'width':w,'height':800}); ok(f'entra en {w} px', p.evaluate('document.documentElement.scrollWidth<=innerWidth')); p.click('nav [data-a=ver-repetir]'); ok(f'  Repetir en {w} px', p.evaluate("document.querySelector('#hoja').scrollWidth<=innerWidth")); p.screenshot(path=f'{CAP}/J-{w}.png'); p.click('[data-a=cerrar-hoja]')
    # ───── Aprende de tus correcciones ─────
    sql('delete from comidas; delete from analisis_uso'); c.close(); c,p=nuevo(b,14); p.goto(URL); entrar(p); vistos=[]
    for i in range(4):
        fotear(p); p.click('[data-a=analizar]'); p.wait_for_selector('#editor'); g=p.locator('.alimentos li').first.locator('[data-gramos]'); vistos.append(int(g.input_value())); g.fill('360'); p.click('[data-a=guardar]'); hasta(p,f"document.querySelectorAll('#sec-almuerzo .chapa.ok').length==={i+1}")
    ok('aprende: si siempre corregís el arroz de 240 a 360, cada vez arranca más cerca', vistos[0]==240 and vistos==sorted(vistos) and vistos[-1]>=300, vistos)
    ok('aprende sobre lo que dijo la IA, no sobre lo ya ajustado', sql("select string_agg(distinct i->>'gramos',',') from comidas, jsonb_array_elements(ia) i where i->>'nombre' like 'Arroz%'")=='240')
    ok('lo que no corregís queda igual', sql("select string_agg(distinct gramos::text,',') from comida_alimentos where nombre like 'Pechuga%'")=='180.0')
    b.close()
print('\nFALLAS:',mal if mal else 'ninguna'); sys.exit(bool(mal))

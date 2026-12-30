# Fase 2: guarda cada foto y aprende solo de las correcciones.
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
    b=pw.chromium.launch(); c,p=nuevo(b); p.goto(URL); entrar(p); arroz=lambda: p.locator('.alimentos li:has-text("Arroz")'); g=lambda: arroz().locator('[data-gramos]').input_value()
    def comida(gramos=None):
        n=int(sql('select count(*) from comidas')); fotear(p); p.click('[data-a=analizar]'); p.wait_for_selector('.alimentos li'); v=g(); chapa=arroz().locator('.aprendido').count()
        if gramos: arroz().locator('[data-gramos]').fill(str(gramos)); p.wait_for_timeout(500)
        p.click('[data-a=guardar]'); hasta(p,"!document.querySelector('#hoja:not([hidden])') && !document.querySelector('.chapa.pend')"); 
        for _ in range(40):
            if int(sql('select count(*) from comidas'))==n+1: break
            p.wait_for_timeout(100)
        return float(v.replace(',','.')),chapa
    r=[comida(360),comida(360),comida(360),comida()]; v=[x[0] for x in r]
    ok('siempre lo subís a 360: cada foto arranca más cerca',v[0]==265 and v[0]<v[1]<v[2]<v[3]<=360,v); ok('avisa que lo ajustó',[x[1] for x in r]==[0,1,1,1],r)
    fotear(p); p.click('[data-a=analizar]'); p.wait_for_selector('.alimentos li'); p.locator('.alimentos').scroll_into_view_if_needed(); p.screenshot(path=f'{CAP}/a1-aprendido.png'); p.click('[data-a=cancelar]'); p.wait_for_timeout(300)
    ok('los otros alimentos no cambian',sql("select count(distinct gramos) from comida_alimentos where nombre like 'Pechuga%'")=='1')
    ok('guarda una foto por comida, con buen tamaño',sql("select count(*)||'|'||(min(octet_length(imagen))>3000)||'|'||(max(octet_length(imagen))<400000)||'|'||bool_and(encode(substring(imagen from 1 for 2),'hex')='ffd8') from fotos_comida")=='4|true|true|true',sql("select count(*)||'|'||min(octet_length(imagen))||'|'||max(octet_length(imagen)) from fotos_comida"))
    ok('guarda lo que dijo la IA sin el ajuste',sql("select string_agg(distinct i->>'gramos',',') from comidas c, jsonb_array_elements(ia) i where i->>'nombre' like 'Arroz%'")=='265',sql("select string_agg(distinct i->>'gramos',',') from comidas c, jsonb_array_elements(ia) i where i->>'nombre' like 'Arroz%'"))
    # si dejás de corregirlo, el ajuste se va solo
    sql("delete from fotos_comida; update comidas set ia=jsonb_set(ia,'{0,gramos}',to_jsonb((select gramos from comida_alimentos a where a.comida_id=comidas.id and a.nombre like 'Arroz%')))"); v=comida()[0]; ok('si las últimas estaban bien, no ajusta nada',v==265,v)
    # sin conexión: la foto viaja igual cuando vuelve
    sql('delete from fotos_comida'); fotear(p); c.set_offline(True); p.click('[data-a=dejar-pendiente]'); hasta(p,"document.querySelector('.chapa.pend')"); c.set_offline(False); hasta(p,"document.querySelector('.chapa.rev')",60000); ok('pendiente: guarda la foto y lo que dijo la IA',sql('select count(*) from fotos_comida')=='1' and sql("select count(*) from comidas where revisar and ia is not null")=='1')
    ok('una comida sin revisar no enseña nada',"360" not in sql("select pistas((select id from auth.users limit 1))") and sql("select count(*) from comidas where revisar")=='1')
    p.click('.lista .fila:has(.chapa.rev)'); p.wait_for_selector('#editor'); p.click('[data-a=guardar]'); p.wait_for_timeout(800); ok('al revisarla no se pierde lo que dijo la IA',sql("select count(*) from comidas where ia is null")=='0')
    b.close()
# una foto rota no impide guardar
import uuid
def como(rol,q,claims='{}'): return subprocess.run(['psql','-h','/tmp/pgc','-p','5544','-U','postgres','-d','comidas','-At','-c',f"set role {rol}; set request.jwt.claims='{claims}'; {q}"],capture_output=True,text=True)
u=sql('select id from auth.users limit 1'); i=str(uuid.uuid4()); mala=json.dumps(dict(id=i,momento='2026-12-30T12:00:00Z',fecha='2026-12-30',hora='09:00',zona='x',version=1,foto_ia='data:image/jpeg;base64,***',alimentos=[dict(id=str(uuid.uuid4()),nombre='Arroz',gramos=100,fuente='estimado',kcal_100=130,prot_100=2,carb_100=28,gras_100=0)]))
como('authenticated',f"select guardar_comida('{mala}')",json.dumps(dict(sub=u))); ok('una foto rota no impide guardar la comida',sql(f"select count(*)||'|'||(select count(*) from fotos_comida where comida_id='{i}') from comidas where id='{i}'")=='1|0')
# permisos
def como(rol,q,claims='{}'): return subprocess.run(['psql','-h','/tmp/pgc','-p','5544','-U','postgres','-d','comidas','-At','-c',f"set role {rol}; set request.jwt.claims='{claims}'; {q}"],capture_output=True,text=True)
ok('sin sesión no se ven las fotos','denied' in como('anon','select * from fotos_comida').stderr); ok('otro usuario no ve fotos',como('authenticated','select count(*) from fotos_comida','{"sub":"99999999-9999-9999-9999-999999999999"}').stdout.strip().splitlines()[-1]=='0'); ok('nadie las borra ni lee lo aprendido desde el teléfono','denied' in como('authenticated','delete from fotos_comida').stderr and 'denied' in como('authenticated',"select pistas('99999999-9999-9999-9999-999999999999')").stderr)
print('FALLAS:',mal or 'ninguna'); sys.exit(1 if mal else 0)

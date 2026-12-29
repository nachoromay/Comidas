-- Secciones del día, metas nuevas, platos guardados y peso.
alter table public.comidas add column tipo text not null default 'snacks' check (tipo in ('desayuno','almuerzo','merienda','snacks','cena'));
alter table public.comidas alter column tipo drop default;
alter table public.comidas add column nombre text check (length(nombre) between 1 and 80);   -- nombre del plato, si vino de uno guardado

alter table public.ajustes
  add column kcal int not null default 3400 check (kcal between 1500 and 7000),
  add column prot int not null default 160 check (prot between 40 and 400),
  add column carb int not null default 490 check (carb between 50 and 1200),
  add column gras int not null default 90 check (gras between 20 and 300),
  add column gras_min int not null default 65 check (gras_min between 10 and 300),
  add column ajustado_en date;
alter table public.ajustes alter column kcal_min set default 3250, alter column kcal_max set default 3550,
  alter column prot_min set default 140, alter column prot_max set default 160;
update public.ajustes set kcal_min = 3250, kcal_max = 3550, prot_min = 140, prot_max = 160, actualizado_en = now();
alter table public.ajustes add check (gras_min <= gras and prot_min <= prot);

create table public.platos (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  nombre text not null check (length(nombre) between 1 and 80),
  tipo text check (tipo in ('desayuno','almuerzo','merienda','snacks','cena')),
  porciones numeric(5,2) not null default 1 check (porciones between 0.25 and 50),
  alimentos jsonb not null check (jsonb_typeof(alimentos) = 'array' and jsonb_array_length(alimentos) between 1 and 40),
  foto text check (foto is null or (foto like 'data:image/jpeg;base64,%' and length(foto) <= 150000)),
  borrado_en timestamptz,
  version bigint not null check (version > 0),
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now()
);
create index platos_user on public.platos (user_id);

create table public.pesos (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  fecha date not null,
  kg numeric(4,1) not null check (kg between 30 and 250),
  actualizado_en timestamptz not null default now(),
  primary key (user_id, fecha)
);

alter table public.platos enable row level security;
alter table public.pesos enable row level security;
create policy platos_leer on public.platos for select to authenticated using (user_id = (select auth.uid()));
create policy platos_crear on public.platos for insert to authenticated with check (user_id = (select auth.uid()));
create policy platos_editar on public.platos for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy pesos_leer on public.pesos for select to authenticated using (user_id = (select auth.uid()));
create policy pesos_crear on public.pesos for insert to authenticated with check (user_id = (select auth.uid()));
create policy pesos_editar on public.pesos for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy pesos_quitar on public.pesos for delete to authenticated using (user_id = (select auth.uid()));
revoke all on public.platos, public.pesos from anon, authenticated;
grant select, insert, update on public.platos to authenticated;
grant select, insert, update, delete on public.pesos to authenticated;
grant all on public.platos, public.pesos to service_role;

create or replace function interno.comida_json(c public.comidas) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object(
    'id', c.id, 'tipo', c.tipo, 'nombre', c.nombre, 'momento', c.momento, 'fecha', c.fecha, 'hora', to_char(c.hora,'HH24:MI'), 'zona', c.zona,
    'nota', c.nota, 'foto', c.foto, 'revisar', c.revisar, 'borrada_en', c.borrada_en, 'version', c.version,
    'alimentos', coalesce((select jsonb_agg(jsonb_build_object(
        'id',a.id,'nombre',a.nombre,'cantidad',a.cantidad,'medida',a.medida,'gramos',a.gramos,'estado',a.estado,
        'fuente',a.fuente,'usda_id',a.usda_id,'usda_nombre',a.usda_nombre,'confianza',a.confianza,
        'kcal_100',a.kcal_100,'prot_100',a.prot_100,'carb_100',a.carb_100,'gras_100',a.gras_100,
        'kcal',a.kcal,'prot',a.prot,'carb',a.carb,'gras',a.gras) order by a.orden)
      from public.comida_alimentos a where a.comida_id = c.id), '[]'::jsonb));
$$;

create or replace function public.guardar_comida(p jsonb) returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare v_user uuid := auth.uid(); v_id uuid := (p->>'id')::uuid; v_filas int; v_c public.comidas; v_hora time := (p->>'hora')::time;
  v_tipo text := coalesce(p->>'tipo', case when v_hora < '04:00' then 'snacks' when v_hora < '12:30' then 'desayuno' when v_hora < '16:30' then 'almuerzo' when v_hora < '20:00' then 'merienda' else 'cena' end);
begin
  if v_user is null then raise exception 'Sin sesión' using errcode = '42501'; end if;
  if jsonb_typeof(p->'alimentos') <> 'array' or jsonb_array_length(p->'alimentos') not between 1 and 40 then
    raise exception 'La comida tiene que tener entre 1 y 40 alimentos' using errcode = '22023'; end if;

  insert into public.comidas as c (id,user_id,tipo,nombre,momento,fecha,hora,zona,nota,foto,revisar,borrada_en,version)
  values (v_id, v_user, v_tipo, nullif(p->>'nombre',''), (p->>'momento')::timestamptz, (p->>'fecha')::date, v_hora, p->>'zona',
          coalesce(p->>'nota',''), p->>'foto', coalesce((p->>'revisar')::boolean,false),
          (p->>'borrada_en')::timestamptz, (p->>'version')::bigint)
  on conflict (id) do update set tipo=excluded.tipo, nombre=excluded.nombre, momento=excluded.momento, fecha=excluded.fecha, hora=excluded.hora, zona=excluded.zona,
     nota=excluded.nota, foto=excluded.foto, revisar=excluded.revisar, borrada_en=excluded.borrada_en,
     version=excluded.version, actualizada_en=now()
   where c.version < excluded.version;            -- un reintento viejo no pisa algo más nuevo
  get diagnostics v_filas = row_count;

  if v_filas = 1 then
    delete from public.comida_alimentos where comida_id = v_id;
    insert into public.comida_alimentos (id,comida_id,user_id,orden,nombre,cantidad,medida,gramos,estado,fuente,usda_id,usda_nombre,confianza,kcal_100,prot_100,carb_100,gras_100)
    select (a->>'id')::uuid, v_id, v_user, n, a->>'nombre', coalesce((a->>'cantidad')::numeric,1), coalesce(a->>'medida','porción'),
           (a->>'gramos')::numeric, coalesce(a->>'estado',''), a->>'fuente', (a->>'usda_id')::int, a->>'usda_nombre',
           coalesce(a->>'confianza','media'), (a->>'kcal_100')::numeric, (a->>'prot_100')::numeric, (a->>'carb_100')::numeric, (a->>'gras_100')::numeric
      from jsonb_array_elements(p->'alimentos') with ordinality as t(a,n);
  end if;

  select * into v_c from public.comidas where id = v_id;
  if not found then raise exception 'No se pudo confirmar el guardado' using errcode = 'P0002'; end if;
  return interno.comida_json(v_c);
end $$;

create or replace function public.leer_dia(p_fecha date) returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare v_user uuid := auth.uid();
begin
  if v_user is null then raise exception 'Sin sesión' using errcode = '42501'; end if;
  insert into public.ajustes(user_id) values (v_user) on conflict do nothing;
  return jsonb_build_object(
    'ajustes', (select to_jsonb(x) - 'user_id' - 'actualizado_en' from public.ajustes x where x.user_id = v_user),
    'comidas', coalesce((select jsonb_agg(interno.comida_json(c) order by c.momento desc) from public.comidas c
                where c.user_id = v_user and c.borrada_en is null and (c.fecha = p_fecha or c.revisar)), '[]'::jsonb),
    'totales', (select jsonb_build_object('kcal',coalesce(sum(a.kcal),0),'prot',coalesce(sum(a.prot),0),'carb',coalesce(sum(a.carb),0),'gras',coalesce(sum(a.gras),0))
                from public.comidas c join public.comida_alimentos a on a.comida_id = c.id
                where c.user_id = v_user and c.borrada_en is null and c.fecha = p_fecha),
    'platos', coalesce((select jsonb_agg(to_jsonb(x) - 'user_id' - 'borrado_en' - 'creado_en' - 'actualizado_en' order by lower(x.nombre))
                from public.platos x where x.user_id = v_user and x.borrado_en is null), '[]'::jsonb),
    -- Lo que más repetís: mismas comidas (mismos alimentos) en los últimos 60 días.
    'recientes', coalesce((select jsonb_agg(interno.comida_json(c) || jsonb_build_object('veces', r.veces) order by r.veces desc, c.momento desc)
                from (select (array_agg(f.id order by f.momento desc))[1] id, count(*) veces, max(f.momento) ult
                      from (select c.id, c.tipo, c.momento, (select string_agg(lower(a.nombre),'|' order by lower(a.nombre)) from public.comida_alimentos a where a.comida_id = c.id) firma
                            from public.comidas c where c.user_id = v_user and c.borrada_en is null and not c.revisar and c.fecha > p_fecha - 60) f
                      group by f.tipo, f.firma order by veces desc, ult desc limit 20) r
                join public.comidas c on c.id = r.id), '[]'::jsonb),
    'pesos', coalesce((select jsonb_agg(jsonb_build_object('fecha',x.fecha,'kg',x.kg) order by x.fecha desc) from public.pesos x
                where x.user_id = v_user and x.fecha > p_fecha - 60), '[]'::jsonb));
end $$;

drop function public.guardar_ajustes(int,int,int,int);
create function public.guardar_metas(p jsonb) returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare v_user uuid := auth.uid(); v public.ajustes; k int := (p->>'kcal')::int;
begin
  if v_user is null then raise exception 'Sin sesión' using errcode = '42501'; end if;
  insert into public.ajustes(user_id) values (v_user) on conflict do nothing;
  update public.ajustes set kcal = k, kcal_min = k - 150, kcal_max = k + 150, prot = (p->>'prot')::int, prot_max = (p->>'prot')::int, prot_min = (p->>'prot_min')::int,
    carb = (p->>'carb')::int, gras = (p->>'gras')::int, gras_min = (p->>'gras_min')::int,
    ajustado_en = coalesce((p->>'ajustado_en')::date, ajustado_en), actualizado_en = now()
  where user_id = v_user returning * into v;
  return to_jsonb(v) - 'user_id' - 'actualizado_en';
end $$;

create function public.guardar_plato(p jsonb) returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare v_user uuid := auth.uid(); v public.platos; v_id uuid := (p->>'id')::uuid;
begin
  if v_user is null then raise exception 'Sin sesión' using errcode = '42501'; end if;
  if exists (select 1 from jsonb_array_elements(p->'alimentos') a where coalesce(a->>'nombre','') = '' or a->>'fuente' not in ('usda','estimado','manual')
      or not coalesce((a->>'gramos')::numeric between 0 and 20000 and (a->>'cantidad')::numeric > 0 and (a->>'kcal_100')::numeric between 0 and 950
        and (a->>'prot_100')::numeric between 0 and 100 and (a->>'carb_100')::numeric between 0 and 100 and (a->>'gras_100')::numeric between 0 and 100, false)) then
    raise exception 'Hay un ingrediente con valores imposibles' using errcode = '22023'; end if;
  insert into public.platos as x (id,user_id,nombre,tipo,porciones,alimentos,foto,borrado_en,version)
  values (v_id, v_user, p->>'nombre', p->>'tipo', (p->>'porciones')::numeric, p->'alimentos', p->>'foto', (p->>'borrado_en')::timestamptz, (p->>'version')::bigint)
  on conflict (id) do update set nombre=excluded.nombre, tipo=excluded.tipo, porciones=excluded.porciones, alimentos=excluded.alimentos, foto=excluded.foto,
    borrado_en=excluded.borrado_en, version=excluded.version, actualizado_en=now() where x.version < excluded.version;
  select * into v from public.platos where id = v_id;
  if not found then raise exception 'No se pudo confirmar el guardado' using errcode = 'P0002'; end if;
  return to_jsonb(v) - 'user_id' - 'creado_en' - 'actualizado_en';
end $$;

-- Un peso por día. Con kg vacío, lo quita.
create function public.guardar_peso(p_fecha date, p_kg numeric) returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare v_user uuid := auth.uid();
begin
  if v_user is null then raise exception 'Sin sesión' using errcode = '42501'; end if;
  if p_kg is null then delete from public.pesos where user_id = v_user and fecha = p_fecha;
  else insert into public.pesos(user_id,fecha,kg) values (v_user,p_fecha,p_kg) on conflict (user_id,fecha) do update set kg = excluded.kg, actualizado_en = now(); end if;
  return coalesce((select jsonb_agg(jsonb_build_object('fecha',x.fecha,'kg',x.kg) order by x.fecha desc) from public.pesos x where x.user_id = v_user and x.fecha > p_fecha - 60), '[]'::jsonb);
end $$;

create or replace function public.exportar() returns jsonb
language plpgsql stable security invoker set search_path = '' as $$
declare v_user uuid := auth.uid();
begin
  if v_user is null then raise exception 'Sin sesión' using errcode = '42501'; end if;
  return jsonb_build_object('app','Comidas','formato',2,'exportado_en',now(),
    'ajustes',(select to_jsonb(x) - 'user_id' from public.ajustes x where x.user_id = v_user),
    'platos',coalesce((select jsonb_agg(to_jsonb(x) - 'user_id' order by x.nombre) from public.platos x where x.user_id = v_user and x.borrado_en is null),'[]'::jsonb),
    'pesos',coalesce((select jsonb_agg(jsonb_build_object('fecha',x.fecha,'kg',x.kg) order by x.fecha) from public.pesos x where x.user_id = v_user),'[]'::jsonb),
    'comidas',coalesce((select jsonb_agg(interno.comida_json(c) order by c.momento) from public.comidas c where c.user_id = v_user and c.borrada_en is null),'[]'::jsonb));
end $$;

revoke execute on function public.guardar_metas(jsonb), public.guardar_plato(jsonb), public.guardar_peso(date,numeric) from public, anon;
grant execute on function public.guardar_metas(jsonb), public.guardar_plato(jsonb), public.guardar_peso(date,numeric) to authenticated, service_role;

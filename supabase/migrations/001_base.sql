-- Comidas: tablas, permisos y funciones de la fase 1.
create schema if not exists interno;
revoke all on schema interno from public;

-- ───────────── Tablas ─────────────
create table public.ajustes (
  user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  kcal_min int not null default 3400 check (kcal_min between 500 and 10000),
  kcal_max int not null default 3800 check (kcal_max between 500 and 10000),
  prot_min int not null default 130 check (prot_min between 10 and 500),
  prot_max int not null default 150 check (prot_max between 10 and 500),
  actualizado_en timestamptz not null default now(),
  check (kcal_min <= kcal_max and prot_min <= prot_max)
);

create table public.comidas (
  id uuid primary key,                       -- lo genera el teléfono: evita duplicados al reintentar
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  momento timestamptz not null,
  fecha date not null,                       -- fecha y hora locales del teléfono
  hora time not null,
  zona text not null check (length(zona) <= 64),
  nota text not null default '' check (length(nota) <= 500),
  foto text check (foto is null or (foto like 'data:image/jpeg;base64,%' and length(foto) <= 150000)),
  revisar boolean not null default false,    -- analizada sola al volver la conexión, falta que la mires
  borrada_en timestamptz,                    -- borrar es reversible: la fila nunca se elimina
  version bigint not null check (version > 0),
  creada_en timestamptz not null default now(),
  actualizada_en timestamptz not null default now()
);
create index comidas_dia on public.comidas (user_id, fecha) where borrada_en is null;

create table public.comida_alimentos (
  id uuid primary key,
  comida_id uuid not null references public.comidas(id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  orden int not null,
  nombre text not null check (length(nombre) between 1 and 120),
  cantidad numeric(7,2) not null default 1 check (cantidad > 0),
  medida text not null default 'porción' check (length(medida) <= 60),
  gramos numeric(6,1) not null check (gramos >= 0 and gramos <= 5000),
  estado text not null default '' check (estado in ('crudo','cocido','')),
  fuente text not null check (fuente in ('usda','estimado','manual')),
  usda_id int,
  usda_nombre text check (length(usda_nombre) <= 300),
  confianza text not null default 'media' check (confianza in ('alta','media','baja')),
  kcal_100 numeric(5,1) not null check (kcal_100 between 0 and 950),
  prot_100 numeric(5,2) not null check (prot_100 between 0 and 100),
  carb_100 numeric(5,2) not null check (carb_100 between 0 and 100),
  gras_100 numeric(5,2) not null check (gras_100 between 0 and 100),
  -- La base calcula los totales por alimento: gramos × valor cada 100 g.
  kcal numeric(7,0) generated always as (round(gramos * kcal_100 / 100, 0)) stored,
  prot numeric(7,1) generated always as (round(gramos * prot_100 / 100, 1)) stored,
  carb numeric(7,1) generated always as (round(gramos * carb_100 / 100, 1)) stored,
  gras numeric(7,1) generated always as (round(gramos * gras_100 / 100, 1)) stored,
  check (fuente <> 'usda' or usda_id is not null)
);
create index comida_alimentos_comida on public.comida_alimentos (comida_id);
create index comida_alimentos_user on public.comida_alimentos (user_id);

create table public.usda (
  fdc_id int primary key,
  nombre text not null,
  tipo text not null,
  estado text not null check (estado in ('crudo','cocido','')),
  kcal numeric(5,1) not null,
  prot numeric(5,2) not null,
  carb numeric(5,2) not null,
  gras numeric(5,2) not null,
  busqueda tsvector generated always as (to_tsvector('english'::regconfig, nombre)) stored
);
create index usda_busqueda on public.usda using gin (busqueda);

create table public.analisis_uso (
  user_id uuid not null references auth.users(id) on delete cascade,
  dia date not null,
  cantidad int not null default 0 check (cantidad >= 0),
  primary key (user_id, dia)
);

-- ───────────── RLS: cada fila solo la ve su dueño ─────────────
alter table public.ajustes enable row level security;
alter table public.comidas enable row level security;
alter table public.comida_alimentos enable row level security;
alter table public.usda enable row level security;
alter table public.analisis_uso enable row level security;

create policy ajustes_leer on public.ajustes for select to authenticated using (user_id = (select auth.uid()));
create policy ajustes_crear on public.ajustes for insert to authenticated with check (user_id = (select auth.uid()));
create policy ajustes_editar on public.ajustes for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy comidas_leer on public.comidas for select to authenticated using (user_id = (select auth.uid()));
create policy comidas_crear on public.comidas for insert to authenticated with check (user_id = (select auth.uid()));
create policy comidas_editar on public.comidas for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy alimentos_leer on public.comida_alimentos for select to authenticated using (user_id = (select auth.uid()));
create policy alimentos_crear on public.comida_alimentos for insert to authenticated
  with check (user_id = (select auth.uid()) and exists (select 1 from public.comidas c where c.id = comida_id and c.user_id = (select auth.uid())));
create policy alimentos_reemplazar on public.comida_alimentos for delete to authenticated using (user_id = (select auth.uid()));
create policy usda_leer on public.usda for select to authenticated using (true);
create policy uso_leer on public.analisis_uso for select to authenticated using (user_id = (select auth.uid()));

-- Sin sesión (anon) no hay permiso sobre nada, además de RLS.
revoke all on public.ajustes, public.comidas, public.comida_alimentos, public.usda, public.analisis_uso from anon, authenticated;
grant select, insert, update on public.ajustes to authenticated;
grant select, insert, update on public.comidas to authenticated;       -- sin DELETE: una comida nunca se elimina
grant select, insert, delete on public.comida_alimentos to authenticated;
grant select on public.usda, public.analisis_uso to authenticated;
grant all on public.ajustes, public.comidas, public.comida_alimentos, public.usda, public.analisis_uso to service_role;

-- ───────────── Funciones que usa la app ─────────────
create function interno.comida_json(c public.comidas) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object(
    'id', c.id, 'momento', c.momento, 'fecha', c.fecha, 'hora', to_char(c.hora,'HH24:MI'), 'zona', c.zona,
    'nota', c.nota, 'foto', c.foto, 'revisar', c.revisar, 'borrada_en', c.borrada_en, 'version', c.version,
    'alimentos', coalesce((select jsonb_agg(jsonb_build_object(
        'id',a.id,'nombre',a.nombre,'cantidad',a.cantidad,'medida',a.medida,'gramos',a.gramos,'estado',a.estado,
        'fuente',a.fuente,'usda_id',a.usda_id,'usda_nombre',a.usda_nombre,'confianza',a.confianza,
        'kcal_100',a.kcal_100,'prot_100',a.prot_100,'carb_100',a.carb_100,'gras_100',a.gras_100,
        'kcal',a.kcal,'prot',a.prot,'carb',a.carb,'gras',a.gras) order by a.orden)
      from public.comida_alimentos a where a.comida_id = c.id), '[]'::jsonb));
$$;

-- Guarda una comida completa en una sola transacción. Repetir el mismo envío no duplica nada.
create function public.guardar_comida(p jsonb) returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare v_user uuid := auth.uid(); v_id uuid := (p->>'id')::uuid; v_filas int; v_c public.comidas;
begin
  if v_user is null then raise exception 'Sin sesión' using errcode = '42501'; end if;
  if jsonb_typeof(p->'alimentos') <> 'array' or jsonb_array_length(p->'alimentos') not between 1 and 40 then
    raise exception 'La comida tiene que tener entre 1 y 40 alimentos' using errcode = '22023'; end if;

  insert into public.comidas as c (id,user_id,momento,fecha,hora,zona,nota,foto,revisar,borrada_en,version)
  values (v_id, v_user, (p->>'momento')::timestamptz, (p->>'fecha')::date, (p->>'hora')::time, p->>'zona',
          coalesce(p->>'nota',''), p->>'foto', coalesce((p->>'revisar')::boolean,false),
          (p->>'borrada_en')::timestamptz, (p->>'version')::bigint)
  on conflict (id) do update set momento=excluded.momento, fecha=excluded.fecha, hora=excluded.hora, zona=excluded.zona,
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

-- Todo lo que necesita la pantalla Hoy: metas, comidas del día, las que falta revisar y la suma hecha por la base.
create function public.leer_dia(p_fecha date) returns jsonb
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
                where c.user_id = v_user and c.borrada_en is null and c.fecha = p_fecha));
end $$;

create function public.guardar_ajustes(p_kcal_min int, p_kcal_max int, p_prot_min int, p_prot_max int) returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare v_user uuid := auth.uid(); v public.ajustes;
begin
  if v_user is null then raise exception 'Sin sesión' using errcode = '42501'; end if;
  insert into public.ajustes(user_id,kcal_min,kcal_max,prot_min,prot_max) values (v_user,p_kcal_min,p_kcal_max,p_prot_min,p_prot_max)
  on conflict (user_id) do update set kcal_min=excluded.kcal_min,kcal_max=excluded.kcal_max,prot_min=excluded.prot_min,prot_max=excluded.prot_max,actualizado_en=now()
  returning * into v;
  return to_jsonb(v) - 'user_id' - 'actualizado_en';
end $$;

create function public.exportar() returns jsonb
language plpgsql stable security invoker set search_path = '' as $$
declare v_user uuid := auth.uid();
begin
  if v_user is null then raise exception 'Sin sesión' using errcode = '42501'; end if;
  return jsonb_build_object('app','Comidas','formato',1,'exportado_en',now(),
    'ajustes',(select to_jsonb(x) - 'user_id' from public.ajustes x where x.user_id = v_user),
    'comidas',coalesce((select jsonb_agg(interno.comida_json(c) order by c.momento) from public.comidas c where c.user_id = v_user and c.borrada_en is null),'[]'::jsonb));
end $$;

-- ───────────── Funciones solo para el servidor ─────────────
-- Tope de 20 análisis por día (día de España). Devuelve cuántos quedan, o -1 si ya no hay.
create function public.usar_analisis(p_user uuid, p_tope int default 20) returns int
language plpgsql security invoker set search_path = '' as $$
declare v int;
begin
  insert into public.analisis_uso as u (user_id,dia,cantidad) values (p_user,(now() at time zone 'Europe/Madrid')::date,1)
  on conflict (user_id,dia) do update set cantidad = u.cantidad + 1 where u.cantidad < p_tope
  returning cantidad into v;
  if v is null then return -1; end if;
  return p_tope - v;
end $$;

create function public.devolver_analisis(p_user uuid) returns void
language sql security invoker set search_path = '' as $$
  update public.analisis_uso set cantidad = greatest(cantidad - 1, 0) where user_id = p_user and dia = (now() at time zone 'Europe/Madrid')::date;
$$;

-- Candidatos de USDA para un nombre en inglés, los que comparten más palabras primero.
create function public.buscar_usda(p_consulta text) returns table (fdc_id int, nombre text, estado text, kcal numeric, prot numeric, carb numeric, gras numeric)
language sql stable security invoker set search_path = '' as $$
  with q as (select array_agg(distinct l.lexeme) as lex from unnest(to_tsvector('english'::regconfig, left(p_consulta,200))) l),
  t as (select string_agg(quote_literal(x),' | ')::tsquery as alguna from q, unnest(q.lex) x)
  select u.fdc_id,u.nombre,u.estado,u.kcal,u.prot,u.carb,u.gras
  from public.usda u, q, t
  where u.busqueda @@ t.alguna
  order by (select count(*) from unnest(q.lex) x where u.busqueda @@ quote_literal(x)::tsquery) desc, length(u.nombre), u.fdc_id
  limit 60;
$$;

revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function public.guardar_comida(jsonb), public.leer_dia(date), public.guardar_ajustes(int,int,int,int), public.exportar() to authenticated, service_role;
grant execute on function public.usar_analisis(uuid,int), public.devolver_analisis(uuid), public.buscar_usda(text) to service_role;
grant usage on schema interno to authenticated, service_role;
revoke execute on all functions in schema interno from public;
grant execute on function interno.comida_json(public.comidas) to authenticated, service_role;
alter default privileges in schema public revoke execute on functions from public, anon, authenticated;

-- ───────────── Un solo usuario: después del primero, los registros quedan cerrados ─────────────
create function interno.un_solo_usuario() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from auth.users) then raise exception 'Los registros están cerrados' using errcode = '42501'; end if;
  return new;
end $$;
revoke execute on function interno.un_solo_usuario() from public, anon, authenticated;
create trigger un_solo_usuario before insert on auth.users for each row execute function interno.un_solo_usuario();

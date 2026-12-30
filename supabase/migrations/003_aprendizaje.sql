-- La app aprende de tus fotos y tus correcciones. Solo agrega: no borra ni cambia nada de lo que ya hay.
-- 1) Lo que dijo la IA, para compararlo con lo que dejaste vos: [{id, nombre, usda_id, gramos}]
alter table public.comidas add column ia jsonb check (ia is null or (jsonb_typeof(ia) = 'array' and jsonb_array_length(ia) <= 40));

-- 2) La foto de cada comida con buen tamaño (unos 60 KB). La miniatura de la pantalla sigue aparte.
create table public.fotos_comida (
  comida_id uuid primary key references public.comidas(id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  imagen bytea not null check (octet_length(imagen) between 100 and 400000),
  creada_en timestamptz not null default now()
);
create index fotos_comida_user on public.fotos_comida (user_id, creada_en desc);
alter table public.fotos_comida enable row level security;
create policy fotos_leer on public.fotos_comida for select to authenticated using (user_id = (select auth.uid()));
create policy fotos_crear on public.fotos_comida for insert to authenticated
  with check (user_id = (select auth.uid()) and exists (select 1 from public.comidas c where c.id = comida_id and c.user_id = (select auth.uid())));
revoke all on public.fotos_comida from public, anon, authenticated;
grant select, insert on public.fotos_comida to authenticated;      -- sin UPDATE ni DELETE
grant select on public.fotos_comida, public.comidas, public.comida_alimentos to service_role;

create or replace function public.guardar_comida(p jsonb) returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare v_user uuid := auth.uid(); v_id uuid := (p->>'id')::uuid; v_filas int; v_c public.comidas; v_hora time := (p->>'hora')::time;
  v_tipo text := coalesce(p->>'tipo', case when v_hora < '04:00' then 'snacks' when v_hora < '12:30' then 'desayuno' when v_hora < '16:30' then 'almuerzo' when v_hora < '20:00' then 'merienda' else 'cena' end);
begin
  if v_user is null then raise exception 'Sin sesión' using errcode = '42501'; end if;
  if jsonb_typeof(p->'alimentos') <> 'array' or jsonb_array_length(p->'alimentos') not between 1 and 40 then
    raise exception 'La comida tiene que tener entre 1 y 40 alimentos' using errcode = '22023'; end if;

  insert into public.comidas as c (id,user_id,tipo,nombre,momento,fecha,hora,zona,nota,foto,revisar,borrada_en,version,ia)
  values (v_id, v_user, v_tipo, nullif(p->>'nombre',''), (p->>'momento')::timestamptz, (p->>'fecha')::date, v_hora, p->>'zona',
          coalesce(p->>'nota',''), p->>'foto', coalesce((p->>'revisar')::boolean,false),
          (p->>'borrada_en')::timestamptz, (p->>'version')::bigint, nullif(p->'ia','null'::jsonb))
  on conflict (id) do update set tipo=excluded.tipo, nombre=excluded.nombre, momento=excluded.momento, fecha=excluded.fecha, hora=excluded.hora, zona=excluded.zona,
     nota=excluded.nota, foto=excluded.foto, revisar=excluded.revisar, borrada_en=excluded.borrada_en,
     version=excluded.version, ia=coalesce(excluded.ia, c.ia), actualizada_en=now()
   where c.version < excluded.version;            -- un reintento viejo no pisa algo más nuevo
  get diagnostics v_filas = row_count;

  if v_filas = 1 then
    delete from public.comida_alimentos where comida_id = v_id;
    insert into public.comida_alimentos (id,comida_id,user_id,orden,nombre,cantidad,medida,gramos,estado,fuente,usda_id,usda_nombre,confianza,kcal_100,prot_100,carb_100,gras_100)
    select (a->>'id')::uuid, v_id, v_user, n, a->>'nombre', coalesce((a->>'cantidad')::numeric,1), coalesce(a->>'medida','porción'),
           (a->>'gramos')::numeric, coalesce(a->>'estado',''), a->>'fuente', (a->>'usda_id')::int, a->>'usda_nombre',
           coalesce(a->>'confianza','media'), (a->>'kcal_100')::numeric, (a->>'prot_100')::numeric, (a->>'carb_100')::numeric, (a->>'gras_100')::numeric
      from jsonb_array_elements(p->'alimentos') with ordinality as t(a,n);
    if p->>'foto_ia' like 'data:image/jpeg;base64,%' then
      begin   -- una foto rota nunca impide guardar la comida
        insert into public.fotos_comida (comida_id, user_id, imagen) values (v_id, v_user, decode(split_part(p->>'foto_ia', ',', 2), 'base64')) on conflict (comida_id) do nothing;
      exception when others then raise warning 'foto no guardada: %', sqlerrm;
      end;
    end if;
  end if;

  select * into v_c from public.comidas where id = v_id;
  if not found then raise exception 'No se pudo confirmar el guardado' using errcode = 'P0002'; end if;
  return interno.comida_json(v_c);
end $$;

-- 3) Cuánto corregís cada alimento respecto de lo que dijo la IA (en logaritmo: 0 = lo dejaste igual). Solo para el servidor.
create function public.pistas(p_user uuid) returns jsonb
language sql stable security invoker set search_path = '' as $$
  with pares as (
    select lower(i->>'nombre') nombre, (i->>'usda_id')::int usda_id, round(ln(a.gramos / (i->>'gramos')::numeric), 3) d, c.momento,
           row_number() over (partition by lower(i->>'nombre'), i->>'usda_id' order by c.momento desc) n
    from public.comidas c cross join lateral jsonb_array_elements(c.ia) i
    join public.comida_alimentos a on a.comida_id = c.id and a.id = (i->>'id')::uuid
    where c.user_id = p_user and c.ia is not null and c.borrada_en is null and not c.revisar and c.momento > now() - interval '180 days'
      and (i->>'gramos')::numeric > 0 and a.gramos > 0)
  select coalesce(jsonb_agg(x order by x->>'nombre'), '[]'::jsonb) from (
    select jsonb_build_object('nombre', nombre, 'usda_id', usda_id, 'd', jsonb_agg(d order by momento desc)) x from pares where n <= 12 group by nombre, usda_id) t;
$$;
revoke execute on function public.pistas(uuid) from public, anon, authenticated;
grant execute on function public.pistas(uuid) to service_role;

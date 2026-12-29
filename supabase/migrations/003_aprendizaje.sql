-- La app aprende de tus correcciones: guarda lo que dijo la IA para compararlo con lo que vos guardaste.
alter table public.comidas add column ia jsonb check (ia is null or (jsonb_typeof(ia) = 'array' and jsonb_array_length(ia) <= 40));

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
  end if;

  select * into v_c from public.comidas where id = v_id;
  if not found then raise exception 'No se pudo confirmar el guardado' using errcode = 'P0002'; end if;
  return interno.comida_json(v_c);
end $$;

-- Lo aprendido: cuánto corregís cada alimento respecto de lo que dijo la IA (mediana), y qué comés seguido. Solo para el servidor.
create function public.pistas(p_user uuid) returns jsonb
language sql stable security invoker set search_path = '' as $$
  with pares as (
    select lower(i->>'nombre') nombre, ln(a.gramos / (i->>'gramos')::numeric) d
    from public.comidas c cross join lateral jsonb_array_elements(c.ia) i
    join public.comida_alimentos a on a.comida_id = c.id and a.id = (i->>'id')::uuid
    where c.user_id = p_user and c.ia is not null and c.borrada_en is null and not c.revisar and c.momento > now() - interval '120 days'
      and (i->>'gramos')::numeric > 0 and a.gramos > 0)
  select jsonb_build_object(
    'alimentos', coalesce((select jsonb_agg(jsonb_build_object('nombre',nombre,'n',n,'d',round(d::numeric,3))) from
        (select nombre, count(*) n, percentile_cont(0.5) within group (order by d) d from pares group by nombre order by count(*) desc limit 60) x), '[]'::jsonb),
    'total', (select jsonb_build_object('n',count(*),'d',coalesce(round((percentile_cont(0.5) within group (order by d))::numeric,3),0)) from pares),
    'habituales', coalesce((select jsonb_agg(nombre) from (select min(a.nombre) nombre from public.comida_alimentos a join public.comidas c on c.id = a.comida_id
        where c.user_id = p_user and c.borrada_en is null and c.momento > now() - interval '60 days' group by lower(a.nombre) having count(*) >= 3 order by count(*) desc limit 12) h), '[]'::jsonb));
$$;
revoke execute on function public.pistas(uuid) from public, anon, authenticated;
grant execute on function public.pistas(uuid) to service_role;

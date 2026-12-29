-- Convierte lo bajado de USDA FoodData Central (Foundation y SR Legacy) en la tabla que usa la app.
create or replace function carga.volcar() returns int language plpgsql set search_path = '' as $$
declare n int;
begin
  insert into public.usda (fdc_id,nombre,tipo,estado,kcal,prot,carb,gras)
  select id, d, tipo,
    case when d ~* '\y(cooked|roasted|boiled|fried|grilled|baked|braised|broiled|stewed|simmered|microwaved|toasted|steamed)\y' then 'cocido'
         when d ~* '\y(raw|uncooked|unprepared|dry)\y' then 'crudo' else '' end,
    kcal, prot, carb, gras
  from (select distinct on ((f->>'id')::int) (f->>'id')::int id, f->>'d' d, u.tipo,
      round(coalesce((f->'n'->>'208')::numeric,(f->'n'->>'958')::numeric,(f->'n'->>'957')::numeric),1) kcal,
      round(greatest((f->'n'->>'203')::numeric,0),2) prot,
      round(greatest(coalesce((f->'n'->>'205')::numeric,(f->'n'->>'205.2')::numeric,0),0),2) carb,
      round(greatest((f->'n'->>'204')::numeric,0),2) gras,
      (f->'n' ? '205' or f->'n' ? '205.2') as con_carb
    from carga.usda_raw u, jsonb_array_elements(u.cuerpo) f where u.estado=200 order by (f->>'id')::int, u.tipo) x
  where kcal is not null and prot is not null and gras is not null and kcal<=950 and prot<=100 and carb<=100 and gras<=100
    and d !~* '^(babyfood|infant formula)'
    and (con_carb or abs(kcal-(4*prot+9*gras)) < 20)
  on conflict (fdc_id) do nothing;
  get diagnostics n = row_count; return n;
end $$;

-- Una pasada por hora: baja páginas hasta que USDA diga basta. Al terminar limpia todo y se apaga sola.
create or replace function carga.paso() returns text language plpgsql set search_path = '' as $$
declare i int; r record; hechas int;
begin
  for i in 1..39 loop
    if exists (select 1 from carga.usda_raw u where u.tipo='SR Legacy' and u.pagina=i and u.estado=200) then continue; end if;
    select * into r from carga.traer('SR Legacy',i,i);
    exit when r.o_est is distinct from 200;
  end loop;
  perform carga.volcar();
  select count(*) into hechas from carga.usda_raw where tipo='SR Legacy' and estado=200;
  if hechas = 39 then perform cron.unschedule('usda'); end if;
  return hechas || ' de 39';
end $$;

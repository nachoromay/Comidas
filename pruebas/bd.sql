\set ON_ERROR_STOP 1
insert into auth.users(id,email,clave_hash) values ('11111111-1111-1111-1111-111111111111','a@prueba','x');
\set ON_ERROR_STOP 0
\echo '--- segundo usuario (debe fallar)'
insert into auth.users(email,clave_hash) values ('b@prueba','x');
\echo '--- anon (todo debe fallar)'
set role anon;
select * from comidas; select * from comida_alimentos; select * from ajustes; select * from usda; select * from analisis_uso;
select leer_dia(current_date); select exportar(); select buscar_usda('x'); select usar_analisis('11111111-1111-1111-1111-111111111111');
reset role;
\echo '--- con sesión'
set role authenticated; set request.jwt.claims='{"sub":"11111111-1111-1111-1111-111111111111"}';
select guardar_comida('{"id":"22222222-2222-2222-2222-222222222222","momento":"2026-12-29T12:00:00Z","fecha":"2026-12-29","hora":"09:00","zona":"America/Argentina/Buenos_Aires","version":5,"alimentos":[{"id":"33333333-3333-3333-3333-333333333333","nombre":"Arroz","gramos":157.5,"fuente":"estimado","kcal_100":130,"prot_100":2.69,"carb_100":28.17,"gras_100":0.28}]}')->'alimentos'->0->>'kcal' as kcal_205;
select guardar_comida('{"id":"22222222-2222-2222-2222-222222222222","momento":"2026-12-29T12:00:00Z","fecha":"2026-12-29","hora":"09:00","zona":"America/Argentina/Buenos_Aires","version":4,"alimentos":[{"id":"33333333-3333-3333-3333-333333333334","nombre":"Viejo","gramos":1,"fuente":"estimado","kcal_100":130,"prot_100":2.69,"carb_100":28.17,"gras_100":0.28}]}')->'alimentos'->0->>'nombre' as sigue_arroz;
select count(*) uno from comidas; select count(*) uno from comida_alimentos;
select leer_dia('2026-12-29')->'totales';
\echo '--- borrar de verdad / tope / buscar (deben fallar)'
delete from comidas; select usar_analisis('11111111-1111-1111-1111-111111111111'); update analisis_uso set cantidad=0; insert into usda values(1,'x','x','',1,1,1,1);
\echo '--- otro usuario no ve nada'
set request.jwt.claims='{"sub":"99999999-9999-9999-9999-999999999999"}';
select count(*) cero from comidas; select count(*) cero from comida_alimentos;
select guardar_comida('{"id":"22222222-2222-2222-2222-222222222222","momento":"2026-12-29T12:00:00Z","fecha":"2026-12-29","hora":"09:00","zona":"x","version":99,"alimentos":[{"id":"33333333-3333-3333-3333-333333333335","nombre":"Robo","gramos":1,"fuente":"estimado","kcal_100":1,"prot_100":1,"carb_100":1,"gras_100":1}]}');
reset role; reset request.jwt.claims;
set role service_role; select array_agg(usar_analisis('11111111-1111-1111-1111-111111111111')) from generate_series(1,22); reset role;

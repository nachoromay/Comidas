insert into usda(fdc_id,nombre,tipo,estado,kcal,prot,carb,gras) values
(168877,'Rice, white, long-grain, regular, raw, enriched','SR Legacy','crudo',365,7.13,79.95,.66),(168878,'Rice, white, long-grain, regular, enriched, cooked','SR Legacy','cocido',130,2.69,28.17,.28),
(171477,'Chicken, broilers or fryers, breast, meat only, cooked, roasted','SR Legacy','cocido',165,31.02,0,3.57),(171413,'Oil, olive, salad or cooking','SR Legacy','',884,0,0,100),(173944,'Bananas, raw','SR Legacy','crudo',89,1.09,22.84,.33) on conflict do nothing;

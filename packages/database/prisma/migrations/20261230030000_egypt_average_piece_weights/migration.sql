BEGIN;

-- Allow explicit average piece weights, rather than treating a whole melon as 1 kg.
ALTER TABLE "EgyptProduct" DROP CONSTRAINT "EgyptProduct_weight_step_check";
ALTER TABLE "EgyptProduct" ADD CONSTRAINT "EgyptProduct_weight_step_check"
  CHECK ("weightStepGrams" IN (50,100,125,250,500,750,1000,2000,2500));

-- Only recognize explicitly stated average piece weights. A packaged 2.5 kg
-- item or an item whose price is quoted per kilo is not automatically converted.
CREATE FUNCTION egypt_explicit_average_piece_grams(product_title text, alternate_title text)
RETURNS integer LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE
    WHEN name ~ 'متوسط[[:space:]]+(وزن[[:space:]]+)?القطعه[[:space:]]*2[.,٫]5[[:space:]]*(كيلو|كجم)' THEN 2500
    WHEN name ~ 'متوسط[[:space:]]+(وزن[[:space:]]+)?القطعه[[:space:]]*750[[:space:]]*(جرام|غرام|جم)' THEN 750
    ELSE NULL END
  FROM (SELECT translate(lower(concat_ws(' ',product_title,alternate_title)), 'أإآىة٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹', 'ااايه01234567890123456789') AS name) AS normalized
$$;

CREATE OR REPLACE FUNCTION egypt_suggest_weight_step(product_title text, alternate_title text)
RETURNS integer LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE
    WHEN egypt_explicit_average_piece_grams(product_title, alternate_title) IS NOT NULL THEN egypt_explicit_average_piece_grams(product_title, alternate_title)
    WHEN name ~ 'بهارات|تتبيله|بودره زعفران|فلفل اسمر|كمون|كزبر|كبابه صيني|ورق لوري|شمر|حبه البركه|حبهان|كركم|كاري|زنجبيل.*ناعم|زنجبيل.*بودر|زعتر|شطه.*ناعم|ينسون|بابريكا|قرفه|قرنفل|جوزه الطيب|ثوم بودر|بصل ناعم|سماق|روز ماري|فانيليا|فانليا|spice|cumin|cinnamon|cardamom|turmeric|paprika|pepper powder|onion powder|garlic powder' THEN 50
    WHEN name ~ 'جبن|شيدر|فلامنك|ريكفورد|لبنه|قشطه|زبده|سبريد|سلطه كيري|لانشون|روزبيف|روستو|بسطرمه|سلامي|بيف مربع|مش مطبوخ|cheese|cheddar|labneh|butter|luncheon|pastrami|salami|roast beef' THEN 125
    WHEN name ~ 'مخلل|بكلز|زيتون|خيار قشه|حلاوه|تمر|رطب سكر|زبيب|مشمشيه|بندق|لوز|كاجو|مكسرات|سوداني|لب قرع|pickles|olives|halva|dates|raisins|nuts|cashew|almond|hazelnut' THEN 250
    WHEN name ~ 'ثوم|فلفل شطه|هالبينو|زنجبيل طازج|لبن بودر|سحلب|garlic|jalapeno|fresh ginger|milk powder' THEN 250
    WHEN name ~ 'فرخه كامله|فرخه حشاد|بط مجمد|حشاد بط|whole chicken|whole duck' THEN 1000
    WHEN name ~ 'لحم|لحمه|كبده|كفته|سجق|صدور|فصوص|اوراك|رنجه|جمبري|سمك|meat|beef|lamb|chicken breast|fish|shrimp|sausage' THEN 500
    WHEN name ~ 'فراوله|توت|كريز|ليمون|باميه|بسله|ورق عنب|سبانخ|رمان مقشر|strawberr|cherr|lemon|okra|peas|grape leaves|spinach' THEN 500
    WHEN name ~ 'حمص|ترمس|فول|عدس|لوبيا|برغل|فريك|شوفان|نشا|سمسم|كاكاو|شيكولاته خام|كريم شانت|chickpea|lentil|bulgur|oats|starch|sesame|cocoa' THEN 500
    ELSE 1000 END
  FROM (SELECT translate(lower(concat_ws(' ',product_title,alternate_title)), 'أإآىة', 'ااايه') AS name) AS normalized
$$;


-- Repair only weight-sold rows that still have the old generic 1 kg step.
UPDATE "EgyptProduct" p
SET "weightStepGrams" = egypt_explicit_average_piece_grams(concat_ws(' ',p.title,p.source->>'name'),p.source->>'altname')
WHERE p."deletedAt" IS NULL
  AND p."soldByWeight" = true
  AND p."weightStepGrams" = 1000
  AND egypt_explicit_average_piece_grams(concat_ws(' ',p.title,p.source->>'name'),p.source->>'altname') IS NOT NULL;

-- Fail the deployment if the explicit average and regular defaults regress.
DO $$ BEGIN
  IF egypt_suggest_weight_step('بطيخ اصفر وزن متوسط وزن القطعه 2.5كيلو','') IS DISTINCT FROM 2500
    OR egypt_suggest_weight_step('بطيخ اصفر وزن متوسط وزن القطعة ٢٫٥ كيلو','') IS DISTINCT FROM 2500
    OR egypt_suggest_weight_step('شهد بالوزن متوسط القطعه 750جرام','') IS DISTINCT FROM 750
    OR egypt_suggest_weight_step('سكر عبوة 2.5 كيلو','') IS DISTINCT FROM 1000
    OR egypt_suggest_weight_step('جبنه رومى','') IS DISTINCT FROM 125
    OR egypt_suggest_weight_step('بصل طازج ابيض','') IS DISTINCT FROM 1000
  THEN RAISE EXCEPTION 'Incorrect average piece weight defaults'; END IF;
END $$;

COMMIT;

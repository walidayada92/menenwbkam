ALTER TABLE "EgyptProduct" ADD COLUMN "weightStepGrams" integer NOT NULL DEFAULT 1000;
ALTER TABLE "EgyptProduct" ADD CONSTRAINT "EgyptProduct_weight_step_check"
  CHECK ("weightStepGrams" IN (50,100,125,250,500,1000,2000));

-- Suggested fixed retail portion; individual products can be overridden by an administrator.
CREATE FUNCTION egypt_suggest_weight_step(product_title text, alternate_title text)
RETURNS integer LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE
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

-- Configure suggestions even for products not currently sold by weight, without changing their sale mode.
UPDATE "EgyptProduct"
SET "weightStepGrams" = egypt_suggest_weight_step(concat_ws(' ',title,source->>'name'),source->>'altname')
WHERE "deletedAt" IS NULL
  AND egypt_suggest_weight_step(concat_ws(' ',title,source->>'name'),source->>'altname') <> 1000;

-- Verify representative defaults as part of the migration itself.
DO $$ BEGIN
  IF egypt_suggest_weight_step('جبنه رومى','') <> 125
    OR egypt_suggest_weight_step('بصل طازج ابيض','') <> 1000
    OR egypt_suggest_weight_step('فلفل اسمر ناعم','') <> 50
    OR egypt_suggest_weight_step('لحم بلدى','') <> 500
    OR egypt_suggest_weight_step('بصل ناعم','') <> 50
  THEN RAISE EXCEPTION 'Invalid automatic weight portion defaults'; END IF;
END $$;

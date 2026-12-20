-- Suraya World Core 0.21.0: East Azerbaijan province-scale administrative and place foundation.
-- County names are curated from administrative references; geometry and exact boundaries are not fabricated.
ALTER TABLE world_regions DROP CONSTRAINT IF EXISTS world_regions_region_type_check;
ALTER TABLE world_regions ADD CONSTRAINT world_regions_region_type_check
  CHECK (region_type IN ('continent','country','province','county','city','district','natural_area'));

-- 23-county province hierarchy. Torkamanchay is included from cross-referenced administrative listings;
-- source datasets differ on the current county total and names, so metadata records the review basis.
INSERT INTO world_regions(slug,display_name,region_type,parent_region_id,metadata,lifecycle_status)
SELECT seed.slug,seed.name,'county',province.region_id,
       jsonb_build_object(
         'administrativeLevel','county',
         'province','east-azerbaijan',
         'capital',seed.capital,
         'coverageStatus','curated-initial',
         'nameVerification','cross-referenced',
         'officialGeometryImported',false,
         'geometryStatus','not-imported',
         'mapAccuracy','not-mapped',
         'sourceReferences',jsonb_build_array(
           'https://irangaah.ir/stats/divisions',
           'https://akoedu.ir/wp-content/uploads/2024/10/دفترچه-ارشد-1404.pdf',
           'https://www.tahsilatali.ir/wp-content/uploads/2023/11/Phd1404NOTE_v1.pdf'
         )
       ),
       'published'
FROM (VALUES
 ('azarshahr-county','شهرستان آذرشهر','آذرشهر'),
 ('esko-county','شهرستان اسکو','اسکو'),
 ('ahar-county','شهرستان اهر','اهر'),
 ('bostanabad-county','شهرستان بستان‌آباد','بستان‌آباد'),
 ('bonab-county','شهرستان بناب','بناب'),
 ('tabriz-county','شهرستان تبریز','تبریز'),
 ('jolfa-county','شهرستان جلفا','جلفا'),
 ('charuymaq-county','شهرستان چاراویماق','قره‌آغاج'),
 ('khoda-afarin-county','شهرستان خداآفرین','خمارلو'),
 ('sarab-county','شهرستان سراب','سراب'),
 ('shabestar-county','شهرستان شبستر','شبستر'),
 ('ajabshir-county','شهرستان عجب‌شیر','عجب‌شیر'),
 ('kaleybar-county','شهرستان کلیبر','کلیبر'),
 ('leylan-county','شهرستان لیلان','لیلان'),
 ('maragheh-county','شهرستان مراغه','مراغه'),
 ('marand-county','شهرستان مرند','مرند'),
 ('malekan-county','شهرستان ملکان','ملکان'),
 ('mianeh-county','شهرستان میانه','میانه'),
 ('varzaqan-county','شهرستان ورزقان','ورزقان'),
 ('heris-county','شهرستان هریس','هریس'),
 ('hashtrud-county','شهرستان هشترود','هشترود'),
 ('hurand-county','شهرستان هوراند','هوراند'),
 ('torkamanchay-county','شهرستان ترکمانچای','ترکمانچای')
) AS seed(slug,name,capital)
JOIN world_regions province ON province.slug='east-azerbaijan'
ON CONFLICT(slug) DO UPDATE SET
 display_name=EXCLUDED.display_name,
 region_type='county',
 parent_region_id=EXCLUDED.parent_region_id,
 metadata=world_regions.metadata || EXCLUDED.metadata,
 lifecycle_status='published',
 updated_at=NOW();

-- Reparent the existing Tabriz city under Tabriz County; keep its existing slug and data.
UPDATE world_regions city
SET parent_region_id=county.region_id,
    metadata=city.metadata || '{"administrativeCounty":"tabriz-county","hierarchyVersion":"0.21.0"}'::jsonb,
    updated_at=NOW()
FROM world_regions county
WHERE city.slug='tabriz' AND county.slug='tabriz-county';

-- County seats: descriptive city records only, without guessed coordinates or GIS boundaries.
INSERT INTO world_regions(slug,display_name,region_type,parent_region_id,metadata,lifecycle_status)
SELECT seed.slug,seed.name,'city',county.region_id,
       jsonb_build_object('administrativeRole','county-seat','county',seed.county_slug,
         'positionStatus','not-imported','geometryStatus','not-imported',
         'sourceReferences',jsonb_build_array('https://irangaah.ir/province/east-azerbaijan')),
       'published'
FROM (VALUES
 ('azarshahr','آذرشهر','azarshahr-county'),
 ('esko','اسکو','esko-county'),
 ('ahar','اهر','ahar-county'),
 ('bostanabad','بستان‌آباد','bostanabad-county'),
 ('bonab','بناب','bonab-county'),
 ('jolfa','جلفا','jolfa-county'),
 ('qaraghaj','قره‌آغاج','charuymaq-county'),
 ('khomarlu','خمارلو','khoda-afarin-county'),
 ('sarab','سراب','sarab-county'),
 ('shabestar','شبستر','shabestar-county'),
 ('ajabshir','عجب‌شیر','ajabshir-county'),
 ('kaleybar','کلیبر','kaleybar-county'),
 ('leylan','لیلان','leylan-county'),
 ('maragheh','مراغه','maragheh-county'),
 ('marand','مرند','marand-county'),
 ('malekan','ملکان','malekan-county'),
 ('mianeh','میانه','mianeh-county'),
 ('varzaqan','ورزقان','varzaqan-county'),
 ('heris','هریس','heris-county'),
 ('hashtrud','هشترود','hashtrud-county'),
 ('hurand','هوراند','hurand-county'),
 ('torkamanchay','ترکمانچای','torkamanchay-county')
) AS seed(slug,name,county_slug)
JOIN world_regions county ON county.slug=seed.county_slug
ON CONFLICT(slug) DO UPDATE SET
 display_name=EXCLUDED.display_name,
 region_type='city',
 parent_region_id=EXCLUDED.parent_region_id,
 metadata=world_regions.metadata || EXCLUDED.metadata,
 lifecycle_status='published',
 updated_at=NOW();

-- Public atlas entries for all county seats. Tabriz already exists in the v0.2 atlas.
INSERT INTO world_entities(slug,display_name,entity_type,region_id,summary,position,metadata,lifecycle_status)
SELECT 'county-seat-'||seed.slug,seed.name,'city_hub',city.region_id,
       'مرکز شهری شهرستان در اطلس استانی ثریا؛ دادهٔ توصیفی اولیه، بدون مختصات یا مرزبندی GIS تأییدشده.',
       '{}'::jsonb,
       jsonb_build_object('administrativeRole','county-seat','county',seed.county_slug,
         'dataConfidence','curated-reference','coordinatesImported',false,'geometryStatus','not-imported'),
       'published'
FROM (VALUES
 ('azarshahr','آذرشهر','azarshahr-county'),
 ('esko','اسکو','esko-county'),
 ('ahar','اهر','ahar-county'),
 ('bostanabad','بستان‌آباد','bostanabad-county'),
 ('bonab','بناب','bonab-county'),
 ('jolfa','جلفا','jolfa-county'),
 ('qaraghaj','قره‌آغاج','charuymaq-county'),
 ('khomarlu','خمارلو','khoda-afarin-county'),
 ('sarab','سراب','sarab-county'),
 ('shabestar','شبستر','shabestar-county'),
 ('ajabshir','عجب‌شیر','ajabshir-county'),
 ('kaleybar','کلیبر','kaleybar-county'),
 ('leylan','لیلان','leylan-county'),
 ('maragheh','مراغه','maragheh-county'),
 ('marand','مرند','marand-county'),
 ('malekan','ملکان','malekan-county'),
 ('mianeh','میانه','mianeh-county'),
 ('varzaqan','ورزقان','varzaqan-county'),
 ('heris','هریس','heris-county'),
 ('hashtrud','هشترود','hashtrud-county'),
 ('hurand','هوراند','hurand-county'),
 ('torkamanchay','ترکمانچای','torkamanchay-county')
) AS seed(slug,name,county_slug)
JOIN world_regions city ON city.slug=seed.slug
ON CONFLICT(slug) DO UPDATE SET
 display_name=EXCLUDED.display_name,
 entity_type='city_hub',
 region_id=EXCLUDED.region_id,
 summary=EXCLUDED.summary,
 metadata=world_entities.metadata || EXCLUDED.metadata,
 lifecycle_status='published',
 updated_at=NOW();

-- A first descriptive landmark layer for the wider province; intentionally not mapped.
INSERT INTO world_entities(slug,display_name,entity_type,region_id,summary,position,metadata,lifecycle_status)
SELECT seed.slug,seed.name,seed.kind,county.region_id,seed.summary,'{}'::jsonb,
       jsonb_build_object('province','east-azerbaijan','dataConfidence','curated-descriptive',
         'coordinatesImported',false,'geometryStatus','not-imported','liveData',false,
         'sourceReference',seed.source_url),
       'published'
FROM (VALUES
 ('kandovan-village','روستای تاریخی کندوان','landmark','esko-county','بافت صخره‌ای و معماری دست‌کند کندوان؛ نقطهٔ میراث و گردشگری استان.','https://irangaah.ir/province/east-azerbaijan'),
 ('st-stepanos-monastery','مجموعهٔ کلیسای سنت استپانوس','landmark','jolfa-county','مجموعهٔ تاریخی ارمنی در ناحیهٔ جلفا؛ نیازمند تکمیل دادهٔ میراث و محدودهٔ حفاظتی.','https://whc.unesco.org/en/tentativelists/5207/'),
 ('babak-castle','قلعهٔ بابک','landmark','kaleybar-county','مجموعهٔ تاریخی و کوهستانی شناخته‌شده در ناحیهٔ کلیبر؛ مختصات و مسیر دسترسی هنوز وارد نشده است.','https://irangaah.ir/province/east-azerbaijan'),
 ('sahand-mountain','کوهستان سهند','nature','esko-county','سامانهٔ کوهستانی مهم جنوب تبریز؛ محدودهٔ طبیعی و داده‌های ارتفاعی نیازمند GIS معتبر است.','https://irangaah.ir/province/east-azerbaijan'),
 ('quri-gol-wetland','تالاب قوری‌گل','water','bostanabad-county','زیست‌بوم آبی مهم استان؛ دادهٔ پایش زنده و وضعیت جاری تالاب متصل نیست.','https://irangaah.ir/province/east-azerbaijan'),
 ('aras-river-corridor','کریدور رود ارس','water','jolfa-county','لایهٔ توصیفی رودخانه و چشم‌انداز مرزی ارس؛ مسیر و پهنهٔ حریم نیازمند هندسهٔ معتبر است.','https://irangaah.ir/province/east-azerbaijan'),
 ('maragheh-historic-observatory','رصدخانهٔ تاریخی مراغه','landmark','maragheh-county','میراث علمی و تاریخی مراغه؛ جزئیات محوطه و لایهٔ بازدید در مراحل بعد تکمیل می‌شود.','https://irangaah.ir/province/east-azerbaijan'),
 ('maragheh-red-dome','گنبد سرخ مراغه','landmark','maragheh-county','یکی از بناهای تاریخی شاخص مراغه؛ دادهٔ معماری و محدودهٔ حفاظتی نیازمند تکمیل است.','https://irangaah.ir/province/east-azerbaijan')
) AS seed(slug,name,kind,county_slug,summary,source_url)
JOIN world_regions county ON county.slug=seed.county_slug
ON CONFLICT(slug) DO UPDATE SET
 display_name=EXCLUDED.display_name,
 entity_type=EXCLUDED.entity_type,
 region_id=EXCLUDED.region_id,
 summary=EXCLUDED.summary,
 metadata=world_entities.metadata || EXCLUDED.metadata,
 lifecycle_status='published',
 updated_at=NOW();

-- Province-wide descriptive environmental layers; all explicitly non-live.
INSERT INTO world_environment_layers(region_id,layer_type,dataset_version,data,source_reference,review_status)
SELECT province.region_id,seed.layer_type,'east-azerbaijan-curated-0.21.0',seed.data::jsonb,
       'Suraya curated province baseline; descriptive only, no live feed','published'
FROM world_regions province
CROSS JOIN (VALUES
 ('terrain','{"description":"چارچوب توصیفی ناهمواری‌های استان شامل ارتفاعات سهند، پهنه‌های کوهستانی و دشت‌ها؛ مدل ارتفاعی وارد نشده است.","dataMode":"descriptive","live":false,"geometryImported":false}'),
 ('ecology','{"description":"چارچوب زیست‌بوم‌های کوهستانی، جنگلی، مرتعی و تالابی استان؛ دادهٔ تنوع زیستی و پایش میدانی متصل نیست.","dataMode":"descriptive","live":false,"geometryImported":false}'),
 ('water','{"description":"چارچوب حوضه‌های آبریز، رود ارس، تالاب قوری‌گل و پیوند منطقه با دریاچه ارومیه؛ سنجش زنده موجود نیست.","dataMode":"descriptive","live":false,"geometryImported":false}'),
 ('climate','{"description":"لایهٔ اقلیمی توصیفی برای مقایسهٔ نواحی استان؛ ایستگاه هواشناسی یا پیش‌بینی زنده متصل نیست.","dataMode":"descriptive","live":false,"geometryImported":false}'),
 ('resources','{"description":"چارچوب برنامه‌ریزی منابع طبیعی، کشاورزی و ظرفیت‌های منطقه‌ای؛ آمار تولید یا ذخایر تأییدشده وارد نشده است.","dataMode":"descriptive","live":false,"geometryImported":false}')
) AS seed(layer_type,data)
WHERE province.slug='east-azerbaijan'
  AND NOT EXISTS (SELECT 1 FROM world_environment_layers existing
    WHERE existing.region_id=province.region_id AND existing.layer_type=seed.layer_type
      AND existing.dataset_version='east-azerbaijan-curated-0.21.0');

INSERT INTO world_events(event_type,schema_version,visibility,actor_type,idempotency_key,payload)
VALUES ('world.east-azerbaijan.province-atlas.published',1,'public','system',
 'world.east-azerbaijan.province-atlas.v0.21.0',
 '{"worldVersion":"0.21.0","province":"east-azerbaijan","countyCount":23,"countySeatCount":23,"regionalLandmarkCount":8,"countyGeometryImported":false,"liveEnvironmentData":false,"coverage":"curated-initial"}'::jsonb)
ON CONFLICT(idempotency_key) DO NOTHING;

INSERT INTO world_schema_migrations(version)
VALUES ('018_east_azerbaijan_province_atlas')
ON CONFLICT(version) DO NOTHING;

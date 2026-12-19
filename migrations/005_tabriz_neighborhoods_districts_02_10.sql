-- Suraya Digital World v0.5: curated neighborhood records for Tabriz municipal districts 2-10.
-- Secondary-reference lists only; these are not claimed to be complete official municipal gazetteers.
-- No coordinates, street geometry, district polygons, or navigation routes are inferred.

INSERT INTO world_entities(
  slug, display_name, entity_type, region_id, parent_entity_id,
  summary, position, metadata, lifecycle_status
)
SELECT
  seed.slug, seed.display_name, 'neighborhood', region.region_id, parent.entity_id,
  'محلهٔ ثبت‌شده در فهرست مرجع ثانویهٔ منطقهٔ ' || seed.district_number || ' تبریز؛ این رکورد فهرست اولیه است و مرز GIS آن وارد نشده است.',
  '{}'::jsonb,
  jsonb_build_object(
    'administrativeLevel','neighborhood',
    'parentDistrictSlug',parent.slug,
    'districtNumber',seed.district_number,
    'geometryStatus','not-imported',
    'mapAccuracy','not-mapped',
    'sourceType','secondary-reference',
    'sourceReference',seed.source_reference,
    'sourceCheckedAt','2026-12-19',
    'sourceCoverage','curated-list-not-complete',
    'confidence','medium'
  ),
  'published'
FROM (VALUES
 (2,1,'tabriz-d02-neighborhood-01','آبرسان'),
 (2,2,'tabriz-d02-neighborhood-02','ائل‌گلی'),
 (2,3,'tabriz-d02-neighborhood-03','بزرگمهر'),
 (2,4,'tabriz-d02-neighborhood-04','بهارستان'),
 (2,5,'tabriz-d02-neighborhood-05','پرواز'),
 (2,6,'tabriz-d02-neighborhood-06','حافظ'),
 (2,7,'tabriz-d02-neighborhood-07','دادگستری'),
 (2,8,'tabriz-d02-neighborhood-08','رجایی‌شهر و ویلاشهر'),
 (2,9,'tabriz-d02-neighborhood-09','زعفرانیه'),
 (2,10,'tabriz-d02-neighborhood-10','شمس‌آباد'),
 (2,11,'tabriz-d02-neighborhood-11','شهید رجایی'),
 (2,12,'tabriz-d02-neighborhood-12','کوی فردوس'),
 (3,1,'tabriz-d03-neighborhood-01','اسلام‌آباد'),
 (3,2,'tabriz-d03-neighborhood-02','امامیه'),
 (3,3,'tabriz-d03-neighborhood-03','تجلایی'),
 (3,4,'tabriz-d03-neighborhood-04','چرنداب'),
 (3,5,'tabriz-d03-neighborhood-05','حکیمی (حکیم نظامی، آخر شهناز)'),
 (3,6,'tabriz-d03-neighborhood-06','خیابان'),
 (3,7,'tabriz-d03-neighborhood-07','دانش'),
 (3,8,'tabriz-d03-neighborhood-08','زنگوله‌باغ'),
 (3,9,'tabriz-d03-neighborhood-09','ساری‌زمین'),
 (3,10,'tabriz-d03-neighborhood-10','سجادیه جنوبی (محمدآباد سابق)'),
 (3,11,'tabriz-d03-neighborhood-11','طالقانی (شهرک سفیر امید)'),
 (3,12,'tabriz-d03-neighborhood-12','کوی دانشگاه'),
 (3,13,'tabriz-d03-neighborhood-13','لکلر'),
 (3,14,'tabriz-d03-neighborhood-14','مارالان'),
 (3,15,'tabriz-d03-neighborhood-15','منظریه'),
 (4,1,'tabriz-d04-neighborhood-01','آخونی'),
 (4,2,'tabriz-d04-neighborhood-02','اهراب'),
 (4,3,'tabriz-d04-neighborhood-03','اسکویی'),
 (4,4,'tabriz-d04-neighborhood-04','امیرباغی (باغ امیر)'),
 (4,5,'tabriz-d04-neighborhood-05','امیرخیز'),
 (4,6,'tabriz-d04-neighborhood-06','جمشیدآباد'),
 (4,7,'tabriz-d04-neighborhood-07','چشمه‌لی داغ'),
 (4,8,'tabriz-d04-neighborhood-08','چوخورلار'),
 (4,9,'tabriz-d04-neighborhood-09','چوسدوزان (چوست‌دوزان)'),
 (4,10,'tabriz-d04-neighborhood-10','حکم‌آباد'),
 (4,11,'tabriz-d04-neighborhood-11','حیدرآباد'),
 (4,12,'tabriz-d04-neighborhood-12','رضوانشهر'),
 (4,13,'tabriz-d04-neighborhood-13','شتیل باغی'),
 (4,14,'tabriz-d04-neighborhood-14','شهرک شهید بهشتی'),
 (4,15,'tabriz-d04-neighborhood-15','قره‌آغاج'),
 (4,16,'tabriz-d04-neighborhood-16','قمتپه (قوم‌تپه)'),
 (4,17,'tabriz-d04-neighborhood-17','قوروخ باغی'),
 (4,18,'tabriz-d04-neighborhood-18','کوچه‌باغ'),
 (4,19,'tabriz-d04-neighborhood-19','کوره‌باشی'),
 (4,20,'tabriz-d04-neighborhood-20','کوی فیروز'),
 (4,21,'tabriz-d04-neighborhood-21','لاک دیزک (لاک دیزج)'),
 (4,22,'tabriz-d04-neighborhood-22','ملاعلی‌اکبر'),
 (4,23,'tabriz-d04-neighborhood-23','وزیرآباد'),
 (5,1,'tabriz-d05-neighborhood-01','الهیه'),
 (5,2,'tabriz-d05-neighborhood-02','کوی فرشته'),
 (5,3,'tabriz-d05-neighborhood-03','کوی نصر'),
 (5,4,'tabriz-d05-neighborhood-04','بارنج'),
 (5,5,'tabriz-d05-neighborhood-05','باغمیشه'),
 (5,6,'tabriz-d05-neighborhood-06','خلعت‌پوشان'),
 (5,7,'tabriz-d05-neighborhood-07','رشدیه'),
 (5,8,'tabriz-d05-neighborhood-08','شهید بهشتی'),
 (5,9,'tabriz-d05-neighborhood-09','کرکج'),
 (5,10,'tabriz-d05-neighborhood-10','کوی استانداری'),
 (5,11,'tabriz-d05-neighborhood-11','کوی مرزداران'),
 (5,12,'tabriz-d05-neighborhood-12','کوی ولی‌امر'),
 (6,1,'tabriz-d06-neighborhood-01','آناخاتون'),
 (6,2,'tabriz-d06-neighborhood-02','الوار علیا'),
 (6,3,'tabriz-d06-neighborhood-03','خانه‌های سازمانی نیروی هوایی'),
 (6,4,'tabriz-d06-neighborhood-04','خطیب'),
 (6,5,'tabriz-d06-neighborhood-05','شنب غازان (شام غازان)'),
 (6,6,'tabriz-d06-neighborhood-06','شهرک امام خمینی (خانه‌سازی)'),
 (6,7,'tabriz-d06-neighborhood-07','شهرک راه‌آهن'),
 (6,8,'tabriz-d06-neighborhood-08','قراملک'),
 (6,9,'tabriz-d06-neighborhood-09','قره‌لر باغی'),
 (6,10,'tabriz-d06-neighborhood-10','شهرک شهید صیاد شیرازی'),
 (7,1,'tabriz-d07-neighborhood-01','آخماقیه (شهرک شهید چمران)'),
 (7,2,'tabriz-d07-neighborhood-02','اشرفی لاله (لاله)'),
 (7,3,'tabriz-d07-neighborhood-03','برادران'),
 (7,4,'tabriz-d07-neighborhood-04','بهاران'),
 (7,5,'tabriz-d07-neighborhood-05','خلجان'),
 (7,6,'tabriz-d07-neighborhood-06','دیزل‌آباد'),
 (7,7,'tabriz-d07-neighborhood-07','رسالت'),
 (7,8,'tabriz-d07-neighborhood-08','رواسان'),
 (7,9,'tabriz-d07-neighborhood-09','شهرک اندیشه'),
 (7,10,'tabriz-d07-neighborhood-10','شهید باکری'),
 (7,11,'tabriz-d07-neighborhood-11','قوروخ کوشنی'),
 (7,12,'tabriz-d07-neighborhood-12','کوجووار'),
 (7,13,'tabriz-d07-neighborhood-13','کوی لاله'),
 (7,14,'tabriz-d07-neighborhood-14','کوی مکرر'),
 (7,15,'tabriz-d07-neighborhood-15','نور'),
 (8,1,'tabriz-d08-neighborhood-01','بازار'),
 (8,2,'tabriz-d08-neighborhood-02','بالاحمام'),
 (8,3,'tabriz-d08-neighborhood-03','تربیت'),
 (8,4,'tabriz-d08-neighborhood-04','خاقانی'),
 (8,5,'tabriz-d08-neighborhood-05','راست‌کوچه (راسته‌کوچه)'),
 (8,6,'tabriz-d08-neighborhood-06','مقصودیه'),
 (9,1,'tabriz-d09-neighborhood-01','خاوران'),
 (9,2,'tabriz-d09-neighborhood-02','فتح‌آباد'),
 (10,1,'tabriz-d10-neighborhood-01','ارم'),
 (10,2,'tabriz-d10-neighborhood-02','جهودیلر'),
 (10,3,'tabriz-d10-neighborhood-03','حسن‌آباد'),
 (10,4,'tabriz-d10-neighborhood-04','خلیل‌آباد'),
 (10,5,'tabriz-d10-neighborhood-05','سرخاب'),
 (10,6,'tabriz-d10-neighborhood-06','شتربانی (دوه‌چی)'),
 (10,7,'tabriz-d10-neighborhood-07','شربت‌زاده'),
 (10,8,'tabriz-d10-neighborhood-08','ششگلان'),
 (10,9,'tabriz-d10-neighborhood-09','علی‌نژاد'),
 (10,10,'tabriz-d10-neighborhood-10','محمدیه'),
 (10,11,'tabriz-d10-neighborhood-11','منبع')
) AS raw(district_number, ordinal, slug, display_name)
CROSS JOIN LATERAL (
 SELECT raw.*, 'https://artikel.lmspedia.com/fa/منطقه_' || CASE raw.district_number
 WHEN 2 THEN '۲' WHEN 3 THEN '۳' WHEN 4 THEN '۴' WHEN 5 THEN '۵'
 WHEN 6 THEN '۶' WHEN 7 THEN '۷' WHEN 8 THEN '۸' WHEN 9 THEN '۹' WHEN 10 THEN '۱۰' END || '_شهرداری_تبریز' AS source_reference
) seed
JOIN world_regions region ON region.slug='tabriz'
JOIN world_entities parent ON parent.slug=('tabriz-municipal-district-' || lpad(seed.district_number::text,2,'0')) AND parent.entity_type='district'
ON CONFLICT (slug) DO UPDATE SET
 display_name=EXCLUDED.display_name,
 entity_type='neighborhood',
 region_id=EXCLUDED.region_id,
 parent_entity_id=EXCLUDED.parent_entity_id,
 summary=EXCLUDED.summary,
 metadata=world_entities.metadata || EXCLUDED.metadata,
 lifecycle_status='published',
 updated_at=NOW();

INSERT INTO world_events(event_type, schema_version, visibility, actor_type, idempotency_key, payload)
VALUES (
 'world.tabriz.districts-02-10.neighborhoods.published', 1, 'public', 'system',
 'world-v05-tabriz-districts-02-10-neighborhoods',
 jsonb_build_object('city','tabriz','districtNumbers',jsonb_build_array(2,3,4,5,6,7,8,9,10),'neighborhoodCount',106,'geometryStatus','not-imported','sourceType','secondary-reference','sourceCoverage','curated-list-not-complete')
)
ON CONFLICT (idempotency_key) DO NOTHING;

INSERT INTO world_schema_migrations(version)
VALUES ('005_tabriz_neighborhoods_districts_02_10')
ON CONFLICT (version) DO NOTHING;

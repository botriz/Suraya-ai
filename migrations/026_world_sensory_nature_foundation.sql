-- Suraya World Core 0.30.0: sensory nature habitats and auditable data provenance.
CREATE TABLE IF NOT EXISTS world_sensory_domains (
 domain_code VARCHAR(32) PRIMARY KEY, display_name VARCHAR(80) NOT NULL, sense_family VARCHAR(40) NOT NULL,
 description TEXT NOT NULL, measurement_method TEXT NOT NULL, limitations TEXT NOT NULL,
 status VARCHAR(24) NOT NULL DEFAULT 'research', sort_order INTEGER NOT NULL DEFAULT 0,
 is_public BOOLEAN NOT NULL DEFAULT TRUE, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE world_sensory_domains ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
CREATE TABLE IF NOT EXISTS world_sensory_sites (
 site_id BIGSERIAL PRIMARY KEY, slug VARCHAR(100) UNIQUE NOT NULL, display_name VARCHAR(120) NOT NULL,
 habitat_type VARCHAR(40) NOT NULL, region_slug VARCHAR(120), description TEXT NOT NULL,
 domain_codes JSONB NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(domain_codes)='array'),
 virtual_environment JSONB NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(virtual_environment)='object'),
 physical_status VARCHAR(24) NOT NULL DEFAULT 'virtual-only', data_status VARCHAR(24) NOT NULL DEFAULT 'no-measurements',
 source_note TEXT NOT NULL, sort_order INTEGER NOT NULL DEFAULT 0, is_public BOOLEAN NOT NULL DEFAULT TRUE,
 created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS world_sensory_samples (
 sample_id BIGSERIAL PRIMARY KEY, public_id UUID NOT NULL UNIQUE DEFAULT gen_random_uuid(),
 site_id BIGINT REFERENCES world_sensory_sites(site_id) ON DELETE SET NULL,
 domain_code VARCHAR(32) NOT NULL REFERENCES world_sensory_domains(domain_code),
 measurement_mode VARCHAR(24) NOT NULL CHECK (measurement_mode IN ('synthetic','instrument')),
 sensor_model VARCHAR(120), calibration_reference VARCHAR(180),
 conditions JSONB NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(conditions)='object'),
 feature_vector JSONB NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(feature_vector)='object'),
 raw_data_hash CHAR(64), provenance JSONB NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(provenance)='object'),
 algorithm_version VARCHAR(40) NOT NULL, quality_score NUMERIC(5,2) CHECK (quality_score IS NULL OR quality_score BETWEEN 0 AND 100),
 review_status VARCHAR(24) NOT NULL DEFAULT 'pending' CHECK (review_status IN ('pending','verified','rejected','quarantined')),
 synthetic_only BOOLEAN NOT NULL DEFAULT TRUE, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), reviewed_at TIMESTAMPTZ,
 CHECK (raw_data_hash IS NULL OR raw_data_hash ~ '^[a-f0-9]{64}$')
);
CREATE INDEX IF NOT EXISTS world_sensory_samples_review_idx ON world_sensory_samples(review_status,created_at DESC);
CREATE INDEX IF NOT EXISTS world_sensory_samples_domain_idx ON world_sensory_samples(domain_code,created_at DESC);
INSERT INTO world_sensory_domains(domain_code,display_name,sense_family,description,measurement_method,limitations,status,sort_order) VALUES
('olfaction','بویایی','chemical-sensor-array','اثر انگشت دیجیتال ترکیبات فرّار و الگوی پاسخ حسگرهای بویایی.','آرایه حسگر گاز/VOC، کالیبراسیون و مدل یادگیری ماشین؛ برچسب انسانی فقط با روش مستند.','کد دیجیتال خود بو نیست؛ حسگرها به کالیبراسیون، نمونه مرجع و کنترل رانش نیاز دارند.','research',1),
('gustation','چشایی','electrochemical-sensor-array','الگوی الکتروشیمیایی محلول‌ها برای مدل‌سازی ویژگی‌های چشایی.','زبان الکترونیکی، حسگرهای الکتروشیمیایی و نمونه مرجع کنترل‌شده.','مدل، مزه را به‌طور کامل بازتولید نمی‌کند؛ ایمنی نمونه و شرایط اندازه‌گیری ضروری است.','research',2),
('touch','لامسه','physical-sensor-array','ویژگی‌های فشار، بافت، اصطکاک و دما در تماس با سطح.','حسگر نیرو/فشار، دما و آزمون بافت با شرایط ثبت‌شده.','داده وابسته به دستگاه، سطح تماس، سرعت و شرایط محیطی است.','research',3),
('material','شناخت مواد','material-characterization','ویژگی‌های فیزیکی و شیمیایی مواد برای طبقه‌بندی و کاربرد صنعتی.','طیف‌سنجی یا ابزار مشخصه‌یابی معتبر همراه با کالیبراسیون و منشأ نمونه.','بدون ابزار آزمایشگاهی معتبر، هیچ ترکیب یا خلوصی قابل ادعا نیست.','research',4)
ON CONFLICT(domain_code) DO UPDATE SET display_name=EXCLUDED.display_name,description=EXCLUDED.description,measurement_method=EXCLUDED.measurement_method,limitations=EXCLUDED.limitations,updated_at=NOW();
INSERT INTO world_sensory_sites(slug,display_name,habitat_type,region_slug,description,domain_codes,virtual_environment,source_note,sort_order) VALUES
('tabriz-aras-garden','باغ زندهٔ ارس','riparian-garden','east-azerbaijan','زیست‌بوم مجازی الهام‌گرفته از باغ‌ها و حاشیه رودخانه؛ محل مطالعهٔ گیاهان معطر و شرایط محیطی.','["olfaction","touch","material"]','{"flora":["گیاهان معطر","درختان بومی"],"climate":"شبیه‌سازی توصیفی","sensors":"not-connected"}','محیط و گیاهان این نسخه مجازی و طراحی‌شده‌اند؛ دادهٔ میدانی یا حسگر واقعی ثبت نشده است.',1),
('sabalan-highland','دامنه‌های سبلان','highland-meadow','east-azerbaijan','زیست‌بوم کوهستانی مجازی برای مطالعهٔ گیاهان، خاک، سنگ و شرایط دمایی.','["olfaction","touch","material"]','{"flora":["گیاهان مرتعی"],"geology":["سنگ","خاک"],"sensors":"not-connected"}','بازنمایی مفهومی است و نقشه‌برداری میدانی یا نمونه‌برداری واقعی انجام نشده است.',2),
('urmia-wetland','تالاب آذربایجان','wetland','east-azerbaijan','محیط مجازی تالابی برای پژوهش کیفیت آب، مواد محلول و اکولوژی.','["gustation","material","olfaction"]','{"water":"آب مجازی؛ غیرقابل نوشیدن","ecology":"شبیه‌سازی توصیفی","sensors":"not-connected"}','هیچ دادهٔ زندهٔ آب یا نمونهٔ قابل مصرف در این محیط وجود ندارد.',3),
('tabriz-sensory-lab','آزمایشگاه حواس ثریا','research-laboratory','tabriz','مرکز مجازی ثبت روش، کالیبراسیون، کنترل کیفیت و اعتبارسنجی نمونه‌های حسی.','["olfaction","gustation","touch","material"]','{"equipment":"نمادین و مجازی","calibration":"protocol-defined","sensors":"not-connected"}','آزمایشگاه فعلاً محیط دیجیتال است؛ تجهیزات فیزیکی یا نتایج آزمایشگاهی به آن متصل نیست.',4)
ON CONFLICT(slug) DO UPDATE SET display_name=EXCLUDED.display_name,description=EXCLUDED.description,domain_codes=EXCLUDED.domain_codes,virtual_environment=EXCLUDED.virtual_environment,source_note=EXCLUDED.source_note,updated_at=NOW();
INSERT INTO world_events(event_type,schema_version,visibility,actor_type,idempotency_key,payload)
VALUES('world.sensory.nature.foundation',1,'public','system','world.sensory.nature.v0.30.0','{"protocol":"Suraya Sensory Proof","genomeSchema":"S-Genome-0.1","verification":"human-review-required","financialValue":false,"physicalSensorsConnected":false,"virtualHabitats":4}'::jsonb)
ON CONFLICT(idempotency_key) DO NOTHING;
INSERT INTO world_schema_migrations(version) VALUES('026_world_sensory_nature_foundation') ON CONFLICT(version) DO NOTHING;

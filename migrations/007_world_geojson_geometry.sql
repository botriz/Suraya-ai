-- Suraya World Core 0.7.0: store validated GeoJSON geometry independently from reference points.
-- Geometry is optional; no boundaries are created or inferred by this migration.

ALTER TABLE world_entities
  ADD COLUMN IF NOT EXISTS geometry JSONB;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname='world_entities_geometry_type_check'
      AND conrelid='world_entities'::regclass
  ) THEN
    ALTER TABLE world_entities
      ADD CONSTRAINT world_entities_geometry_type_check
      CHECK (
        geometry IS NULL OR (
          jsonb_typeof(geometry)='object'
          AND geometry->>'type' IN (
            'Point','MultiPoint','LineString','MultiLineString','Polygon','MultiPolygon'
          )
          AND geometry ? 'coordinates'
          AND jsonb_typeof(geometry->'coordinates')='array'
        )
      );
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS world_entities_geometry_gin_idx
  ON world_entities USING GIN (geometry jsonb_path_ops)
  WHERE geometry IS NOT NULL;

INSERT INTO world_schema_migrations(version)
VALUES ('007_world_geojson_geometry')
ON CONFLICT (version) DO NOTHING;

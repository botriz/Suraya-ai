-- Suraya World Core 0.24.0: source-referenced OSM place points for all 23 curated county seats.
-- These are settlement reference nodes only, not surveyed city centers or administrative boundaries.
-- Source snapshot: East Azerbaijan OSM area audit at 2026-12-20T13:31:27Z.
-- OSM province relation 2232180 was used as the spatial query area; its official status is not independently verified.

DO $$
DECLARE
  updated_count integer;
BEGIN
  UPDATE world_entities entity
  SET position=jsonb_build_object('lat',seed.lat,'lon',seed.lon,'kind','reference-point'),
      metadata=COALESCE(entity.metadata,'{}'::jsonb) || jsonb_build_object(
        'coordinateStatus','source-referenced-point',
        'coordinateSource','OpenStreetMap place node',
        'coordinateSourceUrl','https://www.openstreetmap.org/node/'||seed.osm_id::text,
        'coordinateAccuracy','settlement-reference-point-not-surveyed',
        'coordinateSnapshotAt','2026-12-20T13:31:27Z',
        'coordinateLicense','ODbL 1.0',
        'coordinateAttribution','© OpenStreetMap contributors',
        'osmType','node',
        'osmId',seed.osm_id,
        'countySeatReferencePoint',true,
        'geometryStatus','point-only',
        'administrativeBoundaryImported',false
      ),
      updated_at=NOW()
  FROM (VALUES
    ('tabriz-city-core',26038590,38.0738612,46.2978789),
    ('county-seat-azarshahr',32671869,37.7576638,45.9781014),
    ('county-seat-esko',833694432,37.9161035,46.1244787),
    ('county-seat-ahar',1862647434,38.4774934,47.0662215),
    ('county-seat-bostanabad',181327482,37.8429496,46.8339774),
    ('county-seat-bonab',32664146,37.3382708,46.0538011),
    ('county-seat-jolfa',1900973036,38.9376054,45.6252101),
    ('county-seat-qaraghaj',874521516,37.1283853,46.9745628),
    ('county-seat-khomarlu',7279091138,39.1584011,47.0326209),
    ('county-seat-sarab',1864175792,37.9407851,47.5374867),
    ('county-seat-shabestar',819610953,38.1783704,45.7002363),
    ('county-seat-ajabshir',833704722,37.4770929,45.8936922),
    ('county-seat-kaleybar',606375748,38.8629817,47.0399693),
    ('county-seat-leylan',874521412,37.0111324,46.2059139),
    ('county-seat-maragheh',32664078,37.3913128,46.2435751),
    ('county-seat-marand',32889948,38.4306358,45.7741000),
    ('county-seat-malekan',833708349,37.1432315,46.1056025),
    ('county-seat-mianeh',32672048,37.4284148,47.7058119),
    ('county-seat-varzaqan',2544900115,38.5087607,46.6487801),
    ('county-seat-heris',874521661,38.2472611,47.1162759),
    ('county-seat-hashtrud',7746541156,37.4759767,47.0498103),
    ('county-seat-hurand',832440505,38.8604709,47.3683131),
    ('county-seat-torkamanchay',874521431,37.5816929,47.3911101)
  ) AS seed(entity_slug,osm_id,lat,lon)
  WHERE entity.slug=seed.entity_slug
    AND entity.lifecycle_status='published';

  GET DIAGNOSTICS updated_count = ROW_COUNT;
  IF updated_count <> 23 THEN
    RAISE EXCEPTION 'Expected 23 published county-seat reference points, updated %', updated_count;
  END IF;

  INSERT INTO world_events(event_type,schema_version,visibility,actor_type,idempotency_key,payload)
  VALUES (
    'world.east-azerbaijan.county-seat-reference-points.published',
    1,'public','system',
    'world-v024-east-azerbaijan-county-seat-reference-points',
    jsonb_build_object(
      'worldVersion','0.24.0',
      'province','east-azerbaijan',
      'pointCount',updated_count,
      'source','OpenStreetMap place nodes',
      'sourceSnapshotAt','2026-12-20T13:31:27Z',
      'countyBoundaryRelationCandidates',21,
      'countyBoundaryGaps',jsonb_build_array('leylan-county','torkamanchay-county'),
      'geometryStatus','point-only',
      'administrativeBoundaryImported',false,
      'license','ODbL 1.0',
      'attribution','© OpenStreetMap contributors'
    )
  )
  ON CONFLICT(idempotency_key) DO NOTHING;
END $$;

INSERT INTO world_schema_migrations(version)
VALUES ('021_east_azerbaijan_county_seat_reference_points')
ON CONFLICT(version) DO NOTHING;

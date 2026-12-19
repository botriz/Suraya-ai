-- Suraya Digital World v0.6: source-referenced geographic point coordinates for selected Tabriz entities.
-- Coordinates are point references, not surveyed parcel boundaries or municipal district polygons.
-- OpenStreetMap contributors provide the basemap; attribution is shown in the public map UI.

UPDATE world_entities
SET position=jsonb_build_object('lat',38.0739,'lon',46.2979,'kind','reference-point'),
    metadata=metadata || jsonb_build_object(
      'coordinateStatus','source-referenced-point',
      'coordinateSource','Mapcarta / OpenStreetMap-derived place record',
      'coordinateSourceUrl','https://mapcarta.com/Tabriz',
      'coordinateAccuracy','approximate-place-reference',
      'geometryStatus','point-only'
    ),
    updated_at=NOW()
WHERE slug='tabriz-city-core';

UPDATE world_entities
SET position=jsonb_build_object('lat',38.08083,'lon',46.29222,'kind','reference-point'),
    metadata=metadata || jsonb_build_object(
      'coordinateStatus','source-referenced-point',
      'coordinateSource','Published geographic coordinates for Tabriz Historic Bazaar',
      'coordinateSourceUrl','https://en.wikipedia.org/wiki/Bazaar_of_Tabriz',
      'coordinateAccuracy','published-site-reference',
      'geometryStatus','point-only'
    ),
    updated_at=NOW()
WHERE slug='tabriz-grand-bazaar';

UPDATE world_entities
SET position=jsonb_build_object('lat',38.07361,'lon',46.30111,'kind','reference-point'),
    metadata=metadata || jsonb_build_object(
      'coordinateStatus','source-referenced-point',
      'coordinateSource','Published geographic coordinates for Blue Mosque, Tabriz',
      'coordinateSourceUrl','https://en.wikipedia.org/wiki/Blue_Mosque,_Tabriz',
      'coordinateAccuracy','published-site-reference',
      'geometryStatus','point-only'
    ),
    updated_at=NOW()
WHERE slug='tabriz-blue-mosque';

UPDATE world_entities
SET position=jsonb_build_object('lat',38.0230,'lon',46.3688,'kind','reference-point'),
    metadata=metadata || jsonb_build_object(
      'coordinateStatus','source-referenced-point',
      'coordinateSource','TripLocator geographic reference for El-Goli Park',
      'coordinateSourceUrl','https://geo.triplocator.com/attractions/iran/east-azerbaijan/tabriz/el-goli-park/',
      'coordinateAccuracy','approximate-park-reference',
      'geometryStatus','point-only'
    ),
    updated_at=NOW()
WHERE slug='el-goli-park';

UPDATE world_entities
SET position=jsonb_build_object('lat',38.10556,'lon',46.32222,'kind','reference-point'),
    metadata=metadata || jsonb_build_object(
      'coordinateStatus','source-referenced-point',
      'coordinateSource','Published coordinates for Eynali peak',
      'coordinateSourceUrl','https://en.wikipedia.org/wiki/Eynali',
      'coordinateAccuracy','peak-reference',
      'geometryStatus','point-only'
    ),
    updated_at=NOW()
WHERE slug='eynali-highlands';

INSERT INTO world_events(event_type, schema_version, visibility, actor_type, idempotency_key, payload)
VALUES (
 'world.tabriz.geographic-reference-points.published', 1, 'public', 'system',
 'world-v06-tabriz-geographic-reference-points',
 jsonb_build_object('city','tabriz','pointCount',5,'basemap','OpenStreetMap','districtBoundaries','not-imported','coordinateMode','source-referenced-points')
)
ON CONFLICT (idempotency_key) DO NOTHING;

INSERT INTO world_schema_migrations(version)
VALUES ('006_tabriz_geographic_reference_points')
ON CONFLICT (version) DO NOTHING;

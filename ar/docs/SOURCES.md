# Sources and dependencies

Checked 2026-11-11. No credentials are bundled.

- Original reference: Mapbox Building Generator `ar.html`, camera/GPS/orientation flow; independent implementation described in ARCHITECTURE.md.
- Three.js **0.185.1**, imported from esm.sh, including OrbitControls. [Official docs](https://threejs.org/docs/). MIT; copyright Three.js authors.
- Leaflet **1.9.4**, unpkg JS/CSS. [Official reference](https://leafletjs.com/reference.html). BSD-2-Clause; copyright Vladimir Agafonkin and contributors.
- GeoTIFF.js **2.1.3**, dynamically imported from esm.sh. [Official project docs](https://geotiffjs.github.io/geotiff.js/). MIT; copyright GeoTIFF.js contributors.
- @mapbox/vector-tile **2.0.3** and pbf **4.0.1**, dynamically imported from esm.sh. [Vector tile library](https://github.com/mapbox/vector-tile-js), [pbf](https://github.com/mapbox/pbf). BSD-3-Clause.
- Mapbox vector tile endpoint and source-layer contracts: [official API](https://docs.mapbox.com/api/maps/vector-tiles/). Requires user's public token and account permissions; service terms/usage charges apply.
- WMS parameter/CRS contracts: [OGC WMS](https://www.ogc.org/standards/wms/).
- Map preview tiles: [OpenStreetMap tile usage policy](https://operations.osmfoundation.org/policies/tiles/), [copyright and attribution](https://www.openstreetmap.org/copyright). Attribution is visible on the map. Production hosting must respect the provider's usage terms; no bulk/offline fetching.
- WMS example: [mundialis capabilities](https://ows.mundialis.de/services/service?SERVICE=WMS&REQUEST=GetCapabilities). This repository includes a minimal illustrative configuration, not a full copy of provider capabilities or imagery. User must verify availability, permitted use and supported CRS.
- Bundled markers, route, polygon and coverage image are synthetic examples authored for this product on 2026-11-11. Coordinates demonstrate a Toronto-area workflow and are not surveyed data. Raster colours are illustrative and have no physical units.

Third-party code remains CDN-hosted under its original licenses; none is relicensed by this repository. Service availability is external. Official API references informed implementation; real-device AR and authenticated Mapbox retrieval require separate field/account checks.

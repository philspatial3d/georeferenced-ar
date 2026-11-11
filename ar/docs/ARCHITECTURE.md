# Architecture and contracts

## Origin and provenance

The source concept is the camera + GPS + device-orientation overlay in `/Users/mercator/Documents/Spatial/Mapbox Building Generator/ar.html`, inspected 2026-11-11. This spin-off implements an independent general-layer pipeline and does not copy the generator, its account code, Mapbox credentials, building presets or interior dependencies. The original project is unchanged by this work.

`ar/ar.html` is the entry point, `app.js` handles imports, scene and sensor lifecycle, `geo.js` owns testable coordinate and WMS contracts, and `style.css` owns responsive presentation. The `ar` folder can be served independently. Root `index.html` redirects into it.

## Frames

Input GeoJSON and image bounds: WGS84 longitude/latitude in degrees. GeoTIFFs are restricted to north-up EPSG:4326 and Web Mercator EPSG:3857. Web Mercator bounds are converted to longitude/latitude, with an approximate rectangular plane for the local view. This is not a per-pixel raster reprojection; preprocess data that needs exact alignment across an extent.

The 3D frame is local east/up/south in metres, using a fixed origin and a spherical equirectangular approximation with longitude scale at origin latitude. Data further than 20 km in either horizontal axis is rejected. Latitude >85° and antimeridian extents are rejected. No survey datum/vertical transformation is claimed. All GeoJSON Z is ignored; layers are drawn near Y=0 with small display offsets. Eye height is relative to this flat plane. GPS moves the camera in that same frame. No reanchor is allowed with loaded layers.

Polygons use Three ShapeGeometry (including holes). They are not solid buildings or meshes of terrain. No invalid-polygon repair is performed. GeoJSON validation checks coordinates, types and ring closure but does not certify topology. Points use 2 m radius symbols for visibility. Layer colours are identifiers, not quantitative classification; names and checkboxes provide a non-colour way to identify them.

## Import paths

- GeoJSON file → validation → Leaflet vectors + Three geometry. Maximum 10k features / 100k positions; null geometries fail explicitly. No features are silently dropped.
- Mapbox ID or layer JSON → nine z16 PBF tile requests → `VectorTile.toGeoJSON` → the vector path. A source layer must be supplied. It is a fixed local snapshot; tile clipping and duplicated edge features are retained. Styles/expressions are not translated. Requests fail as a unit before a display layer is added.
- PNG/JPEG + explicit bounds → browser image → Leaflet ImageOverlay + textured Three plane.
- GeoTIFF → embedded CRS/bounds → readRasters at ≤1024 px longest dimension → RGBA image. NoData/invalid first-band values are transparent. Single-band finite min/max stretch, first 3 bands clipped for RGB; not a scientific renderer or terrain model. Alpha bands and colour palettes are not interpreted. Other CRS or rotation requires preprocessing.
- WMS → GetMap 1024×1024 PNG → same image pipeline. 1.3.0 explicitly uses CRS:84, avoiding EPSG:4326 axis ambiguity. 1.1.1 uses EPSG:4326 longitude first. Service must support the selected CRS and CORS. Capabilities XML populates named layers and GetMap URL. It does not automatically choose service extent.

WMS JSON format:

```json
{
  "type": "wms",
  "url": "https://example.org/wms",
  "layers": "namespace:layer",
  "version": "1.3.0"
}
```

Uses bounds entered in the UI. GetCapabilities XML and this JSON are configurations; fetching the image requires network access. Mapbox layer JSON must contain an inline vector source with `url: mapbox://account.tileset` and a `source-layer`, or a `tileset` field and `source-layer`. Full style JSON, expressions, string source references, and arbitrary tile servers are not supported in this release.

## Sensor lifecycle

Start camera AR is an explicit user action. Orientation permission is requested within the click gesture, alongside the camera. Camera permission failure falls back to preview. Location failure is shown; a manually set anchor can be used while stationary. Device quaternion uses the camera optical frame and screen rotation. Absolute/iOS compass heading is used when available; relative sensors require manual heading correction. There is no WebXR/VPS/visual tracking, terrain following, or physical occlusion. Field accuracy is unverified.

Stop, leaving AR, page hide and visibility loss release camera tracks and GPS and detach orientation listeners. Layers remain in memory until removed or the page reloads. Removed layer geometries/materials/textures are disposed. No analytics, localStorage, credential persistence or upload backend.

## Operations

Run Node 22+ tests and serve via Python 3 static HTTP for localhost. Phones require an HTTPS deployment. Browser dependencies are pinned to explicit versions on third-party CDNs. Internet access and WebGL are required. A CDN outage can prevent initialization. Use browser console for request/module errors and the visible status panel for import/permission failures; no background monitoring service is deployed. CI verifies contracts and syntax. Roll back by serving a previous commit.

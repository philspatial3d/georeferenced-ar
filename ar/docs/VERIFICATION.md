# Verification — 2026-11-11

## Passed

- Node 22+ spatial-contract suite: seven tests for east/north local metre conversion, invalid bounds/CRS/geometries, example feature counts and polygon holes, WMS 1.3.0 CRS:84 and 1.1.1 axis contracts, stale query parameter replacement, and Mercator/tile conversion.
- `node --check ar/app.js` and `ar/geo.js`.
- Chromium: real CDN modules loaded; survey GeoJSON populated a layer, rendered route and polygon with hole in 3D; screenshot visually inspected.
- Chromium: uploaded a generated EPSG:4326 float GeoTIFF (16×16, known bounds and NoData metadata); a raster layer was added successfully.
- Chromium: bundled PNG example produced a map image layer.
- WMS capabilities example populated endpoint, layer and 1.1.1 version. A controlled browser response using the bundled synthetic PNG exercised GetMap → decoded image → layer stack; mobile viewport captured at 390×844.
- Direct HTTPS GetMap for mundialis with WMS 1.1.1 / EPSG:4326 returned HTTP 200 image/png and CORS `*`. The WMS 1.3.0 CRS:84 request was rejected by that provider; the example was corrected to 1.1.1.

## Limits and unresolved external checks

- The live Chromium GetMap request to mundialis encountered a CORS failure despite the successful direct request. The viewer reports the failure and the documentation requires CORS-compatible services. This external example is service-dependent; its live browser retrieval is **not verified**. The controlled browser response proves the import flow, not provider availability.
- No authenticated Mapbox request was made; no user token was consumed. Public-token validation and service format contracts are implemented; account permissions and end-to-end tile retrieval remain unverified.
- Camera, GPS, compass, magnetic north alignment, iOS permission behavior, camera FOV and physical positioning have **not** been tested on a phone. This is a prototype camera overlay, not surveyed AR.
- EPSG:3857 TIFF conversion and rotated-TIFF rejection are implemented but not browser-tested. TIFFs beyond the documented formats need preprocessing. Real numerical accuracy is not claimed for raster reprojection.
- No static hosting deployment is included. Run `npm start` locally, or serve the repository/`ar` folder on HTTPS for phone use.

The original Building Generator `ar.html` was inspected and left unchanged during this spin-off. No CAV2 files were touched.

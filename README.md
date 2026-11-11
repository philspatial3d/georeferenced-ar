# Fieldframe — georeferenced augmented reality

A standalone geographic layer viewer spun out of the camera-overlay concept in Mapbox Building Generator's `ar.html`. General geographic data replaces building configurations. The original project is unchanged by this spin-off.

**Open `ar/ar.html` through a web server.** No build step. It imports pinned browser dependencies from CDNs; network access is required.

```sh
npm start
# http://localhost:8787/ar/ar.html
npm test
```

For a phone, host the entire repository on HTTPS. A phone cannot use your computer's `localhost`. Camera, location and motion require browser permission. Map and orbit preview work without sensors.

- [User guide](ar/docs/index.html)
- [Five examples](ar/docs/examples.html)
- [Architecture and format contracts](ar/docs/ARCHITECTURE.md)
- [Provenance and third-party sources](ar/docs/SOURCES.md)

## Supported inputs

| Input               | Contract                                                                                                                                                              |
| ------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| GeoJSON             | WGS84 longitude/latitude, all standard geometries including collections; polygons need closed rings; rendered flat, Z ignored                                         |
| Mapbox vector tiles | Tileset ID + source-layer + user's public token; also upload a layer JSON with inline vector `source.url` and `source-layer`; fixed nine-tile z16 snapshot            |
| PNG / JPEG          | User supplies west,south,east,north bounds in WGS84                                                                                                                   |
| GeoTIFF             | Embedded EPSG:4326 or EPSG:3857, north-up; maximum output dimension 1024 px; one band min/max grayscale or first three bands clipped to 8-bit RGB; NoData transparent |
| WMS                 | Endpoint + named layer + WGS84 bounds; 1.3.0 CRS:84 or 1.1.1 EPSG:4326; GetCapabilities XML can populate endpoint/layer selector; JSON `type:wms` accepted            |

Mapbox style documents, expressions, raster tilesets, arbitrary EPSG codes, GeoPDF, shapefile, rotated TIFFs, and WMS project files are not imported. A WMS “file” is service metadata/configuration, not the imagery itself. Mapbox layer JSON with a string source ID must be converted to the documented inline source form.

## Positioning and limits

This is **GPS + orientation camera-overlay AR**, not WebXR visual anchoring, VPS or surveyed positioning. There is no real-world occlusion or ground/terrain reconstruction. Use known landmarks and heading correction. Location accuracy is displayed; device compass drift and camera FOV affect alignment. Relative device headings need manual calibration. The anchor is fixed while GPS moves the camera in east/up/south local metres. Latitude is limited to ±85°, layers to 20 km of anchor, 10,000 features / 100,000 vertices per import, uploads to 50 MB. Split antimeridian data and simplify dense layers. No topology repair is performed.

Local files and tokens are kept in page memory, without application storage or uploads. The browser contacts CDNs, OSM and any remote services you select. Those services receive requests, bounds and applicable credentials. Reload clears the layer session. Permission errors surface in the status area; leaving AR or hiding the page stops camera and GPS.

## Verification

Run `npm test` for spatial validation, east/north frame, WMS parameter/axis order, service configuration, and example contracts. Browser verification is recorded in `ar/docs/VERIFICATION.md`. Real-device AR calibration requires physical field testing; desktop previews do not establish positional accuracy.

## Publishing / rollback

Serve static files on HTTPS with a host that permits CDN module loading. No server secrets are needed. Mapbox usage may incur charges on the supplied account. Revert to a previous git commit and republish those static files to roll back. CI runs the Node tests on pushes and pull requests.

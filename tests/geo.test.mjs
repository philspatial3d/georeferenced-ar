import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  local,
  bounds,
  normalizeGeoJSON,
  wmsURL,
  mercatorToLonLat,
  tileFor,
  extent,
} from "../ar/geo.js";
test("local metres point east and north, origin is zero", () => {
  assert.deepEqual(local([0, 0], [0, 0]), [0, 0, -0]);
  assert.ok(Math.abs(local([0.001, 0], [0, 0])[0] - 111.31949) < 0.001);
  assert.ok(local([0, 0.001], [0, 0])[2] < 0);
});
test("bounds reject reversed, NaN and dateline areas", () => {
  for (const b of [
    [1, 0, -1, 1],
    [0, 0, 1, NaN],
    [170, 0, -170, 5],
  ])
    assert.throws(() => bounds(b));
});
test("GeoJSON CRS and geometry validation prevents projected or broken imports", () => {
  assert.throws(() =>
    normalizeGeoJSON({ type: "Point", coordinates: [300000, 5000000] }),
  );
  assert.throws(() =>
    normalizeGeoJSON({
      type: "Polygon",
      coordinates: [
        [
          [0, 0],
          [1, 0],
          [1, 1],
          [0, 1],
        ],
      ],
    }),
  );
  assert.throws(() =>
    normalizeGeoJSON({ type: "LineString", coordinates: [[0, 0]] }),
  );
  assert.throws(() => normalizeGeoJSON({ type: "Feature", geometry: null }));
});
test("examples retain all features, holes and valid coordinates", () => {
  for (const [n, count] of [
    ["markers", 3],
    ["survey", 2],
  ]) {
    const d = normalizeGeoJSON(
      JSON.parse(
        readFileSync(
          new URL(`../ar/examples/${n}.geojson`, import.meta.url),
          "utf8",
        ),
      ),
    );
    assert.equal(d.features.length, count);
    assert.ok(extent(d)[0] < -79);
  }
  const d = JSON.parse(
    readFileSync(
      new URL("../ar/examples/survey.geojson", import.meta.url),
      "utf8",
    ),
  );
  assert.equal(d.features[1].geometry.coordinates.length, 2);
});
test("WMS 1.3 uses lon/lat CRS84, removes stale case-insensitive parameters and preserves auth query", () => {
  const u = new URL(
    wmsURL(
      "https://example.org/wms?bbox=bad&token=abc&crs=EPSG:4326",
      "land",
      [1, 2, 3, 4],
    ),
  );
  assert.equal(u.searchParams.get("CRS"), "CRS:84");
  assert.equal(u.searchParams.get("BBOX"), "1,2,3,4");
  assert.equal(u.searchParams.get("token"), "abc");
  assert.equal(u.searchParams.has("bbox"), false);
  assert.throws(() => wmsURL("javascript:alert(1)", "x", [1, 2, 3, 4]));
});
test("WMS 1.1 uses EPSG4326 without axis swap", () => {
  const u = new URL(
    wmsURL("https://example.org/wms", "a", [1, 2, 3, 4], "1.1.1"),
  );
  assert.equal(u.searchParams.get("SRS"), "EPSG:4326");
  assert.equal(u.searchParams.get("BBOX"), "1,2,3,4");
});
test("mercator origin and bounded slippy tile conversion", () => {
  assert.deepEqual(mercatorToLonLat(0, 0), [0, 0]);
  assert.deepEqual(tileFor(0, 0, 1), [1, 1]);
});

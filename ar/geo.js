/** Spatial contracts shared by the browser and Node tests. */
export const R = 6378137;
export function lonLat(p) {
  if (
    !Array.isArray(p) ||
    p.length < 2 ||
    !p.slice(0, 2).every(Number.isFinite) ||
    Math.abs(p[0]) > 180 ||
    Math.abs(p[1]) > 85
  )
    throw Error(
      "Use WGS84 longitude, latitude (latitude within ±85°). Reproject projected data before import.",
    );
  return p;
}
export function bounds(v) {
  const b = typeof v === "string" ? v.split(",").map(Number) : v;
  if (!Array.isArray(b) || b.length !== 4)
    throw Error("Bounds need west,south,east,north.");
  lonLat(b.slice(0, 2));
  lonLat(b.slice(2));
  if (b[0] >= b[2] || b[1] >= b[3])
    throw Error(
      "Bounds must increase west to east and south to north; split antimeridian data.",
    );
  return b;
}
export function local(p, origin) {
  lonLat(p);
  lonLat(origin);
  return [
    (((p[0] - origin[0]) * Math.PI) / 180) *
      R *
      Math.cos((origin[1] * Math.PI) / 180),
    0,
    ((-(p[1] - origin[1]) * Math.PI) / 180) * R,
  ];
}
export function mercatorToLonLat(x, y) {
  return [
    ((x / R) * 180) / Math.PI,
    ((2 * Math.atan(Math.exp(y / R)) - Math.PI / 2) * 180) / Math.PI,
  ];
}
export function normalizeGeoJSON(data) {
  if (data.crs && !JSON.stringify(data.crs).match(/CRS84|4326/))
    throw Error("Unsupported GeoJSON CRS. Reproject to EPSG:4326.");
  const features =
    data.type === "FeatureCollection"
      ? data.features
      : data.type === "Feature"
        ? [data]
        : [{ type: "Feature", properties: {}, geometry: data }];
  if (!Array.isArray(features) || !features.length || features.length > 10000)
    throw Error("Load 1–10,000 features per layer.");
  let count = 0;
  const levels = {
    Point: 0,
    MultiPoint: 1,
    LineString: 1,
    MultiLineString: 2,
    Polygon: 2,
    MultiPolygon: 3,
  };
  const check = (a, n) => {
    if (n === 0) {
      lonLat(a);
      if (a.length > 2 && !Number.isFinite(a[2]))
        throw Error("Invalid Z coordinate.");
      count++;
    } else {
      if (!Array.isArray(a) || !a.length) throw Error("Empty geometry.");
      a.forEach((x) => check(x, n - 1));
    }
  };
  const geom = (g) => {
    if (!g) throw Error("Null geometries are unsupported.");
    if (g.type === "GeometryCollection") {
      g.geometries.forEach(geom);
      return;
    }
    if (!(g.type in levels)) throw Error("Unsupported geometry type.");
    check(g.coordinates, levels[g.type]);
    if (g.type === "LineString" && g.coordinates.length < 2)
      throw Error("A line needs two positions.");
    if (/Polygon/.test(g.type)) {
      const rings = g.type === "Polygon" ? [g.coordinates] : g.coordinates;
      for (const poly of rings)
        for (const ring of poly)
          if (
            ring.length < 4 ||
            ring[0][0] !== ring.at(-1)[0] ||
            ring[0][1] !== ring.at(-1)[1]
          )
            throw Error(
              "Polygon rings must be closed with at least four positions.",
            );
    }
  };
  features.forEach((f) => {
    if (f.type !== "Feature") throw Error("Expected GeoJSON features.");
    geom(f.geometry);
  });
  if (count > 100000)
    throw Error(
      "Limit each import to 100,000 vertices. Tile or simplify larger data.",
    );
  return { type: "FeatureCollection", features };
}
export function extent(data) {
  let b = [Infinity, Infinity, -Infinity, -Infinity];
  function walk(g) {
    if (g.type === "GeometryCollection") return g.geometries.forEach(walk);
    function c(a) {
      if (typeof a[0] === "number") {
        b = [
          Math.min(b[0], a[0]),
          Math.min(b[1], a[1]),
          Math.max(b[2], a[0]),
          Math.max(b[3], a[1]),
        ];
      } else a.forEach(c);
    }
    c(g.coordinates);
  }
  data.features.forEach((f) => walk(f.geometry));
  return b;
}
export function wmsURL(endpoint, layer, b, version = "1.3.0") {
  bounds(b);
  const u = new URL(endpoint);
  if (!["http:", "https:"].includes(u.protocol))
    throw Error("WMS needs an HTTP(S) URL.");
  for (const key of [...u.searchParams.keys()])
    if (
      [
        "service",
        "request",
        "layers",
        "styles",
        "format",
        "transparent",
        "version",
        "crs",
        "srs",
        "bbox",
        "width",
        "height",
      ].includes(key.toLowerCase())
    )
      u.searchParams.delete(key);
  const p = {
    SERVICE: "WMS",
    REQUEST: "GetMap",
    VERSION: version,
    LAYERS: layer,
    STYLES: "",
    FORMAT: "image/png",
    TRANSPARENT: "TRUE",
    WIDTH: 1024,
    HEIGHT: 1024,
    BBOX: b.join(","),
  };
  p[version === "1.3.0" ? "CRS" : "SRS"] =
    version === "1.3.0" ? "CRS:84" : "EPSG:4326";
  Object.entries(p).forEach(([k, v]) => u.searchParams.set(k, v));
  return u.href;
}
export function tileFor(lon, lat, z) {
  return [
    Math.floor(((lon + 180) / 360) * 2 ** z),
    Math.floor(
      ((1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2) *
        2 ** z,
    ),
  ];
}

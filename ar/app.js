import * as THREE from "three";
import { OrbitControls } from "https://esm.sh/three@0.185.1/examples/jsm/controls/OrbitControls.js";
import {
  normalizeGeoJSON,
  extent,
  bounds,
  local,
  wmsURL,
  tileFor,
  mercatorToLonLat,
} from "./geo.js";
const $ = (id) => document.getElementById(id),
  layers = [];
let origin = [-79.3855, 43.643],
  mode = "map",
  stream,
  watch,
  fix,
  orientationSeen = false,
  cameraRun = 0;
const map = L.map("map").setView([origin[1], origin[0]], 17);
L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
  maxZoom: 19,
  attribution: "© OpenStreetMap contributors",
}).addTo(map);
const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
$("scene").append(renderer.domElement);
const scene = new THREE.Scene(),
  camera = new THREE.PerspectiveCamera(60, 1, 0.1, 30000),
  controls = new OrbitControls(camera, renderer.domElement);
const grid = new THREE.GridHelper(1000, 40, 0x3c7078, 0x23414a);
scene.add(grid);
camera.position.set(180, 220, 250);
controls.target.set(0, 0, 0);
const status = (message, error = false) => {
  $("status").textContent = message;
  $("status").classList.toggle("error", error);
};
const run = (fn) => async () => {
  try {
    await fn();
  } catch (e) {
    console.error(e);
    status(e.message, true);
  }
};
function resize() {
  renderer.setSize(
    $("scene").clientWidth || innerWidth,
    $("scene").clientHeight || innerHeight - 76,
  );
  camera.aspect =
    ($("scene").clientWidth || innerWidth) /
    ($("scene").clientHeight || innerHeight - 76);
  camera.updateProjectionMatrix();
  map.invalidateSize();
}
window.addEventListener("resize", resize);
resize();
function dispose(group) {
  group.traverse((o) => {
    o.geometry?.dispose();
    if (o.material) {
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
        m.map?.dispose();
        m.dispose();
      }
    }
  });
}
function vectorGroup(data, colour) {
  const group = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial({
    color: colour,
    transparent: true,
    opacity: 0.6,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const pos = (p) => {
    const a = local(p, origin);
    a[1] = 0.3;
    return new THREE.Vector3(...a);
  };
  const line = (coords) =>
    group.add(
      new THREE.Line(
        new THREE.BufferGeometry().setFromPoints(coords.map(pos)),
        new THREE.LineBasicMaterial({ color: colour }),
      ),
    );
  const polygon = (rings) => {
    const shape = new THREE.Shape(
      rings[0].map((p) => {
        const v = pos(p);
        return new THREE.Vector2(v.x, -v.z);
      }),
    );
    for (const ring of rings.slice(1))
      shape.holes.push(
        new THREE.Path(
          ring.map((p) => {
            const v = pos(p);
            return new THREE.Vector2(v.x, -v.z);
          }),
        ),
      );
    const mesh = new THREE.Mesh(new THREE.ShapeGeometry(shape), mat.clone());
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.y = 0.2;
    group.add(mesh);
    rings.forEach(line);
  };
  function draw(g) {
    const c = g.coordinates;
    switch (g.type) {
      case "Point": {
        const mesh = new THREE.Mesh(
          new THREE.SphereGeometry(2, 12, 8),
          mat.clone(),
        );
        mesh.position.copy(pos(c));
        mesh.position.y += 2;
        group.add(mesh);
        break;
      }
      case "MultiPoint":
        c.forEach((p) => draw({ type: "Point", coordinates: p }));
        break;
      case "LineString":
        line(c);
        break;
      case "MultiLineString":
        c.forEach(line);
        break;
      case "Polygon":
        polygon(c);
        break;
      case "MultiPolygon":
        c.forEach(polygon);
        break;
      case "GeometryCollection":
        g.geometries.forEach(draw);
    }
  }
  data.features.forEach((f) => draw(f.geometry));
  mat.dispose();
  return group;
}
function checkArea(b) {
  const sw = local(b.slice(0, 2), origin),
    ne = local(b.slice(2), origin);
  if (Math.max(...[...sw, ...ne].map(Math.abs)) > 20000)
    throw Error(
      "Layer is more than 20 km from the anchor. Set the anchor near your data before importing.",
    );
}
function fit(b) {
  map.fitBounds(
    [
      [b[1], b[0]],
      [b[3], b[2]],
    ],
    {
      maxZoom: 18,
      paddingTopLeft: innerWidth > 700 ? [400, 40] : [20, 30],
      paddingBottomRight: [30, innerWidth > 700 ? 40 : innerHeight * 0.5],
    },
  );
  const a = local([(b[0] + b[2]) / 2, (b[1] + b[3]) / 2], origin),
    d = Math.max(
      60,
      Math.abs(local(b.slice(2), origin)[0] - local(b.slice(0, 2), origin)[0]),
      Math.abs(local(b.slice(2), origin)[2] - local(b.slice(0, 2), origin)[2]),
    );
  controls.target.set(a[0], 0, a[2]);
  camera.position.set(a[0] + d * 0.6, d, a[2] + d);
  controls.update();
}
function stack() {
  $("credits").textContent = [
    ...new Set(layers.filter((l) => l.visible).map((l) => l.attribution)),
  ].join(" · ");
  $("layers").replaceChildren();
  $("count").textContent = layers.length;
  $("empty").hidden = layers.length > 0;
  for (const layer of layers) {
    const li = document.createElement("li"),
      row = document.createElement("div");
    row.className = "row";
    const toggle = document.createElement("input");
    toggle.type = "checkbox";
    toggle.checked = layer.visible;
    toggle.setAttribute("aria-label", `Show ${layer.name}`);
    toggle.onchange = () => {
      layer.visible = toggle.checked;
      layer.group.visible = layer.visible;
      if (layer.visible) layer.map.addTo(map);
      else layer.map.remove();
      $("credits").textContent = [
        ...new Set(layers.filter((l) => l.visible).map((l) => l.attribution)),
      ].join(" · ");
    };
    const name = document.createElement("span");
    name.textContent = layer.name;
    name.style.color = layer.colour || "#80ede0";
    const focus = document.createElement("button");
    focus.textContent = "↗";
    focus.title = "Fit layer";
    focus.onclick = () => fit(layer.b);
    const remove = document.createElement("button");
    remove.textContent = "×";
    remove.setAttribute("aria-label", `Remove ${layer.name}`);
    remove.onclick = () => {
      layer.map.remove();
      scene.remove(layer.group);
      dispose(layer.group);
      layers.splice(layers.indexOf(layer), 1);
      stack();
    };
    row.append(toggle, name, focus, remove);
    const opacity = document.createElement("input");
    opacity.type = "range";
    opacity.min = 0;
    opacity.max = 1;
    opacity.step = 0.05;
    opacity.value = 1;
    opacity.setAttribute("aria-label", `Opacity ${layer.name}`);
    opacity.oninput = () => {
      layer.map.setOpacity?.(+opacity.value);
      layer.map.setStyle?.({
        opacity: +opacity.value,
        fillOpacity: 0.35 * +opacity.value,
      });
      layer.group.traverse((o) => {
        if (o.material) {
          o.material.transparent = true;
          o.material.opacity = +opacity.value * (o.isMesh ? 0.65 : 1);
        }
      });
    };
    li.append(row, opacity);
    $("layers").append(li);
  }
}
function add(layer) {
  layer.attribution = $("attribution").value || "User supplied data";
  layer.visible = true;
  layer.map.addTo(map);
  scene.add(layer.group);
  layers.push(layer);
  stack();
  if (mode !== "ar") fit(layer.b);
  status(`Added ${layer.name}. ${layers.length} layer(s).`);
}
function addVector(raw, name) {
  const data = normalizeGeoJSON(raw),
    b = extent(data);
  checkArea(b);
  const colour = $("colour").value;
  const group = vectorGroup(data, colour);
  const ml = L.geoJSON(data, {
    style: { color: colour, weight: 3, fillOpacity: 0.25 },
    pointToLayer: (f, ll) => L.circleMarker(ll, { radius: 7, color: colour }),
    onEachFeature: (f, l) => {
      const p = document.createElement("span");
      p.textContent = f.properties?.name || name;
      l.bindPopup(p);
    },
  });
  add({ name, b, group, map: ml, colour });
}
async function imageElement(url) {
  const img = new Image();
  img.crossOrigin = "anonymous";
  img.src = url;
  await img.decode();
  return img;
}
async function addImage(url, b, name) {
  bounds(b);
  checkArea(b);
  const img = await imageElement(url),
    texture = new THREE.Texture(img);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  const sw = local(b.slice(0, 2), origin),
    ne = local(b.slice(2), origin);
  const group = new THREE.Group(),
    mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(ne[0] - sw[0], sw[2] - ne[2]),
      new THREE.MeshBasicMaterial({
        map: texture,
        transparent: true,
        opacity: 0.75,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(
    (sw[0] + ne[0]) / 2,
    0.1 + layers.length * 0.03,
    (sw[2] + ne[2]) / 2,
  );
  group.add(mesh);
  add({
    name,
    b,
    group,
    map: L.imageOverlay(
      url,
      [
        [b[1], b[0]],
        [b[3], b[2]],
      ],
      { opacity: 0.75 },
    ),
  });
}
async function geotiff(file) {
  const { fromArrayBuffer } = await import("https://esm.sh/geotiff@2.1.3");
  const tif = await fromArrayBuffer(await file.arrayBuffer()),
    im = await tif.getImage(),
    keys = im.getGeoKeys();
  const crs = keys.ProjectedCSTypeGeoKey || keys.GeographicTypeGeoKey;
  if (![4326, 3857].includes(crs))
    throw Error(
      "GeoTIFF requires EPSG:4326 or EPSG:3857. Reproject other CRS first.",
    );
  if (im.fileDirectory.ModelTransformation)
    throw Error("Rotated GeoTIFFs must be warped to a north-up raster first.");
  let b = im.getBoundingBox();
  if (crs === 3857)
    b = [...mercatorToLonLat(b[0], b[1]), ...mercatorToLonLat(b[2], b[3])];
  bounds(b);
  checkArea(b);
  const scale = Math.min(1, 1024 / Math.max(im.getWidth(), im.getHeight())),
    w = Math.max(1, Math.round(im.getWidth() * scale)),
    h = Math.max(1, Math.round(im.getHeight() * scale));
  const samples = await im.readRasters({ width: w, height: h });
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d"),
    pixels = ctx.createImageData(w, h),
    no = im.getGDALNoData() === null ? NaN : Number(im.getGDALNoData());
  let min = Infinity,
    max = -Infinity;
  for (const v of samples[0])
    if (Number.isFinite(v) && v !== no) {
      min = Math.min(min, v);
      max = Math.max(max, v);
    }
  if (!Number.isFinite(min)) throw Error("Raster has no valid pixels.");
  for (let i = 0; i < w * h; i++) {
    let valid = Number.isFinite(samples[0][i]) && samples[0][i] !== no;
    for (let c = 0; c < 3; c++) {
      const value = samples[Math.min(c, samples.length - 1)][i];
      pixels.data[i * 4 + c] =
        samples.length >= 3
          ? Math.max(0, Math.min(255, value))
          : (255 * (value - min)) / (max - min || 1);
    }
    pixels.data[i * 4 + 3] = valid ? 255 : 0;
  }
  ctx.putImageData(pixels, 0, 0);
  await addImage(
    canvas.toDataURL(),
    b,
    `${file.name} · ${samples.length === 1 ? `${min.toPrecision(4)}–${max.toPrecision(4)} grayscale` : "RGB clipped to 0–255"}`,
  );
}
async function addWMS(endpoint, layer, version) {
  if (!layer) throw Error("Choose a WMS layer name.");
  const response = await fetch(
    wmsURL(endpoint, layer, bounds($("bounds").value), version),
    { signal: AbortSignal.timeout(20000) },
  ).catch(() => {
    throw Error(
      "WMS request blocked or timed out. Verify CORS, HTTPS, service availability and supported CRS.",
    );
  });
  if (
    !response.ok ||
    !response.headers.get("content-type")?.startsWith("image/")
  ) {
    const text = await response.text();
    const xml = new DOMParser().parseFromString(text, "application/xml");
    throw Error(
      "WMS: " +
        (xml
          .querySelector("ServiceException, ExceptionText")
          ?.textContent.trim() ||
          `image request failed (${response.status}); check CORS, layer and CRS.`),
    );
  }
  const blob = await response.blob();
  const url = await new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result);
    r.onerror = reject;
    r.readAsDataURL(blob);
  });
  await addImage(url, bounds($("bounds").value), `WMS · ${layer}`);
}
function capabilities(text) {
  const xml = new DOMParser().parseFromString(text, "application/xml");
  if (xml.querySelector("parsererror")) throw Error("Invalid WMS XML.");
  const ns = "http://www.w3.org/1999/xlink";
  const online = xml.querySelector("GetMap OnlineResource");
  const endpoint =
    online?.getAttributeNS(ns, "href") || online?.getAttribute("xlink:href");
  const names = [...xml.querySelectorAll("Layer > Name")].map((n) =>
    n.textContent.trim(),
  );
  if (!endpoint || !names.length)
    throw Error("No WMS GetMap endpoint or named layers in XML.");
  $("wms").value = endpoint;
  $("wmsLayer").value = names[0];
  $("wmsVersion").value =
    xml.documentElement.getAttribute("version") === "1.1.1" ? "1.1.1" : "1.3.0";
  const select = document.createElement("select");
  select.setAttribute("aria-label", "Capabilities layer");
  names.forEach((n) => {
    const o = document.createElement("option");
    o.textContent = n;
    select.append(o);
  });
  select.onchange = () => ($("wmsLayer").value = select.value);
  $("wmsLayer").parentNode.querySelector("select")?.remove();
  $("wmsLayer").parentNode.append(select);
  $("wms").closest("details").open = true;
  status(
    `Read ${names.length} WMS layers. Choose one, set bounds, then Add WMS image.`,
  );
}
async function mapbox(config) {
  const source = config?.source || {},
    id = config?.tileset || $("tileset").value.trim(),
    layer = config?.["source-layer"] || $("sourceLayer").value.trim(),
    token = $("token").value.trim();
  if (!layer) throw Error("Specify the vector source-layer name.");
  if (!token.startsWith("pk."))
    throw Error("Enter your own public Mapbox pk. token.");
  let tileset = id || source.url?.replace("mapbox://", "");
  if (!/^[\w.-]+$/.test(tileset || ""))
    throw Error(
      "Use a Mapbox tileset ID or a layer JSON with source.url: mapbox://account.id.",
    );
  const [{ VectorTile }, { default: Pbf }] = await Promise.all([
    import("https://esm.sh/@mapbox/vector-tile@2.0.3"),
    import("https://esm.sh/pbf@4.0.1"),
  ]);
  const z = 16,
    [cx, cy] = tileFor(...origin, z),
    features = [];
  status("Loading nine vector tiles…");
  for (let x = cx - 1; x <= cx + 1; x++)
    for (let y = cy - 1; y <= cy + 1; y++) {
      const url = `https://api.mapbox.com/v4/${tileset}/${z}/${x}/${y}.vector.pbf?access_token=${encodeURIComponent(token)}`;
      const r = await fetch(url);
      if (!r.ok)
        throw Error(
          `Mapbox request failed (${r.status}). Check token, tileset access and layer name.`,
        );
      const vt = new VectorTile(new Pbf(await r.arrayBuffer())),
        l = vt.layers[layer];
      if (l)
        for (let i = 0; i < l.length; i++) {
          features.push(l.feature(i).toGeoJSON(x, y, z));
          if (features.length > 10000)
            throw Error(
              "Too many features. Use a smaller or filtered tileset.",
            );
        }
    }
  if (!features.length)
    throw Error("No features in that source-layer near this anchor.");
  addVector(
    { type: "FeatureCollection", features },
    `Mapbox · ${layer} (z16 snapshot)`,
  );
}
async function upload(file) {
  if (file.size > 50 * 1024 * 1024)
    throw Error("File exceeds 50 MB. Crop or simplify it first.");
  if (/\.tiff?$/i.test(file.name)) return geotiff(file);
  if (/\.(png|jpe?g)$/i.test(file.name)) {
    const url = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(Error("Image read failed."));
      reader.readAsDataURL(file);
    });
    await addImage(url, bounds($("bounds").value), file.name);
    return;
  }
  const text = await file.text();
  if (/\.xml$/i.test(file.name)) return capabilities(text);
  const d = JSON.parse(text);
  if (d.type === "wms") return addWMS(d.url, d.layers, d.version || "1.3.0");
  if (d.tileset || d["source-layer"]) return mapbox(d);
  return addVector(d, file.name);
}
function stop() {
  cameraRun++;
  orientationSeen = false;
  stream?.getTracks().forEach((t) => t.stop());
  stream = null;
  $("camera").srcObject = null;
  if (watch !== undefined) navigator.geolocation.clearWatch(watch);
  watch = undefined;
  window.removeEventListener("deviceorientation", orient);
  window.removeEventListener("deviceorientationabsolute", orient);
  $("stop").hidden = true;
  $("accuracy").textContent = "Location off · camera off";
}
function setMode(next) {
  if (next !== "ar") stop();
  mode = next;
  document.body.classList.toggle("ar", next === "ar");
  $("map").style.display = next === "map" ? "block" : "none";
  $("scene").style.display = next === "map" ? "none" : "block";
  $("camera").hidden = next !== "ar";
  grid.visible = next === "preview";
  controls.enabled = next === "preview";
  if (next === "preview")
    fit(layers.at(-1)?.b || [-79.388, 43.641, -79.383, 43.645]);
  resize();
  $("stageNote").textContent =
    next === "ar"
      ? "Approximate camera overlay · calibrate heading"
      : "WGS84 · local metre frame · North ↑";
}
function locate(p) {
  fix = p;
  const a = local([p.coords.longitude, p.coords.latitude], origin);
  if (mode === "ar") camera.position.set(a[0], +$("eye").value, a[2]);
  $("accuracy").textContent =
    `GPS ±${Math.round(p.coords.accuracy)} m · ${orientationSeen ? "orientation received" : "align heading manually"} · camera ${stream ? "on" : "off"}`;
}
function orient(e) {
  if (e.alpha === null || e.beta === null || e.gamma === null) return;
  orientationSeen = true;
  const rad = Math.PI / 180,
    screenAngle = (screen.orientation?.angle || window.orientation || 0) * rad;
  const q = new THREE.Quaternion().setFromEuler(
    new THREE.Euler(e.beta * rad, e.alpha * rad, -e.gamma * rad, "YXZ"),
  );
  q.multiply(
    new THREE.Quaternion().setFromAxisAngle(
      new THREE.Vector3(1, 0, 0),
      -Math.PI / 2,
    ),
  );
  q.multiply(
    new THREE.Quaternion().setFromAxisAngle(
      new THREE.Vector3(0, 0, 1),
      -screenAngle,
    ),
  );
  if (Number.isFinite(e.webkitCompassHeading)) {
    const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(q);
    const current = Math.atan2(-forward.x, -forward.z);
    q.premultiply(
      new THREE.Quaternion().setFromAxisAngle(
        new THREE.Vector3(0, 1, 0),
        -current - e.webkitCompassHeading * rad,
      ),
    );
  }
  q.premultiply(
    new THREE.Quaternion().setFromAxisAngle(
      new THREE.Vector3(0, 1, 0),
      -$("heading").value * rad,
    ),
  );
  if (mode === "ar") camera.quaternion.copy(q);
}
$("arMode").onclick = run(async () => {
  if (!window.isSecureContext)
    throw Error("Camera AR needs HTTPS or localhost.");
  if (!navigator.mediaDevices?.getUserMedia)
    throw Error("Camera access unavailable in this browser.");
  const attempt = ++cameraRun;
  $("arMode").disabled = true;
  try {
    const permission =
      typeof DeviceOrientationEvent !== "undefined" &&
      DeviceOrientationEvent.requestPermission
        ? DeviceOrientationEvent.requestPermission()
        : Promise.resolve("granted");
    const video = navigator.mediaDevices.getUserMedia({
      video: { facingMode: { ideal: "environment" } },
      audio: false,
    });
    const [motion, feed] = await Promise.allSettled([permission, video]);
    if (feed.status === "rejected") throw feed.reason;
    if (attempt !== cameraRun) {
      feed.value.getTracks().forEach((t) => t.stop());
      return;
    }
    stream = feed.value;
    $("camera").srcObject = stream;
    await $("camera").play();
    if (attempt !== cameraRun) return;
    setMode("ar");
    camera.position.set(0, +$("eye").value, 0);
    camera.rotation.set(0, 0, 0);
    window.addEventListener("deviceorientation", orient);
    window.addEventListener("deviceorientationabsolute", orient);
    watch = navigator.geolocation.watchPosition(
      locate,
      (e) =>
        status(
          `Camera on; location unavailable: ${e.message}. Set a known anchor and remain there.`,
          true,
        ),
      { enableHighAccuracy: true, maximumAge: 1000, timeout: 15000 },
    );
    $("stop").hidden = false;
    status(
      motion.status === "fulfilled" && motion.value === "granted"
        ? "Camera on. Wait for GPS, face a known landmark and calibrate heading."
        : "Motion permission unavailable; camera faces north. Use heading correction.",
    );
  } catch (e) {
    stop();
    setMode("preview");
    throw e;
  } finally {
    $("arMode").disabled = false;
  }
});
$("mapMode").onclick = () => setMode("map");
$("previewMode").onclick = () => setMode("preview");
$("stop").onclick = () => setMode("map");
$("heading").oninput = () => {
  $("headingValue").textContent = $("heading").value + "°";
  if (mode === "ar" && !orientationSeen)
    camera.rotation.set(0, (-$("heading").value * Math.PI) / 180, 0);
};
$("fov").onchange = () => {
  camera.fov = Math.max(25, Math.min(100, +$("fov").value || 60));
  camera.updateProjectionMatrix();
};
$("eye").onchange = () => {
  if (mode === "ar") camera.position.y = Math.max(0.5, +$("eye").value || 1.7);
};
function setAnchor(p) {
  bounds([p[0] - 0.00001, p[1] - 0.00001, p[0] + 0.00001, p[1] + 0.00001]);
  if (layers.length)
    throw Error(
      "Remove existing layers before changing anchor, then reimport them.",
    );
  origin = p;
  $("anchor").value = p.join(",");
  map.setView([p[1], p[0]], 17);
  status("Anchor set. Import nearby layers.");
}
$("setAnchor").onclick = run(() =>
  setAnchor($("anchor").value.split(",").map(Number)),
);
$("gps").onclick = run(async () => {
  if (layers.length)
    throw Error("Remove layers before moving the anchor to your location.");
  const p = await new Promise((resolve, reject) =>
    navigator.geolocation.getCurrentPosition(resolve, reject, {
      enableHighAccuracy: true,
      timeout: 15000,
    }),
  );
  setAnchor([p.coords.longitude, p.coords.latitude]);
  locate(p);
});
$("upload").onchange = run(async () => {
  for (const f of $("upload").files) await upload(f);
  $("upload").value = "";
});
$("mapboxAdd").onclick = run(() => mapbox());
$("wmsAdd").onclick = run(() =>
  addWMS($("wms").value, $("wmsLayer").value, $("wmsVersion").value),
);
window.addEventListener("pagehide", stop);
document.addEventListener("visibilitychange", () => {
  if (document.hidden && mode === "ar") setMode("map");
});
renderer.setAnimationLoop(() => {
  if (mode === "preview") controls.update();
  if (mode !== "map") renderer.render(scene, camera);
});
const example = new URLSearchParams(location.search).get("example");
if (example)
  run(async () => {
    if (!["markers", "survey", "raster", "mapbox", "wms"].includes(example))
      throw Error("Unknown example.");
    $("attribution").value = ["markers", "survey", "raster"].includes(example)
      ? "Synthetic demonstration data"
      : example === "mapbox"
        ? "© Mapbox · © OpenStreetMap contributors"
        : "© OpenStreetMap contributors · mundialis";
    if (example === "raster")
      await addImage(
        "examples/coverage.png",
        bounds($("bounds").value),
        "Illustrative coverage · synthetic",
      );
    else if (example === "wms") {
      capabilities(await (await fetch("examples/wms.xml")).text());
    } else if (example === "mapbox") {
      $("tileset").value = "mapbox.mapbox-streets-v8";
      $("sourceLayer").value = "road";
      $("tileset").closest("details").open = true;
      status("Enter a public Mapbox token, then Load local Mapbox tiles.");
    } else
      addVector(
        await (await fetch(`examples/${example}.geojson`)).json(),
        example === "markers"
          ? "Field observations · synthetic"
          : "Route & survey boundary · synthetic",
      );
  })();

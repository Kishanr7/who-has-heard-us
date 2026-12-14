// EOX WGS84 WMTS: 2^(z+1) columns from the antimeridian, 2^z rows from the north pole.
// Render geographic patches on the actual sphere so a zoom never changes the projection.
import * as THREE from 'three';
import { vectorAt } from './earth.js';

const endpoint = 'https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless-2025/default/WGS84/';
const limit = 48, concurrency = 4;
const box = new THREE.Box3(), point = new THREE.Vector3();

function visible(frustum, eye, level) {
  const tiles = [];
  function visit(z, x, y) {
    if (tiles.length > limit) return;
    const arc = 180 / 2 ** z, west = x * arc - 180, north = 90 - y * arc;
    // At z >= 1 no tile crosses an equator or a quadrant boundary. Its
    // Cartesian extrema are at the corners, including the poles.
    box.makeEmpty();
    for (const lat of [north, north - arc]) for (const lon of [west, west + arc]) {
      box.expandByPoint(vectorAt(lat, lon, point));
    }
    if (!frustum.intersectsBox(box)) return;
    box.getCenter(point);
    const radius = point.distanceTo(box.max);
    if (point.dot(eye) + radius * eye.length() < 1) return;
    if (z < level) {
      for (let i = 0; i < 4; i++) visit(z + 1, 2*x + (i%2), 2*y + (i>>1));
    } else {
      const distance = vectorAt(north - arc/2, west + arc/2, point).distanceToSquared(eye);
      tiles.push({ key: z + '/' + y + '/' + x, z, x, y, distance });
    }
  }
  for (let y = 0; y < 2; y++) for (let x = 0; x < 4; x++) visit(1,x,y);
  return tiles.sort((a,b) => a.distance - b.distance);
}

function patch({ z, x, y }, image) {
  const step = Math.PI / 2 ** z, subdivisions = Math.max(4, 512 / 2 ** z);
  const geo = new THREE.SphereGeometry(1, subdivisions, subdivisions, x * step, step, y * step, step);
  const map = new THREE.Texture(image);
  map.colorSpace = THREE.SRGBColorSpace;
  map.needsUpdate = true;
  // The coarse globe is always underneath. Keep previous imagery visible while refining.
  const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({
    map, transparent: true, depthTest: false, depthWrite: false, opacity: 0,
  }));
  mesh.renderOrder = z + 1;
  return mesh;
}

export function satelliteLayer(scene, redraw, report, reduced) {
  const cache = new Map(), pending = new Map(), failed = new Set(), fading = new Set();
  const frustum = new THREE.Frustum(), matrix = new THREE.Matrix4();
  let wanted = new Map(), timer, retryTimer, disposed = false, settled = false;
  let badSets = 0, errors = 0, counted = false;
  const disconnected = () => navigator.onLine === false;

  function release(mesh) {
    scene.remove(mesh);
    fading.delete(mesh);
    mesh.geometry.dispose();
    mesh.material.map.dispose();
    mesh.material.dispose();
  }
  function status() {
    if (!wanted.size) return;
    let loaded = 0, missing = 0;
    for (const key of wanted.keys()) {
      if (cache.has(key)) loaded++;
      if (failed.has(key)) missing++;
    }
    // A pan, a cancelled fetch or an undecodable image says nothing about connectivity.
    // Judge a settled set once, after all requests have had a chance to succeed.
    const finished = loaded + missing === wanted.size;
    if (loaded) badSets = 0;
    if (finished && !counted) {
      counted = true;
      if (!loaded) badSets = errors >= Math.min(concurrency, wanted.size) ? badSets + 1 : 0;
    }
    if ((finished && missing || disconnected()) && !retryTimer) retryTimer = setTimeout(retry, 20000);
    if (disconnected() || badSets >= 2) { report('offline'); return; }
    report(finished ? (missing ? 'partial' : 'ready') : 'loading');
    if (finished && !missing && !fading.size) {
      for (const [key, mesh] of cache) mesh.visible = wanted.has(key);
    }
  }
  async function download(tile) {
    const { key } = tile;
    const controller = new AbortController();
    pending.set(key, controller);
    const timeout = setTimeout(() => controller.abort(), 12000);
    let url, fetching = true;
    try {
      const response = await fetch(endpoint + key + '.jpg', {
        signal: controller.signal, credentials: 'omit', referrerPolicy: 'no-referrer',
      });
      if (!response.ok) throw Error('Tile unavailable');
      const blob = await response.blob();
      fetching = false;
      url = URL.createObjectURL(blob);
      const image = new Image();
      image.src = url;
      await image.decode();
      if (disposed || !wanted.has(key) || pending.get(key) !== controller) return;
      const mesh = patch(tile, image);
      scene.add(mesh);
      cache.set(key, mesh);
      if (reduced) mesh.material.opacity = 1;
      else fading.add(mesh);
      while (cache.size > 96) {
        const oldest = cache.keys().next().value;
        release(cache.get(oldest));
        cache.delete(oldest);
      }
      redraw();
    } catch (error) {
      if (!disposed && wanted.has(key) && pending.get(key) === controller) {
        failed.add(key);
        if (fetching && !controller.signal.aborted && error.name !== 'AbortError') errors++;
      }
    } finally {
      clearTimeout(timeout);
      if (url) URL.revokeObjectURL(url);
      if (pending.get(key) === controller) pending.delete(key);
      if (!disposed) { status(); pump(); }
    }
  }
  function pump() {
    if (!settled || disconnected()) return;
    for (const [key, tile] of wanted) {
      if (pending.size >= concurrency) break;
      if (!cache.has(key) && !pending.has(key) && !failed.has(key)) download(tile);
    }
  }
  function resetSet() {
    clearTimeout(retryTimer);
    retryTimer = null;
    failed.clear();
    counted = false;
    errors = 0;
  }
  function retry() {
    if (disposed || !wanted.size || (!retryTimer && !failed.size && !disconnected())) return;
    resetSet();
    status();
    pump();
  }
  function cancel() {
    resetSet();
    badSets = 0;
    clearTimeout(timer);
    for (const request of pending.values()) request.abort();
    pending.clear();
    settled = false;
  }
  function update(camera, height) {
    camera.updateMatrixWorld();
    frustum.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    const altitude = camera.position.length() - 1;
    const pixelsPerRadian = height / (2 * altitude * Math.tan(camera.fov * Math.PI / 360));
    let level = THREE.MathUtils.clamp(Math.round(Math.log2(Math.PI * pixelsPerRadian / 256)), 3, 13);
    let tiles = visible(frustum, camera.position, level);
    // Bound work at the poles, where longitude lines converge.
    while (tiles.length > limit && level > 1) tiles = visible(frustum, camera.position, --level);
    const sameCoverage = wanted.size === tiles.length && tiles.every(t => wanted.has(t.key));
    wanted = new Map(tiles.map(t => [t.key,t]));
    if (sameCoverage) return;
    clearTimeout(timer);
    settled = false;
    resetSet();
    for (const [key, request] of pending) if (!wanted.has(key)) {
      request.abort();
      pending.delete(key);
    }
    for (const [key, mesh] of cache) {
      mesh.visible = mesh.visible || wanted.has(key) || mesh.renderOrder <= level;
    }
    for (const key of wanted.keys()) if (cache.has(key)) {
      const mesh = cache.get(key);
      cache.delete(key); cache.set(key, mesh);
    }
    status();
    timer = setTimeout(() => { settled = true; pump(); }, 150);
  }
  return {
    update, retry,
    animate(dt) {
      if (!fading.size) return;
      for (const mesh of fading) {
        mesh.material.opacity = Math.min(1, mesh.material.opacity + dt * 5);
        if (mesh.material.opacity === 1) fading.delete(mesh);
      }
      if (!fading.size) status();
      redraw();
    },
    hide() {
      cancel(); wanted.clear();
      for (const mesh of cache.values()) mesh.visible = false;
    },
    dispose() {
      disposed = true; cancel();
      for (const mesh of cache.values()) release(mesh);
      cache.clear();
    },
  };
}

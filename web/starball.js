// An illustrative picture of a star as a lit ball, drawn pixel by pixel. What it models, and what it does not:
//  - Shape: a spheroid (equatorial radius 1, polar radius 1/(1+oblateness)) seen at inclination `inc` from the spin axis. Real fast rotators
//    follow a Roche surface, which is close to, but not exactly, a spheroid (a few percent at oblateness 0.3).
//  - Gravity darkening (von Zeipel 1924): surface temperature goes as g^beta, so flux as g^(4 beta); g is the effective gravity of the Roche
//    model with point-mass gravity plus centrifugal force. In units GM = Req = 1 the spin rate follows from the shape: omega^2 = 2 * oblateness
//    (equal potential at pole and equator; for Altair this gives omega/omega_crit = 0.923, the value Monnier et al. 2007 report). The
//    brightness law is bolometric, not a single colour band, so the pole-to-equator contrast is only indicative.
//  - Limb darkening: the linear law I = 1 - u (1 - mu) with ONE typical u for every star (0.6, about the Sun's at visible wavelengths); it
//    is not computed per star.
//  - Not modelled: spots, granulation, discs, the real surface. The spin axis is drawn vertical (its true sky orientation is not drawn).
export const LIMB_U = 0.6;
// Returns RGBA pixels (size x size) of the ball filling the frame in x (the equatorial radius touches the edge).
export function renderBall(size, rgb, { oblateness = 0, inc = 90, beta = 0.25 } = {}) {
  const px = new Uint8ClampedArray(size * size * 4), c = 1 / (1 + oblateness), i = inc * Math.PI / 180;
  const si = Math.sin(i), ci = Math.cos(i), w2 = 2 * oblateness;
  // image-plane axes: e1 = east-west (0,1,0), e2 = "up" on the sky (-cos i, 0, sin i); the view direction d = (sin i, 0, cos i); spin axis is z
  const dx = si, dz = ci, e2x = -ci, e2z = si;
  const gp = 1 / (c * c), gref = Math.pow(gp, 4 * beta);       // gravity at the pole is 1 / Rp^2: the brightest (hottest) point
  for (let py = 0; py < size; py++) for (let pxl = 0; pxl < size; pxl++) {
    const x = ((pxl + 0.5) / size) * 2 - 1, y = 1 - ((py + 0.5) / size) * 2;   // y up
    // ray p = x*e1 + y*e2 + t*d : px = y*e2x + t*dx, py = x, pz = y*e2z + t*dz ; ellipsoid (px^2+py^2) + pz^2/c^2 = 1
    const ox = y * e2x, oy = x, oz = y * e2z;
    const A = dx * dx + dz * dz / (c * c), B = ox * dx + oz * dz / (c * c), C = ox * ox + oy * oy + oz * oz / (c * c) - 1, disc = B * B - A * C;
    if (disc < 0) continue;
    const t = (-B + Math.sqrt(disc)) / A, X = ox + t * dx, Y = oy, Z = oz + t * dz;
    const nl = Math.hypot(X, Y, Z / (c * c)), mu = Math.max(0, (X * dx + Z / (c * c) * dz) / nl);
    const r = Math.hypot(X, Y, Z), gx = -X / (r * r * r) + w2 * X, gy = -Y / (r * r * r) + w2 * Y, gz = -Z / (r * r * r);
    const g = Math.hypot(gx, gy, gz), I = Math.pow(g, 4 * beta) / gref * (1 - LIMB_U * (1 - mu));
    const o = (py * size + pxl) * 4, Id = Math.pow(Math.min(1, I), 0.45);   // intensity is linear light; encode for the screen (gamma about 2.2)
    px[o] = Math.min(255, rgb[0] * Id * 255); px[o + 1] = Math.min(255, rgb[1] * Id * 255); px[o + 2] = Math.min(255, rgb[2] * Id * 255); px[o + 3] = 255;
  }
  return px;
}

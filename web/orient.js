// Phone orientation to a viewing direction. DeviceOrientation gives alpha (about the vertical, counter-clockwise from north when the
// reference is the compass), beta (front-back tilt) and gamma (left-right tilt), applied as Z, X, Y rotations. The direction the back of the
// phone points is R * (0, 0, -1) with R = Rz(alpha) Rx(beta) Ry(gamma); in an east / north / up frame:
export function lookFromOrientation(alphaDeg, betaDeg, gammaDeg) {
  const D = Math.PI / 180, a = alphaDeg * D, b = betaDeg * D, g = gammaDeg * D;
  const E = -Math.sin(g) * Math.cos(a) - Math.cos(g) * Math.sin(b) * Math.sin(a);
  const N = -Math.sin(g) * Math.sin(a) + Math.cos(g) * Math.sin(b) * Math.cos(a);
  const U = -Math.cos(g) * Math.cos(b);
  return { yawDeg: ((Math.atan2(E, N) / D) + 360) % 360, pitchDeg: Math.asin(Math.max(-1, Math.min(1, U))) / D };
}

// Optional, provider-billed mode. Loaded only on an explicit click with a configured browser key.
let loader;
function maps3d(key) {
  if (window.google?.maps?.importLibrary) return window.google.maps.importLibrary('maps3d');
  if (!loader) loader = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    const query = new URLSearchParams({ key, loading: 'async', libraries: 'maps3d', v: 'weekly', callback: 'heardMapsReady' });
    window.heardMapsReady = () => {
      delete window.heardMapsReady;
      resolve(window.google.maps.importLibrary('maps3d'));
    };
    script.onerror = () => { delete window.heardMapsReady; script.remove(); loader = null; reject(Error('Google Maps unavailable')); };
    script.src = 'https://maps.googleapis.com/maps/api/js?' + query;
    script.referrerPolicy = 'strict-origin-when-cross-origin';
    document.head.append(script);
  });
  return loader;
}

export async function googleScene(key, host, pin, ready, failed, active) {
  const { Map3DElement } = await maps3d(key);
  if (!active()) return;
  const center = { lat: pin.lat, lng: pin.lng, altitude: 0 };
  const globe = new Map3DElement({ center, mode:'SATELLITE', range:12000, tilt:0 });
  globe.addEventListener('gmp-error',failed,{once:true});
  globe.addEventListener('gmp-steadychange',e => { if (e.isSteady) ready(); });
  host.replaceChildren(globe);
  globe.flyCameraTo({
    endCamera:{ center, altitudeMode:'RELATIVE_TO_GROUND', tilt:55, range:600, heading:15 },
    durationMillis: matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 1300,
  });
}

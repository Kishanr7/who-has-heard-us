// Choose the text experience before downloading WebGL modules on unsupported devices.
(function () {
  const hint = document.getElementById('hint');
  async function textSky(reason) {
    document.body.classList.add('text-sky');
    document.getElementById('textReason').textContent = reason;
    try { const module = await import('./text-sky.js'); await module.startTextSky(); }
    catch { document.getElementById('textResult').textContent = 'Could not load the star catalogue. Reload when connected.'; }
  }
  let gl;
  try { gl = document.createElement('canvas').getContext('webgl2'); } catch { /* Use text mode. */ }
  if (!gl || !window.HTMLScriptElement?.supports?.('importmap')) {
    textSky('The 3D view needs WebGL 2 and a recent browser. Explore your dates and the star catalogue here.'); return;
  }
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  const slow = setTimeout(() => { if (hint.isConnected) hint.textContent = 'Still loading the sky…'; }, 12000);
  import('./app.js').then(() => {
    document.body.dataset.skyReady = '1'; dispatchEvent(new Event('heard-ready'));
  }).catch(() => textSky('The 3D view could not start. Your dates and star counts are available here.')).finally(() => clearTimeout(slow));
})();

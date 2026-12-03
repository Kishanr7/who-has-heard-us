// Runs before the app module. If the browser cannot run the app (no import maps, no WebGL,
// or a script error), replace the endless "Loading" hint with a plain explanation.
(function () {
  var hint = document.getElementById('hint');
  function fail(why) {
    if (!hint || !hint.isConnected) return; // the app started fine
    hint.textContent = 'This map could not start in this browser (' + why + '). ' +
      'It needs a recent Chrome, Edge, Firefox, or Safari 16.4 or newer.';
    hint.style.textAlign = 'center'; hint.style.maxWidth = '90vw';
  }
  var gl = null;
  try { gl = document.createElement('canvas').getContext('webgl2'); } catch (e) {}
  if (!gl) { fail('WebGL 2 is not available'); return; }
  if (!(HTMLScriptElement.supports && HTMLScriptElement.supports('importmap'))) { fail('import maps are not supported'); return; }
  addEventListener('error', function (e) { fail('script error: ' + (e.message || 'unknown')); });
  addEventListener('unhandledrejection', function (e) { fail('error: ' + ((e.reason && e.reason.message) || e.reason)); });
  setTimeout(function () { fail('it took longer than 40 seconds to load'); }, 40000);
})();

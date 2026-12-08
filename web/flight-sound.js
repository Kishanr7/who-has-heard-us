// Quiet, synthesized foley for the envelope film. Its clock follows the visible film phases.
export function createFlightSound() {
  const key = 'heard-us-flight-sound';
  let enabled = true, context, master, noise, phase = '', closed = false;
  try { enabled = localStorage.getItem(key) !== 'off'; } catch { /* Session preference still works. */ }
  const voices = new Map();

  function unlock() {
    if (closed || !enabled || document.hidden) return;
    try {
      if (!context) {
        const Audio = window.AudioContext || window.webkitAudioContext;
        if (!Audio) return;
        context = new Audio();
        master = context.createGain(); master.gain.value = 0.28; master.connect(context.destination);
        noise = context.createBuffer(1, context.sampleRate * 2, context.sampleRate);
        const samples = noise.getChannelData(0);
        for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
      }
      if (context.state === 'suspended' || context.state === 'interrupted') context.resume().catch(() => {});
    } catch { /* Playback stays visual when a browser cannot open an audio output. */ }
  }
  function voice(source, filter, delay, duration, volume, attack) {
    const start = context.currentTime + delay, end = start + duration, gain = context.createGain();
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(volume, start + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, end);
    if (filter) { source.connect(filter); filter.connect(gain); } else source.connect(gain);
    gain.connect(master);
    voices.set(source, gain);
    source.onended = () => { source.disconnect(); filter?.disconnect(); gain.disconnect(); voices.delete(source); };
    source.start(start); source.stop(end + 0.02);
  }
  function rustle(delay, duration, volume, from, to, attack) {
    const source = context.createBufferSource(), filter = context.createBiquadFilter(), t = context.currentTime + delay;
    source.buffer = noise; source.loop = true;
    filter.type = 'bandpass'; filter.Q.value = 0.75;
    filter.frequency.setValueAtTime(from, t); filter.frequency.exponentialRampToValueAtTime(to, t + duration);
    voice(source, filter, delay, duration, volume, attack);
  }
  function tone(delay, duration, volume, from, to, attack) {
    const source = context.createOscillator(), t = context.currentTime + delay;
    source.type = 'sine'; source.frequency.setValueAtTime(from, t);
    source.frequency.exponentialRampToValueAtTime(to, t + duration);
    voice(source, null, delay, duration, volume, attack);
  }
  function quiet() {
    if (!context) return;
    const t = context.currentTime;
    for (const [source, gain] of voices) {
      gain.gain.cancelScheduledValues(t);
      gain.gain.setTargetAtTime(0.0001, t, 0.008);
      try { source.stop(t + 0.035); } catch { /* A completed voice has its cleanup queued. */ }
    }
  }
  function cue(name) {
    phase = name;
    if (name === 'done') { quiet(); return; }
    if (!enabled || !master || closed || document.hidden) return;
    if (name === 'fold') {
      rustle(0, 0.28, 0.46, 1900, 3600, 0.055);
      rustle(0.42, 0.34, 0.41, 3400, 1300, 0.065);
      rustle(0.98, 0.12, 0.28, 2200, 780, 0.014);
      tone(1.00, 0.12, 0.15, 150, 80, 0.008);
    } else if (name === 'launch') {
      rustle(0, 1.15, 0.51, 340, 1700, 0.68);
    } else if (name === 'travel') {
      tone(0, 4.0, 0.12, 110, 146.83, 1.1);
      tone(0.08, 3.8, 0.055, 164.81, 220, 1.4);
      rustle(0, 3.85, 0.28, 1100, 480, 1.25);
    } else if (name === 'arrive') {
      quiet();
      tone(0, 1.02, 0.23, 523.25, 523.25, 0.025);
      tone(0.13, 1.2, 0.15, 659.25, 659.25, 0.03);
      tone(0.27, 1.38, 0.10, 783.99, 783.99, 0.035);
    }
  }
  function visibility() {
    if (document.hidden) { quiet(); context?.suspend().catch(() => {}); }
    else if (enabled && phase !== 'done') { unlock(); if (phase === 'travel') cue(phase); }
  }
  document.addEventListener('visibilitychange', visibility);
  unlock();
  return {
    get enabled() { return enabled; },
    cue,
    toggle() {
      enabled = !enabled;
      try { localStorage.setItem(key, enabled ? 'on' : 'off'); } catch { /* Session only. */ }
      if (!enabled) quiet();
      else { unlock(); if (phase === 'travel') cue(phase); }
    },
    close() {
      closed = true; quiet();
      document.removeEventListener('visibilitychange', visibility);
      if (context && context.state !== 'closed') context.close().catch(() => {});
    },
  };
}

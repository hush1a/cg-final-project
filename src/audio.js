'use strict';

// ============================================================================
// audio.js: all sounds are synthesized with the Web Audio API (oscillators, filtered noise,
// gain envelopes). No audio files are used, so there is nothing to download or license.
//
// Browsers only allow audio after a user gesture, so the AudioContext is created by
// SFX.unlock(), which main.js calls on the first key press or click. Before that every
// SFX.* call is silently ignored.
//
// Building blocks:
//   noise(...) : white noise -> biquad filter -> gain envelope -> pan -> master
//   tone(...)  : oscillator (with optional pitch sweep) -> gain envelope -> pan -> master
// The sounds are small recipes made from those two.
// ============================================================================

const SFX = (() => {
  let ctx = null, master = null, analyser = null, analyserData = null;
  let whiteBuf = null, brownBuf = null;
  let ambient = null, servoNode = null;
  let prevFlicker = 1;
  const api = { muted: false, played: 0 };
  const MASTER_VOLUME = 0.8;

  // A context that is still resuming right after the first gesture counts as ready: the sounds
  // are scheduled and start as soon as it runs.
  const ready = () => ctx && ctx.state !== 'closed';
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

  function makeNoiseBuffer(seconds, brown) {
    const length = Math.floor(ctx.sampleRate * seconds);
    const buf = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      if (brown) { last = (last + 0.02 * white) / 1.02; data[i] = last * 3.5; }   // brown noise: deep rumble
      else data[i] = white;
    }
    return buf;
  }

  // Connect a node through an optional stereo panner to the master bus.
  function toMaster(node, pan) {
    if (pan && ctx.createStereoPanner) {
      const p = ctx.createStereoPanner();
      p.pan.value = clamp(pan, -1, 1);
      node.connect(p);
      p.connect(master);
    } else {
      node.connect(master);
    }
  }

  // A burst of filtered white noise with a fast attack and an exponential decay.
  function noise(dur, o = {}) {
    if (!ready()) return;
    const t0 = ctx.currentTime + (o.when || 0);
    const src = ctx.createBufferSource();
    src.buffer = whiteBuf;
    src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = o.type || 'lowpass';
    filter.frequency.setValueAtTime(o.freq || 1000, t0);
    if (o.sweepTo) filter.frequency.exponentialRampToValueAtTime(o.sweepTo, t0 + dur);
    filter.Q.value = o.q || 1;
    const gain = ctx.createGain();
    const peak = Math.max(0.0002, o.gain === undefined ? 0.5 : o.gain);
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(peak, t0 + (o.attack || 0.004));
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(filter); filter.connect(gain); toMaster(gain, o.pan);
    src.start(t0, Math.random());
    src.stop(t0 + dur + 0.05);
    api.played++;
  }

  // An oscillator note, optionally sweeping from freq to toFreq, optionally low-pass filtered.
  function tone(freq, dur, o = {}) {
    if (!ready()) return;
    const t0 = ctx.currentTime + (o.when || 0);
    const osc = ctx.createOscillator();
    osc.type = o.type || 'sine';
    osc.frequency.setValueAtTime(freq, t0);
    if (o.toFreq) osc.frequency.exponentialRampToValueAtTime(o.toFreq, t0 + dur);
    const gain = ctx.createGain();
    const peak = Math.max(0.0002, o.gain === undefined ? 0.3 : o.gain);
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(peak, t0 + (o.attack || 0.005));
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    let last = osc;
    if (o.lowpass) {
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass'; f.frequency.value = o.lowpass;
      osc.connect(f); last = f;
    }
    last.connect(gain); toMaster(gain, o.pan);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
    api.played++;
  }

  // ---- Ambient layers (always running once unlocked) -------------------------------------------
  function buildAmbient() {
    const layer = (buffer, filterType, freq, q) => {
      const src = ctx.createBufferSource();
      src.buffer = buffer; src.loop = true;
      const f = ctx.createBiquadFilter();
      f.type = filterType; f.frequency.value = freq; f.Q.value = q || 1;
      const g = ctx.createGain(); g.gain.value = 0;
      src.connect(f); f.connect(g); g.connect(master);
      src.start();
      return g;
    };
    const roomTone = layer(brownBuf, 'lowpass', 220);          // low building rumble
    const fan = layer(whiteBuf, 'bandpass', 520, 0.8);          // desk fan
    // electric hum of the door lights: a 100 Hz sawtooth (mains frequency doubled) through a low-pass
    const hum = ctx.createOscillator();
    hum.type = 'sawtooth'; hum.frequency.value = 100;
    const humFilter = ctx.createBiquadFilter(); humFilter.type = 'lowpass'; humFilter.frequency.value = 420;
    const humGain = ctx.createGain(); humGain.gain.value = 0;
    hum.connect(humFilter); humFilter.connect(humGain); humGain.connect(master);
    hum.start();
    // low drone that fades in when the battery is nearly empty
    const drone = ctx.createOscillator();
    drone.type = 'sine'; drone.frequency.value = 46;
    const droneGain = ctx.createGain(); droneGain.gain.value = 0;
    drone.connect(droneGain); droneGain.connect(master);
    drone.start();
    ambient = { roomTone, fan, humGain, droneGain };
  }

  // Servo whine while a robot joint is being rotated.
  function buildServo() {
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth'; osc.frequency.value = 170;
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 900;
    const g = ctx.createGain(); g.gain.value = 0;
    osc.connect(f); f.connect(g); g.connect(master);
    osc.start();
    servoNode = { osc, g };
  }

  // ---- Public API --------------------------------------------------------------------------------------
  api.unlock = function () {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = api.muted ? 0 : MASTER_VOLUME;
      const comp = ctx.createDynamicsCompressor();      // keeps loud overlaps from clipping
      analyser = ctx.createAnalyser();
      analyser.fftSize = 1024;
      analyserData = new Float32Array(analyser.fftSize);
      master.connect(comp); comp.connect(analyser); comp.connect(ctx.destination);
      whiteBuf = makeNoiseBuffer(2, false);
      brownBuf = makeNoiseBuffer(4, true);
      buildAmbient();
      buildServo();
    }
    if (ctx.state === 'suspended') ctx.resume();
  };

  api.toggleMute = function () {
    api.muted = !api.muted;
    if (master) master.gain.setTargetAtTime(api.muted ? 0 : MASTER_VOLUME, ctx.currentTime, 0.03);
    return api.muted;
  };

  // Current output level (RMS, 0..1). Used by the tests to prove that sound is really produced.
  api.level = function () {
    if (!analyser) return 0;
    analyser.getFloatTimeDomainData(analyserData);
    let sum = 0;
    for (const v of analyserData) sum += v * v;
    return Math.sqrt(sum / analyserData.length);
  };
  api.state = () => (ctx ? ctx.state : 'locked');

  // Door shutter: a heavy slam with a metal rattle when closing, a lighter rattle when opening.
  api.door = function (closing, pan) {
    if (closing) {
      noise(0.4, { type: 'lowpass', freq: 1000, sweepTo: 180, gain: 0.9, decay: 0.35, pan });
      tone(85, 0.55, { toFreq: 32, gain: 0.95, pan });
      noise(0.45, { type: 'bandpass', freq: 3200, q: 5, gain: 0.2, when: 0.05, pan });
    } else {
      for (let i = 0; i < 10; i++) noise(0.03, { type: 'highpass', freq: 1800, gain: 0.3, when: i * 0.03, pan });
      noise(0.35, { type: 'bandpass', freq: 500, sweepTo: 1600, q: 2, gain: 0.2, pan });
    }
  };

  // Wall switch click plus the tube striking (on) or dying (off).
  api.light = function (on, pan) {
    noise(0.03, { type: 'highpass', freq: 2500, gain: 0.5, pan });
    tone(on ? 110 : 140, 0.09, { type: 'square', gain: 0.07, pan });
    if (on) tone(95, 0.5, { type: 'sawtooth', toFreq: 100, gain: 0.05, lowpass: 500, when: 0.06, pan });
  };

  api.camSwitch = function () {
    noise(0.28, { type: 'highpass', freq: 1500, gain: 0.32 });
    tone(880, 0.05, { type: 'square', gain: 0.05 });
  };

  api.monitor = function (up) {
    tone(up ? 320 : 600, 0.14, { type: 'sawtooth', toFreq: up ? 640 : 280, gain: 0.07, lowpass: 1800 });
    noise(0.25, { type: 'highpass', freq: 1200, gain: 0.25 });
  };

  api.pick = function () {
    tone(620, 0.07, { type: 'square', toFreq: 900, gain: 0.05 });
  };

  api.powerDown = function () {
    tone(190, 1.9, { type: 'sawtooth', toFreq: 24, gain: 0.5, lowpass: 900 });
    noise(1.4, { type: 'lowpass', freq: 900, sweepTo: 60, gain: 0.35 });
    tone(60, 0.5, { toFreq: 28, gain: 0.8, when: 0.15 });
  };

  api.powerUp = function () {
    tone(55, 0.6, { type: 'sawtooth', toFreq: 260, gain: 0.18, lowpass: 1200 });
    noise(0.03, { type: 'highpass', freq: 2000, gain: 0.4, when: 0.55 });
  };

  // One footstep. dist = metres to the listener, pan = -1..1, muffled = behind a wall.
  api.step = function (kind, dist, pan, muffled) {
    const vol = clamp(1 / (1 + dist * 0.28), 0.05, 1) * (muffled ? 0.45 : 1);
    if (kind === 'roll') {       // Pepper rolls on her base: a soft servo whir
      tone(320, 0.2, { type: 'triangle', toFreq: 250, gain: 0.1 * vol, lowpass: muffled ? 500 : 2000, pan });
    } else {                     // Rollo: heavy metal footfall
      tone(95, 0.16, { toFreq: 42, gain: 0.7 * vol, pan });
      noise(0.07, { type: 'lowpass', freq: muffled ? 250 : 500, gain: 0.45 * vol, pan });
      if (!muffled) noise(0.12, { type: 'bandpass', freq: 1300, q: 5, gain: 0.12 * vol, when: 0.01, pan });
    }
  };

  api.crackle = function () {
    noise(0.05, { type: 'highpass', freq: 3000, gain: 0.35 });
    tone(100, 0.06, { type: 'square', gain: 0.05 });
  };

  // Called every frame. info: { powerOut, power, doorLights (0..2), flicker (0..1), joint (bool) }
  api.update = function (info) {
    if (!ready() || !ambient) return;
    const t = ctx.currentTime;
    const alive = info.powerOut ? 0 : 1;
    ambient.roomTone.gain.setTargetAtTime(0.045 * (0.35 + 0.65 * alive), t, 0.3);
    ambient.fan.gain.setTargetAtTime(0.02 * alive, t, 0.3);
    ambient.humGain.gain.setTargetAtTime(0.06 * info.doorLights * info.flicker * alive, t, 0.04);
    const low = clamp((25 - info.power) / 25, 0, 1) * alive;
    ambient.droneGain.gain.setTargetAtTime(0.14 * low, t, 0.5);
    servoNode.g.gain.setTargetAtTime(info.joint ? 0.05 : 0, t, 0.03);
    // a crackle each time the hallway light cuts out
    if (prevFlicker > 0.5 && info.flicker < 0.2 && alive) api.crackle();
    prevFlicker = info.flicker;
  };

  return api;
})();

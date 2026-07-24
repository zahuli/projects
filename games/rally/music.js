/* ===========================================================================
   music.js — old-school DOS/chiptune background music, synthesized live with
   the Web Audio API (no audio files). Square-wave lead, triangle bass, and a
   simple noise drum kit — think Adlib / PC-speaker era game tunes.

   IMPORTANT: pass in the game's shared AudioContext via Music.start(ctx) so the
   music plays through the same (already-unlocked) context as the sound effects.
   API:  Music.start(sharedCtx)  Music.stop()  Music.toggle()  Music.resume()
   =========================================================================== */

const Music = (function () {
  let ac = null, master = null, noiseBuf = null;
  let playing = false, timer = null, idx = 0, nextTime = 0;

  const BPM = 130;
  const EIGHTH = 60 / BPM / 2;    // seconds per eighth note
  const LOOKAHEAD = 25;           // ms scheduler tick
  const AHEAD = 0.20;            // s scheduling window
  const VOL = 0.34;

  const freq = m => 440 * Math.pow(2, (m - 69) / 12);

  // 4-bar loop, 8 eighth-notes per bar (0 = rest). A-minor, upbeat.
  const LEAD = [
    69, 72, 76, 81, 76, 72, 69, 71,   // Am
    72, 76, 79, 84, 79, 76, 72, 74,   // C
    69, 72, 77, 81, 77, 72, 69, 67,   // F
    68, 71, 76, 80, 76, 71, 68, 64    // E
  ];
  const BASS_ROOT = [45, 48, 41, 40]; // A2, C3, F2, E2 per bar
  // soft harmony (chord third) that plinks on the off-beats
  const HARM = [72, 76, 77, 71];

  function makeNoise() {
    const len = ac.sampleRate * 0.4;
    const buf = ac.createBuffer(1, len, ac.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    return buf;
  }

  // ---- chiptune voices ----
  function lead(m, t) {
    const o = ac.createOscillator(), g = ac.createGain();
    o.type = 'square'; o.frequency.value = freq(m);
    o.detune.setValueAtTime(6, t); // tiny vibrato-ish shimmer
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.20, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.001, t + EIGHTH * 0.95);
    o.connect(g); g.connect(master);
    o.start(t); o.stop(t + EIGHTH);
  }
  function harm(m, t) {
    const o = ac.createOscillator(), g = ac.createGain();
    o.type = 'square'; o.frequency.value = freq(m);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.07, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.001, t + EIGHTH * 0.6);
    o.connect(g); g.connect(master);
    o.start(t); o.stop(t + EIGHTH * 0.7);
  }
  function bass(m, t) {
    const o = ac.createOscillator(), g = ac.createGain();
    o.type = 'triangle'; o.frequency.value = freq(m);
    g.gain.setValueAtTime(0.28, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + EIGHTH * 1.05);
    o.connect(g); g.connect(master);
    o.start(t); o.stop(t + EIGHTH * 1.1);
  }
  function kick(t) {
    const o = ac.createOscillator(), g = ac.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(150, t);
    o.frequency.exponentialRampToValueAtTime(48, t + 0.10);
    g.gain.setValueAtTime(0.7, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
    o.connect(g); g.connect(master);
    o.start(t); o.stop(t + 0.2);
  }
  function snare(t) {
    const n = ac.createBufferSource(), g = ac.createGain(), f = ac.createBiquadFilter();
    n.buffer = noiseBuf; f.type = 'highpass'; f.frequency.value = 1200;
    g.gain.setValueAtTime(0.35, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
    n.connect(f); f.connect(g); g.connect(master);
    n.start(t); n.stop(t + 0.16);
  }
  function hat(t) {
    const n = ac.createBufferSource(), g = ac.createGain(), f = ac.createBiquadFilter();
    n.buffer = noiseBuf; f.type = 'highpass'; f.frequency.value = 8000;
    g.gain.setValueAtTime(0.05, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.04);
    n.connect(f); f.connect(g); g.connect(master);
    n.start(t); n.stop(t + 0.05);
  }

  function scheduleStep(t) {
    const pos = idx % 32, bar = Math.floor(pos / 8), beat = pos % 8;
    // drums
    if (beat % 4 === 0) kick(t);
    if (beat === 2 || beat === 6) snare(t);
    hat(t);
    // bass — root on the beat, octave-up on the off-beat for a pumping groove
    bass(beat % 2 === 0 ? BASS_ROOT[bar] : BASS_ROOT[bar] + 12, t);
    // lead melody
    const n = LEAD[pos]; if (n) lead(n, t);
    // harmony plink on off-beats
    if (beat % 2 === 1) harm(HARM[bar], t);
    idx++;
  }

  function tick() {
    while (nextTime < ac.currentTime + AHEAD) {
      scheduleStep(nextTime);
      nextTime += EIGHTH;
    }
  }

  function begin() {
    playing = true; idx = 0; nextTime = ac.currentTime + 0.06;
    master.gain.cancelScheduledValues(ac.currentTime);
    master.gain.setValueAtTime(VOL, ac.currentTime);
    tick();                              // first notes scheduled synchronously
    if (timer) clearInterval(timer);
    timer = setInterval(tick, LOOKAHEAD);
  }

  // sharedCtx: the game's SFX AudioContext (already unlocked). Strongly preferred.
  function start(sharedCtx) {
    if (playing) return;
    if (!ac) {
      ac = sharedCtx || new (window.AudioContext || window.webkitAudioContext)();
      master = ac.createGain(); master.gain.value = VOL; master.connect(ac.destination);
      noiseBuf = makeNoise();
    }
    // Resume (fire-and-forget) AND start the scheduler synchronously. Notes are
    // scheduled slightly in the future, so they still sound once the gesture-
    // triggered resume flips the context to "running". Do NOT gate begin() behind
    // resume().then() — if the context is momentarily suspended that callback may
    // never fire and the music silently never starts.
    if (ac.state === 'suspended') ac.resume();
    begin();
  }
  function stop() {
    if (!playing) return;
    playing = false;
    if (timer) { clearInterval(timer); timer = null; }
    if (master) master.gain.setTargetAtTime(0.0001, ac.currentTime, 0.08);
  }
  function toggle(sharedCtx) { playing ? stop() : start(sharedCtx); }
  function resume() { if (ac && ac.state === 'suspended') ac.resume(); }

  return { start, stop, toggle, resume, get playing() { return playing; } };
})();

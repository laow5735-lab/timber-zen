/**
 * Procedural Web Audio Lumberjack ASMR Engine for Timber Zen.
 * Synthesizes heavy resonant trunk chops, splintering chips,
 * suspenseful timber fiber creaking/groaning, and thunderous tree-fall crashes!
 */
export class TimberAudioEngine {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.sfxGain = null;
    this.ambienceGain = null;
    this.noiseBuffer = null;
    this.muted = false;
    this.ambienceNodes = [];
    this.birdTimer = null;
    this.crackleTimer = null;
    this.campfireActive = false;
    this.campfireIntensity = 0.3;
    this.campfireRumbleGain = null;
    this.campfireRumbleFilter = null;
  }

  init() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    this.ctx = new AudioCtx();
    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = this.muted ? 0 : 0.88;
    this.masterGain.connect(this.ctx.destination);

    this.sfxGain = this.ctx.createGain();
    this.sfxGain.gain.value = 1.0;
    this.sfxGain.connect(this.masterGain);

    this.ambienceGain = this.ctx.createGain();
    this.ambienceGain.gain.value = 0.34;
    this.ambienceGain.connect(this.masterGain);

    // 2.5s white noise buffer
    const sr = this.ctx.sampleRate;
    this.noiseBuffer = this.ctx.createBuffer(1, Math.floor(sr * 2.5), sr);
    const d = this.noiseBuffer.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;

    this._startForestAmbience();
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.ctx && this.masterGain) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.88, this.ctx.currentTime, 0.04);
    }
  }

  _startForestAmbience() {
    if (!this.ctx || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;

    // Gentle mountain wind sighing through tall pine canopies
    const wind = this.ctx.createBufferSource();
    wind.buffer = this.noiseBuffer;
    wind.loop = true;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 460;
    filter.Q.value = 0.8;

    const lfo = this.ctx.createOscillator();
    lfo.frequency.value = 0.11;
    const lfoGain = this.ctx.createGain();
    lfoGain.gain.value = 190;
    lfo.connect(lfoGain);
    lfoGain.connect(filter.frequency);

    const wg = this.ctx.createGain();
    wg.gain.value = 0.24;

    wind.connect(filter);
    filter.connect(wg);
    wg.connect(this.ambienceGain);
    wind.start(now);
    lfo.start(now);
    this.ambienceNodes.push(wind, filter, lfo, lfoGain, wg);

    // Occasional serene woodland bird calls (daytime stages) or crickets (campfire evening)
    this.birdTimer = setInterval(() => {
      if (this.muted || !this.ctx) return;
      if (this.campfireActive) {
        if (Math.random() < 0.42) this._playCricket();
      } else if (Math.random() < 0.38) {
        this._playBird();
      }
    }, 3100);

    // Continuous warm campfire hearth rumble (faded in during Stage 4)
    const fireNoise = this.ctx.createBufferSource();
    fireNoise.buffer = this.noiseBuffer;
    fireNoise.loop = true;

    const fireFilter = this.ctx.createBiquadFilter();
    fireFilter.type = 'lowpass';
    fireFilter.frequency.value = 210;
    fireFilter.Q.value = 0.7;

    const fireGain = this.ctx.createGain();
    fireGain.gain.value = 0.0001;

    fireNoise.connect(fireFilter);
    fireFilter.connect(fireGain);
    fireGain.connect(this.ambienceGain);
    fireNoise.start(now);

    this.campfireRumbleFilter = fireFilter;
    this.campfireRumbleGain = fireGain;
    this.ambienceNodes.push(fireNoise, fireFilter, fireGain);

    // Organic firewood crackle & ember pop scheduler
    this.crackleTimer = setInterval(() => {
      if (this.muted || !this.ctx || !this.campfireActive) return;
      const prob = 0.35 + this.campfireIntensity * 0.55;
      if (Math.random() < prob) {
        this._playFireCrackle(this.campfireIntensity);
      }
    }, 240);
  }

  setCampfireAmbience(active, intensity = 0.35) {
    this.campfireActive = active;
    this.campfireIntensity = Math.max(0.15, Math.min(1, intensity));
    if (!this.ctx || !this.campfireRumbleGain) return;
    const now = this.ctx.currentTime;
    const targetGain = active ? 0.16 + this.campfireIntensity * 0.34 : 0.0001;
    const targetFreq = active ? 160 + this.campfireIntensity * 240 : 140;
    this.campfireRumbleGain.gain.setTargetAtTime(targetGain, now, 0.25);
    this.campfireRumbleFilter.frequency.setTargetAtTime(targetFreq, now, 0.25);
  }

  _playFireCrackle(intensity = 0.5) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime + Math.random() * 0.12;
    const pops = Math.random() < 0.35 ? 2 : 1;
    for (let i = 0; i < pops; i++) {
      const t = now + i * (0.02 + Math.random() * 0.045);
      const freq = 1800 + Math.random() * 4200;
      const peak = (0.08 + Math.random() * 0.18) * (0.55 + intensity * 0.7);
      this._burst(t, 0.012 + Math.random() * 0.018, freq, 2.6, peak);
    }
  }

  _playCricket() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const base = 4150 + Math.random() * 350;
    const pulses = 3 + Math.floor(Math.random() * 2);
    for (let i = 0; i < pulses; i++) {
      const t = now + i * 0.065;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = base;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.014, t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.048);
      osc.connect(g);
      g.connect(this.ambienceGain);
      osc.start(t);
      osc.stop(t + 0.055);
    }
  }

  playLogTossFlare(heat = 0.5) {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    // Wooden thud into stone hearth
    this.playWoodClatter(2.6, true);
    // Warm flame whoosh flare
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filt = this.ctx.createBiquadFilter();
    filt.type = 'bandpass';
    filt.frequency.setValueAtTime(240, now);
    filt.frequency.exponentialRampToValueAtTime(620 + heat * 320, now + 0.18);
    filt.frequency.exponentialRampToValueAtTime(190, now + 0.55);
    filt.Q.value = 1.1;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.32, now + 0.08);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.58);
    src.connect(filt);
    filt.connect(g);
    g.connect(this.sfxGain);
    src.start(now, Math.random() * 1.2, 0.62);

    // Shower of happy spark crackles
    for (let i = 0; i < 5; i++) {
      this._burst(now + 0.04 + i * 0.05, 0.016, 2200 + Math.random() * 3600, 2.4, 0.24 - i * 0.03);
    }
  }

  playMarshmallowPerfect() {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    // Cozy warm pentatonic chime (C5 -> E5 -> G5)
    [523.25, 659.25, 783.99].forEach((freq, i) => {
      const t = now + i * 0.075;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.16, t + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.45);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.48);
    });
  }

  playTeaPour() {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    // Rising-pitch hot tea streaming into a ceramic mug!
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filt = this.ctx.createBiquadFilter();
    filt.type = 'bandpass';
    filt.frequency.setValueAtTime(620, now);
    filt.frequency.exponentialRampToValueAtTime(1650, now + 1.15);
    filt.Q.value = 3.2;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.24, now + 0.12);
    g.gain.setValueAtTime(0.22, now + 0.95);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 1.28);
    src.connect(filt);
    filt.connect(g);
    g.connect(this.sfxGain);
    src.start(now, Math.random() * 0.8, 1.32);

    // Subtle ceramic clink at finish
    const clink = this.ctx.createOscillator();
    const cg = this.ctx.createGain();
    clink.type = 'sine';
    clink.frequency.value = 1880;
    cg.gain.setValueAtTime(0.0001, now + 1.18);
    cg.gain.linearRampToValueAtTime(0.08, now + 1.19);
    cg.gain.exponentialRampToValueAtTime(0.0001, now + 1.38);
    clink.connect(cg);
    cg.connect(this.sfxGain);
    clink.start(now + 1.18);
    clink.stop(now + 1.4);
  }

  /**
   * Soft warm steam whistle & gentle boil bubble when cast-iron kettle hits 100°C!
   */
  playKettleBoilReady() {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1180, now);
    osc.frequency.linearRampToValueAtTime(1340, now + 0.55);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.055, now + 0.14);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.65);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.68);
    this._burst(now, 0.48, 2800, 1.2, 0.08);
  }

  /**
   * Subtle roasting sizzle tick (especially tasty for grilled sausage & sweet corn!)
   */
  playSizzleTick(strength = 0.8) {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    this._burst(now, 0.045, 3400 + Math.random() * 2600, 1.4, 0.055 * strength);
  }

  _playBird() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const base = 2200 + Math.random() * 1400;
    const count = 2 + Math.floor(Math.random() * 2);
    for (let i = 0; i < count; i++) {
      const t = now + i * (0.12 + Math.random() * 0.05);
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(base, t);
      osc.frequency.exponentialRampToValueAtTime(base * 1.18, t + 0.05);
      osc.frequency.exponentialRampToValueAtTime(base * 0.86, t + 0.11);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.028, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
      osc.connect(g);
      g.connect(this.ambienceGain);
      osc.start(t);
      osc.stop(t + 0.13);
    }
  }

  playAxeWhoosh(isPower = false) {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(isPower ? 260 : 340, now);
    filter.frequency.exponentialRampToValueAtTime(isPower ? 1280 : 920, now + 0.1);
    filter.frequency.exponentialRampToValueAtTime(220, now + 0.18);
    filter.Q.value = 1.4;

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(isPower ? 0.34 : 0.2, now + 0.07);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.19);

    src.connect(filter);
    filter.connect(g);
    g.connect(this.sfxGain);
    src.start(now, Math.random() * 1.4, 0.22);
  }

  /**
   * Deep heavy lumberjack axe bite into a massive standing tree trunk!
   */
  playChopHit(depthRatio = 0.2, isPower = false) {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const pitch = (0.88 + Math.random() * 0.22) * (1 - depthRatio * 0.12);
    const boost = isPower ? 1.32 : 1.0;

    // 1. Massive resonant trunk body thump
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    const baseHz = (isPower ? 74 : 92) * pitch;
    osc.frequency.setValueAtTime(baseHz * 1.9, now);
    osc.frequency.exponentialRampToValueAtTime(baseHz * 0.48, now + 0.18);

    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(Math.min(0.85, 0.62 * boost), now + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);

    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.24);

    // 2. Crisp steel blade bite + wood chip pop
    this._burst(now, 0.036, 1450 * pitch, 1.3, 0.68 * boost);
    this._burst(now + 0.004, 0.025, 3600 * pitch, 1.5, 0.4 * boost);

    // 3. Flying chip splinters
    const splinters = isPower ? 4 : 2;
    for (let i = 0; i < splinters; i++) {
      const delay = 0.014 + i * (0.015 + Math.random() * 0.016);
      this._burst(now + delay, 0.028, 1200 + Math.random() * 2200, 2.2, 0.32 * boost);
    }

    // 4. Hollow woody echo inside forest glade
    const echo = this.ctx.createOscillator();
    const eg = this.ctx.createGain();
    echo.type = 'sine';
    echo.frequency.setValueAtTime(260 * pitch, now);
    echo.frequency.exponentialRampToValueAtTime(210 * pitch, now + 0.12);
    eg.gain.setValueAtTime(0.001, now);
    eg.gain.linearRampToValueAtTime(0.24 * boost, now + 0.005);
    eg.gain.exponentialRampToValueAtTime(0.0001, now + 0.13);
    echo.connect(eg);
    eg.connect(this.sfxGain);
    echo.start(now);
    echo.stop(now + 0.15);

    // Trigger subtle timber strain creak when cut is >60% through!
    if (depthRatio > 0.62) {
      this.playTimberCreak(0.45 + (depthRatio - 0.62) * 1.4);
    }
  }

  /**
   * Spine-tingling straining timber fiber creak & snapping cracks as the giant tree yields!
   */
  playTimberCreak(intensity = 0.8) {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime + 0.04;

    // Low wooden groan (FM-modulated sawtooth through woody bandpass)
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(86 + Math.random() * 24, now);
    osc.frequency.exponentialRampToValueAtTime(52, now + 0.72);

    const filt = this.ctx.createBiquadFilter();
    filt.type = 'bandpass';
    filt.frequency.setValueAtTime(340, now);
    filt.frequency.linearRampToValueAtTime(640, now + 0.35);
    filt.frequency.linearRampToValueAtTime(220, now + 0.75);
    filt.Q.value = 5.5;

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.26 * intensity, now + 0.16);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.78);

    osc.connect(filt);
    filt.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.82);

    // Series of dry tearing fiber snaps ("crk... CRACK-CRACK!")
    const snaps = Math.round(3 + intensity * 5);
    for (let i = 0; i < snaps; i++) {
      const t = now + 0.05 + i * (0.07 + Math.random() * 0.06);
      this._burst(t, 0.032, 950 + Math.random() * 2400, 2.4, (0.28 + Math.random() * 0.25) * intensity);
    }
  }

  /**
   * Massive, deeply satisfying TIMBER ground impact crash + rustling leaf shower!
   */
  playTreeCrash(girthScale = 1.0) {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const vol = Math.min(1.0, 0.8 * girthScale);

    // 1. Seismic sub-bass earth impact boom
    const sub = this.ctx.createOscillator();
    const sg = this.ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(78, now);
    sub.frequency.exponentialRampToValueAtTime(28, now + 0.45);
    sg.gain.setValueAtTime(0.001, now);
    sg.gain.linearRampToValueAtTime(0.95 * vol, now + 0.012);
    sg.gain.exponentialRampToValueAtTime(0.0001, now + 0.52);
    sub.connect(sg);
    sg.connect(this.sfxGain);
    sub.start(now);
    sub.stop(now + 0.56);

    // 2. Heavy trunk bounce & earth rumble noise
    this._burst(now, 0.38, 140, 0.8, 0.85 * vol);
    this._burst(now + 0.02, 0.28, 420, 1.1, 0.55 * vol);

    // 3. Lush wide canopy leaf & branch crash cascade
    this._burst(now + 0.015, 0.75, 1650, 0.6, 0.42 * vol);
    for (let i = 0; i < 6; i++) {
      this._burst(
        now + 0.03 + i * 0.055,
        0.045,
        900 + Math.random() * 1900,
        2.0,
        (0.32 - i * 0.04) * vol
      );
    }
  }

  /**
   * Crisp firewood splitting crack (Stage 3 splitting stump)
   */
  playSplitCrack(areaRatio = 1.0) {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const pitch = 0.88 + Math.random() * 0.26;
    const sizeScale = 0.68 + Math.min(1, areaRatio) * 0.4;

    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    const baseHz = (96 + (1 - sizeScale) * 44) * pitch;
    osc.frequency.setValueAtTime(baseHz * 1.75, now);
    osc.frequency.exponentialRampToValueAtTime(baseHz * 0.5, now + 0.14);
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.55 * sizeScale, now + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.17);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.19);

    this._burst(now, 0.032, 1650 * pitch, 1.3, 0.68 * sizeScale);
    const cracks = areaRatio > 0.45 ? 4 : 2;
    for (let i = 0; i < cracks; i++) {
      this._burst(now + 0.008 + i * 0.014, 0.025, 1200 + Math.random() * 2500, 2.3, 0.44 - i * 0.08);
    }
  }

  /**
   * Hollow wooden clatter when severed log rounds or split wedges tumble onto grass/stump
   */
  playWoodClatter(speed = 2.0, onWood = false) {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const vol = Math.min(0.42, Math.max(0.04, speed * 0.095));
    const pitch = (onWood ? 490 : 320) * (0.8 + Math.random() * 0.46);

    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(pitch, now);
    osc.frequency.exponentialRampToValueAtTime(pitch * 0.72, now + 0.055);
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(vol, now + 0.002);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.075);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.085);

    this._burst(now, 0.03, onWood ? 1300 : 620, 1.6, vol * 0.55);
  }

  /**
   * Satisfying heavy timber stack thump when collecting a felled tree into the woodyard!
   */
  playCollectStack() {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    [0, 0.09].forEach((delay, idx) => {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(idx === 0 ? 115 : 165, now + delay);
      osc.frequency.exponentialRampToValueAtTime(idx === 0 ? 52 : 76, now + delay + 0.16);
      g.gain.setValueAtTime(0.001, now + delay);
      g.gain.linearRampToValueAtTime(0.45, now + delay + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, now + delay + 0.2);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(now + delay);
      osc.stop(now + delay + 0.22);
    });
    this._burst(now + 0.02, 0.06, 520, 1.2, 0.24);
  }

  _burst(startTime, dur, freq, q, peak) {
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filt = this.ctx.createBiquadFilter();
    filt.type = 'bandpass';
    filt.frequency.value = freq;
    filt.Q.value = q;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, startTime);
    g.gain.linearRampToValueAtTime(peak, startTime + 0.003);
    g.gain.exponentialRampToValueAtTime(0.0001, startTime + dur);
    src.connect(filt);
    filt.connect(g);
    g.connect(this.sfxGain);
    src.start(startTime, Math.random() * 1.5, dur + 0.03);
  }
}

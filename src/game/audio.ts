import { CREW, T, getFaction } from './constants.ts';

export type SoundKind =
  | 'fire'
  | 'he_boom'
  | 'pen'
  | 'bounce'
  | 'ric'
  | 'ring'
  | 'mg'
  | 'rifle'
  | 'rocket'
  | 'gren'
  | 'reload0'
  | 'reload1'
  | 'reload2'
  | 'hmg';

export type CrewRole = 'commander' | 'gunner' | 'loader' | 'driver' | 'radio';

const CREW_KEY_ROLE: Record<keyof typeof CREW, CrewRole> = {
  fire: 'gunner',
  load: 'loader',
  ready: 'loader',
  ap: 'loader',
  he: 'loader',
  kill: 'gunner',
  hit: 'commander',
  lost: 'commander',
  spot_binoc: 'commander',
};

export interface SoundSystem {
  init: () => void;
  warmup: (side: number | null) => void;
  updateAmbience: (alive: boolean, speed: number, side: number | null, drive: number, hatch: number) => void;
  snd: (kind: SoundKind, x: number, y: number, meX: number, meY: number) => void;
  fireFx: (hatch: number) => void;
  say: (text: string, side: number | null, role?: CrewRole) => void;
  crew: (key: keyof typeof CREW, side: number | null, force?: boolean) => string | null;
  dispose: () => void;
}

export function createSoundSystem(canAmbientFire: () => boolean): SoundSystem {
  let AC: AudioContext | null = null;
  let NB: AudioBuffer | null = null;
  let ambOn = false;
  let engOsc: OscillatorNode | null = null;
  let engOsc2: OscillatorNode | null = null;
  let engGain: GainNode | null = null;
  let engFilt: BiquadFilterNode | null = null;
  let trkGain: GainNode | null = null;
  let ambSrc: AudioBufferSourceNode | null = null;
  let disposed = false;
  let lastCrew = 0;
  let radioBedGain: GainNode | null = null;
  let radioBedSrc: AudioBufferSourceNode | null = null;
  let squelchTimer = 0;
  let voiceEpoch = 0;
  let currentVoiceSrc: AudioBufferSourceNode | null = null;
  let radioChainInput: AudioNode | null = null;
  let ttsWarned = false;
  let ttsCooldownUntil = 0;
  const audioCache = new Map<string, AudioBuffer>();
  const inflight = new Map<string, Promise<AudioBuffer | null>>();
  const timers = new Set<number>();

  const schedule = (fn: () => void, ms: number) => {
    const id = window.setTimeout(() => {
      timers.delete(id);
      if (!disposed) fn();
    }, ms);
    timers.add(id);
  };

  const ensureAudioContext = (): AudioContext | null => {
    if (disposed) return null;
    if (AC) {
      if (AC.state === 'suspended') AC.resume().catch(() => {});
      return AC;
    }
    try {
      const AudioCtx =
        window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      AC = new AudioCtx();
      NB = AC.createBuffer(1, AC.sampleRate, AC.sampleRate);
      const d = NB.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      return AC;
    } catch {
      AC = null;
      return null;
    }
  };

  const ensureRadioChain = (ctx: AudioContext): AudioNode => {
    if (radioChainInput) return radioChainInput;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 340;
    hp.Q.value = 0.7;

    const peak = ctx.createBiquadFilter();
    peak.type = 'peaking';
    peak.frequency.value = 1280;
    peak.Q.value = 1.1;
    peak.gain.value = 4.2;

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 2900;
    lp.Q.value = 0.75;

    const shaper = ctx.createWaveShaper();
    const samples = 1024;
    const curve = new Float32Array(samples);
    const norm = Math.tanh(1.4);
    for (let i = 0; i < samples; i++) {
      const x = (i * 2) / samples - 1;
      curve[i] = Math.tanh(x * 1.4) / norm;
    }
    shaper.curve = curve;
    shaper.oversample = '2x';

    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -18;
    comp.knee.value = 12;
    comp.ratio.value = 3.8;
    comp.attack.value = 0.005;
    comp.release.value = 0.12;

    const out = ctx.createGain();
    out.gain.value = 1.06;

    hp.connect(peak);
    peak.connect(lp);
    lp.connect(shaper);
    shaper.connect(comp);
    comp.connect(out);
    out.connect(ctx.destination);

    radioChainInput = hp;
    return radioChainInput;
  };

  const fetchVoiceBuffer = async (text: string, faction: 0 | 1, role: CrewRole): Promise<AudioBuffer | null> => {
    if (disposed) return null;
    const cacheKey = `${faction}|${role}|${text}`;
    const cached = audioCache.get(cacheKey);
    if (cached) {
      audioCache.delete(cacheKey);
      audioCache.set(cacheKey, cached);
      return cached;
    }
    if (Date.now() < ttsCooldownUntil) return null;
    const existing = inflight.get(cacheKey);
    if (existing) return existing;

    const promise = (async (): Promise<AudioBuffer | null> => {
      try {
        const res = await fetch('/api/tts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text, faction, role }),
        });
        if (!res.ok) {
          if (res.status === 404 || res.status === 405) {
            ttsCooldownUntil = Number.POSITIVE_INFINITY;
            return null;
          }
          const retryHeader = Number(res.headers.get('Retry-After') || '0');
          const waitMs =
            res.status === 429
              ? Math.max(180_000, Number.isFinite(retryHeader) && retryHeader > 0 ? retryHeader * 1000 : 300_000)
              : 60_000;
          ttsCooldownUntil = Date.now() + waitMs;
          if (!ttsWarned) {
            ttsWarned = true;
            console.warn(`Radio TTS paused (HTTP ${res.status}); using radio squelch + HUD captions.`);
          }
          return null;
        }
        const ctype = res.headers.get('Content-Type') || '';
        if (ctype.includes('text/html')) {
          ttsCooldownUntil = Number.POSITIVE_INFINITY;
          return null;
        }
        const rawBuf = await res.arrayBuffer();
        const ctx = ensureAudioContext();
        if (!ctx || disposed) return null;
        const decoded = await ctx.decodeAudioData(rawBuf.slice(0));
        if (audioCache.size >= 180) {
          const oldest = audioCache.keys().next().value;
          if (oldest) audioCache.delete(oldest);
        }
        audioCache.set(cacheKey, decoded);
        return decoded;
      } catch {
        ttsCooldownUntil = Number.POSITIVE_INFINITY;
        return null;
      } finally {
        inflight.delete(cacheKey);
      }
    })();

    inflight.set(cacheKey, promise);
    return promise;
  };

  const tone = (f0: number, f1: number, len: number, vol: number, type: OscillatorType = 'sine') => {
    if (!AC) return;
    const n = AC.currentTime;
    const o = AC.createOscillator();
    const v = AC.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, n);
    o.frequency.exponentialRampToValueAtTime(f1, n + len);
    v.gain.setValueAtTime(vol, n);
    v.gain.exponentialRampToValueAtTime(0.001, n + len);
    o.connect(v).connect(AC.destination);
    o.start(n);
    o.stop(n + len);
  };

  const hiss = (len: number, vol: number, freq: number, kind: BiquadFilterType) => {
    if (!AC || !NB) return;
    const n = AC.currentTime;
    const s = AC.createBufferSource();
    const f = AC.createBiquadFilter();
    const v = AC.createGain();
    s.buffer = NB;
    f.type = kind;
    f.frequency.value = freq;
    v.gain.setValueAtTime(vol, n);
    v.gain.exponentialRampToValueAtTime(0.001, n + len);
    s.connect(f).connect(v).connect(AC.destination);
    s.start(n);
    s.stop(n + len);
  };

  const startRadioBed = () => {
    if (!AC || !NB) return;
    try {
      tone(1420, 560, 0.02, 0.06, 'triangle');
      hiss(0.03, 0.035, 2400, 'bandpass');
      if (!radioBedGain) {
        radioBedGain = AC.createGain();
        radioBedGain.gain.value = 0;
        const bp = AC.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = 1050;
        bp.Q.value = 1.4;
        radioBedSrc = AC.createBufferSource();
        radioBedSrc.buffer = NB;
        radioBedSrc.loop = true;
        radioBedSrc.connect(bp);
        bp.connect(radioBedGain);
        radioBedGain.connect(AC.destination);
        radioBedSrc.start();
      }
      radioBedGain.gain.setTargetAtTime(0.016, AC.currentTime, 0.03);
    } catch {
      // ignore
    }
  };

  const stopRadioBed = () => {
    if (squelchTimer) {
      clearTimeout(squelchTimer);
      squelchTimer = 0;
    }
    if (!AC) return;
    try {
      if (radioBedGain) radioBedGain.gain.setTargetAtTime(0, AC.currentTime, 0.035);
      tone(920, 420, 0.022, 0.04, 'sine');
      hiss(0.035, 0.03, 2900, 'highpass');
    } catch {
      // ignore
    }
  };

  function startAmbience() {
    if (!AC || ambOn || !NB || disposed) return;
    ambOn = true;
    try {
      engGain = AC.createGain();
      engGain.gain.value = 0;
      engFilt = AC.createBiquadFilter();
      engFilt.type = 'lowpass';
      engFilt.frequency.value = 300;
      engOsc = AC.createOscillator();
      engOsc.type = 'sawtooth';
      engOsc2 = AC.createOscillator();
      engOsc2.type = 'square';
      engOsc.connect(engFilt);
      engOsc2.connect(engFilt);
      engFilt.connect(engGain);
      engGain.connect(AC.destination);
      engOsc.start();
      engOsc2.start();

      trkGain = AC.createGain();
      trkGain.gain.value = 0;
      const bp = AC.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1100;
      ambSrc = AC.createBufferSource();
      ambSrc.buffer = NB;
      ambSrc.loop = true;
      ambSrc.connect(bp);
      bp.connect(trkGain);
      trkGain.connect(AC.destination);
      ambSrc.start();

      const far = () => {
        if (disposed) return;
        schedule(far, 1500 + Math.random() * 3500);
        if (!AC || !canAmbientFire()) return;
        const n = Math.random() < 0.35 ? 1 + Math.floor(Math.random() * 5) : 1;
        for (let i = 0; i < n; i++) {
          schedule(() => {
            if (!AC) return;
            if (n > 1) {
              tone(900, 200, 0.05, 0.035, 'square');
              hiss(0.05, 0.05, 3000, 'highpass');
            } else {
              tone(75, 32, 0.6, 0.13);
              hiss(0.5, 0.12, 450, 'lowpass');
            }
          }, i * 90);
        }
      };
      far();
    } catch {
      // ignore
    }
  }

  return {
    init() {
      if (disposed) return;
      if (ensureAudioContext()) {
        startAmbience();
      }
    },

    warmup(_side) {
      // Synthesize voice lines on demand so free-tier quota is preserved for live tactical comms & radio orders.
    },

    updateAmbience(alive, speed, side, drive, hatch) {
      if (!ambOn || !AC || !engOsc || !engOsc2 || !engFilt || !engGain || !trkGain) return;
      const t = AC.currentTime;
      const sp = Math.min(1, Math.abs(speed || 0) / T[side || 0].v);
      const rpm = alive ? Math.min(1, 0.12 + sp * 0.7 + (drive !== 0 ? 0.2 : 0)) : 0;
      const open = 1 + 0.4 * (hatch || 0);
      engOsc.frequency.setTargetAtTime(30 + rpm * 75, t, 0.12);
      engOsc2.frequency.setTargetAtTime(15 + rpm * 38, t, 0.12);
      engFilt.frequency.setTargetAtTime(160 + rpm * 720, t, 0.15);
      engGain.gain.setTargetAtTime(alive ? (0.045 + rpm * 0.07) * open : 0, t, 0.2);
      trkGain.gain.setTargetAtTime(
        alive ? sp * 0.13 * open * (0.75 + 0.25 * Math.sin(Date.now() * (0.01 + sp * 0.03))) : 0,
        t,
        0.08
      );
    },

    snd(kind, x, y, meX, meY) {
      if (!AC) return;
      try {
        const v = 1 / (1 + Math.hypot(x - meX, y - meY) / 380);
        if (kind === 'fire') {
          tone(110, 32, 0.45, 0.65 * v);
          hiss(0.35, 0.55 * v, 1200, 'lowpass');
        } else if (kind === 'he_boom') {
          tone(95, 22, 0.75, 0.95 * v, 'sawtooth');
          hiss(0.65, 0.9 * v, 650, 'lowpass');
        } else if (kind === 'pen') {
          tone(150, 30, 0.6, 0.9 * v);
          hiss(0.5, 0.8 * v, 800, 'lowpass');
          tone(500, 200, 0.15, 0.4 * v, 'sawtooth');
        } else if (kind === 'bounce') {
          tone(1300, 800, 0.4, 0.45 * v, 'square');
          tone(1900, 1600, 0.3, 0.25 * v, 'triangle');
          hiss(0.12, 0.5 * v, 3500, 'highpass');
          tone(90, 50, 0.25, 0.5 * v);
        } else if (kind === 'ric') {
          tone(3200, 2200, 0.5, 0.3 * v);
          tone(2400, 1500, 0.35, 0.15 * v, 'triangle');
          hiss(0.15, 0.3 * v, 5000, 'highpass');
        } else if (kind === 'ring') {
          tone(3800, 3600, 1.8, 0.07);
        } else if (kind === 'mg') {
          tone(900, 160, 0.07, 0.4 * v, 'square');
          tone(180, 80, 0.09, 0.3 * v);
          hiss(0.07, 0.5 * v, 3200, 'highpass');
        } else if (kind === 'rifle') {
          tone(1400, 300, 0.05, 0.22 * v, 'square');
          hiss(0.06, 0.3 * v, 3500, 'highpass');
        } else if (kind === 'rocket') {
          tone(300, 1100, 0.4, 0.25 * v, 'sawtooth');
          hiss(0.55, 0.6 * v, 2200, 'bandpass');
          tone(90, 40, 0.3, 0.5 * v);
        } else if (kind === 'gren') {
          tone(140, 45, 0.3, 0.6 * v);
          hiss(0.25, 0.55 * v, 1500, 'lowpass');
        } else if (kind === 'reload0') {
          tone(460, 195, 0.085, 0.28 * v, 'triangle');
          hiss(0.06, 0.16 * v, 1900, 'bandpass');
          schedule(() => {
            if (!AC) return;
            tone(1180, 740, 0.09, 0.14 * v, 'sine');
          }, 95);
        } else if (kind === 'reload1') {
          hiss(0.11, 0.22 * v, 2100, 'bandpass');
          tone(540, 260, 0.1, 0.32 * v, 'triangle');
          schedule(() => {
            if (!AC) return;
            tone(190, 95, 0.07, 0.24 * v, 'sine');
          }, 70);
        } else if (kind === 'reload2') {
          tone(240, 680, 0.1, 0.36 * v, 'square');
          hiss(0.05, 0.2 * v, 1500, 'lowpass');
          schedule(() => {
            if (!AC) return;
            tone(920, 420, 0.05, 0.2 * v, 'triangle');
          }, 55);
        } else if (kind === 'hmg') {
          tone(360, 82, 0.11, 0.55 * v, 'sawtooth');
          tone(145, 58, 0.13, 0.48 * v, 'triangle');
          hiss(0.09, 0.52 * v, 2100, 'bandpass');
        }
      } catch {
        // ignore
      }
    },

    fireFx(hatch) {
      if (!AC || (hatch || 0) > 0.5) return;
      try {
        for (const [d, v] of [
          [110, 0.5],
          [260, 0.3],
          [430, 0.16],
        ]) {
          schedule(() => {
            tone(85, 38, 0.5, v);
            hiss(0.45, v, 420, 'lowpass');
          }, d);
        }
      } catch {
        // ignore
      }
    },

    say(text, side, role = 'commander') {
      if (disposed || side === null || !text.trim()) return;
      const ctx = ensureAudioContext();
      if (!ctx) return;
      const faction = getFaction(side);
      const epoch = ++voiceEpoch;

      if (currentVoiceSrc) {
        try {
          currentVoiceSrc.stop();
        } catch {
          // ignore
        }
        currentVoiceSrc = null;
      }
      if (squelchTimer) {
        clearTimeout(squelchTimer);
        squelchTimer = 0;
      }

      void fetchVoiceBuffer(text, faction, role).then((buffer) => {
        if (disposed || epoch !== voiceEpoch) return;
        if (!buffer) {
          if (AC && NB) {
            try {
              tone(role === 'radio' ? 1480 : 1220, 620, 0.018, 0.028, 'triangle');
              hiss(0.025, 0.022, 2300, 'bandpass');
            } catch {
              // ignore
            }
          }
          stopRadioBed();
          return;
        }
        const activeCtx = ensureAudioContext();
        if (!activeCtx) return;
        try {
          const chainIn = ensureRadioChain(activeCtx);
          const src = activeCtx.createBufferSource();
          src.buffer = buffer;
          src.playbackRate.value = 1 + (Math.random() - 0.5) * 0.03;
          src.connect(chainIn);
          currentVoiceSrc = src;
          startRadioBed();
          const durMs = Math.max(600, Math.ceil(buffer.duration * 1000) + 180);
          squelchTimer = window.setTimeout(() => {
            if (epoch === voiceEpoch) stopRadioBed();
          }, durMs);
          src.onended = () => {
            if (currentVoiceSrc === src) currentVoiceSrc = null;
            if (epoch === voiceEpoch) stopRadioBed();
          };
          src.start();
        } catch {
          if (epoch === voiceEpoch) stopRadioBed();
        }
      });
    },

    crew(k, side, force = false) {
      if (side === null) return null;
      const now = performance.now();
      if (!force && now - lastCrew < 1100) return null;
      lastCrew = now;
      const faction = getFaction(side);
      const list = CREW[k][faction];
      const txt = list[Math.floor(Math.random() * list.length)];
      this.say(txt, side, CREW_KEY_ROLE[k]);
      return txt;
    },

    dispose() {
      disposed = true;
      voiceEpoch++;
      if (squelchTimer) clearTimeout(squelchTimer);
      timers.forEach((id) => clearTimeout(id));
      timers.clear();
      try {
        currentVoiceSrc?.stop();
        engOsc?.stop();
        engOsc2?.stop();
        ambSrc?.stop();
        radioBedSrc?.stop();
        AC?.close();
      } catch {
        // ignore
      }
      currentVoiceSrc = null;
      radioChainInput = null;
      audioCache.clear();
      inflight.clear();
      AC = null;
      ambOn = false;
    },
  };
}

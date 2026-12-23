import type { SoundAPI } from '../types/world';

type AudioContextCtor = typeof AudioContext;

/**
 * Pure Web Audio API synthesizer for "Ketineni Antigravity in Action".
 * Zero external audio files required; degrades silently if AudioContext is unavailable.
 */
export function createSoundEngine(initialMuted = false): SoundAPI {
  let ctx: AudioContext | null = null;
  let masterGain: GainNode | null = null;
  let noiseBuffer: AudioBuffer | null = null;
  let muted = initialMuted;
  let disposed = false;
  let lastHoverAt = 0;
  let lastStepAt = 0;

  function getAudioContextCtor(): AudioContextCtor | null {
    if (typeof window === 'undefined') return null;
    const win = window as unknown as {
      AudioContext?: AudioContextCtor;
      webkitAudioContext?: AudioContextCtor;
    };
    return win.AudioContext ?? win.webkitAudioContext ?? null;
  }

  function ensureContext(): AudioContext | null {
    if (disposed) return null;
    if (ctx) {
      if (ctx.state === 'suspended') {
        void ctx.resume().catch(() => {
          // Autoplay policy blocked resume until next user gesture.
        });
      }
      return ctx;
    }

    const Ctor = getAudioContextCtor();
    if (!Ctor) return null;

    try {
      ctx = new Ctor();
      masterGain = ctx.createGain();
      masterGain.gain.value = muted ? 0 : 0.42;
      masterGain.connect(ctx.destination);
      noiseBuffer = createNoiseBuffer(ctx);
      return ctx;
    } catch {
      ctx = null;
      masterGain = null;
      return null;
    }
  }

  function createNoiseBuffer(audioCtx: AudioContext): AudioBuffer | null {
    try {
      const length = Math.max(1, Math.floor(audioCtx.sampleRate * 0.4));
      const buffer = audioCtx.createBuffer(1, length, audioCtx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i += 1) {
        data[i] = Math.random() * 2 - 1;
      }
      return buffer;
    } catch {
      return null;
    }
  }

  function canPlay(): { audioCtx: AudioContext; out: GainNode } | null {
    if (muted || disposed) return null;
    const audioCtx = ensureContext();
    if (!audioCtx || !masterGain || audioCtx.state !== 'running') return null;
    return { audioCtx, out: masterGain };
  }

  function playTone(
    audioCtx: AudioContext,
    out: GainNode,
    opts: {
      type: OscillatorType;
      freqStart: number;
      freqEnd?: number;
      duration: number;
      gain: number;
      delay?: number;
      attack?: number;
    },
  ): void {
    const start = audioCtx.currentTime + (opts.delay ?? 0);
    const attack = opts.attack ?? 0.008;
    const end = start + Math.max(0.02, opts.duration);

    const osc = audioCtx.createOscillator();
    const amp = audioCtx.createGain();

    osc.type = opts.type;
    osc.frequency.setValueAtTime(Math.max(20, opts.freqStart), start);
    if (opts.freqEnd !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, opts.freqEnd), end);
    }

    amp.gain.setValueAtTime(0.0001, start);
    amp.gain.linearRampToValueAtTime(opts.gain, start + attack);
    amp.gain.exponentialRampToValueAtTime(0.0001, end);

    osc.connect(amp);
    amp.connect(out);

    osc.start(start);
    osc.stop(end + 0.02);
  }

  function playFilteredNoise(
    audioCtx: AudioContext,
    out: GainNode,
    opts: {
      duration: number;
      gain: number;
      filterType: BiquadFilterType;
      freqStart: number;
      freqEnd?: number;
      q?: number;
      delay?: number;
    },
  ): void {
    if (!noiseBuffer) return;
    const start = audioCtx.currentTime + (opts.delay ?? 0);
    const end = start + Math.max(0.02, opts.duration);

    const src = audioCtx.createBufferSource();
    src.buffer = noiseBuffer;

    const filter = audioCtx.createBiquadFilter();
    filter.type = opts.filterType;
    filter.Q.value = opts.q ?? 1.2;
    filter.frequency.setValueAtTime(Math.max(40, opts.freqStart), start);
    if (opts.freqEnd !== undefined) {
      filter.frequency.exponentialRampToValueAtTime(Math.max(40, opts.freqEnd), end);
    }

    const amp = audioCtx.createGain();
    amp.gain.setValueAtTime(0.0001, start);
    amp.gain.linearRampToValueAtTime(opts.gain, start + 0.012);
    amp.gain.exponentialRampToValueAtTime(0.0001, end);

    src.connect(filter);
    filter.connect(amp);
    amp.connect(out);

    src.start(start);
    src.stop(end + 0.02);
  }

  const handleFirstGesture = (): void => {
    if (disposed) return;
    ensureContext();
    removeUnlockListeners();
  };

  function removeUnlockListeners(): void {
    if (typeof window === 'undefined') return;
    window.removeEventListener('pointerdown', handleFirstGesture);
    window.removeEventListener('keydown', handleFirstGesture);
    window.removeEventListener('touchstart', handleFirstGesture);
  }

  if (typeof window !== 'undefined') {
    window.addEventListener('pointerdown', handleFirstGesture, { passive: true });
    window.addEventListener('keydown', handleFirstGesture, { passive: true });
    window.addEventListener('touchstart', handleFirstGesture, { passive: true });
  }

  return {
    unlock(): void {
      ensureContext();
    },

    isMuted(): boolean {
      return muted;
    },

    setMuted(nextMuted: boolean): void {
      muted = Boolean(nextMuted);
      if (masterGain && ctx) {
        try {
          masterGain.gain.cancelScheduledValues(ctx.currentTime);
          masterGain.gain.setTargetAtTime(muted ? 0 : 0.42, ctx.currentTime, 0.02);
        } catch {
          masterGain.gain.value = muted ? 0 : 0.42;
        }
      }
    },

    playClick(): void {
      const ready = canPlay();
      if (!ready) return;
      const { audioCtx, out } = ready;
      playTone(audioCtx, out, {
        type: 'triangle',
        freqStart: 680,
        freqEnd: 1120,
        duration: 0.07,
        gain: 0.16,
        attack: 0.004,
      });
      playTone(audioCtx, out, {
        type: 'sine',
        freqStart: 1360,
        freqEnd: 1620,
        duration: 0.055,
        gain: 0.06,
        delay: 0.015,
      });
    },

    playHover(): void {
      const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
      if (now - lastHoverAt < 75) return;
      lastHoverAt = now;

      const ready = canPlay();
      if (!ready) return;
      const { audioCtx, out } = ready;
      playTone(audioCtx, out, {
        type: 'sine',
        freqStart: 980,
        freqEnd: 1220,
        duration: 0.045,
        gain: 0.045,
        attack: 0.006,
      });
    },

    playJump(): void {
      const ready = canPlay();
      if (!ready) return;
      const { audioCtx, out } = ready;
      playTone(audioCtx, out, {
        type: 'sine',
        freqStart: 220,
        freqEnd: 560,
        duration: 0.18,
        gain: 0.18,
        attack: 0.01,
      });
      playTone(audioCtx, out, {
        type: 'triangle',
        freqStart: 440,
        freqEnd: 880,
        duration: 0.14,
        gain: 0.06,
        delay: 0.025,
      });
      playFilteredNoise(audioCtx, out, {
        duration: 0.14,
        gain: 0.06,
        filterType: 'bandpass',
        freqStart: 600,
        freqEnd: 2400,
        q: 1.4,
      });
    },

    playStep(): void {
      const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
      if (now - lastStepAt < 180) return;
      lastStepAt = now;

      const ready = canPlay();
      if (!ready) return;
      const { audioCtx, out } = ready;
      const pitch = 700 + Math.random() * 240;
      playFilteredNoise(audioCtx, out, {
        duration: 0.085,
        gain: 0.045,
        filterType: 'bandpass',
        freqStart: pitch,
        freqEnd: pitch * 1.45,
        q: 2.2,
      });
    },

    playScore(): void {
      const ready = canPlay();
      if (!ready) return;
      const { audioCtx, out } = ready;
      playTone(audioCtx, out, {
        type: 'sine',
        freqStart: 659.25, // E5
        duration: 0.13,
        gain: 0.18,
      });
      playTone(audioCtx, out, {
        type: 'triangle',
        freqStart: 987.77, // B5
        duration: 0.2,
        gain: 0.15,
        delay: 0.055,
      });
      playTone(audioCtx, out, {
        type: 'sine',
        freqStart: 1318.51, // E6
        duration: 0.22,
        gain: 0.07,
        delay: 0.09,
      });
    },

    playHit(): void {
      const ready = canPlay();
      if (!ready) return;
      const { audioCtx, out } = ready;
      playTone(audioCtx, out, {
        type: 'triangle',
        freqStart: 185,
        freqEnd: 52,
        duration: 0.16,
        gain: 0.24,
        attack: 0.004,
      });
      playFilteredNoise(audioCtx, out, {
        duration: 0.09,
        gain: 0.12,
        filterType: 'lowpass',
        freqStart: 1100,
        freqEnd: 240,
      });
    },

    playError(): void {
      const ready = canPlay();
      if (!ready) return;
      const { audioCtx, out } = ready;
      playTone(audioCtx, out, {
        type: 'sawtooth',
        freqStart: 230,
        freqEnd: 195,
        duration: 0.11,
        gain: 0.08,
      });
      playTone(audioCtx, out, {
        type: 'sawtooth',
        freqStart: 185,
        freqEnd: 145,
        duration: 0.16,
        gain: 0.085,
        delay: 0.09,
      });
    },

    playBeam(): void {
      const ready = canPlay();
      if (!ready) return;
      const { audioCtx, out } = ready;
      playTone(audioCtx, out, {
        type: 'sine',
        freqStart: 420,
        freqEnd: 1260,
        duration: 0.22,
        gain: 0.13,
      });
      playTone(audioCtx, out, {
        type: 'triangle',
        freqStart: 840,
        freqEnd: 1680,
        duration: 0.18,
        gain: 0.06,
        delay: 0.025,
      });
      playFilteredNoise(audioCtx, out, {
        duration: 0.18,
        gain: 0.045,
        filterType: 'highpass',
        freqStart: 1800,
        freqEnd: 4200,
      });
    },

    playVictory(): void {
      const ready = canPlay();
      if (!ready) return;
      const { audioCtx, out } = ready;
      const notes = [523.25, 659.25, 783.99, 987.77, 1046.5, 1318.51]; // C5 E5 G5 B5 C6 E6
      notes.forEach((freq, idx) => {
        playTone(audioCtx, out, {
          type: idx % 2 === 0 ? 'triangle' : 'sine',
          freqStart: freq,
          duration: idx === notes.length - 1 ? 0.62 : 0.28,
          gain: idx === notes.length - 1 ? 0.16 : 0.12,
          delay: idx * 0.068,
          attack: 0.01,
        });
      });
      // Sparkling high shimmer
      playTone(audioCtx, out, {
        type: 'sine',
        freqStart: 1567.98, // G6
        duration: 0.55,
        gain: 0.06,
        delay: 0.34,
        attack: 0.02,
      });
    },

    playEnterBuilding(): void {
      const ready = canPlay();
      if (!ready) return;
      const { audioCtx, out } = ready;
      playTone(audioCtx, out, {
        type: 'sine',
        freqStart: 261.63,
        freqEnd: 523.25,
        duration: 0.28,
        gain: 0.14,
      });
      playTone(audioCtx, out, {
        type: 'triangle',
        freqStart: 392.0,
        freqEnd: 783.99,
        duration: 0.32,
        gain: 0.11,
        delay: 0.04,
      });
      playFilteredNoise(audioCtx, out, {
        duration: 0.3,
        gain: 0.075,
        filterType: 'bandpass',
        freqStart: 400,
        freqEnd: 3200,
        q: 1.6,
      });
    },

    playPinCrash(): void {
      const ready = canPlay();
      if (!ready) return;
      const { audioCtx, out } = ready;
      const base = 1100 + Math.random() * 520;
      playTone(audioCtx, out, {
        type: 'triangle',
        freqStart: base,
        freqEnd: base * 0.62,
        duration: 0.09,
        gain: 0.12,
        attack: 0.003,
      });
      playTone(audioCtx, out, {
        type: 'sine',
        freqStart: base * 1.48,
        freqEnd: base * 0.9,
        duration: 0.11,
        gain: 0.09,
        delay: 0.025,
      });
      playFilteredNoise(audioCtx, out, {
        duration: 0.1,
        gain: 0.11,
        filterType: 'highpass',
        freqStart: 2200,
        freqEnd: 4600,
        q: 1.1,
      });
    },

    playStrike(): void {
      const ready = canPlay();
      if (!ready) return;
      const { audioCtx, out } = ready;
      playFilteredNoise(audioCtx, out, {
        duration: 0.24,
        gain: 0.14,
        filterType: 'bandpass',
        freqStart: 1600,
        freqEnd: 4200,
        q: 1.2,
      });
      const chord = [587.33, 739.99, 880.0, 1174.66, 1479.98]; // D major sparkle
      chord.forEach((freq, i) => {
        playTone(audioCtx, out, {
          type: 'triangle',
          freqStart: freq,
          duration: 0.45,
          gain: 0.12,
          delay: i * 0.05,
        });
      });
    },

    playGoal(): void {
      const ready = canPlay();
      if (!ready) return;
      const { audioCtx, out } = ready;
      // Energetic crowd/horn swell + victory chime
      playTone(audioCtx, out, {
        type: 'sawtooth',
        freqStart: 261.63,
        duration: 0.36,
        gain: 0.08,
        attack: 0.03,
      });
      playTone(audioCtx, out, {
        type: 'triangle',
        freqStart: 523.25,
        duration: 0.4,
        gain: 0.13,
        delay: 0.04,
      });
      playTone(audioCtx, out, {
        type: 'sine',
        freqStart: 659.25,
        duration: 0.42,
        gain: 0.13,
        delay: 0.12,
      });
      playTone(audioCtx, out, {
        type: 'triangle',
        freqStart: 1046.5,
        duration: 0.52,
        gain: 0.14,
        delay: 0.2,
      });
    },

    playKick(): void {
      const ready = canPlay();
      if (!ready) return;
      const { audioCtx, out } = ready;
      playTone(audioCtx, out, {
        type: 'sine',
        freqStart: 210,
        freqEnd: 62,
        duration: 0.14,
        gain: 0.24,
        attack: 0.004,
      });
      playFilteredNoise(audioCtx, out, {
        duration: 0.06,
        gain: 0.07,
        filterType: 'lowpass',
        freqStart: 900,
        freqEnd: 220,
      });
    },

    playChime(noteIndex: number): void {
      const ready = canPlay();
      if (!ready) return;
      const { audioCtx, out } = ready;
      // Bright C pentatonic crystal scale
      const scale = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66];
      const idx = ((Math.floor(noteIndex) % scale.length) + scale.length) % scale.length;
      const freq = scale[idx];
      playTone(audioCtx, out, {
        type: 'sine',
        freqStart: freq,
        duration: 0.65,
        gain: 0.16,
        attack: 0.006,
      });
      playTone(audioCtx, out, {
        type: 'triangle',
        freqStart: freq * 2,
        duration: 0.35,
        gain: 0.055,
        attack: 0.008,
      });
    },

    playLaunch(): void {
      const ready = canPlay();
      if (!ready) return;
      const { audioCtx, out } = ready;
      playTone(audioCtx, out, {
        type: 'sine',
        freqStart: 160,
        freqEnd: 920,
        duration: 0.42,
        gain: 0.18,
        attack: 0.015,
      });
      playFilteredNoise(audioCtx, out, {
        duration: 0.38,
        gain: 0.1,
        filterType: 'bandpass',
        freqStart: 320,
        freqEnd: 3600,
        q: 1.5,
      });
    },

    playStackPlace(combo: number): void {
      const ready = canPlay();
      if (!ready) return;
      const { audioCtx, out } = ready;
      const semitones = Math.min(12, Math.max(0, Math.floor(combo)));
      const freq = 440 * Math.pow(2, semitones / 12);
      playTone(audioCtx, out, {
        type: 'triangle',
        freqStart: freq,
        freqEnd: freq * 1.06,
        duration: 0.14,
        gain: 0.16,
        attack: 0.005,
      });
      if (combo >= 2) {
        playTone(audioCtx, out, {
          type: 'sine',
          freqStart: freq * 1.5,
          duration: 0.2,
          gain: 0.09,
          delay: 0.03,
        });
      }
    },

    dispose(): void {
      disposed = true;
      removeUnlockListeners();
      if (ctx) {
        try {
          void ctx.close();
        } catch {
          // Ignore close errors.
        }
      }
      ctx = null;
      masterGain = null;
      noiseBuffer = null;
    },
  };
}

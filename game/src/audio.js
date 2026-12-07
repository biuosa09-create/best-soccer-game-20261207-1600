// All sound is synthesised with WebAudio — no audio files. A kick is a filtered
// thump, the whistle is two referee blasts, a goal brings a crowd roar built from
// shaped noise, and the crowd hums quietly under play. Everything is guarded:
// if the browser has no audio (or the tab never had a gesture) the game stays
// silent instead of throwing.

function makeNoiseBuffer(context, seconds) {
  const buffer = context.createBuffer(1, Math.floor(context.sampleRate * seconds), context.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
  return buffer;
}

/** The sound board. Call `unlock()` from the first key or pointer gesture. */
export function createAudio() {
  let context = null;
  let noise = null;
  let humGain = null;
  let unlocked = false;

  function ensure() {
    if (context) return context;
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return null;
      context = new AudioContext();
      noise = makeNoiseBuffer(context, 2);
    } catch {
      context = null;
    }
    return context;
  }

  function unlock() {
    const ctx = ensure();
    if (!ctx || unlocked) return;
    unlocked = true;
    try {
      if (ctx.state === 'suspended') void ctx.resume();
      // A low crowd hum under play, swelled by cheer().
      const source = ctx.createBufferSource();
      source.buffer = noise;
      source.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 420;
      filter.Q.value = 0.6;
      humGain = ctx.createGain();
      humGain.gain.value = 0.012;
      source.connect(filter).connect(humGain).connect(ctx.destination);
      source.start();
    } catch {
      // Silence is fine.
    }
  }

  function thump(frequency, duration, volume) {
    const ctx = ensure();
    if (!ctx || !unlocked) return;
    try {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(frequency, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(Math.max(30, frequency * 0.4), ctx.currentTime + duration);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(volume, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
      osc.connect(gain).connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + duration);
    } catch {
      // Silence is fine.
    }
  }

  function noiseBurst(duration, volume, frequency) {
    const ctx = ensure();
    if (!ctx || !unlocked || !noise) return;
    try {
      const source = ctx.createBufferSource();
      source.buffer = noise;
      source.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = frequency;
      filter.Q.value = 0.8;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(volume, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
      source.connect(filter).connect(gain).connect(ctx.destination);
      source.start();
      source.stop(ctx.currentTime + duration);
    } catch {
      // Silence is fine.
    }
  }

  function whistleBlast(at, duration) {
    const ctx = ensure();
    if (!ctx || !unlocked) return;
    try {
      const osc = ctx.createOscillator();
      osc.type = 'square';
      osc.frequency.value = 2350;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, ctx.currentTime + at);
      gain.gain.exponentialRampToValueAtTime(0.09, ctx.currentTime + at + 0.02);
      gain.gain.setValueAtTime(0.09, ctx.currentTime + at + duration - 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + at + duration);
      osc.connect(gain).connect(ctx.destination);
      osc.start(ctx.currentTime + at);
      osc.stop(ctx.currentTime + at + duration + 0.05);
    } catch {
      // Silence is fine.
    }
  }

  return {
    unlock,
    /** Boot and contact: a soft thump. */
    kick() {
      thump(150, 0.09, 0.35);
      noiseBurst(0.06, 0.12, 900);
    },
    /** A struck shot: a harder thump. */
    shoot() {
      thump(110, 0.14, 0.5);
      noiseBurst(0.1, 0.2, 1400);
    },
    /** A pass: a short tap. */
    pass() {
      thump(190, 0.06, 0.22);
    },
    /** A tackle winning the ball: a dull knock. */
    tackle() {
      thump(95, 0.1, 0.3);
    },
    /** A keeper's save: a glove thump and a short crowd murmur. */
    save() {
      thump(120, 0.12, 0.4);
      noiseBurst(0.7, 0.16, 1000);
    },
    /** The referee's whistle: one short blast, or `blasts` of them. */
    whistle(blasts = 1) {
      for (let i = 0; i < blasts; i += 1) whistleBlast(i * 0.28, 0.22);
    },
    /** The full-time whistle: three blasts, the last long. */
    fullTimeWhistle() {
      whistleBlast(0, 0.22);
      whistleBlast(0.28, 0.22);
      whistleBlast(0.56, 0.6);
    },
    /** The crowd erupts: a noise swell, and the background hum rises with it. */
    cheer() {
      noiseBurst(2.4, 0.4, 800);
      noiseBurst(1.6, 0.25, 1600);
      if (context && humGain) {
        try {
          humGain.gain.setValueAtTime(0.05, context.currentTime);
          humGain.gain.exponentialRampToValueAtTime(0.012, context.currentTime + 2.5);
        } catch {
          // Silence is fine.
        }
      }
    },
  };
}

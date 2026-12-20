// Decides when something is happening in the room at night: snoring, talking in my sleep. Feed it one
// loudness reading (dBFS) about every 100 ms with push(db, now). It learns the room's background for 3 s, then
// follows it (fast down, slow up), and reports a sound when it rises clearly above that.
//
// push() returns a list of:
//   { type: 'start', t }                                      a sound began at t (300 ms before it was sure)
//   { type: 'end', t0, t1, tEnd, peak, levels, floor }        it's over: keep it. levels: the loudest of every 250 ms
//   { type: 'discard' }                                       too short, like a click
//   { type: 'split', t }                                      over 5 minutes: an end, and a new start
// Pure, so tests/detector.test.mjs can run it without a microphone.

// How far above the room a sound must be, in dB
export const MARGINS = { low: 18, medium: 12, high: 8 };

// Turns a rate per 100 ms into one for `dt` ms
const rate = (perStep, dt) => Math.min(perStep * (dt / 100), 1);

export class NoiseGate {
  constructor({ sensitivity = 'medium', minAbs = -62, warmMs = 3000, startMs = 300, hangMs = 6000, minEventMs = 1500, maxEventMs = 5 * 60 * 1000 } = {}) {
    this.margin = MARGINS[sensitivity] ?? MARGINS.medium;
    this.minAbs = minAbs;         // never a sound below this, also in a dead-silent room
    this.warmMs = warmMs;         // learning the room
    this.startMs = startMs;       // loud this long to start
    this.hangMs = hangMs;         // quiet this long to end
    this.minEventMs = minEventMs; // shorter is thrown away
    this.maxEventMs = maxEventMs; // longer is split
    this.levelStepMs = 250;
    this.reset();
  }

  reset() {
    this.floor = null;
    this.warmSum = 0;
    this.warmN = 0;
    this.warmT = 0;
    this.lastT = null;
    this.state = 'warm';
    this.aboveMs = 0;
    this.quietMs = 0;
    this.ev = null;
  }

  setSensitivity(name) { this.margin = MARGINS[name] ?? MARGINS.medium; }

  // The level a sound has to pass
  threshold() {
    return this.floor === null ? this.minAbs : Math.max(this.floor + this.margin, this.minAbs);
  }

  push(db, t) {
    const out = [];
    if (!Number.isFinite(db)) db = -120;
    const dt = this.lastT === null ? 100 : Math.min(Math.max(t - this.lastT, 1), 500);
    this.lastT = t;

    if (this.state === 'warm') {
      this.warmSum += db;
      this.warmN += 1;
      this.warmT += dt;
      this.floor = this.warmSum / this.warmN;
      if (this.warmT >= this.warmMs) this.state = 'idle';
      return out;
    }

    const threshold = this.threshold();
    if (this.state === 'idle') {
      // Follow the background: fast down, slow up
      this.floor += (db - this.floor) * rate(db < this.floor ? 0.1 : 0.002, dt);
      this.aboveMs = db > threshold ? this.aboveMs + dt : 0;
      if (this.aboveMs >= this.startMs) {
        this.begin(t);
        out.push({ type: 'start', t: this.ev.t0 });
        this.track(db, t);
      }
      return out;
    }

    // Inside a sound
    this.floor += (db - this.floor) * rate(db < this.floor ? 0.1 : 0.0008, dt);
    this.track(db, t);
    const stay = Math.max(this.floor + this.margin - 3, this.minAbs - 3); // a little lower to stay than to start
    if (db > stay) { this.quietMs = 0; this.ev.lastLoud = t; } else this.quietMs += dt;

    if (this.quietMs >= this.hangMs) {
      this.finish(t, out);
    } else if (t - this.ev.t0 >= this.maxEventMs) {
      this.finish(t, out);
      this.begin(t);
      this.ev.t0 = t;
      this.ev.lastLoud = t;
      out.push({ type: 'split', t });
    }
    return out;
  }

  // Closes a sound that is still going, when the night ends
  flush(t) {
    const out = [];
    if (this.state === 'event' && this.ev) {
      this.ev.lastLoud = Math.max(this.ev.lastLoud, t - 500);
      this.finish(t, out);
    }
    return out;
  }

  begin(t) {
    this.ev = { t0: t - this.startMs, lastLoud: t, peak: -120, levels: [], bin: -120, binT: t };
    this.state = 'event';
    this.quietMs = 0;
  }

  finish(t, out) {
    const { t0, lastLoud, peak, levels } = this.ev;
    this.ev = null;
    this.quietMs = 0;
    this.aboveMs = 0;
    this.state = 'idle';
    if (lastLoud - t0 < this.minEventMs) { out.push({ type: 'discard' }); return; }
    out.push({ type: 'end', t0, t1: lastLoud, tEnd: t, peak: Math.round(peak * 10) / 10, levels, floor: Math.round(this.floor * 10) / 10 });
  }

  track(db, t) {
    const ev = this.ev;
    ev.peak = Math.max(ev.peak, db);
    ev.bin = Math.max(ev.bin, db);
    if (t - ev.binT >= this.levelStepMs) {
      ev.levels.push(Math.round(ev.bin));
      ev.bin = -120;
      ev.binT = t;
    }
  }
}

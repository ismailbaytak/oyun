import { loadSave, updateSettings } from './save';
import type { Settings } from './save';
import type { StatusType } from './battle/types';

export type SfxName =
  | 'click'
  | 'hit'
  | 'crit'
  | 'miss'
  | 'heal'
  | 'buff'
  | 'debuff'
  | 'poison'
  | 'stun'
  | 'death'
  | 'victory'
  | 'defeat'
  | 'upgrade'
  | 'equip'
  | 'error';

export type MusicTrack = 'menu' | 'battle';

// İsteğe bağlı müzik dosyaları: public/assets/audio/ klasörüne koy
const MUSIC_FILES: Record<MusicTrack, string> = {
  menu: 'assets/audio/menu.mp3',
  battle: 'assets/audio/battle.mp3',
};
const MUSIC_VOLUME = 0.35;
const MIN_GAP_MS = 60; // aynı efekt çok sık üst üste binmesin

interface Tone {
  freq: number;
  to?: number;
  dur: number;
  type?: OscillatorType;
  vol?: number;
  delay?: number;
}
interface Noise {
  dur: number;
  vol: number;
  cutoff: number;
  delay?: number;
}

const SFX: Record<SfxName, { tones?: Tone[]; noise?: Noise[] }> = {
  click: { tones: [{ freq: 720, to: 540, dur: 0.06, type: 'square', vol: 0.06 }] },
  hit: {
    noise: [{ dur: 0.12, vol: 0.25, cutoff: 1800 }],
    tones: [{ freq: 200, to: 60, dur: 0.12, type: 'sawtooth', vol: 0.18 }],
  },
  crit: {
    noise: [{ dur: 0.18, vol: 0.3, cutoff: 3000 }],
    tones: [
      { freq: 220, to: 50, dur: 0.18, type: 'sawtooth', vol: 0.2 },
      { freq: 700, to: 1400, dur: 0.14, type: 'triangle', vol: 0.15, delay: 0.03 },
    ],
  },
  miss: { tones: [{ freq: 500, to: 180, dur: 0.2, type: 'sine', vol: 0.12 }] },
  heal: {
    tones: [
      { freq: 523, dur: 0.12, type: 'triangle', vol: 0.15 },
      { freq: 659, dur: 0.12, type: 'triangle', vol: 0.15, delay: 0.08 },
      { freq: 784, dur: 0.18, type: 'triangle', vol: 0.15, delay: 0.16 },
    ],
  },
  buff: { tones: [{ freq: 440, to: 880, dur: 0.22, type: 'triangle', vol: 0.15 }] },
  debuff: { tones: [{ freq: 400, to: 150, dur: 0.26, type: 'sawtooth', vol: 0.12 }] },
  poison: {
    tones: [
      { freq: 220, to: 110, dur: 0.14, type: 'sawtooth', vol: 0.1 },
      { freq: 200, to: 90, dur: 0.14, type: 'sawtooth', vol: 0.1, delay: 0.12 },
    ],
  },
  stun: {
    tones: [
      { freq: 320, dur: 0.08, type: 'square', vol: 0.1 },
      { freq: 260, dur: 0.08, type: 'square', vol: 0.1, delay: 0.09 },
      { freq: 320, dur: 0.08, type: 'square', vol: 0.1, delay: 0.18 },
    ],
  },
  death: {
    noise: [{ dur: 0.3, vol: 0.2, cutoff: 900 }],
    tones: [{ freq: 300, to: 40, dur: 0.4, type: 'sawtooth', vol: 0.18 }],
  },
  victory: {
    tones: [
      { freq: 523, dur: 0.16, type: 'square', vol: 0.12 },
      { freq: 659, dur: 0.16, type: 'square', vol: 0.12, delay: 0.14 },
      { freq: 784, dur: 0.16, type: 'square', vol: 0.12, delay: 0.28 },
      { freq: 1047, dur: 0.35, type: 'square', vol: 0.12, delay: 0.42 },
    ],
  },
  defeat: {
    tones: [
      { freq: 392, dur: 0.25, type: 'triangle', vol: 0.15 },
      { freq: 330, dur: 0.25, type: 'triangle', vol: 0.15, delay: 0.22 },
      { freq: 262, dur: 0.25, type: 'triangle', vol: 0.15, delay: 0.44 },
      { freq: 196, dur: 0.5, type: 'triangle', vol: 0.15, delay: 0.66 },
    ],
  },
  upgrade: {
    tones: [
      { freq: 659, to: 1319, dur: 0.15, type: 'triangle', vol: 0.15 },
      { freq: 1319, dur: 0.25, type: 'triangle', vol: 0.15, delay: 0.12 },
    ],
  },
  equip: {
    tones: [
      { freq: 700, dur: 0.05, type: 'square', vol: 0.08 },
      { freq: 900, dur: 0.07, type: 'square', vol: 0.08, delay: 0.05 },
    ],
  },
  error: { tones: [{ freq: 150, dur: 0.14, type: 'square', vol: 0.1 }] },
};

let settings: Settings = loadSave().settings;
let ctx: AudioContext | null = null;
let music: HTMLAudioElement | null = null;
let currentTrack: MusicTrack | null = null;
const lastPlayed = new Map<SfxName, number>();

function getContext(): AudioContext | null {
  if (!ctx) {
    const Ctor =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    ctx = new Ctor();
  }
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

function playTone(c: AudioContext, now: number, t: Tone) {
  const start = now + (t.delay ?? 0);
  const osc = c.createOscillator();
  const gain = c.createGain();
  osc.type = t.type ?? 'square';
  osc.frequency.setValueAtTime(t.freq, start);
  if (t.to) osc.frequency.exponentialRampToValueAtTime(t.to, start + t.dur);
  gain.gain.setValueAtTime(t.vol ?? 0.12, start);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + t.dur);
  osc.connect(gain);
  gain.connect(c.destination);
  osc.start(start);
  osc.stop(start + t.dur + 0.02);
}

function playNoise(c: AudioContext, now: number, n: Noise) {
  const start = now + (n.delay ?? 0);
  const size = Math.max(1, Math.floor(c.sampleRate * n.dur));
  const buffer = c.createBuffer(1, size, c.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < size; i++) data[i] = Math.random() * 2 - 1;

  const src = c.createBufferSource();
  src.buffer = buffer;
  const filter = c.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = n.cutoff;
  const gain = c.createGain();
  gain.gain.setValueAtTime(n.vol, start);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + n.dur);

  src.connect(filter);
  filter.connect(gain);
  gain.connect(c.destination);
  src.start(start);
}

export function sfx(name: SfxName) {
  if (!settings.sfx) return;

  const nowMs = performance.now();
  if (nowMs - (lastPlayed.get(name) ?? -Infinity) < MIN_GAP_MS) return;
  lastPlayed.set(name, nowMs);

  const c = getContext();
  if (!c) return;
  const now = c.currentTime;
  const def = SFX[name];
  def.tones?.forEach((t) => playTone(c, now, t));
  def.noise?.forEach((n) => playNoise(c, now, n));
}

// Durum etkisine uygun ses: güçlendirmeler 'buff', diğerleri 'debuff'
export function statusSfx(type: StatusType): SfxName {
  return type === 'atkUp' || type === 'defUp' ? 'buff' : 'debuff';
}

// ---------- Müzik (isteğe bağlı dosyalar) ----------

export function stopMusic() {
  music?.pause();
  music = null;
}

export function playMusic(track: MusicTrack) {
  currentTrack = track;
  if (!settings.music) return;
  if (music && music.dataset.track === track && !music.paused) return;

  stopMusic();
  const audio = new Audio(`${import.meta.env.BASE_URL}${MUSIC_FILES[track]}`);
  audio.loop = true;
  audio.volume = MUSIC_VOLUME;
  audio.dataset.track = track;
  // Dosya yoksa ya da tarayıcı engellerse oyun sessizce devam eder
  audio.play().catch(() => undefined);
  music = audio;
}

// ---------- Ayarlar ----------

export function getSettings(): Settings {
  return { ...settings };
}

export function reloadSettings() {
  settings = loadSave().settings;
  if (!settings.music) stopMusic();
  else if (currentTrack) playMusic(currentTrack);
}

export function setSfxEnabled(on: boolean) {
  settings.sfx = on;
  updateSettings({ sfx: on });
}

export function setMusicEnabled(on: boolean) {
  settings.music = on;
  updateSettings({ music: on });
  if (!on) stopMusic();
  else if (currentTrack) playMusic(currentTrack);
}
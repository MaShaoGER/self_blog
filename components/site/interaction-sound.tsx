"use client";

import { useEffect, useRef, useState } from "react";

const STORAGE_KEY = "blog-interaction-sound";
const DESKTOP_POINTER = "(hover: hover) and (pointer: fine)";
const PENTATONIC = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25, 783.99];

type MaterialKind = "metal" | "glass" | "plastic";

type Impact = {
  duration: number;
  contact: number;
  resonances: [frequency: number, amplitude: number, decay: number][];
};

const impacts = new Map<MaterialKind, Impact>([
  ["metal", {
    duration: 0.27,
    contact: 0.045,
    resonances: [[360, 0.07, 0.04], [891, 0.085, 0.057], [1647, 0.046, 0.036], [2813, 0.025, 0.019]],
  }],
  ["glass", {
    duration: 0.11,
    contact: 0.055,
    resonances: [[627, 0.074, 0.012], [2061, 0.066, 0.022], [3449, 0.038, 0.009]],
  }],
  ["plastic", {
    duration: 0.045,
    contact: 0.115,
    resonances: [[290, 0.09, 0.006], [761, 0.055, 0.008], [1267, 0.032, 0.006]],
  }],
]);

let sharedAudio: AudioContext | null = null;
const bufferCache = new Map<Impact, AudioBuffer>();

function getSharedAudio(): AudioContext | null {
  if (typeof window === "undefined") return null;
  try {
    if (!sharedAudio || sharedAudio.state === "closed") {
      sharedAudio = new AudioContext();
      bufferCache.clear();
    }
    if (sharedAudio.state !== "running") void sharedAudio.resume().catch(() => {});
    return sharedAudio;
  } catch {
    return null;
  }
}

function synthesizeImpact(audio: AudioContext, impact: Impact) {
  const buffer = audio.createBuffer(1, Math.ceil(audio.sampleRate * impact.duration), audio.sampleRate);
  const samples = buffer.getChannelData(0);

  for (let i = 0; i < samples.length; i++) {
    const time = i / audio.sampleRate;
    // 接触瞬间的短噪声，加上各频率自然衰减的共振。
    let sample = (Math.random() * 2 - 1) * impact.contact * Math.exp(-time / 0.002);
    for (const [frequency, amplitude, decay] of impact.resonances) {
      sample += Math.sin(2 * Math.PI * frequency * time) * amplitude * Math.exp(-time / decay);
    }
    const envelope = Math.min(1, time / 0.0005, (impact.duration - time) / 0.008);
    samples[i] = sample * envelope;
  }

  return buffer;
}

/** 读取桌面端材质音效是否启用（默认静音）。 */
export function isInteractionSoundEnabled(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.matchMedia(DESKTOP_POINTER).matches && localStorage.getItem(STORAGE_KEY) === "on";
  } catch {
    return false;
  }
}

/** 按材质类型主动触发一次短暂碰撞声（仅桌面且开启音效时生效）。 */
export function triggerMaterialSound(material: MaterialKind): void {
  if (!isInteractionSoundEnabled()) return;
  const impact = impacts.get(material);
  if (!impact) return;
  const audio = getSharedAudio();
  if (!audio) return;
  try {
    const buffer = bufferCache.get(impact) ?? synthesizeImpact(audio, impact);
    bufferCache.set(impact, buffer);
    const source = audio.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = 0.97 + Math.random() * 0.06;
    source.connect(audio.destination);
    source.start();
  } catch { /* Audio feedback must never block interaction. */ }
}

/** 示波器/点阵轻音：柔和五声音阶 FM 短音，仅音效开启时发声。 */
export function playScopeTone(normX: number, normY: number): void {
  if (!isInteractionSoundEnabled()) return;
  const audio = getSharedAudio();
  if (!audio) return;
  try {
    const x = Math.min(1, Math.max(0, normX));
    const y = Math.min(1, Math.max(0, normY));
    const idx = Math.min(PENTATONIC.length - 1, Math.floor(x * PENTATONIC.length));
    const freq = PENTATONIC[idx] ?? 440;
    const now = audio.currentTime;

    const carrier = audio.createOscillator();
    const mod = audio.createOscillator();
    const modGain = audio.createGain();
    const out = audio.createGain();

    carrier.type = "sine";
    carrier.frequency.setValueAtTime(freq, now);

    mod.type = "sine";
    mod.frequency.setValueAtTime(freq * 2, now);
    modGain.gain.setValueAtTime(14 + (1 - y) * 26, now);
    modGain.gain.exponentialRampToValueAtTime(0.5, now + 0.085);

    const peak = 0.032 + (1 - y) * 0.025;
    out.gain.setValueAtTime(0.0001, now);
    out.gain.linearRampToValueAtTime(peak, now + 0.008);
    out.gain.exponentialRampToValueAtTime(0.0001, now + 0.09);

    mod.connect(modGain);
    modGain.connect(carrier.frequency);
    carrier.connect(out);
    out.connect(audio.destination);

    carrier.start(now);
    mod.start(now);
    carrier.stop(now + 0.095);
    mod.stop(now + 0.095);
  } catch { /* Audio feedback must never block interaction. */ }
}

export function InteractionSound() {
  const [enabled, setEnabled] = useState(false);
  const stateRef = useRef(false);

  const commit = (next: boolean) => {
    stateRef.current = next;
    setEnabled(next);
    try { localStorage.setItem(STORAGE_KEY, next ? "on" : "off"); } catch { /* Optional storage. */ }
    window.dispatchEvent(new CustomEvent("blog:sound-changed", { detail: { enabled: next } }));
  };

  useEffect(() => {
    let initial = false;
    try { initial = localStorage.getItem(STORAGE_KEY) === "on"; } catch { /* Optional storage. */ }
    stateRef.current = initial;
    setEnabled(initial);
    window.dispatchEvent(new CustomEvent("blog:sound-changed", { detail: { enabled: initial } }));
  }, []);

  useEffect(() => {
    const onToggle = () => commit(!stateRef.current);
    window.addEventListener("blog:toggle-sound", onToggle);
    return () => window.removeEventListener("blog:toggle-sound", onToggle);
  }, []);

  useEffect(() => {
    if (!enabled) return;
    const pointer = window.matchMedia(DESKTOP_POINTER);
    let pointerDown: { x: number; y: number } | null = null;
    const trackPointer = (event: PointerEvent) => {
      pointerDown = event.pointerType === "mouse" ? { x: event.clientX, y: event.clientY } : null;
    };
    const play = (event: MouseEvent) => {
      if (!event.isTrusted || event.detail === 0 || !pointer.matches || !(event.target instanceof Element)) return;
      if (event instanceof PointerEvent && event.pointerType !== "mouse") return;
      const start = pointerDown;
      pointerDown = null;
      if (!start || Math.hypot(event.clientX - start.x, event.clientY - start.y) >= 4) return;

      const target = event.target.closest<HTMLElement>("[data-material-sound], .keybtn, .lever, a[href], button, input, select, textarea");
      const explicit = target?.dataset.materialSound as MaterialKind | undefined;
      const material: MaterialKind | undefined =
        explicit && impacts.has(explicit)
          ? explicit
          : target?.matches(".keybtn, .lever")
            ? "plastic"
            : undefined;
      if (!material) return;
      triggerMaterialSound(material);
    };
    document.addEventListener("pointerdown", trackPointer, true);
    document.addEventListener("click", play);
    return () => {
      document.removeEventListener("pointerdown", trackPointer, true);
      document.removeEventListener("click", play);
    };
  }, [enabled]);

  return (
    <button
      type="button"
      aria-pressed={enabled}
      aria-label="材质音效"
      title={enabled ? "关闭材质音效" : "开启材质音效"}
      onClick={() => commit(!enabled)}
      className="sound-toggle mono shrink-0 cursor-pointer border border-line-strong px-2 py-1.5 text-[0.625rem] tracking-[0.04em] text-muted transition-colors hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
    >
      音效 {enabled ? "开" : "关"}
    </button>
  );
}

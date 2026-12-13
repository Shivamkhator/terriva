export type FeedbackKind = "tick" | "tap" | "success" | "warning" | "delete";

const SOUND_KEY = "terriva_sound_enabled";
const HAPTICS_KEY = "terriva_haptics_enabled";

let sharedAudioCtx: AudioContext | null = null;
let unlockListenerAttached = false;

export function initFeedbackAudioUnlock(): void {
  if (typeof window === "undefined" || unlockListenerAttached) return;
  unlockListenerAttached = true;

  const unlock = () => {
    getAudioContext();
    window.removeEventListener("pointerdown", unlock);
    window.removeEventListener("keydown", unlock);
  };

  window.addEventListener("pointerdown", unlock, { passive: true, once: true });
  window.addEventListener("keydown", unlock, { passive: true, once: true });
}

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!AudioCtx) return null;
  if (!sharedAudioCtx) {
    sharedAudioCtx = new AudioCtx();
  }
  if (sharedAudioCtx.state === "suspended") {
    sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
}

export function isSoundEnabled(): boolean {
  if (typeof window === "undefined") return true;
  try {
    const val = localStorage.getItem(SOUND_KEY);
    return val === null ? true : val === "true";
  } catch {
    return true;
  }
}

export function setSoundEnabled(enabled: boolean): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(SOUND_KEY, String(enabled));
  } catch {
    // Ignore storage errors
  }
}

export function isHapticsEnabled(): boolean {
  if (typeof window === "undefined") return true;
  try {
    const val = localStorage.getItem(HAPTICS_KEY);
    return val === null ? true : val === "true";
  } catch {
    return true;
  }
}

export function setHapticsEnabled(enabled: boolean): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(HAPTICS_KEY, String(enabled));
  } catch {
    // Ignore storage errors
  }
}

function playTone(freq: number, durationSec: number, gainPeak = 0.045) {
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = "sine";
  osc.frequency.setValueAtTime(freq, now);

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

  osc.connect(gain);
  gain.connect(ctx.destination);

  osc.start(now);
  osc.stop(now + durationSec + 0.01);
}

export function triggerFeedback(kind: FeedbackKind = "tap"): void {
  if (typeof window === "undefined") return;

  const prefersReducedMotion = window.matchMedia?.(
    "(prefers-reduced-motion: reduce)",
  )?.matches;

  if (isHapticsEnabled() && !prefersReducedMotion && "vibrate" in navigator) {
    try {
      const pattern =
        kind === "success"
          ? [12, 30, 18]
          : kind === "warning"
            ? [25, 35, 25]
            : kind === "delete"
              ? [35, 40, 50]
              : kind === "tick"
                ? 6
                : 10;
      navigator.vibrate(pattern);
    } catch {
      // Ignore vibration errors on unsupported browsers
    }
  }

  if (isSoundEnabled()) {
    try {
      if (kind === "success") {
        playTone(523.25, 0.11, 0.04);
        setTimeout(() => playTone(659.25, 0.14, 0.04), 70);
      } else if (kind === "warning") {
        playTone(320, 0.12, 0.04);
      } else if (kind === "delete") {
        playTone(240, 0.16, 0.05);
      } else if (kind === "tick") {
        playTone(520, 0.028, 0.014);
      } else {
        playTone(440, 0.05, 0.025);
      }
    } catch {
      // Ignore Web Audio errors
    }
  }
}

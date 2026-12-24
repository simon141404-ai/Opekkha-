/**
 * Lightweight ambient soundscape + optional Bengali Web Speech synthesis helper
 * so audio episodes and article narration work smoothly without broken external MP3s.
 */

class AmbientAudioEngine {
  private ctx: AudioContext | null = null;
  private gainNode: GainNode | null = null;
  private oscillators: OscillatorNode[] = [];
  private isPlaying = false;
  private volume = 0.6;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      this.gainNode = this.ctx.createGain();
      this.gainNode.gain.value = 0;
      this.gainNode.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  start(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.gainNode) return;
    if (this.isPlaying) return;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 340;
    filter.connect(this.gainNode);

    // Gentle warm contemplation drone (D minor open fifth)
    const freqs = [146.83, 220.0, 293.66];
    this.oscillators = freqs.map((f, idx) => {
      const osc = ctx.createOscillator();
      osc.type = idx === 0 ? 'sine' : 'triangle';
      osc.frequency.value = f;
      const g = ctx.createGain();
      g.gain.value = idx === 0 ? 0.06 : idx === 1 ? 0.025 : 0.012;
      osc.connect(g);
      g.connect(filter);
      osc.start();
      return osc;
    });

    this.gainNode.gain.setTargetAtTime(this.volume * 0.65, ctx.currentTime, 0.45);
    this.isPlaying = true;
  }

  stop(): void {
    if (!this.ctx || !this.gainNode) {
      this.isPlaying = false;
      return;
    }
    try {
      this.gainNode.gain.setTargetAtTime(0, this.ctx.currentTime, 0.18);
    } catch {
      // ignore
    }
    const oldOscs = this.oscillators;
    this.oscillators = [];
    this.isPlaying = false;
    window.setTimeout(() => {
      oldOscs.forEach((osc) => {
        try {
          osc.stop();
          osc.disconnect();
        } catch {
          // ignore
        }
      });
    }, 260);
  }

  setVolume(vol: number): void {
    this.volume = Math.max(0, Math.min(1, vol));
    if (this.ctx && this.gainNode && this.isPlaying) {
      this.gainNode.gain.setTargetAtTime(this.volume * 0.65, this.ctx.currentTime, 0.12);
    }
  }
}

export const ambientAudio = new AmbientAudioEngine();

export function speakBengali(text: string, onEnd?: () => void): boolean {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return false;
  window.speechSynthesis.cancel();
  window.dispatchEvent(new Event('opekkha:tts-reset'));
  const clean = text.replace(/^#+\s*/gm, '').replace(/^>\s*/gm, '').slice(0, 3500);
  const utterance = new SpeechSynthesisUtterance(clean);
  utterance.lang = 'bn-BD';
  utterance.rate = 0.94;
  utterance.onend = () => onEnd?.();
  utterance.onerror = () => onEnd?.();
  window.speechSynthesis.speak(utterance);
  return true;
}

export function stopSpeaking(): void {
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel();
    window.dispatchEvent(new Event('opekkha:tts-reset'));
  }
}

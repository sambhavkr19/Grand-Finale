/**
 * Web Audio API synthesizer & Web Speech AI Voice Assistant
 * for real-time turn-by-turn posture guidance like Google Maps navigation.
 */

export interface VoiceCoachStatus {
  isSpeaking: boolean;
  lastSpokenText: string | null;
  voiceEnabled: boolean;
}

class AudioService {
  private ctx: AudioContext | null = null;
  private isMuted: boolean = false;
  private voiceEnabled: boolean = true;

  // Voice Speech Synthesis state
  private synth: SpeechSynthesis | null = typeof window !== 'undefined' ? window.speechSynthesis : null;
  private lastSpokenTime: number = 0;
  private lastSpokenText: string | null = null;
  private isSpeaking: boolean = false;
  private voiceListeners: Array<(status: VoiceCoachStatus) => void> = [];

  private initCtx() {
    if (!this.ctx && typeof window !== 'undefined') {
      const AudioCtxClass = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtxClass) {
        this.ctx = new AudioCtxClass();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
  }

  public toggleMute(): boolean {
    this.isMuted = !this.isMuted;
    if (this.isMuted && this.synth) {
      this.synth.cancel();
      this.notifyVoiceListeners(false, null);
    }
    return this.isMuted;
  }

  public toggleVoice(): boolean {
    this.voiceEnabled = !this.voiceEnabled;
    if (!this.voiceEnabled && this.synth) {
      this.synth.cancel();
      this.notifyVoiceListeners(false, null);
    }
    return this.voiceEnabled;
  }

  public getIsMuted(): boolean {
    return this.isMuted;
  }

  public getIsVoiceEnabled(): boolean {
    return this.voiceEnabled;
  }

  public subscribeVoice(listener: (status: VoiceCoachStatus) => void): () => void {
    this.voiceListeners.push(listener);
    listener({
      isSpeaking: this.isSpeaking,
      lastSpokenText: this.lastSpokenText,
      voiceEnabled: this.voiceEnabled,
    });
    return () => {
      this.voiceListeners = this.voiceListeners.filter((l) => l !== listener);
    };
  }

  private notifyVoiceListeners(isSpeaking: boolean, text: string | null) {
    this.isSpeaking = isSpeaking;
    if (text !== null) {
      this.lastSpokenText = text;
    }
    const status: VoiceCoachStatus = {
      isSpeaking: this.isSpeaking,
      lastSpokenText: this.lastSpokenText,
      voiceEnabled: this.voiceEnabled,
    };
    this.voiceListeners.forEach((l) => l(status));
  }

  /**
   * Speaks navigation-style AI Voice Coaching directions in real time
   * like Google Maps assistant ("Posture deteriorating. Take somewhat left/right to adjust").
   */
  public speakGuidance(text: string, force: boolean = false, minIntervalMs: number = 3200) {
    if (this.isMuted || !this.voiceEnabled || !this.synth) return;

    const now = Date.now();
    // Prevent overlapping identical speeches or spamming spoken advice unless forced
    if (!force && (now - this.lastSpokenTime < minIntervalMs || this.synth.speaking)) {
      return;
    }

    if (!force && text === this.lastSpokenText && now - this.lastSpokenTime < 6000) {
      return;
    }

    try {
      this.synth.cancel(); // Stop current speech to deliver latest turn-by-turn posture directive

      const utterance = new SpeechSynthesisUtterance(text);
      utterance.rate = 1.05; // Slightly clear and prompt cadence
      utterance.pitch = 1.0;
      utterance.volume = 1.0;

      // Select natural English voice if available
      const voices = this.synth.getVoices();
      const preferredVoice = voices.find(
        (v) => v.lang.startsWith('en') && (v.name.includes('Google') || v.name.includes('Natural') || v.name.includes('Samantha') || v.name.includes('Alex'))
      ) || voices.find((v) => v.lang.startsWith('en'));

      if (preferredVoice) {
        utterance.voice = preferredVoice;
      }

      utterance.onstart = () => {
        this.lastSpokenTime = Date.now();
        this.notifyVoiceListeners(true, text);
      };

      utterance.onend = () => {
        this.notifyVoiceListeners(false, text);
      };

      utterance.onerror = () => {
        this.notifyVoiceListeners(false, text);
      };

      this.synth.speak(utterance);
    } catch (err) {
      console.warn('Speech synthesis error:', err);
    }
  }

  /**
   * Played when a repetition is validly completed.
   */
  public playRepSuccessSound() {
    if (this.isMuted) return;
    this.initCtx();
    if (!this.ctx) return;

    try {
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(523.25, now); // C5
      osc.frequency.exponentialRampToValueAtTime(659.25, now + 0.1); // E5
      osc.frequency.exponentialRampToValueAtTime(783.99, now + 0.22); // G5

      gain.gain.setValueAtTime(0.2, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);

      osc.connect(gain);
      gain.connect(this.ctx.destination);

      osc.start(now);
      osc.stop(now + 0.35);
    } catch (e) {
      console.warn('Audio play error:', e);
    }
  }

  /**
   * Played when form issue warning triggers.
   */
  public playWarningSound() {
    if (this.isMuted) return;
    this.initCtx();
    if (!this.ctx) return;

    try {
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(220, now); // A3
      osc.frequency.setValueAtTime(196, now + 0.1); // G3

      gain.gain.setValueAtTime(0.15, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);

      osc.connect(gain);
      gain.connect(this.ctx.destination);

      osc.start(now);
      osc.stop(now + 0.25);
    } catch (e) {
      console.warn('Audio play error:', e);
    }
  }

  public playClickSound() {
    if (this.isMuted) return;
    this.initCtx();
    if (!this.ctx) return;

    try {
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(800, now);
      gain.gain.setValueAtTime(0.05, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);

      osc.connect(gain);
      gain.connect(this.ctx.destination);

      osc.start(now);
      osc.stop(now + 0.05);
    } catch (e) {
      console.warn('Audio play error:', e);
    }
  }
}

export const audioService = new AudioService();

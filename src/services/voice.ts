/**
 * Smart Home Memory - Voice Engine & Speech Controller
 * Handles Web Speech Recognition, Real-time Audio Level VAD,
 * Auto Silence-End Detection, Audio Synthesis (Gemini TTS + Web Speech Fallback),
 * and Multi-Language (Hindi & English) support.
 */

import { VoiceState, DiagnosticsInfo, LanguageMode } from '../types';
import { api } from './api';

export type FamousAIVoice = 'Kore' | 'Zephyr' | 'Puck' | 'Fenrir' | 'Charon' | 'browser';

export interface SystemVoiceOption {
  id: 'hi-IN' | 'en-GB';
  name: string;
  lang: string;
  voice: SpeechSynthesisVoice | null;
}

export interface VoiceTurnData {
  requestId: string;
  startedAt: number;
  transcript: string;
  source: 'AUTO_SILENCE' | 'MANUAL_STOP' | 'INACTIVITY_TIMEOUT';
  audioBlob?: Blob;
  mimeType?: string;
  peakVolume?: number;
  isTooQuiet?: boolean;
}

export class VoiceEngine {
  // Web API instances
  private recognition: any = null;
  private audioContext: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private micStream: MediaStream | null = null;
  private mediaRecorder: MediaRecorder | null = null;
  private recordedChunks: Blob[] = [];
  private animationFrameId: number | null = null;
  private currentAudioElement: HTMLAudioElement | null = null;

  // Session & Idempotency Tracking
  public currentRequestId: string | null = null;
  private isSessionActive = false;
  public peakVolumeDuringSession = 0;

  // Transcripts buffer
  private finalTranscript = '';
  private interimTranscript = '';

  // VAD & Voice Activity Tracking
  private hasDetectedSpeech = false;
  private speechDurationMs = 0;
  private lastSpeechTimestamp = 0;

  // Timers
  private silenceTimer: any = null;
  private countdownInterval: any = null;
  private inactivityTimer: any = null;

  // Configurable thresholds
  public SPEECH_END_SILENCE_MS = 1200; // 1.2 seconds of natural silence to auto-complete and process
  public readonly NO_SPEECH_INACTIVITY_MS = 10000; // 10 seconds of pure silence auto-returns to IDLE

  // State
  public state: VoiceState = 'IDLE';
  public selectedVoice: SpeechSynthesisVoice | null = null;
  public famousVoice: FamousAIVoice = 'Kore';
  public languageMode: LanguageMode = 'hi'; // 'hi' (Hindi) | 'en' (English)
  public recognitionLang = 'hi-IN';
  public ttsLocale: 'hi-IN' | 'en-GB' = 'hi-IN';
  public speechRate = 1.0;
  public speechPitch = 1.0;
  public speechVolume = 1.0;
  public isMuted = false;
  public voiceResponsesEnabled = true;

  // Event Callbacks
  public onStateChange?: (state: VoiceState) => void;
  public onTranscript?: (finalText: string, interimText: string) => void;
  public onVolumeChange?: (volume: number) => void;
  public onSpeechActivity?: (isSpeaking: boolean) => void;
  public onError?: (errorMsg: string) => void;
  public onSpeechComplete?: (turn: VoiceTurnData) => void;
  public onInactivityTimeout?: (message: string) => void;
  public onSilenceCountdown?: (remainingMs: number) => void;
  public onAudioSettingsChange?: (volume: number, isMuted: boolean) => void;

  constructor() {
    if (typeof localStorage !== 'undefined') {
      const savedLocale = localStorage.getItem('smart_home_voice_locale') as 'hi-IN' | 'en-GB' | null;
      const savedLang = localStorage.getItem('smart_home_voice_language') as LanguageMode | null;

      if (savedLocale === 'en-GB' || savedLang === 'en') {
        this.languageMode = 'en';
        this.ttsLocale = 'en-GB';
        this.recognitionLang = 'en-GB';
      } else {
        this.languageMode = 'hi';
        this.ttsLocale = 'hi-IN';
        this.recognitionLang = 'hi-IN';
      }

      const savedVol = localStorage.getItem('shm_speech_volume');
      if (savedVol !== null) {
        const parsed = parseFloat(savedVol);
        if (!isNaN(parsed)) this.speechVolume = parsed;
      }

      const savedMuted = localStorage.getItem('shm_speech_muted');
      if (savedMuted !== null) {
        this.isMuted = savedMuted === 'true';
      }

      const savedFamous = localStorage.getItem('shm_famous_voice') as FamousAIVoice;
      if (savedFamous) {
        this.famousVoice = savedFamous;
      }

      const savedSilence = localStorage.getItem('shm_silence_timeout_ms');
      if (savedSilence) {
        const parsed = parseInt(savedSilence, 10);
        if (!isNaN(parsed) && parsed >= 500 && parsed <= 5000) {
          this.SPEECH_END_SILENCE_MS = parsed;
        }
      }
    }

    this.initVoices();
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.onvoiceschanged = () => this.initVoices();
    }
  }

  private initVoices(): void {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const voices = window.speechSynthesis.getVoices();
    if (voices.length === 0) return;

    if (this.languageMode === 'hi') {
      this.selectedVoice = voices.find(v => v.lang.startsWith('hi')) || voices.find(v => v.lang.includes('IN')) || voices[0];
    } else {
      this.selectedVoice = voices.find(v => v.lang.startsWith('en-GB')) || voices.find(v => v.lang.startsWith('en')) || voices[0];
    }
  }

  public getSystemVoiceOptions(): SystemVoiceOption[] {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return [];
    const voices = window.speechSynthesis.getVoices();
    const hiVoice = voices.find(v => v.lang.startsWith('hi') || v.lang.includes('IN')) || null;
    const enVoice = voices.find(v => v.lang.startsWith('en-GB') || v.lang.startsWith('en')) || null;

    return [
      {
        id: 'hi-IN',
        name: hiVoice ? `Hindi (${hiVoice.name})` : 'Hindi (Standard Indian)',
        lang: 'hi-IN',
        voice: hiVoice
      },
      {
        id: 'en-GB',
        name: enVoice ? `English (${enVoice.name})` : 'English (British / International)',
        lang: 'en-GB',
        voice: enVoice
      }
    ];
  }

  public setSystemVoice(voice: SpeechSynthesisVoice | string | null): void {
    if (typeof voice === 'string') {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        const voices = window.speechSynthesis.getVoices();
        this.selectedVoice = voices.find(v => v.name === voice || v.lang === voice) || null;
      }
    } else {
      this.selectedVoice = voice;
    }
  }

  public setFamousVoice(voice: FamousAIVoice): void {
    this.famousVoice = voice;
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem('shm_famous_voice', voice);
    }
  }

  public setRecognitionLang(lang: string): void {
    this.recognitionLang = lang;
    if (this.isSessionActive && this.recognition) {
      try {
        this.recognition.lang = lang;
      } catch (e) {
        // ignore
      }
    }
  }

  public getSilenceTimeout(): number {
    return this.SPEECH_END_SILENCE_MS;
  }

  public setSilenceTimeout(ms: number): void {
    this.SPEECH_END_SILENCE_MS = Math.max(500, Math.min(5000, ms));
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem('shm_silence_timeout_ms', this.SPEECH_END_SILENCE_MS.toString());
    }
  }

  public setLanguageMode(mode: LanguageMode): void {
    this.languageMode = mode;
    if (mode === 'hi') {
      this.recognitionLang = 'hi-IN';
      this.ttsLocale = 'hi-IN';
    } else {
      this.recognitionLang = 'en-GB';
      this.ttsLocale = 'en-GB';
    }

    if (typeof localStorage !== 'undefined') {
      localStorage.setItem('smart_home_voice_language', mode);
      localStorage.setItem('smart_home_voice_locale', this.ttsLocale);
    }

    this.initVoices();

    if (this.isSessionActive && this.recognition) {
      try {
        this.recognition.lang = this.recognitionLang;
      } catch (e) {
        console.warn('Could not update recognition language live:', e);
      }
    }
  }

  public setVolume(volume: number): void {
    const clamped = Math.max(0, Math.min(1, volume));
    this.speechVolume = clamped;
    if (this.currentAudioElement) {
      this.currentAudioElement.volume = this.isMuted ? 0 : clamped;
    }
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem('shm_speech_volume', clamped.toString());
    }
    this.onAudioSettingsChange?.(this.speechVolume, this.isMuted);
  }

  public setSpeechVolume(volume: number): void {
    this.setVolume(volume);
  }

  public setMuted(muted: boolean): void {
    this.isMuted = muted;
    if (this.currentAudioElement) {
      this.currentAudioElement.volume = this.isMuted ? 0 : this.speechVolume;
    }
    if (this.isMuted) {
      this.stopSpeaking();
    }
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem('shm_speech_muted', this.isMuted.toString());
    }
    this.onAudioSettingsChange?.(this.speechVolume, this.isMuted);
  }

  public toggleMute(): boolean {
    this.setMuted(!this.isMuted);
    return this.isMuted;
  }

  public setState(newState: VoiceState): void {
    if (this.state === newState) return;
    this.state = newState;
    this.onStateChange?.(newState);
  }

  // ==========================================
  // MICROPHONE & RECOGNITION LIFECYCLE
  // ==========================================

  public async startListening(testOnly = false): Promise<boolean> {
    if (this.isSessionActive) {
      return true;
    }

    this.stopSpeaking();
    this.clearAllTimers();
    this.finalTranscript = '';
    this.interimTranscript = '';
    this.recordedChunks = [];
    this.hasDetectedSpeech = false;
    this.speechDurationMs = 0;
    this.lastSpeechTimestamp = 0;
    this.peakVolumeDuringSession = 0;
    this.currentRequestId = `req_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    this.isSessionActive = true;

    // 1. Initialize Microphone Audio Stream for live waveform / VAD
    try {
      if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
        this.micStream = await navigator.mediaDevices.getUserMedia({ audio: true });
        this.initAudioAnalyser(this.micStream);

        if (typeof MediaRecorder !== 'undefined' && !testOnly) {
          try {
            this.mediaRecorder = new MediaRecorder(this.micStream);
            this.mediaRecorder.ondataavailable = (e) => {
              if (e.data && e.data.size > 0) this.recordedChunks.push(e.data);
            };
            this.mediaRecorder.start(200);
          } catch (e) {
            console.warn('MediaRecorder not available or failed:', e);
          }
        }
      }
    } catch (micErr: any) {
      console.warn('Microphone permission issue:', micErr);
    }

    if (testOnly) {
      this.setState('LISTENING');
      return true;
    }

    // 2. Initialize Web Speech Recognition
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

    if (!SpeechRecognition) {
      this.setState('LISTENING');
      this.startInactivityTimer();
      return true;
    }

    try {
      this.recognition = new SpeechRecognition();
      this.recognition.continuous = true;
      this.recognition.interimResults = true;
      this.recognition.maxAlternatives = 1;
      this.recognition.lang = this.recognitionLang;

      this.recognition.onstart = () => {
        this.setState('LISTENING');
        this.startInactivityTimer();
      };

      this.recognition.onresult = (event: any) => {
        this.clearInactivityTimer();
        let currentInterim = '';

        for (let i = event.resultIndex; i < event.results.length; ++i) {
          const trans = event.results[i][0].transcript;
          if (event.results[i].isFinal) {
            this.finalTranscript += ' ' + trans;
          } else {
            currentInterim += trans;
          }
        }

        this.interimTranscript = currentInterim;
        const total = (this.finalTranscript + ' ' + currentInterim).trim();
        this.onTranscript?.(this.finalTranscript.trim(), this.interimTranscript.trim());

        if (total.length > 0) {
          this.hasDetectedSpeech = true;
          this.lastSpeechTimestamp = Date.now();
          this.resetSilenceTimer();
        }
      };

      this.recognition.onerror = (event: any) => {
        if (event.error === 'no-speech') {
          return;
        }
        console.warn('Speech recognition notice:', event.error);
        if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
          this.onError?.('Microphone access was denied. Please allow microphone permissions.');
        }
      };

      this.recognition.onend = () => {
        if (this.isSessionActive && this.state === 'LISTENING') {
          try {
            this.recognition.start();
          } catch (e) {
            // ignore restart collision
          }
        }
      };

      this.recognition.start();
      return true;
    } catch (err: any) {
      console.warn('Could not start Web Speech Recognition:', err);
      this.setState('LISTENING');
      this.startInactivityTimer();
      return true;
    }
  }

  public stopListening(source: 'AUTO_SILENCE' | 'MANUAL_STOP' | 'INACTIVITY_TIMEOUT' = 'MANUAL_STOP'): VoiceTurnData | null {
    if (!this.isSessionActive) return null;

    this.isSessionActive = false;
    this.clearAllTimers();
    this.stopAudioAnalyser();

    if (this.recognition) {
      try {
        this.recognition.onend = null;
        this.recognition.stop();
      } catch (e) {
        // ignore
      }
      this.recognition = null;
    }

    if (this.mediaRecorder && this.mediaRecorder.state !== 'inactive') {
      try {
        this.mediaRecorder.stop();
      } catch (e) {
        // ignore
      }
    }

    const fullTranscript = (this.finalTranscript + ' ' + this.interimTranscript).trim();
    let audioBlob: Blob | undefined;
    if (this.recordedChunks.length > 0) {
      audioBlob = new Blob(this.recordedChunks, { type: 'audio/webm' });
    }

    // If transcript exists OR speech was detected and recorded
    const isTooQuiet = (this.peakVolumeDuringSession < 14) && (!fullTranscript || fullTranscript.length === 0);
    
    if (fullTranscript.length > 0 || (audioBlob && audioBlob.size > 1500) || this.hasDetectedSpeech) {
      const turnData: VoiceTurnData = {
        requestId: this.currentRequestId || `req_${Date.now()}`,
        startedAt: Date.now(),
        transcript: fullTranscript,
        source,
        audioBlob,
        mimeType: 'audio/webm',
        peakVolume: this.peakVolumeDuringSession,
        isTooQuiet: isTooQuiet && fullTranscript.length === 0
      };

      this.setState('PROCESSING_INPUT');
      this.onSpeechComplete?.(turnData);
      return turnData;
    } else {
      const turnData: VoiceTurnData = {
        requestId: this.currentRequestId || `req_${Date.now()}`,
        startedAt: Date.now(),
        transcript: '',
        source,
        audioBlob,
        mimeType: 'audio/webm',
        peakVolume: this.peakVolumeDuringSession,
        isTooQuiet: true
      };

      this.setState('IDLE');
      this.onSpeechComplete?.(turnData);
      if (source === 'INACTIVITY_TIMEOUT') {
        this.onInactivityTimeout?.('Listening timed out due to no speech.');
      }
      return turnData;
    }
  }

  public finishCurrentTurn(source: 'AUTO_SILENCE' | 'MANUAL_STOP' | 'INACTIVITY_TIMEOUT' = 'MANUAL_STOP'): VoiceTurnData | null {
    return this.stopListening(source);
  }

  public stopAndDiscardSession(): void {
    this.cancelListening();
  }

  public cancelListening(): void {
    this.isSessionActive = false;
    this.clearAllTimers();
    this.stopAudioAnalyser();

    if (this.recognition) {
      try {
        this.recognition.onend = null;
        this.recognition.abort();
      } catch (e) {
        // ignore
      }
      this.recognition = null;
    }

    this.finalTranscript = '';
    this.interimTranscript = '';
    this.hasDetectedSpeech = false;
    this.setState('IDLE');
  }

  // ==========================================
  // TIMERS & VAD
  // ==========================================

  private resetSilenceTimer(): void {
    if (this.silenceTimer) clearTimeout(this.silenceTimer);
    if (this.countdownInterval) clearInterval(this.countdownInterval);

    const startTime = Date.now();
    const duration = this.SPEECH_END_SILENCE_MS;

    this.countdownInterval = setInterval(() => {
      const elapsed = Date.now() - startTime;
      const remaining = Math.max(0, duration - elapsed);
      this.onSilenceCountdown?.(remaining);
      if (remaining <= 0 && this.countdownInterval) {
        clearInterval(this.countdownInterval);
      }
    }, 100);

    this.silenceTimer = setTimeout(() => {
      if (this.countdownInterval) clearInterval(this.countdownInterval);
      this.stopListening('AUTO_SILENCE');
    }, duration);
  }

  private startInactivityTimer(): void {
    this.clearInactivityTimer();
    this.inactivityTimer = setTimeout(() => {
      const hasSpeech = (this.finalTranscript + ' ' + this.interimTranscript).trim().length > 0 || this.hasDetectedSpeech;
      if (!hasSpeech) {
        this.stopListening('INACTIVITY_TIMEOUT');
      } else {
        this.stopListening('AUTO_SILENCE');
      }
    }, this.NO_SPEECH_INACTIVITY_MS);
  }

  private clearInactivityTimer(): void {
    if (this.inactivityTimer) {
      clearTimeout(this.inactivityTimer);
      this.inactivityTimer = null;
    }
  }

  private clearAllTimers(): void {
    if (this.silenceTimer) clearTimeout(this.silenceTimer);
    if (this.countdownInterval) clearInterval(this.countdownInterval);
    if (this.inactivityTimer) clearTimeout(this.inactivityTimer);
    this.silenceTimer = null;
    this.countdownInterval = null;
    this.inactivityTimer = null;
    this.onSilenceCountdown?.(0);
  }

  private initAudioAnalyser(stream: MediaStream): void {
    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioCtx) return;

      this.audioContext = new AudioCtx();
      const source = this.audioContext.createMediaStreamSource(stream);
      this.analyser = this.audioContext.createAnalyser();
      this.analyser.fftSize = 256;
      source.connect(this.analyser);

      const bufferLength = this.analyser.frequencyBinCount;
      const dataArray = new Uint8Array(bufferLength);

      const checkVolume = () => {
        if (!this.analyser || !this.isSessionActive) return;
        this.analyser.getByteFrequencyData(dataArray);

        let sum = 0;
        for (let i = 0; i < bufferLength; i++) {
          sum += dataArray[i];
        }
        const avg = sum / bufferLength;
        const normalized = Math.min(100, Math.round((avg / 128) * 100));

        this.peakVolumeDuringSession = Math.max(this.peakVolumeDuringSession, normalized);
        this.onVolumeChange?.(normalized);
        const isCurrentlySpeaking = normalized > 10;
        this.onSpeechActivity?.(isCurrentlySpeaking);

        if (isCurrentlySpeaking) {
          this.hasDetectedSpeech = true;
          this.lastSpeechTimestamp = Date.now();
          this.clearInactivityTimer();

          // If a silence countdown was ticking down while user starts speaking again, clear it
          if (this.silenceTimer) {
            clearTimeout(this.silenceTimer);
            this.silenceTimer = null;
          }
          if (this.countdownInterval) {
            clearInterval(this.countdownInterval);
            this.countdownInterval = null;
          }
          this.onSilenceCountdown?.(0);
        } else if (this.hasDetectedSpeech && !this.silenceTimer) {
          // User was speaking before, and has now paused / become silent: trigger auto-silence countdown
          this.resetSilenceTimer();
        }

        this.animationFrameId = requestAnimationFrame(checkVolume);
      };

      checkVolume();
    } catch (err) {
      console.warn('Audio analyser error:', err);
    }
  }

  private stopAudioAnalyser(): void {
    if (this.animationFrameId) {
      cancelAnimationFrame(this.animationFrameId);
      this.animationFrameId = null;
    }

    if (this.micStream) {
      this.micStream.getTracks().forEach(t => t.stop());
      this.micStream = null;
    }

    if (this.audioContext) {
      try {
        this.audioContext.close();
      } catch (e) {
        // ignore
      }
      this.audioContext = null;
      this.analyser = null;
    }

    this.onVolumeChange?.(0);
    this.onSpeechActivity?.(false);
  }

  private lastSpokenText = '';
  private lastSpeakTimestamp = 0;

  // ==========================================
  // SPEECH SYNTHESIS (TTS)
  // ==========================================

  public async speak(text: string, force = false, onEnd?: () => void): Promise<void> {
    if (!text || !text.trim()) {
      onEnd?.();
      return;
    }

    const cleanText = text
      .replace(/[*_#`~[\]()]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

    if (!cleanText) {
      onEnd?.();
      return;
    }

    // Debounce duplicate identical speech requests within 500ms
    const now = Date.now();
    if (this.lastSpokenText === cleanText && now - this.lastSpeakTimestamp < 500 && this.state === 'SPEAKING') {
      return;
    }
    this.lastSpokenText = cleanText;
    this.lastSpeakTimestamp = now;

    // Check mute / disabled flags unless forced (e.g. Listen button or auto query result)
    if (!force && (this.isMuted || !this.voiceResponsesEnabled)) {
      onEnd?.();
      return;
    }

    if (force && this.isMuted) {
      this.isMuted = false;
      this.onAudioSettingsChange?.(this.speechVolume, false);
    }

    this.stopSpeaking();
    this.setState('SPEAKING');

    let playedViaGemini = false;

    // 1. Try Gemini Neural TTS first
    try {
      const ttsRes = await api.generateTTS(cleanText, this.famousVoice, this.ttsLocale);
      if (ttsRes && ttsRes.success && ttsRes.audioBase64) {
        const audio = new Audio(`data:${ttsRes.mimeType || 'audio/wav'};base64,${ttsRes.audioBase64}`);
        audio.volume = Math.max(0.1, this.speechVolume);
        this.currentAudioElement = audio;

        playedViaGemini = await new Promise<boolean>((resolve) => {
          audio.onended = () => resolve(true);
          audio.onerror = () => resolve(false);
          audio.play().catch((playErr) => {
            console.warn('Gemini audio element play rejected, falling back to Web Speech:', playErr);
            resolve(false);
          });
        });

        if (playedViaGemini) {
          this.currentAudioElement = null;
          this.setState('IDLE');
          onEnd?.();
          return;
        }
      }
    } catch (ttsErr) {
      console.warn('Gemini TTS notice (using browser voice synthesis):', ttsErr);
    }

    // 2. High-Reliability Browser Web Speech Synthesis Fallback
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
        if (window.speechSynthesis.paused) {
          window.speechSynthesis.resume();
        }

        const utterance = new SpeechSynthesisUtterance(cleanText);
        utterance.lang = this.ttsLocale || 'en-US';
        utterance.rate = this.speechRate || 1.0;
        utterance.pitch = this.speechPitch || 1.0;
        utterance.volume = Math.max(0.1, this.speechVolume);

        const voices = window.speechSynthesis.getVoices();
        if (voices && voices.length > 0) {
          const matchingVoice = voices.find(v => 
            (this.ttsLocale === 'hi-IN' && (v.lang.includes('hi') || v.name.toLowerCase().includes('hindi') || v.name.toLowerCase().includes('india'))) ||
            (this.ttsLocale !== 'hi-IN' && (v.lang.startsWith('en') || v.default))
          );
          if (matchingVoice) {
            utterance.voice = matchingVoice;
          }
        }

        await new Promise<void>((resolve) => {
          let resolved = false;
          const done = () => {
            if (!resolved) {
              resolved = true;
              resolve();
            }
          };

          utterance.onend = done;
          utterance.onerror = done;

          // Safety timeout in case browser synthesis stalls
          const maxWait = Math.max(4000, cleanText.length * 100);
          setTimeout(done, maxWait);

          window.speechSynthesis.speak(utterance);
          if (window.speechSynthesis.paused) {
            window.speechSynthesis.resume();
          }
        });
      } catch (synthErr) {
        console.warn('Browser speech synthesis error:', synthErr);
      }
    }

    this.setState('IDLE');
    onEnd?.();
  }

  public stopSpeaking(): void {
    if (this.currentAudioElement) {
      try {
        this.currentAudioElement.pause();
        this.currentAudioElement.currentTime = 0;
      } catch (e) {
        // ignore
      }
      this.currentAudioElement = null;
    }

    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch (e) {
        // ignore
      }
    }

    if (this.state === 'SPEAKING') {
      this.setState('IDLE');
    }
  }

  public getDiagnostics(_options?: any): DiagnosticsInfo {
    return {
      micPermission: this.micStream ? 'granted' : 'prompt',
      deviceAvailable: typeof navigator !== 'undefined' && Boolean(navigator.mediaDevices),
      audioContextReady: Boolean(this.audioContext),
      speechRecognitionSupported: typeof window !== 'undefined' && Boolean((window as any).SpeechRecognition || (window as any).webkitSpeechRecognition),
      speechSynthesisSupported: typeof window !== 'undefined' && 'speechSynthesis' in window,
      volumeLevel: 0,
      online: typeof navigator !== 'undefined' ? navigator.onLine : true,
      serverConnected: true
    };
  }
}

export const voiceEngine = new VoiceEngine();

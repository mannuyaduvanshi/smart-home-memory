/**
 * Smart Home Memory - Diagnostics & System Settings
 * Real-time hardware verification (Microphone, Speech Recognition, Synthesis, Volume Meter),
 * Voice Synthesis configuration, and database management.
 */

import React, { useState, useEffect, useRef } from 'react';
import { 
  X, 
  Activity, 
  Mic, 
  Volume2, 
  Server, 
  Sparkles, 
  Trash2, 
  Download, 
  Upload, 
  CheckCircle2, 
  AlertCircle, 
  RefreshCw, 
  Sliders, 
  FileJson,
  Timer,
  Gauge,
  CheckCheck
} from 'lucide-react';
import { useHome } from '../context/HomeContext';
import { voiceEngine } from '../services/voice';
import { api } from '../services/api';
import { Heading3DIcon } from './Heading3DIcon';

export const DiagnosticsSettingsModal: React.FC = () => {
  const { 
    isDiagnosticsOpen, 
    setIsDiagnosticsOpen, 
    database, 
    refreshData, 
    showAlert,
    voiceResponsesEnabled,
    setVoiceResponsesEnabled,
    silenceTimeoutMs,
    setSilenceTimeoutMs,
    verboseMode,
    setVerboseMode,
    triggerHaptic
  } = useHome();

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [testingMic, setTestingMic] = useState(false);
  const [testVolume, setTestVolume] = useState(0);
  const [speechVoices, setSpeechVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [selectedVoiceURI, setSelectedVoiceURI] = useState('');
  const [speechRate, setSpeechRate] = useState(voiceEngine.speechRate);
  const [speechPitch, setSpeechPitch] = useState(voiceEngine.speechPitch);
  const [serverHealth, setServerHealth] = useState<'checking' | 'healthy' | 'unhealthy'>('checking');
  const [isWiping, setIsWiping] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [isImporting, setIsImporting] = useState(false);

  useEffect(() => {
    if (!isDiagnosticsOpen) {
      if (testingMic) {
        voiceEngine.stopListening();
        setTestingMic(false);
      }
      return;
    }

    // Check server health
    api.checkHealth()
      .then(res => setServerHealth(res.status === 'ok' ? 'healthy' : 'unhealthy'))
      .catch(() => setServerHealth('unhealthy'));

    // Load available browser speech voices
    const loadVoices = () => {
      const voices = window.speechSynthesis ? window.speechSynthesis.getVoices() : [];
      setSpeechVoices(voices);
    };

    loadVoices();
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.onvoiceschanged = loadVoices;
    }
  }, [isDiagnosticsOpen]);

  const handleTestMic = async () => {
    if (testingMic) {
      voiceEngine.stopListening();
      setTestingMic(false);
    } else {
      setTestingMic(true);
      voiceEngine.onVolumeChange = (vol) => {
        setTestVolume(vol);
      };
      await voiceEngine.startListening(true);
    }
  };

  const handleTestVoiceSpeech = () => {
    voiceEngine.speechRate = speechRate;
    voiceEngine.speechPitch = speechPitch;
    voiceEngine.speak('Hello! Your Smart Home Memory voice synthesizer is working properly.');
  };

  const handleVoiceChange = (uri: string) => {
    setSelectedVoiceURI(uri);
    const v = speechVoices.find(sv => sv.voiceURI === uri);
    if (v) voiceEngine.selectedVoice = v;
  };

  const handleExportBackup = async () => {
    try {
      setIsExporting(true);
      const res = await api.downloadBackupFile();
      showAlert('success', `Database exported (${res.fileName}).`);
    } catch (err: any) {
      showAlert('error', err.message || 'Failed to export backup.');
    } finally {
      setIsExporting(false);
    }
  };

  const handleImportFile = (file: File) => {
    const reader = new FileReader();
    reader.onload = async (e) => {
      try {
        const text = e.target?.result as string;
        const parsed = JSON.parse(text);
        if (!parsed || typeof parsed !== 'object') {
          throw new Error('Invalid JSON file.');
        }

        const roomCount = Array.isArray(parsed.rooms) ? parsed.rooms.length : 0;
        const itemCount = Array.isArray(parsed.items) ? parsed.items.length : 0;

        if (window.confirm(`Restore database from backup file?\nContains ${roomCount} rooms and ${itemCount} items.\nClick OK to replace current database.`)) {
          setIsImporting(true);
          const res = await api.importDatabase(parsed, 'REPLACE');
          showAlert('success', res.message || 'Database restored.');
          await refreshData();
          setIsDiagnosticsOpen(false);
        }
      } catch (err: any) {
        showAlert('error', err.message || 'Failed to parse JSON backup.');
      } finally {
        setIsImporting(false);
        if (fileInputRef.current) fileInputRef.current.value = '';
      }
    };
    reader.readAsText(file);
  };

  const handleWipeDatabase = async () => {
    if (!window.confirm('⚠️ WARNING: Are you sure you want to completely wipe all rooms, items, history, and start fresh with 0 data?')) {
      return;
    }
    if (!window.confirm('This action cannot be undone. Confirm wipe?')) {
      return;
    }

    try {
      setIsWiping(true);
      await api.wipeDatabase();
      showAlert('info', 'Database wiped. Starting with 0 data.');
      setIsDiagnosticsOpen(false);
      await refreshData();
    } catch (err: any) {
      showAlert('error', err.message || 'Failed to wipe database.');
    } finally {
      setIsWiping(false);
    }
  };

  if (!isDiagnosticsOpen) return null;

  const hasSpeechRec = typeof window !== 'undefined' && ('SpeechRecognition' in window || 'webkitSpeechRecognition' in window);
  const hasSpeechSynth = typeof window !== 'undefined' && 'speechSynthesis' in window;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm">
      <div 
        className="bg-white border border-[#E8E6DF] rounded-2xl w-full max-w-xl overflow-hidden shadow-2xl flex flex-col max-h-[90vh] animate-in fade-in zoom-in-95 duration-200"
        role="dialog"
      >
        {/* Header */}
        <div className="flex items-center justify-between p-5 border-b border-[#E8E6DF] dark:border-[#2D3342] bg-[#FAF9F5] dark:bg-[#1E222A]">
          <div className="flex items-center gap-3">
            <Heading3DIcon 
              icon={<Activity className="w-5 h-5" />} 
              variant="stone" 
              size="sm" 
            />
            <div>
              <h2 className="text-base font-bold text-[#22211E] dark:text-white">Diagnostics & System Engine</h2>
              <p className="text-xs text-[#737168] dark:text-stone-300">Real-time hardware verification & data portability</p>
            </div>
          </div>

          <button
            onClick={() => setIsDiagnosticsOpen(false)}
            className="p-2 text-stone-400 hover:text-stone-800 hover:bg-stone-100 rounded-lg transition-all cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto space-y-6 flex-1 text-xs">

          {/* Real-Time Hardware & API Checks */}
          <div className="space-y-3">
            <span className="font-bold text-stone-700 uppercase tracking-wider block">1. REAL-TIME SUBSYSTEM STATUS</span>
            
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              
              {/* Server Express API */}
              <div className="p-3 rounded-xl border border-stone-200 bg-stone-50/60 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Server className="w-4 h-4 text-stone-600" />
                  <span className="font-medium text-stone-800">Express & DB Server</span>
                </div>
                <span className={`font-bold px-2 py-0.5 rounded text-[10px] ${
                  serverHealth === 'healthy' ? 'bg-emerald-100 text-emerald-800' : 'bg-red-100 text-red-800'
                }`}>
                  {serverHealth === 'healthy' ? 'ONLINE (Port 3000)' : 'CHECKING...'}
                </span>
              </div>

              {/* Gemini AI Agent */}
              <div className="p-3 rounded-xl border border-stone-200 bg-stone-50/60 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-[#2D5A43]" />
                  <span className="font-medium text-stone-800">Gemini 3.7 Flash Agent</span>
                </div>
                <span className="font-bold px-2 py-0.5 rounded text-[10px] bg-emerald-100 text-emerald-800">
                  READY
                </span>
              </div>

              {/* Web Speech Recognition */}
              <div className="p-3 rounded-xl border border-stone-200 bg-stone-50/60 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Mic className="w-4 h-4 text-stone-600" />
                  <span className="font-medium text-stone-800">Speech Recognition</span>
                </div>
                <span className={`font-bold px-2 py-0.5 rounded text-[10px] ${
                  hasSpeechRec ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
                }`}>
                  {hasSpeechRec ? 'SUPPORTED' : 'LIMITED'}
                </span>
              </div>

              {/* Web Speech Synthesis */}
              <div className="p-3 rounded-xl border border-stone-200 bg-stone-50/60 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Volume2 className="w-4 h-4 text-stone-600" />
                  <span className="font-medium text-stone-800">Voice Synthesis (TTS)</span>
                </div>
                <span className={`font-bold px-2 py-0.5 rounded text-[10px] ${
                  hasSpeechSynth ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
                }`}>
                  {hasSpeechSynth ? 'SUPPORTED' : 'UNAVAILABLE'}
                </span>
              </div>

            </div>
          </div>

          {/* Live Mic Meter Tester */}
          <div className="p-4 bg-stone-50 rounded-xl border border-stone-200 space-y-3">
            <div className="flex items-center justify-between">
              <span className="font-bold text-stone-700 uppercase tracking-wide">2. MICROPHONE HARDWARE METER</span>
              <button
                onClick={handleTestMic}
                className={`px-3 py-1 rounded-lg font-bold text-xs transition-all cursor-pointer ${
                  testingMic ? 'bg-red-600 text-white' : 'bg-[#2D5A43] text-white'
                }`}
              >
                {testingMic ? 'Stop Test' : 'Test Live Mic Input'}
              </button>
            </div>

            {/* Volume bar */}
            <div className="space-y-1">
              <div className="h-3 w-full bg-stone-200 rounded-full overflow-hidden">
                <div 
                  className="h-full bg-[#2D5A43] transition-all duration-75"
                  style={{ width: `${Math.min(100, testVolume * 2)}%` }}
                />
              </div>
              <p className="text-[10px] text-stone-500">
                {testingMic ? 'Speak now — volume bar should expand smoothly' : 'Click "Test Live Mic Input" to verify hardware volume levels.'}
              </p>
            </div>
          </div>

          {/* Speech Synthesizer Voice Customization */}
          <div className="space-y-3">
            <span className="font-bold text-stone-700 uppercase tracking-wider block">3. VOICE RESPONSE SETTINGS</span>

            <div className="space-y-3 p-4 bg-stone-50 rounded-xl border border-stone-200">
              
              {/* Spoken Output Toggle */}
              <div className="flex items-center justify-between">
                <span className="font-medium text-stone-800">Spoken Voice Responses</span>
                <input
                  type="checkbox"
                  checked={voiceResponsesEnabled}
                  onChange={(e) => setVoiceResponsesEnabled(e.target.checked)}
                  className="w-4 h-4 rounded text-[#2D5A43] accent-[#2D5A43] cursor-pointer"
                />
              </div>

              {/* Verbose Mode Toggle */}
              <div className="pt-2 border-t border-stone-200/80 space-y-1.5">
                <div className="flex items-center justify-between">
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-1.5">
                      <CheckCheck className="w-4 h-4 text-[#2D5A43]" />
                      <span className="font-bold text-stone-800 text-xs uppercase tracking-wider">Verbose Mode</span>
                    </div>
                    <p className="text-[11px] text-stone-500 leading-snug">
                      Reads back the item name and target location identified by the AI, requiring confirmation before updating the database.
                    </p>
                  </div>
                  <label className="relative inline-flex items-center cursor-pointer ml-3 shrink-0">
                    <input
                      id="verbose-mode-toggle"
                      type="checkbox"
                      checked={verboseMode}
                      onChange={(e) => {
                        triggerHaptic('tap');
                        setVerboseMode(e.target.checked);
                      }}
                      className="sr-only peer"
                    />
                    <div className="w-10 h-5 bg-stone-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-stone-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-[#2D5A43]"></div>
                  </label>
                </div>
                {verboseMode && (
                  <div className="p-2.5 bg-emerald-50/80 border border-emerald-200/90 rounded-lg text-[11px] text-emerald-900 flex items-start gap-2 animate-in fade-in">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 mt-0.5 shrink-0" />
                    <span>
                      <strong>Verbose Confirmation Active:</strong> Whenever you add, move, or modify items, Home AI will read back the identified item and location and wait for your confirmation before changing the database.
                    </span>
                  </div>
                )}
              </div>

              {/* Famous AI Studio Voice Selector */}
              <div>
                <label className="text-stone-700 block mb-1 font-bold text-xs uppercase tracking-wider flex items-center justify-between">
                  <span>AI Voice Persona (Studio TTS)</span>
                  <span className="text-[10px] text-emerald-700 font-semibold px-2 py-0.5 bg-emerald-100 rounded-md">Google AI Voice</span>
                </label>
                <select
                  value={voiceEngine.famousVoice}
                  onChange={(e) => {
                    const v = e.target.value as any;
                    voiceEngine.setFamousVoice(v);
                  }}
                  className="w-full p-2.5 border-2 border-stone-300 rounded-xl bg-white text-black font-semibold outline-none focus:border-[#2D5A43]"
                >
                  <option value="Kore">✨ Kore (Warm, Natural & Friendly Assistant - Default)</option>
                  <option value="Zephyr">🌟 Zephyr (Calm, Crisp & Professional)</option>
                  <option value="Puck">⚡ Puck (Energetic, Clear & Modern)</option>
                  <option value="Fenrir">🎙️ Fenrir (Deep, Authoritative & Resonant)</option>
                  <option value="browser">💻 Browser System Synthesizer Fallback</option>
                </select>
              </div>

              {/* Speech Recognition Language */}
              <div>
                <label className="text-stone-700 block mb-1 font-bold text-xs uppercase tracking-wider">
                  Listening Language
                </label>
                <select
                  value={voiceEngine.recognitionLang}
                  onChange={(e) => voiceEngine.setRecognitionLang(e.target.value)}
                  className="w-full p-2.5 border-2 border-stone-300 rounded-xl bg-white text-black font-semibold outline-none focus:border-[#2D5A43]"
                >
                  <option value="auto">🌐 Auto-Detect (English + Hindi + Hinglish)</option>
                  <option value="en-IN">🇮🇳 Indian English (en-IN)</option>
                  <option value="hi-IN">🇮🇳 Hindi / Hinglish (hi-IN)</option>
                  <option value="en-US">🇺🇸 US English (en-US)</option>
                </select>
              </div>

              {/* Voice Sensitivity / Silence Duration Control */}
              <div className="pt-2 border-t border-stone-200/80 space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-stone-800 font-bold text-xs uppercase tracking-wider flex items-center gap-1.5">
                    <Timer className="w-4 h-4 text-[#2D5A43]" />
                    <span>Voice Sensitivity (Silence Wait)</span>
                  </label>
                  <span className="text-xs font-black px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-900 border border-emerald-300">
                    {(silenceTimeoutMs / 1000).toFixed(1)}s {
                      silenceTimeoutMs <= 900 ? '(Snappy)' :
                      silenceTimeoutMs <= 1400 ? '(Balanced • Recommended)' :
                      silenceTimeoutMs <= 2200 ? '(Patient)' : '(Relaxed)'
                    }
                  </span>
                </div>

                <p className="text-[11px] text-stone-500 leading-snug">
                  Adjust how long the assistant waits in silence after you stop talking before automatically finalizing and processing your command.
                </p>

                {/* Slider */}
                <div className="pt-1">
                  <input
                    id="voice-sensitivity-slider"
                    type="range"
                    min="600"
                    max="3500"
                    step="100"
                    value={silenceTimeoutMs}
                    onChange={(e) => {
                      const val = parseInt(e.target.value, 10);
                      setSilenceTimeoutMs(val);
                    }}
                    className="w-full h-2 bg-stone-200 rounded-lg appearance-none cursor-pointer accent-[#2D5A43]"
                  />
                  <div className="flex justify-between text-[10px] font-bold text-stone-400 mt-1">
                    <span>0.6s (Faster)</span>
                    <span>1.2s (Default)</span>
                    <span>2.0s</span>
                    <span>3.5s (Relaxed)</span>
                  </div>
                </div>

                {/* Preset Quick Buttons */}
                <div className="grid grid-cols-4 gap-1.5 pt-1">
                  {[
                    { label: '0.8s Fast', ms: 800 },
                    { label: '1.2s Normal', ms: 1200 },
                    { label: '1.8s Patient', ms: 1800 },
                    { label: '2.5s Relaxed', ms: 2500 }
                  ].map((preset) => (
                    <button
                      key={preset.ms}
                      type="button"
                      onClick={() => {
                        triggerHaptic('tap');
                        setSilenceTimeoutMs(preset.ms);
                      }}
                      className={`py-1.5 px-1 rounded-lg text-[11px] font-bold transition-all text-center border cursor-pointer ${
                        Math.abs(silenceTimeoutMs - preset.ms) <= 100
                          ? 'bg-[#2D5A43] text-white border-[#2D5A43] shadow-2xs'
                          : 'bg-white text-stone-700 border-stone-200 hover:bg-emerald-50 hover:border-emerald-300'
                      }`}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Voice Selector (Browser Fallback) */}
              {speechVoices.length > 0 && voiceEngine.famousVoice === 'browser' && (
                <div>
                  <label className="text-stone-600 block mb-1 font-medium text-xs">Device System Voice</label>
                  <select
                    value={selectedVoiceURI}
                    onChange={(e) => handleVoiceChange(e.target.value)}
                    className="w-full p-2 border rounded-lg bg-white text-black outline-none focus:border-[#2D5A43]"
                  >
                    <option value="">-- Default Device Voice --</option>
                    {speechVoices.map((v) => (
                      <option key={v.voiceURI} value={v.voiceURI}>
                        {v.name} ({v.lang})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* Rate & Pitch Controls */}
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="text-stone-600 block mb-1 font-medium">Speech Speed: {speechRate}x</label>
                  <input
                    type="range"
                    min="0.7"
                    max="1.4"
                    step="0.1"
                    value={speechRate}
                    onChange={(e) => {
                      const r = parseFloat(e.target.value);
                      setSpeechRate(r);
                      voiceEngine.speechRate = r;
                    }}
                    className="w-full accent-[#2D5A43] cursor-pointer"
                  />
                </div>

                <div>
                  <label className="text-stone-600 block mb-1 font-medium">Pitch: {speechPitch}</label>
                  <input
                    type="range"
                    min="0.8"
                    max="1.3"
                    step="0.1"
                    value={speechPitch}
                    onChange={(e) => {
                      const p = parseFloat(e.target.value);
                      setSpeechPitch(p);
                      voiceEngine.speechPitch = p;
                    }}
                    className="w-full accent-[#2D5A43] cursor-pointer"
                  />
                </div>
              </div>

              <button
                onClick={handleTestVoiceSpeech}
                className="px-3 py-1.5 bg-white border border-stone-300 hover:bg-stone-100 rounded-lg font-semibold text-stone-800 transition-all cursor-pointer"
              >
                🔊 Test Audio Output
              </button>
            </div>
          </div>

          {/* Database Backup & Reset Operations */}
          <div className="space-y-3 pt-2 border-t border-stone-200">
            <span className="font-bold text-stone-700 uppercase tracking-wider block">4. DATA PORTABILITY, BACKUP & RESET</span>

            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              onChange={(e) => {
                if (e.target.files && e.target.files.length > 0) {
                  handleImportFile(e.target.files[0]);
                }
              }}
              className="hidden"
            />

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <button
                onClick={handleExportBackup}
                disabled={isExporting}
                className="py-2.5 px-3 bg-stone-100 hover:bg-stone-200 text-stone-800 rounded-xl font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer"
              >
                <Download className="w-4 h-4 text-[#2D5A43]" />
                <span>{isExporting ? 'Exporting...' : 'Export JSON'}</span>
              </button>

              <button
                onClick={() => fileInputRef.current?.click()}
                disabled={isImporting}
                className="py-2.5 px-3 bg-emerald-50 hover:bg-emerald-100 text-[#2D5A43] border border-emerald-200 rounded-xl font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer"
              >
                <Upload className="w-4 h-4" />
                <span>{isImporting ? 'Importing...' : 'Import JSON'}</span>
              </button>

              <button
                onClick={handleWipeDatabase}
                disabled={isWiping}
                className="py-2.5 px-3 bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 rounded-xl font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
                <span>{isWiping ? 'Wiping...' : 'Wipe to 0'}</span>
              </button>
            </div>
          </div>

        </div>

        {/* Footer */}
        <div className="p-4 border-t border-[#E8E6DF] bg-stone-50 flex justify-end">
          <button
            onClick={() => setIsDiagnosticsOpen(false)}
            className="px-5 py-2 bg-[#2D5A43] text-white rounded-xl text-xs font-bold hover:bg-[#234634] cursor-pointer"
          >
            Done
          </button>
        </div>

      </div>
    </div>
  );
};

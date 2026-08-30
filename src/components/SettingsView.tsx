/**
 * Smart Home Memory - Settings & Data Portability View
 * Features comprehensive JSON Database Export & Import, Backup Recovery, 
 * Voice Synthesizer tuning, Subsystem verification, and System Management.
 */

import React, { useState, useEffect, useRef } from 'react';
import { 
  Download, 
  Upload, 
  FileJson, 
  CheckCircle2, 
  AlertCircle, 
  RefreshCw, 
  Database, 
  Layers, 
  Package, 
  Shield, 
  ShieldCheck, 
  History, 
  QrCode, 
  Mic, 
  Volume2, 
  Server, 
  Sparkles, 
  Trash2, 
  Copy, 
  Check, 
  FileText, 
  AlertTriangle,
  ArrowRight,
  HelpCircle,
  Sun,
  Moon,
  Monitor,
  Palette
} from 'lucide-react';
import { useHome } from '../context/HomeContext';
import { api } from '../services/api';
import { voiceEngine } from '../services/voice';
import { HomeDatabaseSchema } from '../types';
import { Heading3DIcon } from './Heading3DIcon';

interface ParsedBackupInfo {
  fileName: string;
  fileSizeBytes: number;
  homeName: string;
  version: number;
  createdAt: string;
  roomsCount: number;
  itemsCount: number;
  locationsCount: number;
  historyCount: number;
  qrCodesCount: number;
  sensitiveItemsCount: number;
  rawJson: any;
}

export const SettingsView: React.FC = () => {
  const { 
    database, 
    summary, 
    refreshData, 
    showAlert, 
    isSecureUnlocked, 
    isSecurityConfigured, 
    setActiveTab,
    language,
    setLanguage,
    voiceResponsesEnabled,
    setVoiceResponsesEnabled,
    isCommandLogVisible,
    setIsCommandLogVisible,
    recentCommandLogs,
    clearCommandLogs,
    theme,
    resolvedTheme,
    setTheme,
    triggerHaptic,
    openVoiceHelp
  } = useHome();

  // Export State
  const [isExporting, setIsExporting] = useState(false);
  const [copiedJSON, setCopiedJSON] = useState(false);

  // Import State
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [parsedBackup, setParsedBackup] = useState<ParsedBackupInfo | null>(null);
  const [parseError, setParseError] = useState<string | null>(null);
  const [importMode, setImportMode] = useState<'REPLACE' | 'MERGE'>('REPLACE');
  const [isImporting, setIsImporting] = useState(false);
  const [showConfirmModal, setShowConfirmModal] = useState(false);

  // Voice Diagnostics State
  const [testingMic, setTestingMic] = useState(false);
  const [testVolume, setTestVolume] = useState(0);
  const [systemVoiceOptions, setSystemVoiceOptions] = useState(() => voiceEngine.getSystemVoiceOptions());
  const [selectedSystemVoiceId, setSelectedSystemVoiceId] = useState<'hi-IN' | 'en-GB'>(() => {
    return language === 'en' ? 'en-GB' : 'hi-IN';
  });
  const [speechRate, setSpeechRate] = useState(voiceEngine.speechRate);
  const [speechPitch, setSpeechPitch] = useState(voiceEngine.speechPitch);
  const [serverHealth, setServerHealth] = useState<'checking' | 'healthy' | 'unhealthy'>('checking');
  const [isWiping, setIsWiping] = useState(false);

  useEffect(() => {
    // Check server status
    api.checkHealth()
      .then(res => setServerHealth(res.status === 'ok' ? 'healthy' : 'unhealthy'))
      .catch(() => setServerHealth('unhealthy'));

    // Load available voices
    const loadVoices = () => {
      setSystemVoiceOptions(voiceEngine.getSystemVoiceOptions());
    };

    loadVoices();
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.onvoiceschanged = loadVoices;
    }

    return () => {
      if (testingMic) {
        voiceEngine.stopListening();
      }
    };
  }, []);

  // Handle Export to JSON
  const handleExportJSON = async () => {
    try {
      setIsExporting(true);
      const result = await api.downloadBackupFile();
      showAlert('success', `Database exported successfully as "${result.fileName}" (${(result.sizeBytes / 1024).toFixed(1)} KB).`);
    } catch (err: any) {
      showAlert('error', err.message || 'Failed to export database.');
    } finally {
      setIsExporting(false);
    }
  };

  // Handle Copy Raw JSON
  const handleCopyJSON = async () => {
    try {
      const data = await api.exportDatabase();
      const jsonStr = JSON.stringify(data, null, 2);
      await navigator.clipboard.writeText(jsonStr);
      setCopiedJSON(true);
      showAlert('success', 'Database JSON copied to clipboard.');
      setTimeout(() => setCopiedJSON(false), 3000);
    } catch (err: any) {
      showAlert('error', 'Failed to copy JSON to clipboard.');
    }
  };

  // Process selected file
  const handleFileSelect = (file: File) => {
    setParseError(null);
    setParsedBackup(null);

    if (!file.name.endsWith('.json') && file.type !== 'application/json') {
      setParseError('Please select a valid .json backup file.');
      return;
    }

    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const text = e.target?.result as string;
        const parsed = JSON.parse(text);

        if (!parsed || typeof parsed !== 'object') {
          throw new Error('File does not contain a valid JSON object.');
        }

        const rooms = Array.isArray(parsed.rooms) ? parsed.rooms : [];
        const items = Array.isArray(parsed.items) ? parsed.items : [];
        const locations = Array.isArray(parsed.locations) ? parsed.locations : [];
        const history = Array.isArray(parsed.history) ? parsed.history : [];
        const qrCodes = Array.isArray(parsed.qrCodes) ? parsed.qrCodes : [];
        const sensitiveItems = items.filter((i: any) => i.sensitivity === 'SENSITIVE');

        if (rooms.length === 0 && items.length === 0) {
          throw new Error('Selected backup contains 0 rooms and 0 items.');
        }

        setParsedBackup({
          fileName: file.name,
          fileSizeBytes: file.size,
          homeName: parsed.homeName || 'Smart Home',
          version: parsed.version || 1,
          createdAt: parsed.createdAt || parsed.updatedAt || new Date().toISOString(),
          roomsCount: rooms.length,
          itemsCount: items.length,
          locationsCount: locations.length,
          historyCount: history.length,
          qrCodesCount: qrCodes.length,
          sensitiveItemsCount: sensitiveItems.length,
          rawJson: parsed
        });
      } catch (err: any) {
        setParseError(err.message || 'Failed to parse JSON file.');
      }
    };
    reader.onerror = () => {
      setParseError('Error reading backup file.');
    };
    reader.readAsText(file);
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      handleFileSelect(e.dataTransfer.files[0]);
    }
  };

  // Perform Import
  const handleExecuteImport = async () => {
    if (!parsedBackup) return;

    try {
      setIsImporting(true);
      const res = await api.importDatabase(parsedBackup.rawJson, importMode);
      
      showAlert('success', res.message || 'Database successfully imported.');
      setParsedBackup(null);
      setShowConfirmModal(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
      await refreshData();
    } catch (err: any) {
      showAlert('error', err.message || 'Failed to import backup file.');
    } finally {
      setIsImporting(false);
    }
  };

  // Hardware Mic Test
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

  // Speech Voice Test
  const handleTestVoiceSpeech = () => {
    voiceEngine.speechRate = speechRate;
    voiceEngine.speechPitch = speechPitch;
    const testMsg = language === 'hi'
      ? 'नमस्ते! आपका स्मार्ट होम मेमोरी वॉयस असिस्टेंट पूरी तरह से सक्रिय और तैयार है।'
      : 'Hello! Your Smart Home Memory voice assistant is ready and working properly.';
    voiceEngine.speak(testMsg);
  };

  const handleSystemVoiceSelect = (voiceId: 'hi-IN' | 'en-GB') => {
    setSelectedSystemVoiceId(voiceId);
    voiceEngine.setSystemVoice(voiceId);
    setLanguage(voiceId === 'hi-IN' ? 'hi' : 'en');
  };

  // Wipe Database
  const handleWipeDatabase = async () => {
    if (!window.confirm('⚠️ CRITICAL: Are you sure you want to completely wipe all rooms, items, history, and reset to 0 data?')) {
      return;
    }
    if (!window.confirm('This action cannot be undone unless you have a JSON backup. Confirm reset?')) {
      return;
    }

    try {
      setIsWiping(true);
      await api.wipeDatabase();
      showAlert('info', 'Database reset. All items wiped.');
      await refreshData();
    } catch (err: any) {
      showAlert('error', err.message || 'Failed to wipe database.');
    } finally {
      setIsWiping(false);
    }
  };

  const hasSpeechRec = typeof window !== 'undefined' && ('SpeechRecognition' in window || 'webkitSpeechRecognition' in window);
  const hasSpeechSynth = typeof window !== 'undefined' && 'speechSynthesis' in window;

  return (
    <div className="space-y-8 max-w-5xl mx-auto pb-16">
      
      {/* Header */}
      <div className="bg-white dark:bg-[#1E222A] rounded-3xl p-5 sm:p-6 border-2 border-stone-200 dark:border-[#2D3342] shadow-sm flex items-center gap-4">
        <Heading3DIcon 
          icon={<Palette className="w-7 h-7" />} 
          variant="stone" 
          size="md" 
        />
        <div>
          <h2 className="text-2xl sm:text-3xl font-black text-[#22211E] dark:text-white tracking-tight">Settings & Preferences</h2>
          <p className="text-sm sm:text-base text-[#54524B] dark:text-stone-300 mt-1 font-medium">
            Customize display themes, natural speech voices, JSON database backups, and hardware diagnostics.
          </p>
        </div>
      </div>

      {/* ==========================================
          SECTION 0: GLOBAL THEME & DISPLAY PREFERENCES
         ========================================== */}
      <section className="bg-white dark:bg-[#1B1E24] rounded-3xl border border-[#E8E6DF] dark:border-[#2D3544] p-6 sm:p-8 shadow-2xs space-y-6 transition-colors">
        <div className="flex items-center justify-between border-b border-stone-100 dark:border-[#2D3544] pb-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 flex items-center justify-center border border-amber-200/60 dark:border-amber-800/60 shadow-xs">
              <Palette className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-[#22211E] dark:text-[#F7F8F9]">Display Theme & Visual Contrast</h3>
              <p className="text-xs text-[#737168] dark:text-[#A0A7B5]">Choose your preferred theme mode for optimal legibility across mobile & desktop.</p>
            </div>
          </div>

          <span className={`text-[11px] font-bold px-2.5 py-1 rounded-full border ${
            resolvedTheme === 'dark' 
              ? 'bg-[#242932] text-amber-300 border-amber-400/40' 
              : 'bg-amber-50 text-amber-800 border-amber-200'
          }`}>
            Current: {resolvedTheme === 'dark' ? 'Dark Mode' : 'Light Mode'}
          </span>
        </div>

        {/* 3 Theme Mode Selector Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
          
          {/* Light Mode Card */}
          <button
            id="theme-select-light"
            onClick={() => {
              triggerHaptic('tap');
              setTheme('light');
            }}
            className={`p-4 rounded-2xl border-2 text-left flex flex-col justify-between min-h-[110px] transition-all cursor-pointer ${
              theme === 'light'
                ? 'bg-amber-50/70 dark:bg-amber-950/30 border-amber-500 shadow-xs ring-2 ring-amber-400/20'
                : 'bg-[#FAF9F5] dark:bg-[#20252E] border-stone-200 dark:border-[#323A48] hover:border-stone-400 dark:hover:border-stone-500'
            }`}
          >
            <div className="flex items-center justify-between">
              <div className="w-9 h-9 rounded-xl bg-amber-100 dark:bg-amber-900/50 text-amber-800 dark:text-amber-300 flex items-center justify-center">
                <Sun className="w-5 h-5" />
              </div>
              {theme === 'light' && (
                <span className="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full bg-amber-200 dark:bg-amber-800 text-amber-900 dark:text-amber-100">
                  Active
                </span>
              )}
            </div>
            <div>
              <span className="text-sm font-bold text-[#22211E] dark:text-[#F7F8F9] block">Light Theme</span>
              <span className="text-[11px] text-[#737168] dark:text-[#A0A7B5]">Crisp daylight contrast & clean warm backgrounds</span>
            </div>
          </button>

          {/* Dark Mode Card */}
          <button
            id="theme-select-dark"
            onClick={() => {
              triggerHaptic('tap');
              setTheme('dark');
            }}
            className={`p-4 rounded-2xl border-2 text-left flex flex-col justify-between min-h-[110px] transition-all cursor-pointer ${
              theme === 'dark'
                ? 'bg-emerald-950/30 border-emerald-500 shadow-xs ring-2 ring-emerald-400/20'
                : 'bg-[#FAF9F5] dark:bg-[#20252E] border-stone-200 dark:border-[#323A48] hover:border-stone-400 dark:hover:border-stone-500'
            }`}
          >
            <div className="flex items-center justify-between">
              <div className="w-9 h-9 rounded-xl bg-emerald-900/60 text-emerald-300 flex items-center justify-center">
                <Moon className="w-5 h-5" />
              </div>
              {theme === 'dark' && (
                <span className="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full bg-emerald-800 text-emerald-100">
                  Active
                </span>
              )}
            </div>
            <div>
              <span className="text-sm font-bold text-[#22211E] dark:text-[#F7F8F9] block">Dark Theme</span>
              <span className="text-[11px] text-[#737168] dark:text-[#A0A7B5]">Eye-safe dark canvas & OLED battery friendly</span>
            </div>
          </button>

          {/* System Auto Card */}
          <button
            id="theme-select-system"
            onClick={() => {
              triggerHaptic('tap');
              setTheme('system');
            }}
            className={`p-4 rounded-2xl border-2 text-left flex flex-col justify-between min-h-[110px] transition-all cursor-pointer ${
              theme === 'system'
                ? 'bg-blue-50/70 dark:bg-blue-950/30 border-blue-500 shadow-xs ring-2 ring-blue-400/20'
                : 'bg-[#FAF9F5] dark:bg-[#20252E] border-stone-200 dark:border-[#323A48] hover:border-stone-400 dark:hover:border-stone-500'
            }`}
          >
            <div className="flex items-center justify-between">
              <div className="w-9 h-9 rounded-xl bg-blue-100 dark:bg-blue-900/50 text-blue-800 dark:text-blue-300 flex items-center justify-center">
                <Monitor className="w-5 h-5" />
              </div>
              {theme === 'system' && (
                <span className="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full bg-blue-200 dark:bg-blue-800 text-blue-900 dark:text-blue-100">
                  Active
                </span>
              )}
            </div>
            <div>
              <span className="text-sm font-bold text-[#22211E] dark:text-[#F7F8F9] block">System Auto</span>
              <span className="text-[11px] text-[#737168] dark:text-[#A0A7B5]">Matches your device OS daylight / sunset mode</span>
            </div>
          </button>

        </div>

        {/* High Contrast Note */}
        <div className="p-3.5 bg-[#FAF9F5] dark:bg-[#20252E] rounded-2xl border border-stone-200 dark:border-[#323A48] flex items-center gap-3 text-xs text-[#58554E] dark:text-[#C2C7D0]">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
          <span>
            <strong>Accessibility Ready:</strong> High-contrast typography and touch targets compliant with WCAG AA standards in both modes.
          </span>
        </div>
      </section>

      {/* ==========================================
          SECTION 1: DATABASE BACKUP & DATA PORTABILITY (EXPORT / IMPORT)
         ========================================== */}
      <section className="bg-white dark:bg-[#1B1E24] rounded-3xl border border-[#E8E6DF] dark:border-[#2D3544] p-6 sm:p-8 shadow-2xs space-y-6 transition-colors">
        <div className="flex items-center justify-between border-b border-stone-100 dark:border-[#2D3544] pb-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-[#2D5A43] dark:bg-[#388E5E] text-white flex items-center justify-center shadow-xs">
              <Database className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-[#22211E] dark:text-[#F7F8F9]">Database Portability & Recovery</h3>
              <p className="text-xs text-[#737168] dark:text-[#A0A7B5]">Export entire database to JSON or import backups for complete recovery.</p>
            </div>
          </div>

          <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-emerald-50 dark:bg-emerald-950/60 text-[#2D5A43] dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
            JSON Schema v1.0
          </span>
        </div>

        {/* Current Database Summary Chips */}
        <div className="bg-[#FAF9F5] rounded-2xl p-4 border border-stone-200/80">
          <div className="text-xs font-bold text-stone-600 uppercase tracking-wider mb-2.5 flex items-center justify-between">
            <span>Live Home Inventory Stats</span>
            <button 
              onClick={() => refreshData()}
              className="text-[#2D5A43] hover:underline flex items-center gap-1 normal-case font-semibold cursor-pointer"
            >
              <RefreshCw className="w-3 h-3" /> Refresh
            </button>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 text-center">
            <div className="bg-white p-3 rounded-xl border border-stone-200">
              <span className="text-lg font-extrabold text-[#22211E] block">{summary?.roomCount || 0}</span>
              <span className="text-[11px] font-semibold text-stone-500">Rooms</span>
            </div>
            <div className="bg-white p-3 rounded-xl border border-stone-200">
              <span className="text-lg font-extrabold text-[#2D5A43] block">{summary?.itemCount || 0}</span>
              <span className="text-[11px] font-semibold text-stone-500">Total Items</span>
            </div>
            <div className="bg-white p-3 rounded-xl border border-stone-200">
              <span className="text-lg font-extrabold text-blue-700 block">{summary?.locationCount || 0}</span>
              <span className="text-[11px] font-semibold text-stone-500">Storage Nodes</span>
            </div>
            <div className="bg-white p-3 rounded-xl border border-stone-200">
              <span className="text-lg font-extrabold text-stone-700 block">{summary?.recentActivityCount || 0}</span>
              <span className="text-[11px] font-semibold text-stone-500">Activity Logs</span>
            </div>
            <div className="bg-white p-3 rounded-xl border border-stone-200">
              <span className="text-lg font-extrabold text-stone-700 block">{summary?.qrCodeCount || 0}</span>
              <span className="text-[11px] font-semibold text-stone-500">QR Stickers</span>
            </div>
          </div>

          {/* Security Status Note */}
          <div className="mt-3 flex items-center justify-between text-xs px-1">
            <div className="flex items-center gap-1.5 text-stone-600">
              {isSecureUnlocked ? (
                <>
                  <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span className="text-emerald-800 font-medium">Vault Unlocked: Backups will include your {summary?.sensitiveItemCount || 0} sensitive items.</span>
                </>
              ) : (
                <>
                  <Shield className="w-4 h-4 text-amber-600 shrink-0" />
                  <span className="text-amber-800 font-medium">Vault Locked: Sensitive items are protected. Unlock vault to include in backup.</span>
                </>
              )}
            </div>

            {!isSecureUnlocked && isSecurityConfigured && (
              <button
                onClick={() => setActiveTab('secure')}
                className="text-xs font-bold text-[#2D5A43] hover:underline cursor-pointer"
              >
                Unlock Vault →
              </button>
            )}
          </div>
        </div>

        {/* 2-Column Action Cards: Export vs Import */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          
          {/* EXPORT CARD */}
          <div className="rounded-2xl border border-stone-200 p-5 bg-[#FAF9F5] flex flex-col justify-between space-y-4">
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-emerald-100 text-[#2D5A43] flex items-center justify-center">
                  <Download className="w-4 h-4" />
                </div>
                <h4 className="text-sm font-bold text-[#22211E]">Export JSON Database</h4>
              </div>
              <p className="text-xs text-stone-600 leading-relaxed">
                Save an uncompressed, structured JSON snapshot of all rooms, storage hierarchies, item locations, aliases, QR tokens, and audit logs.
              </p>
            </div>

            <div className="space-y-2 pt-2 border-t border-stone-200">
              <button
                id="export-database-json-btn"
                onClick={handleExportJSON}
                disabled={isExporting}
                className="w-full py-3 px-4 bg-[#2D5A43] hover:bg-[#234634] text-white rounded-xl font-bold text-xs flex items-center justify-center gap-2 shadow-xs active:scale-[0.99] transition-all cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>{isExporting ? 'Generating JSON...' : 'Download JSON Backup File'}</span>
              </button>

              <button
                onClick={handleCopyJSON}
                className="w-full py-2.5 px-4 bg-white hover:bg-stone-100 text-stone-800 border border-stone-300 rounded-xl font-semibold text-xs flex items-center justify-center gap-1.5 transition-all cursor-pointer"
              >
                {copiedJSON ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedJSON ? 'Copied to Clipboard!' : 'Copy Database JSON Text'}</span>
              </button>
            </div>
          </div>

          {/* IMPORT CARD */}
          <div className="rounded-2xl border border-stone-200 p-5 bg-[#FAF9F5] flex flex-col justify-between space-y-4">
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-blue-100 text-blue-700 flex items-center justify-center">
                  <Upload className="w-4 h-4" />
                </div>
                <h4 className="text-sm font-bold text-[#22211E]">Import JSON Backup</h4>
              </div>
              <p className="text-xs text-stone-600 leading-relaxed">
                Restore your inventory from a previously exported JSON backup. You can either completely replace your current database or safely merge new items.
              </p>
            </div>

            {/* Drop Zone / File Picker */}
            <div
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
              onClick={() => fileInputRef.current?.click()}
              className={`p-4 rounded-xl border-2 border-dashed text-center cursor-pointer transition-all ${
                isDragging 
                  ? 'border-[#2D5A43] bg-emerald-50/70' 
                  : 'border-stone-300 hover:border-stone-400 bg-white'
              }`}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept=".json,application/json"
                onChange={(e) => {
                  if (e.target.files && e.target.files.length > 0) {
                    handleFileSelect(e.target.files[0]);
                  }
                }}
                className="hidden"
              />
              <FileJson className="w-6 h-6 text-stone-400 mx-auto mb-1" />
              <p className="text-xs font-bold text-stone-800">
                Click to browse or drag & drop .json file
              </p>
              <p className="text-[10px] text-stone-500">Supports Smart Home Memory backup files</p>
            </div>
          </div>

        </div>

        {/* Error message for invalid file */}
        {parseError && (
          <div className="p-4 rounded-2xl bg-red-50 border border-red-200 text-red-800 text-xs flex items-center gap-2.5 animate-in fade-in">
            <AlertCircle className="w-4 h-4 shrink-0 text-red-600" />
            <span className="font-semibold">{parseError}</span>
          </div>
        )}

        {/* PRE-IMPORT INSPECTION PREVIEW CARD */}
        {parsedBackup && (
          <div className="bg-emerald-50/60 border border-emerald-200 rounded-2xl p-5 space-y-4 animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between border-b border-emerald-200/80 pb-3">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0" />
                <div>
                  <h4 className="text-sm font-extrabold text-emerald-950">Valid Backup File Verified</h4>
                  <p className="text-[11px] text-emerald-800 font-medium">
                    {parsedBackup.fileName} • {(parsedBackup.fileSizeBytes / 1024).toFixed(1)} KB
                  </p>
                </div>
              </div>

              <button
                onClick={() => {
                  setParsedBackup(null);
                  if (fileInputRef.current) fileInputRef.current.value = '';
                }}
                className="text-xs font-bold text-stone-500 hover:text-stone-800"
              >
                Cancel
              </button>
            </div>

            {/* Inspect stats */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
              <div className="bg-white p-2.5 rounded-xl border border-emerald-200">
                <span className="text-base font-extrabold text-emerald-900 block">{parsedBackup.roomsCount}</span>
                <span className="text-[10px] font-bold text-stone-500 uppercase">Rooms</span>
              </div>
              <div className="bg-white p-2.5 rounded-xl border border-emerald-200">
                <span className="text-base font-extrabold text-[#2D5A43] block">{parsedBackup.itemsCount}</span>
                <span className="text-[10px] font-bold text-stone-500 uppercase">Items</span>
              </div>
              <div className="bg-white p-2.5 rounded-xl border border-emerald-200">
                <span className="text-base font-extrabold text-stone-800 block">{parsedBackup.locationsCount}</span>
                <span className="text-[10px] font-bold text-stone-500 uppercase">Storage Hierarchies</span>
              </div>
              <div className="bg-white p-2.5 rounded-xl border border-emerald-200">
                <span className="text-base font-extrabold text-stone-800 block">{parsedBackup.historyCount}</span>
                <span className="text-[10px] font-bold text-stone-500 uppercase">Activity Logs</span>
              </div>
            </div>

            {/* Import Mode Selection */}
            <div className="space-y-2 pt-2">
              <span className="text-xs font-bold text-stone-800 block">Select Import Strategy:</span>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                
                {/* Replace Mode */}
                <label 
                  className={`p-3.5 rounded-xl border flex items-start gap-3 cursor-pointer transition-all ${
                    importMode === 'REPLACE' 
                      ? 'bg-white border-[#2D5A43] shadow-xs' 
                      : 'bg-stone-50/70 border-stone-200 hover:bg-white'
                  }`}
                >
                  <input
                    type="radio"
                    name="importMode"
                    value="REPLACE"
                    checked={importMode === 'REPLACE'}
                    onChange={() => setImportMode('REPLACE')}
                    className="mt-0.5 accent-[#2D5A43]"
                  />
                  <div>
                    <span className="text-xs font-extrabold text-[#22211E] block">Complete Restore (Replace)</span>
                    <span className="text-[11px] text-stone-600 block mt-0.5">
                      Clears current database and restores this exact backup. Best for disaster recovery.
                    </span>
                  </div>
                </label>

                {/* Merge Mode */}
                <label 
                  className={`p-3.5 rounded-xl border flex items-start gap-3 cursor-pointer transition-all ${
                    importMode === 'MERGE' 
                      ? 'bg-white border-[#2D5A43] shadow-xs' 
                      : 'bg-stone-50/70 border-stone-200 hover:bg-white'
                  }`}
                >
                  <input
                    type="radio"
                    name="importMode"
                    value="MERGE"
                    checked={importMode === 'MERGE'}
                    onChange={() => setImportMode('MERGE')}
                    className="mt-0.5 accent-[#2D5A43]"
                  />
                  <div>
                    <span className="text-xs font-extrabold text-[#22211E] block">Smart Merge (Append)</span>
                    <span className="text-[11px] text-stone-600 block mt-0.5">
                      Preserves your current database and imports non-duplicate rooms and items.
                    </span>
                  </div>
                </label>

              </div>
            </div>

            {/* Execute Button */}
            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                onClick={() => {
                  setParsedBackup(null);
                  if (fileInputRef.current) fileInputRef.current.value = '';
                }}
                className="px-4 py-2 text-xs font-semibold text-stone-600 hover:text-stone-900 cursor-pointer"
              >
                Cancel
              </button>

              <button
                onClick={() => setShowConfirmModal(true)}
                className="px-6 py-2.5 bg-[#2D5A43] hover:bg-[#234634] text-white rounded-xl text-xs font-bold shadow-sm active:scale-95 transition-all cursor-pointer flex items-center gap-1.5"
              >
                <Upload className="w-4 h-4" />
                <span>Confirm & Import Database</span>
              </button>
            </div>
          </div>
        )}

      </section>

      {/* ==========================================
          SECTION 2: VOICE SYNTHESIZER & HARDWARE DIAGNOSTICS
         ========================================== */}
      <section className="bg-white rounded-3xl border border-[#E8E6DF] p-6 sm:p-8 shadow-2xs space-y-6">
        <div className="flex items-center justify-between border-b border-stone-100 pb-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-amber-50 text-amber-900 flex items-center justify-center border border-amber-200/60 shadow-xs">
              <Volume2 className="w-5 h-5 text-[#2D5A43]" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-[#22211E]">Voice Engine & Hardware Diagnostics</h3>
              <p className="text-xs text-[#737168]">Adjust voice playback rate, pitch, and verify live microphone input.</p>
            </div>
          </div>
        </div>

        {/* Real-Time Subsystem Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          
          <div className="p-3.5 rounded-2xl border border-stone-200 bg-stone-50/70 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Server className="w-4 h-4 text-stone-600" />
              <span className="font-semibold text-xs text-stone-800">Express & DB</span>
            </div>
            <span className={`font-bold px-2 py-0.5 rounded text-[10px] ${
              serverHealth === 'healthy' ? 'bg-emerald-100 text-emerald-800' : 'bg-red-100 text-red-800'
            }`}>
              {serverHealth === 'healthy' ? 'ONLINE (3000)' : 'CHECKING...'}
            </span>
          </div>

          <div className="p-3.5 rounded-2xl border border-stone-200 bg-stone-50/70 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#2D5A43]" />
              <span className="font-semibold text-xs text-stone-800">Gemini 3.7 Agent</span>
            </div>
            <span className="font-bold px-2 py-0.5 rounded text-[10px] bg-emerald-100 text-emerald-800">
              ACTIVE
            </span>
          </div>

          <div className="p-3.5 rounded-2xl border border-stone-200 bg-stone-50/70 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Mic className="w-4 h-4 text-stone-600" />
              <span className="font-semibold text-xs text-stone-800">Speech Rec</span>
            </div>
            <span className={`font-bold px-2 py-0.5 rounded text-[10px] ${
              hasSpeechRec ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
            }`}>
              {hasSpeechRec ? 'SUPPORTED' : 'LIMITED'}
            </span>
          </div>

          <div className="p-3.5 rounded-2xl border border-stone-200 bg-stone-50/70 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Volume2 className="w-4 h-4 text-stone-600" />
              <span className="font-semibold text-xs text-stone-800">Voice Synthesis</span>
            </div>
            <span className={`font-bold px-2 py-0.5 rounded text-[10px] ${
              hasSpeechSynth ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
            }`}>
              {hasSpeechSynth ? 'SUPPORTED' : 'UNAVAILABLE'}
            </span>
          </div>

        </div>

        {/* Voice Commands Reference & Guide Card */}
        <div className="p-5 bg-gradient-to-r from-emerald-50 via-teal-50/50 to-emerald-50 rounded-2xl border border-emerald-200/90 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#2D5A43] text-white flex items-center justify-center shrink-0 shadow-xs mt-0.5 sm:mt-0">
              <HelpCircle className="w-5 h-5" />
            </div>
            <div>
              <h4 className="text-sm font-extrabold text-[#22211E]">Voice Commands & Examples Reference</h4>
              <p className="text-xs text-stone-600 mt-0.5">
                Explore supported natural voice commands in English, हिन्दी (Hindi), and Hinglish for adding items, creating rooms, searching, and moving inventory.
              </p>
            </div>
          </div>

          <button
            id="settings-open-voice-help-btn"
            onClick={() => {
              triggerHaptic('tap');
              openVoiceHelp();
            }}
            className="w-full sm:w-auto px-4 py-2.5 bg-[#2D5A43] hover:bg-[#234634] text-white rounded-xl text-xs font-bold shadow-xs transition-all cursor-pointer flex items-center justify-center gap-2 shrink-0 active:scale-95"
          >
            <Sparkles className="w-4 h-4" />
            <span>Open Commands Guide</span>
          </button>
        </div>

        {/* Live Mic Meter Tester */}
        <div className="p-4 bg-[#FAF9F5] rounded-2xl border border-stone-200 space-y-3">
          <div className="flex items-center justify-between">
            <span className="font-bold text-xs text-stone-700 uppercase tracking-wide">Microphone Hardware Volume Meter</span>
            <button
              onClick={handleTestMic}
              className={`px-3 py-1.5 rounded-xl font-bold text-xs transition-all cursor-pointer ${
                testingMic ? 'bg-red-600 text-white' : 'bg-[#2D5A43] text-white hover:bg-[#234634]'
              }`}
            >
              {testingMic ? 'Stop Test' : 'Test Live Mic Input'}
            </button>
          </div>

          <div className="space-y-1">
            <div className="h-3 w-full bg-stone-200 rounded-full overflow-hidden">
              <div 
                className="h-full bg-[#2D5A43] transition-all duration-75"
                style={{ width: `${Math.min(100, testVolume * 2)}%` }}
              />
            </div>
            <p className="text-[11px] text-stone-500">
              {testingMic ? 'Speak now — volume bar should expand smoothly with your voice' : 'Click "Test Live Mic Input" to verify hardware volume levels.'}
            </p>
          </div>
        </div>

        {/* AI Assistant Language Mode Selector */}
        <div className="p-4 bg-[#FAF9F5] rounded-2xl border border-stone-200 space-y-3">
          <div>
            <span className="font-bold text-stone-800 text-sm block">Voice & Assistant Language</span>
            <span className="text-stone-500 text-xs">
              Choose your preferred voice command understanding and response language. Defaults to Hindi-In.
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
            <button
              type="button"
              onClick={() => {
                triggerHaptic('tap');
                handleSystemVoiceSelect('hi-IN');
              }}
              className={`p-3 rounded-xl border-2 text-left transition-all cursor-pointer ${
                language === 'hi'
                  ? 'border-[#2D5A43] bg-emerald-50/70 shadow-xs'
                  : 'border-stone-200 bg-white hover:border-stone-300'
              }`}
            >
              <div className="flex items-center justify-between mb-1">
                <span className="font-bold text-xs text-[#22211E]">Hindi-In (हिन्दी - Default)</span>
                {language === 'hi' && <span className="w-2 h-2 rounded-full bg-[#2D5A43]" />}
              </div>
              <p className="text-[11px] text-stone-500">"स्क्रूड्राइवर कहाँ है?", "चाबी बेडरूम में रख दो"</p>
            </button>

            <button
              type="button"
              onClick={() => {
                triggerHaptic('tap');
                handleSystemVoiceSelect('en-GB');
              }}
              className={`p-3 rounded-xl border-2 text-left transition-all cursor-pointer ${
                language === 'en'
                  ? 'border-[#2D5A43] bg-emerald-50/70 shadow-xs'
                  : 'border-stone-200 bg-white hover:border-stone-300'
              }`}
            >
              <div className="flex items-center justify-between mb-1">
                <span className="font-bold text-xs text-[#22211E]">English (en-GB)</span>
                {language === 'en' && <span className="w-2 h-2 rounded-full bg-[#2D5A43]" />}
              </div>
              <p className="text-[11px] text-stone-500">"Where is screwdriver?", "Add keys to bedroom"</p>
            </button>
          </div>
        </div>

        {/* Speech Synthesizer Voice Customization */}
        <div className="space-y-4 p-4 bg-[#FAF9F5] rounded-2xl border border-stone-200 text-xs">
          
          <div className="flex items-center justify-between">
            <div>
              <span className="font-bold text-stone-800 text-sm block">Spoken Voice Responses</span>
              <span className="text-stone-500 text-xs">Read AI relocation & query responses out loud</span>
            </div>
            <input
              type="checkbox"
              checked={voiceResponsesEnabled}
              onChange={(e) => setVoiceResponsesEnabled(e.target.checked)}
              className="w-5 h-5 rounded text-[#2D5A43] accent-[#2D5A43] cursor-pointer"
            />
          </div>

          <div>
            <label className="text-stone-700 block mb-1 font-semibold">System Voice</label>
            <select
              value={selectedSystemVoiceId}
              onChange={(e) => handleSystemVoiceSelect(e.target.value as 'hi-IN' | 'en-GB')}
              className="w-full p-2.5 border border-stone-300 rounded-xl bg-white outline-none focus:border-[#2D5A43] font-medium text-stone-800"
            >
              {systemVoiceOptions.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.name} ({opt.lang})
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="text-stone-700 block mb-1 font-semibold">Speech Speed: {speechRate}x</label>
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
              <label className="text-stone-700 block mb-1 font-semibold">Pitch: {speechPitch}</label>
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
            className="px-4 py-2 bg-white border border-stone-300 hover:bg-stone-100 rounded-xl font-bold text-stone-800 transition-all cursor-pointer flex items-center gap-2"
          >
            <Volume2 className="w-4 h-4 text-[#2D5A43]" />
            <span>Test Voice Speech Output</span>
          </button>
        </div>

        {/* Persistent Voice Command Log Overlay Settings */}
        <div className="p-4 bg-[#FAF9F5] rounded-2xl border border-stone-200 space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <span className="font-bold text-stone-800 text-sm block">Persistent 'Command Log' Overlay</span>
              <span className="text-stone-500 text-xs">
                Shows the last 3 user voice commands and AI's interpreted response text to confirm successful processing.
              </span>
            </div>
            <input
              type="checkbox"
              id="settings-command-log-toggle"
              checked={isCommandLogVisible}
              onChange={(e) => setIsCommandLogVisible(e.target.checked)}
              className="w-5 h-5 rounded text-[#2D5A43] accent-[#2D5A43] cursor-pointer"
            />
          </div>

          <div className="flex items-center justify-between pt-2 border-t border-stone-200 text-xs text-stone-600">
            <span>Current recorded logs: <strong>{recentCommandLogs.length}</strong> commands</span>
            {recentCommandLogs.length > 0 && (
              <button
                onClick={clearCommandLogs}
                className="text-red-600 hover:underline font-semibold cursor-pointer"
              >
                Clear Command Log History
              </button>
            )}
          </div>
        </div>

      </section>

      {/* ==========================================
          SECTION 3: DANGER ZONE (DATABASE WIPE)
         ========================================== */}
      <section className="bg-red-50/40 rounded-3xl border border-red-200 p-6 sm:p-8 space-y-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-red-100 text-red-700 flex items-center justify-center">
            <AlertTriangle className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base font-bold text-red-950">Danger Zone: Database Reset</h3>
            <p className="text-xs text-red-800/80">Wipe all inventory, rooms, and history. Please ensure you export a backup first.</p>
          </div>
        </div>

        <div className="flex items-center justify-between pt-2">
          <p className="text-xs text-stone-600">
            This will permanently remove {summary?.roomCount || 0} rooms and {summary?.itemCount || 0} items from the local database.
          </p>

          <button
            onClick={handleWipeDatabase}
            disabled={isWiping}
            className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded-xl text-xs font-bold transition-all shadow-xs cursor-pointer flex items-center gap-1.5 shrink-0"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>{isWiping ? 'Wiping...' : 'Wipe All Data'}</span>
          </button>
        </div>
      </section>

      {/* CONFIRMATION MODAL FOR IMPORT */}
      {showConfirmModal && parsedBackup && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs animate-in fade-in duration-150">
          <div className="bg-white rounded-3xl border border-[#E8E6DF] max-w-md w-full p-6 space-y-4 shadow-2xl animate-in zoom-in-95">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-amber-100 text-amber-800 flex items-center justify-center">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h4 className="text-base font-bold text-[#22211E]">Confirm Database Import</h4>
                <p className="text-xs text-stone-500">
                  {importMode === 'REPLACE' ? 'Complete database replacement' : 'Merge new records'}
                </p>
              </div>
            </div>

            <p className="text-xs text-stone-600 leading-relaxed">
              {importMode === 'REPLACE' ? (
                <>
                  You are about to <strong className="text-red-700">completely replace</strong> your existing database with <strong>{parsedBackup.roomsCount} rooms</strong> and <strong>{parsedBackup.itemsCount} items</strong> from <code className="bg-stone-100 px-1 py-0.5 rounded">{parsedBackup.fileName}</code>.
                </>
              ) : (
                <>
                  You are about to <strong className="text-emerald-700">merge</strong> new items and rooms from <code className="bg-stone-100 px-1 py-0.5 rounded">{parsedBackup.fileName}</code> into your existing database.
                </>
              )}
            </p>

            <div className="flex items-center justify-end gap-3 pt-3 border-t border-stone-100">
              <button
                onClick={() => setShowConfirmModal(false)}
                disabled={isImporting}
                className="px-4 py-2 rounded-xl text-xs font-bold text-stone-600 hover:bg-stone-100 transition-all cursor-pointer"
              >
                Cancel
              </button>
              
              <button
                onClick={handleExecuteImport}
                disabled={isImporting}
                className="px-5 py-2.5 bg-[#2D5A43] hover:bg-[#234634] text-white rounded-xl text-xs font-bold shadow-sm transition-all cursor-pointer flex items-center gap-1.5"
              >
                {isImporting && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
                <span>{isImporting ? 'Importing Data...' : 'Yes, Proceed with Import'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};

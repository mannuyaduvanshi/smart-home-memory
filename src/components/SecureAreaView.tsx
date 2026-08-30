/**
 * Smart Home Memory - Secure Vault & Protected Items Screen
 * Enforces PIN authentication for sensitive household assets (Gold, Silver, Jewellery, Property Documents, Cash).
 */

import React, { useState } from 'react';
import { 
  Shield, 
  ShieldCheck, 
  ShieldAlert, 
  Lock, 
  Unlock, 
  KeyRound, 
  Plus, 
  Package, 
  MapPin, 
  Trash2, 
  Clock, 
  Sparkles,
  AlertTriangle
} from 'lucide-react';
import { useHome } from '../context/HomeContext';
import { api } from '../services/api';
import { Heading3DIcon } from './Heading3DIcon';

export const SecureAreaView: React.FC = () => {
  const { 
    database, 
    isSecureUnlocked, 
    isSecurityConfigured, 
    unlockSecureArea, 
    setupSecureArea, 
    lockSecureArea, 
    refreshData, 
    showAlert, 
    setSelectedItemId,
    setIsManualAddOpen 
  } = useHome();

  const [enteredPin, setEnteredPin] = useState('');
  const [newPin, setNewPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [timeoutMinutes, setTimeoutMinutes] = useState(5);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const sensitiveItems = (database?.items || []).filter(i => i.sensitivity === 'SENSITIVE');

  const handleUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!enteredPin) return;
    setErrorMsg(null);
    setIsSubmitting(true);

    try {
      const ok = await unlockSecureArea(enteredPin);
      if (!ok) {
        setErrorMsg('Incorrect PIN. Please try again.');
      } else {
        setEnteredPin('');
      }
    } catch (err: any) {
      setErrorMsg(err.message || 'Unlock failed.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPin.length < 4) {
      setErrorMsg('PIN must be at least 4 characters long.');
      return;
    }
    if (newPin !== confirmPin) {
      setErrorMsg('PINs do not match.');
      return;
    }

    setErrorMsg(null);
    setIsSubmitting(true);

    try {
      const ok = await setupSecureArea(newPin, timeoutMinutes);
      if (ok) {
        setNewPin('');
        setConfirmPin('');
      }
    } catch (err: any) {
      setErrorMsg(err.message || 'Setup failed.');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Case 1: Not configured yet -> Show PIN Setup
  if (!isSecurityConfigured) {
    return (
      <div className="max-w-md mx-auto py-12 px-6 bg-white dark:bg-[#1E222A] rounded-3xl border-2 border-stone-200 dark:border-[#2D3342] shadow-sm space-y-6">
        <div className="text-center space-y-3">
          <Heading3DIcon 
            icon={<KeyRound className="w-8 h-8" />} 
            variant="amber" 
            size="lg" 
            className="mx-auto"
          />
          <h2 className="text-2xl font-black text-[#22211E] dark:text-white">Set Up Secure Vault</h2>
          <p className="text-xs text-[#737168] dark:text-stone-300 leading-relaxed">
            Create a master PIN to protect high-value assets like Gold, Silver, Jewellery, Cash, and Property Documents from unauthorized access or voice queries.
          </p>
        </div>

        {errorMsg && (
          <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-xs text-red-800 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        <form onSubmit={handleSetup} className="space-y-4">
          <div>
            <label className="text-xs font-semibold text-stone-700 block mb-1">Create Vault PIN (Min 4 digits) *</label>
            <input
              type="password"
              value={newPin}
              onChange={(e) => setNewPin(e.target.value)}
              required
              minLength={4}
              placeholder="••••"
              className="w-full p-3 text-center text-lg tracking-widest font-bold border rounded-xl bg-white text-black focus:bg-white outline-none focus:border-[#2D5A43]"
            />
          </div>

          <div>
            <label className="text-xs font-semibold text-stone-700 block mb-1">Confirm Vault PIN *</label>
            <input
              type="password"
              value={confirmPin}
              onChange={(e) => setConfirmPin(e.target.value)}
              required
              minLength={4}
              placeholder="••••"
              className="w-full p-3 text-center text-lg tracking-widest font-bold border rounded-xl bg-white text-black focus:bg-white outline-none focus:border-[#2D5A43]"
            />
          </div>

          <div>
            <label className="text-xs font-semibold text-stone-700 block mb-1">Auto-Lock Inactivity Timeout</label>
            <select
              value={timeoutMinutes}
              onChange={(e) => setTimeoutMinutes(Number(e.target.value))}
              className="w-full p-2.5 text-xs border rounded-xl bg-white text-black outline-none focus:border-[#2D5A43]"
            >
              <option value={2}>2 Minutes</option>
              <option value={5}>5 Minutes (Default)</option>
              <option value={15}>15 Minutes</option>
              <option value={30}>30 Minutes</option>
            </select>
          </div>

          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full py-3 bg-[#2D5A43] hover:bg-[#234634] text-white font-bold rounded-xl text-sm shadow-sm transition-all"
          >
            {isSubmitting ? 'Configuring Vault...' : 'Enable Vault Protection'}
          </button>
        </form>
      </div>
    );
  }

  // Case 2: Configured but currently LOCKED -> Show PIN Entry
  if (!isSecureUnlocked) {
    return (
      <div className="max-w-md mx-auto py-12 px-6 bg-white dark:bg-[#1E222A] rounded-3xl border-2 border-stone-200 dark:border-[#2D3342] shadow-sm space-y-6">
        <div className="text-center space-y-3">
          <Heading3DIcon 
            icon={<Lock className="w-8 h-8" />} 
            variant="rose" 
            size="lg" 
            className="mx-auto"
          />
          <h2 className="text-2xl font-black text-[#22211E] dark:text-white">Secure Vault Locked</h2>
          <p className="text-xs text-[#737168] dark:text-stone-300">
            Enter your 4-digit PIN to access, create, or relocate protected household items.
          </p>
        </div>

        {errorMsg && (
          <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-xs text-red-800 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        <form onSubmit={handleUnlock} className="space-y-4">
          <div>
            <input
              type="password"
              value={enteredPin}
              onChange={(e) => setEnteredPin(e.target.value)}
              placeholder="Enter PIN"
              required
              autoFocus
              className="w-full p-3.5 text-center text-xl tracking-widest font-bold border-2 rounded-xl bg-white text-black focus:bg-white outline-none focus:border-[#2D5A43]"
            />
          </div>

          <button
            type="submit"
            disabled={!enteredPin || isSubmitting}
            className="w-full py-3.5 bg-gradient-to-r from-rose-600 to-rose-700 hover:from-rose-700 hover:to-rose-800 text-white font-black rounded-2xl text-sm shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer active:scale-95"
          >
            <Unlock className="w-4 h-4" />
            <span>{isSubmitting ? 'Verifying...' : 'Unlock Vault'}</span>
          </button>
        </form>
      </div>
    );
  }

  // Case 3: UNLOCKED -> Show Vault Inventory
  return (
    <div className="space-y-6 max-w-5xl mx-auto pb-12">
      
      {/* Vault Unlocked Header Banner */}
      <div className="bg-white dark:bg-[#1E222A] rounded-3xl p-5 sm:p-6 border-2 border-rose-200 dark:border-rose-900/50 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <Heading3DIcon 
            icon={<ShieldCheck className="w-7 h-7" />} 
            variant="rose" 
            size="md" 
            badge={<span className="flex h-3 w-3 relative"><span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span><span className="relative inline-flex rounded-full h-3 w-3 bg-emerald-500"></span></span>}
          />
          <div>
            <h2 className="text-2xl sm:text-3xl font-black text-[#22211E] dark:text-white tracking-tight">Secure Vault (Unlocked)</h2>
            <p className="text-sm sm:text-base text-[#54524B] dark:text-stone-300 mt-1 font-medium">
              Protected records are visible. Items here will NEVER appear on public room QR codes or PDFs.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          <button
            onClick={() => setIsManualAddOpen(true)}
            className="px-4 py-2.5 bg-[#2D5A43] text-white rounded-2xl text-xs sm:text-sm font-black hover:bg-[#234634] flex items-center gap-1.5 shadow-md cursor-pointer active:scale-95"
          >
            <Plus className="w-4 h-4" />
            <span>Add Protected Asset</span>
          </button>

          <button
            onClick={lockSecureArea}
            className="px-4 py-2.5 bg-stone-100 dark:bg-stone-800 border-2 border-stone-300 dark:border-stone-700 text-stone-900 dark:text-stone-100 rounded-2xl text-xs sm:text-sm font-black hover:bg-stone-200 flex items-center gap-1.5 transition-all cursor-pointer active:scale-95"
          >
            <Lock className="w-4 h-4 text-rose-600" />
            <span>Lock Now</span>
          </button>
        </div>
      </div>

      {/* Sensitive Items Grid */}
      {sensitiveItems.length === 0 ? (
        <div className="text-center py-16 px-6 bg-white rounded-3xl border border-[#E8E6DF] space-y-4">
          <div className="w-14 h-14 rounded-2xl bg-stone-100 flex items-center justify-center text-[#2D5A43] mx-auto">
            <Shield className="w-7 h-7" />
          </div>
          <h3 className="text-lg font-bold text-[#22211E]">No protected assets in vault.</h3>
          <p className="text-xs text-[#737168] max-w-sm mx-auto">
            Add gold, silver, jewellery, property deeds, or cash records. They will remain securely protected.
          </p>
          <button
            onClick={() => setIsManualAddOpen(true)}
            className="px-4 py-2 bg-[#2D5A43] text-white rounded-xl text-xs font-semibold hover:bg-[#234634]"
          >
            Add Sensitive Item
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {sensitiveItems.map((item) => (
            <div
              key={item.id}
              onClick={() => setSelectedItemId(item.id)}
              className="bg-white rounded-2xl border border-stone-200 hover:border-[#2D5A43]/50 p-5 shadow-2xs hover:shadow-xs transition-all cursor-pointer space-y-3 group"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-800 flex items-center justify-center font-bold">
                    <Shield className="w-5 h-5" />
                  </div>
                  <div>
                    <h4 className="text-base font-bold text-[#22211E] group-hover:text-[#2D5A43] transition-colors">
                      {item.name}
                    </h4>
                    <span className="text-[10px] font-bold uppercase px-1.5 py-0.2 bg-amber-100 text-amber-900 rounded">
                      Protected Asset
                    </span>
                  </div>
                </div>

                <span className="text-xs text-stone-400">
                  {new Date(item.createdAt).toLocaleDateString()}
                </span>
              </div>

              <div className="p-3 bg-stone-50 rounded-xl text-xs flex items-center gap-2 text-stone-800 font-medium">
                <MapPin className="w-4 h-4 text-[#2D5A43] shrink-0" />
                <span>{item.locationPath.join(' → ')}</span>
              </div>

              {item.description && (
                <p className="text-xs text-stone-500">{item.description}</p>
              )}
            </div>
          ))}
        </div>
      )}

    </div>
  );
};

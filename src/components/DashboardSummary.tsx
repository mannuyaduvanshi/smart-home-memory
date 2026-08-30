/**
 * Smart Home Memory - Dashboard Summary & Line-by-Line Organization Health Component
 * Displays a quick-glance count of total items, recently added items,
 * secure vault status, and provides an interactive line-by-line interpretation
 * of home organization and misplaced items.
 */

import React, { useState, useEffect, useMemo } from 'react';
import { 
  Package, 
  Sparkles, 
  ShieldCheck, 
  ShieldAlert, 
  Shield, 
  Lock, 
  Unlock, 
  Plus, 
  Clock, 
  ArrowRight, 
  MapPin, 
  KeyRound, 
  Layers,
  CheckCircle2,
  AlertCircle,
  RotateCcw,
  Home,
  Check,
  ChevronDown,
  ChevronUp,
  SlidersHorizontal,
  Compass,
  CornerDownRight,
  TrendingUp,
  RefreshCw
} from 'lucide-react';
import { useHome } from '../context/HomeContext';
import { Item, ItemStatus } from '../types';
import { api } from '../services/api';

export const DashboardSummary: React.FC = () => {
  const { 
    database, 
    summary, 
    setActiveTab, 
    setSelectedItemId, 
    setSelectedRoomId, 
    openManualAdd,
    isSecureUnlocked,
    isSecurityConfigured,
    unlockSecureArea,
    lockSecureArea,
    triggerHaptic,
    showAlert,
    refreshData
  } = useHome();

  const [pinInput, setPinInput] = useState('');
  const [isInlineUnlocking, setIsInlineUnlocking] = useState(false);
  const [inlineUnlockError, setInlineUnlockError] = useState<string | null>(null);
  const [isSubmittingPin, setIsSubmittingPin] = useState(false);

  // Line-by-line view state
  const [isLineByLineOpen, setIsLineByLineOpen] = useState(false);
  const [lineFilter, setLineFilter] = useState<'ALL' | 'MISPLACED' | 'TEMPORARY' | 'UNPLACED'>('MISPLACED');
  const [isRestoringAll, setIsRestoringAll] = useState(false);
  const [restoringItemId, setRestoringItemId] = useState<string | null>(null);

  // 1. Total Items & Organization Metrics
  const totalItemsCount = summary?.itemCount ?? (database?.items.length || 0);
  const totalRoomsCount = summary?.roomCount ?? (database?.rooms.length || 0);
  const totalLocationsCount = database?.locations.length || 0;
  const temporaryItemsCount = summary?.temporaryItemCount ?? (database?.items.filter(i => i.isTemporary).length || 0);
  const sensitiveItemsCount = summary?.sensitiveItemCount ?? (database?.items.filter(i => i.sensitivity === 'SENSITIVE').length || 0);

  const allItems = useMemo(() => database?.items || [], [database]);

  // Compute status for all items
  const itemsWithStatus = useMemo(() => {
    return allItems.map(item => {
      let status: ItemStatus = 'AT_HOME';
      
      if (item.isTemporary) {
        status = 'TEMPORARY';
      } else if (!item.roomId || item.locationPath.length === 0) {
        status = 'UNPLACED';
      } else if (item.permanentLocationPath && item.permanentLocationPath.length > 0) {
        const curPath = item.locationPath.join(' > ').toLowerCase();
        const permPath = item.permanentLocationPath.join(' > ').toLowerCase();
        if (curPath !== permPath) {
          status = 'CHANGED_LOCATION';
        }
      }

      return {
        item,
        status,
        currentLocation: item.locationPath.length > 0 ? item.locationPath.join(' → ') : 'Unassigned',
        permanentHome: item.permanentLocationPath && item.permanentLocationPath.length > 0 ? item.permanentLocationPath.join(' → ') : (item.locationPath.join(' → ') || 'Unassigned'),
        hasDifferentHome: Boolean(item.permanentLocationPath && item.permanentLocationPath.length > 0 && item.locationPath.join(' > ').toLowerCase() !== item.permanentLocationPath.join(' > ').toLowerCase())
      };
    });
  }, [allItems]);

  // Organization counts
  const atHomeCount = summary?.atHomeCount ?? itemsWithStatus.filter(i => i.status === 'AT_HOME').length;
  const changedLocationCount = summary?.changedLocationCount ?? itemsWithStatus.filter(i => i.status === 'CHANGED_LOCATION').length;
  const unplacedCount = summary?.unplacedItemCount ?? itemsWithStatus.filter(i => i.status === 'UNPLACED').length;
  const misplacedItemsList = itemsWithStatus.filter(i => i.status === 'CHANGED_LOCATION' || i.status === 'TEMPORARY' || i.status === 'UNPLACED');
  
  // Organization Score (percentage)
  const organizationScore = useMemo(() => {
    if (summary?.organizationScore !== undefined) return summary.organizationScore;
    if (totalItemsCount === 0) return 100;
    return Math.round((atHomeCount / totalItemsCount) * 100);
  }, [summary?.organizationScore, totalItemsCount, atHomeCount]);

  // 2. Recently Added Items
  const oneWeekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
  const sortedByCreated = useMemo(() => {
    return [...allItems].sort((a, b) => {
      const timeA = new Date(a.createdAt || 0).getTime();
      const timeB = new Date(b.createdAt || 0).getTime();
      return timeB - timeA;
    });
  }, [allItems]);

  const recentlyAddedItems = sortedByCreated.slice(0, 4);
  const recentCountInWeek = allItems.filter(item => {
    if (!item.createdAt) return false;
    return new Date(item.createdAt) >= oneWeekAgo;
  }).length;

  // Filtered items for Line-by-Line list
  const filteredLineItems = useMemo(() => {
    if (lineFilter === 'ALL') return itemsWithStatus;
    if (lineFilter === 'MISPLACED') return itemsWithStatus.filter(i => i.status === 'CHANGED_LOCATION' || i.status === 'TEMPORARY' || i.status === 'UNPLACED');
    if (lineFilter === 'TEMPORARY') return itemsWithStatus.filter(i => i.status === 'TEMPORARY');
    if (lineFilter === 'UNPLACED') return itemsWithStatus.filter(i => i.status === 'UNPLACED');
    return itemsWithStatus;
  }, [itemsWithStatus, lineFilter]);

  // Helper for relative time
  const getRelativeTime = (isoString: string): string => {
    if (!isoString) return 'recently';
    const diffMs = Date.now() - new Date(isoString).getTime();
    const diffMins = Math.floor(diffMs / (1000 * 60));
    const diffHours = Math.floor(diffMs / (1000 * 60 * 60));
    const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));

    if (diffMins < 1) return 'Just now';
    if (diffMins < 60) return `${diffMins}m ago`;
    if (diffHours < 24) return `${diffHours}h ago`;
    if (diffDays === 1) return 'Yesterday';
    if (diffDays < 7) return `${diffDays}d ago`;
    return new Date(isoString).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  };

  // Restore single item to permanent home
  const handleRestoreItem = async (itemId: string, itemName: string) => {
    try {
      setRestoringItemId(itemId);
      await api.returnItemToPermanentHome(itemId);
      triggerHaptic('success');
      showAlert('success', `Returned "${itemName}" back to its designated home.`);
      await refreshData();
    } catch (err: any) {
      triggerHaptic('error');
      showAlert('error', err.message || 'Could not return item');
    } finally {
      setRestoringItemId(null);
    }
  };

  // Promote current location to permanent home
  const handleSetCurrentAsPermanent = async (item: Item) => {
    try {
      setRestoringItemId(item.id);
      const room = database?.rooms.find(r => r.id === item.roomId);
      const roomName = room ? room.name : (item.locationPath[0] || 'Living Room');
      const hierarchy = item.locationPath.slice(1);
      
      await api.setPermanentLocation(item.id, roomName, hierarchy, true);
      triggerHaptic('success');
      showAlert('success', `Set current spot as permanent home for "${item.name}".`);
      await refreshData();
    } catch (err: any) {
      triggerHaptic('error');
      showAlert('error', err.message || 'Could not update permanent home');
    } finally {
      setRestoringItemId(null);
    }
  };

  // Return all misplaced items in one click
  const handleReturnAllMisplaced = async () => {
    if (misplacedItemsList.length === 0) return;
    try {
      setIsRestoringAll(true);
      const result = await api.returnAllMisplacedItems();
      triggerHaptic('success');
      showAlert('success', result.message || `Returned ${result.count} items back to permanent spots.`);
      await refreshData();
    } catch (err: any) {
      triggerHaptic('error');
      showAlert('error', err.message || 'Could not restore items');
    } finally {
      setIsRestoringAll(false);
    }
  };

  // Inline PIN Unlock Handler
  const handleInlineUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pinInput || pinInput.trim().length === 0) return;

    setIsSubmittingPin(true);
    setInlineUnlockError(null);
    try {
      const success = await unlockSecureArea(pinInput.trim());
      if (success) {
        triggerHaptic('success');
        showAlert('success', 'Secure Vault unlocked');
        setIsInlineUnlocking(false);
        setPinInput('');
      } else {
        triggerHaptic('error');
        setInlineUnlockError('Incorrect PIN');
      }
    } catch {
      setInlineUnlockError('Unlock failed');
    } finally {
      setIsSubmittingPin(false);
    }
  };

  const handleLockVault = async () => {
    triggerHaptic('tap');
    await lockSecureArea();
    showAlert('info', 'Secure Vault locked');
  };

  return (
    <section 
      id="dashboard-summary-section"
      aria-label="Household Quick-Glance Summary" 
      className="w-full space-y-5"
    >
      {/* Section Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-1">
        <div className="flex items-center gap-2.5">
          <div className="w-2.5 h-2.5 rounded-full bg-[#2D5A43] dark:bg-emerald-400 animate-pulse" />
          <h2 className="text-sm font-black uppercase tracking-wider text-[#22211E] dark:text-[#F7F8F9]">
            Live Home Status & Organization
          </h2>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => {
              triggerHaptic('tap');
              setIsLineByLineOpen(prev => !prev);
            }}
            className="px-3 py-1.5 rounded-xl bg-stone-100 dark:bg-[#252B37] hover:bg-stone-200 dark:hover:bg-[#2D3342] text-xs font-black text-[#22211E] dark:text-stone-100 border border-stone-300 dark:border-stone-600 flex items-center gap-1.5 transition-all cursor-pointer shadow-2xs"
          >
            <Compass className="w-3.5 h-3.5 text-[#2D5A43] dark:text-emerald-400" />
            <span>{isLineByLineOpen ? 'Hide Line-by-Line' : 'Interpret Line by Line'}</span>
            {isLineByLineOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>
          
          <span className="text-xs font-semibold text-[#737168] dark:text-[#8E96A4] hidden sm:flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5 text-stone-400" />
            Real-time
          </span>
        </div>
      </div>

      {/* 3-Card Summary Grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">

        {/* =========================================================================
            CARD 1: TOTAL ITEMS & ORGANIZATION SCORE
           ========================================================================= */}
        <div 
          id="summary-card-total-items"
          className="bg-white dark:bg-[#1E222A] rounded-3xl border-2 border-blue-100 dark:border-blue-950/60 p-5 sm:p-6 shadow-xs hover:border-blue-300 dark:hover:border-blue-800 transition-all flex flex-col justify-between"
        >
          <div>
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-black uppercase tracking-wider text-blue-900 dark:text-blue-300">
                Total Items & Organization
              </span>
              <div className="w-10 h-10 rounded-2xl bg-blue-50 dark:bg-blue-950/80 text-blue-700 dark:text-blue-300 flex items-center justify-center border border-blue-200 dark:border-blue-800 shadow-2xs">
                <Package className="w-5 h-5" />
              </div>
            </div>

            <div className="flex items-baseline justify-between gap-2">
              <div className="flex items-baseline gap-2">
                <span className="text-3xl sm:text-4xl font-black text-[#22211E] dark:text-white tracking-tight">
                  {totalItemsCount}
                </span>
                <span className="text-xs font-bold text-[#737168] dark:text-stone-300">
                  items total
                </span>
              </div>

              {/* Organization Score Badge */}
              <div className={`px-2.5 py-1 rounded-xl text-xs font-black flex items-center gap-1 border ${
                organizationScore >= 90 
                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800'
                  : organizationScore >= 70
                    ? 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800'
                    : 'bg-rose-50 text-rose-800 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800'
              }`}>
                <TrendingUp className="w-3.5 h-3.5" />
                <span>{organizationScore}% in place</span>
              </div>
            </div>

            {/* Visual Health Bar */}
            <div className="mt-3 w-full bg-stone-100 dark:bg-stone-800 rounded-full h-2 overflow-hidden flex">
              <div 
                className="bg-emerald-500 transition-all duration-500" 
                style={{ width: `${organizationScore}%` }} 
                title={`${atHomeCount} items at home`}
              />
              <div 
                className="bg-amber-400 transition-all duration-500" 
                style={{ width: `${totalItemsCount > 0 ? (temporaryItemsCount / totalItemsCount) * 100 : 0}%` }} 
                title={`${temporaryItemsCount} temporary items`}
              />
              <div 
                className="bg-rose-400 transition-all duration-500" 
                style={{ width: `${totalItemsCount > 0 ? (changedLocationCount / totalItemsCount) * 100 : 0}%` }} 
                title={`${changedLocationCount} items moved/misplaced`}
              />
            </div>

            {/* Breakdown Sub-metrics */}
            <div className="mt-4 pt-3 border-t border-stone-100 dark:border-[#2D3342] grid grid-cols-4 gap-1.5 text-center">
              <div className="p-2 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/40 border border-emerald-200/60 dark:border-emerald-800/60">
                <span className="block text-sm font-black text-emerald-900 dark:text-emerald-300">{atHomeCount}</span>
                <span className="text-[9px] font-bold text-emerald-700 dark:text-emerald-400 uppercase">At Home</span>
              </div>
              <div className="p-2 rounded-xl bg-rose-50/70 dark:bg-rose-950/40 border border-rose-200/60 dark:border-rose-800/60">
                <span className="block text-sm font-black text-rose-900 dark:text-rose-300">{changedLocationCount}</span>
                <span className="text-[9px] font-bold text-rose-700 dark:text-rose-400 uppercase">Moved</span>
              </div>
              <div className="p-2 rounded-xl bg-amber-50/70 dark:bg-amber-950/40 border border-amber-200/60 dark:border-amber-800/60">
                <span className="block text-sm font-black text-amber-800 dark:text-amber-300">{temporaryItemsCount}</span>
                <span className="text-[9px] font-bold text-amber-700 dark:text-amber-400 uppercase">Temp</span>
              </div>
              <div className="p-2 rounded-xl bg-stone-50 dark:bg-[#252B37] border border-stone-200/60 dark:border-stone-700/60">
                <span className="block text-sm font-black text-[#22211E] dark:text-white">{totalRoomsCount}</span>
                <span className="text-[9px] font-bold text-[#737168] dark:text-stone-300 uppercase">Rooms</span>
              </div>
            </div>
          </div>

          {/* Quick Action Footer */}
          <div className="mt-5 pt-3 border-t border-stone-100 dark:border-[#2D3342] flex items-center justify-between">
            <button
              id="summary-view-all-items-btn"
              type="button"
              onClick={() => {
                triggerHaptic('tap');
                setIsLineByLineOpen(true);
                setLineFilter('MISPLACED');
              }}
              className="text-xs font-bold text-blue-700 dark:text-blue-300 hover:text-blue-900 dark:hover:text-blue-100 flex items-center gap-1 cursor-pointer transition-colors"
            >
              <span>{misplacedItemsList.length > 0 ? `Inspect ${misplacedItemsList.length} Misplaced` : 'All in Home Spots'}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
            <button
              id="summary-browse-rooms-btn"
              type="button"
              onClick={() => {
                triggerHaptic('tap');
                setActiveTab('search');
              }}
              className="text-xs font-semibold text-stone-500 dark:text-stone-400 hover:text-stone-800 dark:hover:text-stone-200 cursor-pointer"
            >
              Search All
            </button>
          </div>
        </div>

        {/* =========================================================================
            CARD 2: RECENTLY ADDED ITEMS
           ========================================================================= */}
        <div 
          id="summary-card-recently-added"
          className="bg-white dark:bg-[#1E222A] rounded-3xl border-2 border-emerald-100 dark:border-emerald-950/60 p-5 sm:p-6 shadow-xs hover:border-emerald-300 dark:hover:border-emerald-800 transition-all flex flex-col justify-between"
        >
          <div>
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-black uppercase tracking-wider text-[#2D5A43] dark:text-emerald-300">
                Recently Added
              </span>
              <div className="w-10 h-10 rounded-2xl bg-emerald-50 dark:bg-emerald-950/80 text-[#2D5A43] dark:text-emerald-300 flex items-center justify-center border border-emerald-200 dark:border-emerald-800 shadow-2xs">
                <Sparkles className="w-5 h-5" />
              </div>
            </div>

            <div className="flex items-baseline gap-2">
              <span className="text-3xl sm:text-4xl font-black text-[#22211E] dark:text-white tracking-tight">
                {recentCountInWeek > 0 ? recentCountInWeek : recentlyAddedItems.length}
              </span>
              <span className="text-xs font-bold text-[#737168] dark:text-stone-300">
                {recentCountInWeek > 0 ? 'added this week' : 'latest logged'}
              </span>
            </div>

            {/* Quick Preview List of Most Recent Items */}
            <div className="mt-4 pt-3 border-t border-stone-100 dark:border-[#2D3342] space-y-2">
              {recentlyAddedItems.length > 0 ? (
                recentlyAddedItems.slice(0, 3).map((item) => {
                  const room = database?.rooms.find(r => r.id === item.roomId);
                  const isAway = item.isTemporary || (item.permanentLocationPath && item.permanentLocationPath.length > 0 && item.locationPath.join(' > ') !== item.permanentLocationPath.join(' > '));

                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        triggerHaptic('tap');
                        setSelectedItemId(item.id);
                      }}
                      className="w-full flex items-center justify-between p-2 rounded-xl bg-stone-50/80 dark:bg-[#252B37] hover:bg-emerald-50/60 dark:hover:bg-emerald-950/40 border border-stone-200/60 dark:border-stone-700/60 transition-all text-left group cursor-pointer"
                      title="Tap to view item details"
                    >
                      <div className="truncate pr-2">
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs font-bold text-[#22211E] dark:text-stone-100 group-hover:text-[#2D5A43] dark:group-hover:text-emerald-300 truncate block">
                            {item.name}
                          </span>
                          {isAway && (
                            <span className="text-[9px] font-black px-1.5 py-0.2 rounded bg-amber-100 text-amber-900 border border-amber-300">
                              away
                            </span>
                          )}
                        </div>
                        <span className="text-[11px] text-stone-500 dark:text-stone-400 truncate flex items-center gap-1">
                          <MapPin className="w-2.5 h-2.5 text-stone-400 shrink-0" />
                          {room ? room.name : (item.locationPath?.[0] || 'Unassigned')}
                        </span>
                      </div>
                      <span className="text-[10px] font-semibold text-stone-400 dark:text-stone-400 shrink-0">
                        {getRelativeTime(item.createdAt)}
                      </span>
                    </button>
                  );
                })
              ) : (
                <div className="p-3 text-center rounded-xl bg-stone-50 dark:bg-[#252B37] text-stone-400 text-xs italic">
                  No items added yet.
                </div>
              )}
            </div>
          </div>

          {/* Quick Add Action Footer */}
          <div className="mt-5 pt-3 border-t border-stone-100 dark:border-[#2D3342] flex items-center justify-between">
            <button
              id="summary-quick-add-item-btn"
              type="button"
              onClick={() => {
                triggerHaptic('tap');
                openManualAdd();
              }}
              className="text-xs font-bold text-[#2D5A43] dark:text-emerald-300 hover:text-[#1F3D2E] dark:hover:text-emerald-100 flex items-center gap-1 cursor-pointer transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add New Item</span>
            </button>
            <button
              id="summary-view-history-btn"
              type="button"
              onClick={() => {
                triggerHaptic('tap');
                setActiveTab('history');
              }}
              className="text-xs font-semibold text-stone-500 dark:text-stone-400 hover:text-stone-800 dark:hover:text-stone-200 cursor-pointer"
            >
              Change Log
            </button>
          </div>
        </div>

        {/* =========================================================================
            CARD 3: SECURE VAULT STATUS
           ========================================================================= */}
        <div 
          id="summary-card-secure-vault"
          className={`rounded-3xl border-2 p-5 sm:p-6 shadow-xs transition-all flex flex-col justify-between ${
            isSecureUnlocked 
              ? 'bg-emerald-50/40 dark:bg-emerald-950/20 border-emerald-300 dark:border-emerald-800' 
              : isSecurityConfigured 
                ? 'bg-white dark:bg-[#1E222A] border-rose-100 dark:border-rose-950/60 hover:border-rose-300 dark:hover:border-rose-800' 
                : 'bg-white dark:bg-[#1E222A] border-stone-200 dark:border-stone-700'
          }`}
        >
          <div>
            <div className="flex items-center justify-between mb-3">
              <span className={`text-xs font-black uppercase tracking-wider ${
                isSecureUnlocked ? 'text-emerald-900 dark:text-emerald-300' : 'text-rose-900 dark:text-rose-300'
              }`}>
                Secure Vault
              </span>
              
              <div className={`w-10 h-10 rounded-2xl flex items-center justify-center border shadow-2xs ${
                isSecureUnlocked
                  ? 'bg-emerald-100 dark:bg-emerald-900 text-emerald-800 dark:text-emerald-200 border-emerald-300 dark:border-emerald-700'
                  : isSecurityConfigured
                    ? 'bg-rose-50 dark:bg-rose-950/80 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800'
                    : 'bg-stone-100 dark:bg-stone-800 text-stone-600 dark:text-stone-400 border-stone-200 dark:border-stone-700'
              }`}>
                {isSecureUnlocked ? (
                  <ShieldCheck className="w-5 h-5 text-emerald-600 dark:text-emerald-300" />
                ) : isSecurityConfigured ? (
                  <ShieldAlert className="w-5 h-5 text-rose-600 dark:text-rose-400" />
                ) : (
                  <Shield className="w-5 h-5 text-stone-500" />
                )}
              </div>
            </div>

            {/* Status Headline */}
            <div className="flex items-baseline gap-2">
              <span className="text-3xl sm:text-4xl font-black text-[#22211E] dark:text-white tracking-tight">
                {isSecureUnlocked ? sensitiveItemsCount : '••••'}
              </span>
              <span className="text-xs font-bold text-[#737168] dark:text-stone-300">
                {isSecureUnlocked 
                  ? 'protected items' 
                  : isSecurityConfigured 
                    ? 'items protected' 
                    : 'not setup yet'}
              </span>
            </div>

            {/* Vault Status Banner & Inline Controls */}
            <div className="mt-4 pt-3 border-t border-stone-100 dark:border-[#2D3342] space-y-2">
              {isSecureUnlocked ? (
                <div className="p-3 rounded-2xl bg-emerald-100/70 dark:bg-emerald-900/40 border border-emerald-200 dark:border-emerald-800 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-black text-emerald-900 dark:text-emerald-300 flex items-center gap-1.5">
                      <Unlock className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
                      Vault Unlocked & Active
                    </span>
                    <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-emerald-200/80 dark:bg-emerald-800 text-emerald-900 dark:text-emerald-200">
                      LIVE
                    </span>
                  </div>
                  <p className="text-[11px] text-emerald-800 dark:text-emerald-300">
                    Sensitive valuables and documents are decrypted in memory.
                  </p>
                </div>
              ) : isSecurityConfigured ? (
                <div>
                  {!isInlineUnlocking ? (
                    <div className="p-3 rounded-2xl bg-rose-50/70 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/60 flex items-center justify-between">
                      <div>
                        <span className="text-xs font-black text-rose-950 dark:text-rose-200 flex items-center gap-1.5">
                          <Lock className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400" />
                          PIN Encrypted
                        </span>
                        <p className="text-[11px] text-rose-700 dark:text-rose-300">
                          Hidden from standard voice/search queries.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          triggerHaptic('tap');
                          setIsInlineUnlocking(true);
                        }}
                        className="px-2.5 py-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold transition-all shadow-2xs shrink-0 cursor-pointer"
                      >
                        Unlock
                      </button>
                    </div>
                  ) : (
                    <form onSubmit={handleInlineUnlock} className="p-2.5 rounded-2xl bg-stone-50 dark:bg-[#252B37] border border-stone-200 dark:border-stone-700 space-y-2">
                      <div className="flex items-center gap-1.5">
                        <input
                          type="password"
                          inputMode="numeric"
                          maxLength={6}
                          placeholder="Enter PIN"
                          value={pinInput}
                          onChange={(e) => {
                            setPinInput(e.target.value);
                            setInlineUnlockError(null);
                          }}
                          className="flex-1 px-2.5 py-1.5 bg-white dark:bg-[#1E222A] border border-stone-300 dark:border-stone-600 rounded-xl text-xs font-mono text-[#22211E] dark:text-white focus:outline-none focus:ring-2 focus:ring-rose-500"
                          autoFocus
                        />
                        <button
                          type="submit"
                          disabled={isSubmittingPin || !pinInput}
                          className="px-3 py-1.5 bg-rose-600 text-white font-bold text-xs rounded-xl hover:bg-rose-700 disabled:opacity-50 transition-all cursor-pointer"
                        >
                          {isSubmittingPin ? '...' : 'OK'}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setIsInlineUnlocking(false);
                            setPinInput('');
                            setInlineUnlockError(null);
                          }}
                          className="px-2 py-1.5 text-stone-500 hover:text-stone-800 text-xs font-semibold"
                        >
                          Cancel
                        </button>
                      </div>
                      {inlineUnlockError && (
                        <p className="text-[11px] font-bold text-rose-600 flex items-center gap-1">
                          <AlertCircle className="w-3 h-3" />
                          {inlineUnlockError}
                        </p>
                      )}
                    </form>
                  )}
                </div>
              ) : (
                <div className="p-3 rounded-2xl bg-stone-50 dark:bg-[#252B37] border border-stone-200 dark:border-stone-700">
                  <span className="text-xs font-bold text-stone-700 dark:text-stone-300 block">
                    No Security PIN Configured
                  </span>
                  <p className="text-[11px] text-stone-500 dark:text-stone-400">
                    Set up a PIN to protect sensitive items like passports & cash.
                  </p>
                </div>
              )}
            </div>
          </div>

          {/* Quick Action Footer */}
          <div className="mt-5 pt-3 border-t border-stone-100 dark:border-[#2D3342] flex items-center justify-between">
            {isSecureUnlocked ? (
              <>
                <button
                  id="summary-lock-vault-btn"
                  type="button"
                  onClick={handleLockVault}
                  className="text-xs font-bold text-rose-600 dark:text-rose-400 hover:text-rose-800 dark:hover:text-rose-200 flex items-center gap-1 cursor-pointer transition-colors"
                >
                  <Lock className="w-3.5 h-3.5" />
                  <span>Lock Vault Now</span>
                </button>
                <button
                  id="summary-view-vault-btn"
                  type="button"
                  onClick={() => {
                    triggerHaptic('tap');
                    setActiveTab('secure');
                  }}
                  className="text-xs font-bold text-[#2D5A43] dark:text-emerald-300 hover:underline cursor-pointer"
                >
                  Inspect Vault
                </button>
              </>
            ) : isSecurityConfigured ? (
              <>
                <button
                  id="summary-open-secure-tab-btn"
                  type="button"
                  onClick={() => {
                    triggerHaptic('tap');
                    setActiveTab('secure');
                  }}
                  className="text-xs font-bold text-rose-700 dark:text-rose-300 hover:text-rose-900 dark:hover:text-rose-100 flex items-center gap-1 cursor-pointer transition-colors"
                >
                  <KeyRound className="w-3.5 h-3.5" />
                  <span>Open Vault Manager</span>
                </button>
                <span className="text-[11px] text-stone-400">Protected</span>
              </>
            ) : (
              <button
                id="summary-setup-pin-btn"
                type="button"
                onClick={() => {
                  triggerHaptic('tap');
                  setActiveTab('secure');
                }}
                className="text-xs font-bold text-blue-700 dark:text-blue-300 hover:text-blue-900 dark:hover:text-blue-100 flex items-center gap-1 cursor-pointer transition-colors"
              >
                <span>Set Up Security PIN</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

      </div>

      {/* =========================================================================
          LINE-BY-LINE INTERPRETATION DRAWER / REPORT
          Provides line-by-line item analysis, permanent home vs current spot,
          and single-click restoration actions.
         ========================================================================= */}
      {isLineByLineOpen && (
        <div 
          id="dashboard-line-by-line-panel"
          className="bg-white dark:bg-[#1E222A] rounded-3xl border-2 border-stone-200 dark:border-[#2D3342] p-5 sm:p-6 shadow-sm space-y-4 animate-in fade-in slide-in-from-top-2 duration-200"
        >
          {/* Header & Batch Action Bar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-stone-100 dark:border-[#2D3342]">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <Compass className="w-5 h-5 text-[#2D5A43] dark:text-emerald-400" />
                <h3 className="text-base sm:text-lg font-black text-[#22211E] dark:text-white">
                  Line-by-Line Organization Analysis
                </h3>
              </div>
              <p className="text-xs text-[#737168] dark:text-stone-300">
                Inspect where each item belongs permanently vs. where it is currently placed.
              </p>
            </div>

            {/* Filter Tabs & Restore All Button */}
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center bg-stone-100 dark:bg-stone-800 p-1 rounded-xl border border-stone-200 dark:border-stone-700 text-xs font-bold">
                <button
                  type="button"
                  onClick={() => setLineFilter('MISPLACED')}
                  className={`px-2.5 py-1 rounded-lg transition-all ${
                    lineFilter === 'MISPLACED'
                      ? 'bg-white dark:bg-[#1E222A] text-rose-900 dark:text-rose-300 shadow-2xs'
                      : 'text-stone-600 dark:text-stone-400 hover:text-stone-900'
                  }`}
                >
                  Misplaced ({misplacedItemsList.length})
                </button>
                <button
                  type="button"
                  onClick={() => setLineFilter('ALL')}
                  className={`px-2.5 py-1 rounded-lg transition-all ${
                    lineFilter === 'ALL'
                      ? 'bg-white dark:bg-[#1E222A] text-blue-900 dark:text-blue-300 shadow-2xs'
                      : 'text-stone-600 dark:text-stone-400 hover:text-stone-900'
                  }`}
                >
                  All Items ({itemsWithStatus.length})
                </button>
                <button
                  type="button"
                  onClick={() => setLineFilter('TEMPORARY')}
                  className={`px-2.5 py-1 rounded-lg transition-all ${
                    lineFilter === 'TEMPORARY'
                      ? 'bg-white dark:bg-[#1E222A] text-amber-900 dark:text-amber-300 shadow-2xs'
                      : 'text-stone-600 dark:text-stone-400 hover:text-stone-900'
                  }`}
                >
                  Temp ({temporaryItemsCount})
                </button>
              </div>

              {misplacedItemsList.length > 0 && (
                <button
                  type="button"
                  onClick={handleReturnAllMisplaced}
                  disabled={isRestoringAll}
                  className="px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-[#2D5A43] to-[#1F3D2E] text-white text-xs font-black hover:from-[#234634] hover:to-[#172E23] flex items-center gap-1.5 shadow-2xs transition-all cursor-pointer disabled:opacity-50"
                  title="Return all misplaced items back to their permanent homes in 1 click"
                >
                  <RotateCcw className={`w-3.5 h-3.5 ${isRestoringAll ? 'animate-spin' : ''}`} />
                  <span>{isRestoringAll ? 'Returning...' : `Put All ${misplacedItemsList.length} Back`}</span>
                </button>
              )}
            </div>
          </div>

          {/* Line-by-Line Item Rows */}
          <div className="space-y-2.5 max-h-96 overflow-y-auto pr-1">
            {filteredLineItems.length > 0 ? (
              filteredLineItems.map(({ item, status, currentLocation, permanentHome, hasDifferentHome }) => {
                const isRestoring = restoringItemId === item.id;

                return (
                  <div 
                    key={item.id}
                    className={`p-3 sm:p-3.5 rounded-2xl border transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                      status === 'AT_HOME'
                        ? 'bg-emerald-50/40 dark:bg-emerald-950/20 border-emerald-200/80 dark:border-emerald-800/60'
                        : status === 'TEMPORARY'
                          ? 'bg-amber-50/50 dark:bg-amber-950/20 border-amber-200/80 dark:border-amber-800/60'
                          : status === 'UNPLACED'
                            ? 'bg-purple-50/50 dark:bg-purple-950/20 border-purple-200/80 dark:border-purple-800/60'
                            : 'bg-rose-50/40 dark:bg-rose-950/20 border-rose-200/80 dark:border-rose-800/60'
                    }`}
                  >
                    {/* Item Info & Location Breadcrumbs */}
                    <div className="space-y-1.5 flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <button
                          type="button"
                          onClick={() => {
                            triggerHaptic('tap');
                            setSelectedItemId(item.id);
                          }}
                          className="font-black text-sm text-[#22211E] dark:text-white hover:text-[#2D5A43] dark:hover:text-emerald-300 transition-colors text-left cursor-pointer flex items-center gap-1.5"
                        >
                          <span>{item.name}</span>
                          {item.quantity && item.quantity > 1 && (
                            <span className="text-[10px] font-bold px-1.5 py-0.2 rounded bg-stone-200 dark:bg-stone-700 text-stone-800 dark:text-stone-200">
                              x{item.quantity}
                            </span>
                          )}
                        </button>

                        {/* Status Pill */}
                        <span className={`text-[10px] uppercase font-black px-2 py-0.5 rounded-full border ${
                          status === 'AT_HOME' 
                            ? 'bg-emerald-100 text-emerald-900 border-emerald-300 dark:bg-emerald-900/60 dark:text-emerald-200' 
                            : status === 'TEMPORARY'
                              ? 'bg-amber-100 text-amber-900 border-amber-300 dark:bg-amber-900/60 dark:text-amber-200'
                              : status === 'UNPLACED'
                                ? 'bg-purple-100 text-purple-900 border-purple-300 dark:bg-purple-900/60 dark:text-purple-200'
                                : 'bg-rose-100 text-rose-900 border-rose-300 dark:bg-rose-900/60 dark:text-rose-200'
                        }`}>
                          {status.replace('_', ' ')}
                        </span>

                        {item.sensitivity === 'SENSITIVE' && (
                          <span className="text-[10px] font-black px-1.5 py-0.5 rounded bg-rose-200 text-rose-950 flex items-center gap-0.5">
                            <Shield className="w-2.5 h-2.5" />
                            Vault
                          </span>
                        )}
                      </div>

                      {/* Line-by-Line Breakdown: Current vs Permanent Home */}
                      <div className="flex flex-wrap items-center gap-y-1 gap-x-3 text-xs font-semibold">
                        <div className="flex items-center gap-1 text-stone-700 dark:text-stone-300">
                          <MapPin className="w-3.5 h-3.5 text-stone-400 shrink-0" />
                          <span className="text-stone-500 text-[11px]">Current:</span>
                          <span className="font-bold text-[#22211E] dark:text-white">{currentLocation}</span>
                        </div>

                        {hasDifferentHome && (
                          <div className="flex items-center gap-1 text-stone-600 dark:text-stone-400">
                            <Home className="w-3.5 h-3.5 text-[#2D5A43] dark:text-emerald-400 shrink-0" />
                            <span className="text-stone-500 text-[11px]">Permanent Home:</span>
                            <span className="font-bold text-[#2D5A43] dark:text-emerald-300">{permanentHome}</span>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Action Controls for This Line */}
                    <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                      {hasDifferentHome ? (
                        <>
                          <button
                            type="button"
                            onClick={() => handleRestoreItem(item.id, item.name)}
                            disabled={isRestoring}
                            className="px-2.5 py-1.5 rounded-xl bg-[#2D5A43] hover:bg-[#234634] text-white text-xs font-black flex items-center gap-1 shadow-2xs transition-all cursor-pointer disabled:opacity-50"
                            title="Put back in its permanent home spot"
                          >
                            <RotateCcw className={`w-3 h-3 ${isRestoring ? 'animate-spin' : ''}`} />
                            <span>Put Back</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => handleSetCurrentAsPermanent(item)}
                            disabled={isRestoring}
                            className="px-2.5 py-1.5 rounded-xl bg-white dark:bg-stone-800 hover:bg-stone-100 dark:hover:bg-stone-700 text-stone-700 dark:text-stone-300 border border-stone-300 dark:border-stone-600 text-xs font-bold transition-all cursor-pointer"
                            title="Keep here permanently as new home"
                          >
                            <span>Keep Here</span>
                          </button>
                        </>
                      ) : (
                        <div className="flex items-center gap-1 text-emerald-700 dark:text-emerald-400 text-xs font-bold px-2 py-1 bg-emerald-100/60 dark:bg-emerald-950/40 rounded-xl">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                          <span>In place</span>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })
            ) : (
              <div className="p-6 text-center rounded-2xl bg-stone-50 dark:bg-[#252B37] border border-stone-200 dark:border-stone-700 space-y-1">
                <CheckCircle2 className="w-8 h-8 text-emerald-600 dark:text-emerald-400 mx-auto" />
                <p className="text-sm font-black text-[#22211E] dark:text-white">
                  {lineFilter === 'MISPLACED' ? 'All items are currently in their proper home spots!' : 'No items match this filter.'}
                </p>
                <p className="text-xs text-stone-500">
                  Home organization is 100% synchronized.
                </p>
              </div>
            )}
          </div>
        </div>
      )}

    </section>
  );
};

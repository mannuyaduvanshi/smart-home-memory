/**
 * Smart Home Memory - Top Header Component
 * Matches the layout from the design mockup:
 * - Brand Logo & Subtitle: "Home Memory" • "Your home remembers where everything is."
 * - Theme Switcher Pill (Sun / Moon) + Settings Gear Button
 * - Top Quick Segment Navigation: [Dashboard, 2D View, Secure Vault, Activity, Moved & Home, Rooms]
 */

import React from 'react';
import { 
  Home, 
  LayoutGrid, 
  Shield, 
  ShieldCheck, 
  Zap, 
  Settings, 
  Sun, 
  Moon, 
  Clock, 
  Layers,
  Languages 
} from 'lucide-react';
import { useHome } from '../context/HomeContext';
import { ActiveTab } from '../types';

export const Header: React.FC = () => {
  const { 
    activeTab, 
    setActiveTab, 
    isSecureUnlocked, 
    resolvedTheme, 
    toggleTheme, 
    triggerHaptic,
    language,
    setLanguage,
    summary 
  } = useHome();

  const navItems: Array<{ id: ActiveTab; label: string; icon: React.ReactNode; badge?: number }> = [
    { id: 'home', label: 'Dashboard', icon: <Home className="w-4 h-4" /> },
    { id: 'floorplan', label: '2D View', icon: <LayoutGrid className="w-4 h-4" /> },
    { 
      id: 'secure', 
      label: 'Secure Vault', 
      icon: isSecureUnlocked ? <ShieldCheck className="w-4 h-4 text-emerald-400" /> : <Shield className="w-4 h-4" />,
      badge: summary?.sensitiveItemCount
    },
    { id: 'history', label: 'Activity', icon: <Zap className="w-4 h-4" /> },
    { 
      id: 'moved', 
      label: 'Moved & Home', 
      icon: <Clock className="w-4 h-4" />,
      badge: summary?.changedLocationCount || summary?.temporaryItemCount
    },
    { id: 'rooms', label: 'Rooms', icon: <Layers className="w-4 h-4" />, badge: summary?.roomCount }
  ];

  return (
    <header className="sticky top-0 z-40 bg-[#F8F9FB]/95 dark:bg-[#0B0E14]/95 backdrop-blur-md border-b border-slate-200/80 dark:border-[#1E2532] shadow-2xs transition-colors">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 pt-3.5 pb-2.5 space-y-3">
        
        {/* ROW 1: Logo & Brand + Theme Toggle + Settings */}
        <div className="flex items-center justify-between">
          
          {/* Logo & Title */}
          <div 
            id="header-brand-btn"
            className="flex items-center gap-3 cursor-pointer group"
            onClick={() => {
              triggerHaptic('tap');
              setActiveTab('home');
            }}
          >
            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl border-2 border-slate-900 dark:border-slate-100 flex items-center justify-center text-slate-900 dark:text-slate-100 group-hover:scale-105 transition-all">
              <Home className="w-5 h-5 sm:w-5.5 sm:h-5.5 stroke-[2.2]" />
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white tracking-tight leading-tight">
                Home Memory
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">
                Your home remembers where everything is.
              </p>
            </div>
          </div>

          {/* Right Controls: Language Switcher, Theme Capsule Switcher & Settings Icon Button */}
          <div className="flex items-center gap-2 sm:gap-2.5">
            
            {/* Language Switch Button */}
            <button
              id="header-language-switch-btn"
              onClick={() => {
                triggerHaptic('tap');
                const nextLang = language === 'en' ? 'hi' : 'en';
                setLanguage(nextLang);
              }}
              title={`Switch Language (Current: ${language === 'hi' ? 'Hindi' : 'English'})`}
              className="h-10 px-3 rounded-2xl bg-white dark:bg-[#151922] border border-slate-200 dark:border-[#242D3D] hover:bg-slate-50 dark:hover:bg-[#1C2230] text-slate-800 dark:text-slate-200 flex items-center gap-1.5 transition-all cursor-pointer shadow-2xs active:scale-95 text-xs font-bold"
            >
              <Languages className="w-4 h-4 text-indigo-500 dark:text-indigo-400" />
              <span>{language === 'hi' ? 'हिन्दी' : 'English'}</span>
              <span className="text-[10px] px-1.5 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 font-mono font-bold uppercase">
                {language}
              </span>
            </button>

            {/* Theme Capsule Switcher */}
            <div 
              onClick={() => {
                triggerHaptic('tap');
                toggleTheme();
              }}
              className="bg-white dark:bg-[#151922] p-1 rounded-full border border-slate-200 dark:border-[#242D3D] shadow-2xs flex items-center gap-1 cursor-pointer transition-all hover:border-slate-300"
              title="Toggle Light / Dark Mode"
            >
              <div className={`p-1.5 rounded-full transition-all ${
                resolvedTheme !== 'dark' 
                  ? 'text-amber-500 bg-amber-50 shadow-xs' 
                  : 'text-slate-400 hover:text-slate-200'
              }`}>
                <Sun className="w-4 h-4" />
              </div>
              <div className={`p-1.5 rounded-full transition-all ${
                resolvedTheme === 'dark' 
                  ? 'text-white bg-[#0F172A] shadow-xs' 
                  : 'text-slate-400 hover:text-slate-600'
              }`}>
                <Moon className="w-4 h-4" />
              </div>
            </div>

            {/* Settings Button */}
            <button
              id="header-settings-btn"
              onClick={() => {
                triggerHaptic('tap');
                setActiveTab('settings');
              }}
              title="Settings & Diagnostics"
              className="w-10 h-10 rounded-2xl bg-white dark:bg-[#151922] border border-slate-200 dark:border-[#242D3D] hover:bg-slate-50 dark:hover:bg-[#1C2230] text-slate-700 dark:text-slate-300 flex items-center justify-center transition-all cursor-pointer shadow-2xs active:scale-95"
            >
              <Settings className="w-5 h-5" />
            </button>

          </div>

        </div>

        {/* ROW 2: Top Quick Navigation Pill Bar */}
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar py-1">
          {navItems.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                id={`top-pill-${item.id}`}
                onClick={() => {
                  triggerHaptic('tap');
                  setActiveTab(item.id);
                }}
                className={`flex items-center gap-2 px-4 py-2 rounded-2xl font-bold text-xs sm:text-sm whitespace-nowrap transition-all shrink-0 cursor-pointer shadow-2xs border ${
                  isActive
                    ? 'bg-[#0B192C] dark:bg-[#1E293B] text-white border-transparent shadow-sm scale-[1.02]'
                    : 'bg-white dark:bg-[#151922] text-slate-700 dark:text-slate-300 border-slate-200 dark:border-[#242D3D] hover:bg-slate-50 dark:hover:bg-[#1C2230]'
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
                {typeof item.badge === 'number' && item.badge > 0 && (
                  <span className={`text-[10px] font-black px-1.5 py-0.2 rounded-full ${
                    isActive ? 'bg-white/20 text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                  }`}>
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>

      </div>
    </header>
  );
};

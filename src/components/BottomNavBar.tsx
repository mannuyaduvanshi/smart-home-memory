/**
 * Smart Home Memory - Fixed Bottom Navigation Bar
 * Matches the layout from the mockup:
 * [Home, 2D View, Vault, Activity, Settings]
 */

import React from 'react';
import { Home, LayoutGrid, Shield, Zap, Settings, ShieldCheck } from 'lucide-react';
import { useHome } from '../context/HomeContext';
import { ActiveTab } from '../types';

export const BottomNavBar: React.FC = () => {
  const { activeTab, setActiveTab, isSecureUnlocked, triggerHaptic } = useHome();

  const tabs: Array<{ id: ActiveTab; label: string; icon: React.ReactNode }> = [
    { id: 'home', label: 'Home', icon: <Home className="w-5 h-5" /> },
    { id: 'floorplan', label: '2D View', icon: <LayoutGrid className="w-5 h-5" /> },
    { 
      id: 'secure', 
      label: 'Vault', 
      icon: isSecureUnlocked ? <ShieldCheck className="w-5 h-5 text-emerald-500" /> : <Shield className="w-5 h-5" /> 
    },
    { id: 'history', label: 'Activity', icon: <Zap className="w-5 h-5" /> },
    { id: 'settings', label: 'Settings', icon: <Settings className="w-5 h-5" /> }
  ];

  return (
    <nav className="fixed bottom-0 left-0 right-0 z-40 bg-white/95 dark:bg-[#0E121A]/95 backdrop-blur-lg border-t border-slate-200/80 dark:border-[#1E2532] shadow-lg py-2 transition-colors">
      <div className="max-w-md mx-auto px-4 flex items-center justify-around">
        {tabs.map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              id={`bottom-nav-${tab.id}`}
              onClick={() => {
                triggerHaptic('tap');
                setActiveTab(tab.id);
              }}
              className={`flex flex-col items-center justify-center py-1.5 px-3.5 rounded-2xl transition-all cursor-pointer ${
                isActive
                  ? 'bg-[#0B192C] dark:bg-[#1E293B] text-white shadow-sm'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <div className="mb-0.5">{tab.icon}</div>
              <span className="text-[11px] font-bold tracking-tight">{tab.label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};

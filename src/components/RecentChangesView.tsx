/**
 * Smart Home Memory - Activity & History Audit Log View
 */

import React, { useState } from 'react';
import { History, RotateCcw, Filter, Package, ArrowRight, User, Mic, FileText, CheckCircle2, TrendingUp, List } from 'lucide-react';
import { useHome } from '../context/HomeContext';
import { ChangeType, ChangeSource } from '../types';
import { Heading3DIcon } from './Heading3DIcon';
import { ItemMobilityChart } from './ItemMobilityChart';

export const RecentChangesView: React.FC = () => {
  const { database, undo, lastUndoMessage, setSelectedItemId } = useHome();
  const [activeTab, setActiveTab] = useState<'log' | 'mobility'>('log');
  const [selectedType, setSelectedType] = useState<string>('ALL');
  const [selectedSource, setSelectedSource] = useState<string>('ALL');

  const history = database?.history || [];

  const filtered = history.filter(h => {
    if (h.isSensitive) return false;
    if (selectedType !== 'ALL' && h.changeType !== selectedType) return false;
    if (selectedSource !== 'ALL' && h.source !== selectedSource) return false;
    return true;
  });

  return (
    <div className="space-y-6 max-w-5xl mx-auto pb-12">
      
      {/* Header */}
      <div className="bg-white dark:bg-[#1E222A] rounded-3xl p-5 sm:p-6 border-2 border-stone-200 dark:border-[#2D3342] shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <Heading3DIcon 
            icon={<History className="w-7 h-7" />} 
            variant="purple" 
            size="md" 
          />
          <div>
            <h2 className="text-2xl sm:text-3xl font-black text-[#22211E] dark:text-white tracking-tight">Household Activity Log</h2>
            <p className="text-sm sm:text-base text-[#54524B] dark:text-stone-300 mt-1 font-medium">
              Immutable audit trail of all items created, relocated, restored, or removed
            </p>
          </div>
        </div>

        {/* Undo Button */}
        <button
          onClick={undo}
          className="px-5 py-3 bg-gradient-to-r from-purple-700 to-indigo-800 text-white rounded-2xl font-black hover:from-purple-800 hover:to-indigo-900 transition-all text-xs sm:text-sm flex items-center gap-2 shadow-md cursor-pointer active:scale-95 self-start sm:self-auto"
        >
          <RotateCcw className="w-4 h-4" />
          <span>Undo Last Action</span>
        </button>
      </div>

      {lastUndoMessage && (
        <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3.5 text-xs text-emerald-900 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{lastUndoMessage}</span>
        </div>
      )}

      {/* Mode Sub-Tabs */}
      <div className="flex items-center gap-2 p-1.5 bg-stone-100 dark:bg-[#181B22] rounded-2xl border border-stone-200 dark:border-[#2D3342] w-fit">
        <button
          onClick={() => setActiveTab('log')}
          className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-black transition-all flex items-center gap-2 cursor-pointer ${
            activeTab === 'log'
              ? 'bg-white dark:bg-[#2A303C] text-stone-900 dark:text-white shadow-2xs'
              : 'text-stone-500 hover:text-stone-900 dark:hover:text-white'
          }`}
        >
          <List className="w-4 h-4" />
          <span>Audit Trail Feed ({history.length})</span>
        </button>

        <button
          onClick={() => setActiveTab('mobility')}
          className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-black transition-all flex items-center gap-2 cursor-pointer ${
            activeTab === 'mobility'
              ? 'bg-white dark:bg-[#2A303C] text-stone-900 dark:text-white shadow-2xs'
              : 'text-stone-500 hover:text-stone-900 dark:hover:text-white'
          }`}
        >
          <TrendingUp className="w-4 h-4 text-rose-500" />
          <span>D3 Movement Frequency & Mobility</span>
        </button>
      </div>

      {activeTab === 'mobility' && (
        <ItemMobilityChart />
      )}

      {activeTab === 'log' && (
        <>
          {/* Filter Tabs */}
          <div className="flex flex-wrap items-center gap-2 p-1.5 bg-white border border-[#E8E6DF] rounded-xl text-xs">
            <span className="font-semibold text-stone-400 pl-2 pr-1">Filter Type:</span>
            {['ALL', 'MOVED', 'TEMPORARY_MOVE', 'RESTORED', 'CREATED', 'DELETED'].map((type) => (
              <button
                key={type}
                onClick={() => setSelectedType(type)}
                className={`px-2.5 py-1 rounded-lg font-medium transition-all ${
                  selectedType === type
                    ? 'bg-[#2D5A43] text-white'
                    : 'text-stone-600 hover:bg-stone-100'
                }`}
              >
                {type.replace('_', ' ')}
              </button>
            ))}

            <div className="h-4 w-[1px] bg-stone-200 mx-2 hidden sm:block" />

            <span className="font-semibold text-stone-400 pl-2 pr-1 hidden sm:inline">Source:</span>
            {['ALL', 'VOICE', 'TEXT', 'MANUAL'].map((src) => (
              <button
                key={src}
                onClick={() => setSelectedSource(src)}
                className={`px-2.5 py-1 rounded-lg font-medium transition-all ${
                  selectedSource === src
                    ? 'bg-stone-800 text-white'
                    : 'text-stone-600 hover:bg-stone-100'
                }`}
              >
                {src}
              </button>
            ))}
          </div>

      {/* History List */}
      {filtered.length === 0 ? (
        <div className="text-center py-16 px-6 bg-white rounded-3xl border border-[#E8E6DF] space-y-3">
          <History className="w-12 h-12 text-stone-300 mx-auto" />
          <p className="text-sm font-bold text-stone-700">No activity matching filter.</p>
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-[#E8E6DF] divide-y divide-stone-100 overflow-hidden shadow-2xs">
          {filtered.map((record) => (
            <div key={record.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-stone-50/60 transition-colors">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span 
                    onClick={() => setSelectedItemId(record.itemId)}
                    className="font-bold text-sm text-[#22211E] hover:text-[#2D5A43] cursor-pointer"
                  >
                    {record.itemName}
                  </span>

                  <span className={`text-[10px] uppercase font-bold px-2 py-0.5 rounded-full ${
                    record.changeType === 'CREATED' ? 'bg-emerald-100 text-emerald-800' :
                    record.changeType === 'MOVED' ? 'bg-blue-100 text-blue-800' :
                    record.changeType === 'TEMPORARY_MOVE' ? 'bg-amber-100 text-amber-900' :
                    record.changeType === 'RESTORED' ? 'bg-purple-100 text-purple-800' :
                    record.changeType === 'DELETED' ? 'bg-red-100 text-red-800' :
                    'bg-stone-100 text-stone-700'
                  }`}>
                    {record.changeType.replace('_', ' ')}
                  </span>

                  <span className="text-[10px] px-1.5 py-0.2 bg-stone-100 text-stone-600 rounded flex items-center gap-1">
                    {record.source === 'VOICE' ? <Mic className="w-2.5 h-2.5" /> : <FileText className="w-2.5 h-2.5" />}
                    <span>{record.source}</span>
                  </span>
                </div>

                <p className="text-xs text-stone-600">
                  {record.oldLocationPath && record.oldLocationPath.length > 0 && (
                    <span className="text-stone-400 line-through mr-1.5">{record.oldLocationPath.join(' → ')}</span>
                  )}
                  {record.oldLocationPath && record.oldLocationPath.length > 0 && <span>➔ </span>}
                  <span className="font-semibold text-stone-800">
                    {record.newLocationPath?.join(' → ') || record.details}
                  </span>
                </p>
              </div>

              <div className="flex sm:flex-col items-center sm:items-end justify-between text-xs text-stone-400 shrink-0">
                <span>{new Date(record.timestamp).toLocaleString()}</span>
                {record.reversible && (
                  <button
                    onClick={undo}
                    className="text-[#2D5A43] font-bold hover:underline mt-0.5 flex items-center gap-1"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Undo</span>
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
        </>
      )}

    </div>
  );
};

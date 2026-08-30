/**
 * Smart Home Memory - Item Details Sheet & Relocation Modal
 */

import React, { useState } from 'react';
import { 
  X, 
  Package, 
  MapPin, 
  Clock, 
  RotateCcw, 
  MoveRight, 
  Trash2, 
  Edit2,
  Edit3, 
  Shield, 
  ShieldCheck, 
  History, 
  Check, 
  AlertCircle,
  QrCode,
  FileText
} from 'lucide-react';
import { useHome } from '../context/HomeContext';
import { api } from '../services/api';
import { Heading3DIcon } from './Heading3DIcon';

export const ItemDetailsModal: React.FC = () => {
  const { 
    database, 
    selectedItemId, 
    setSelectedItemId, 
    refreshData, 
    showAlert,
    isSecureUnlocked,
    setActiveTab,
    openQRModal
  } = useHome();

  const [isMoving, setIsMoving] = useState(false);
  const [isTemporaryMove, setIsTemporaryMove] = useState(false);
  const [targetRoomName, setTargetRoomName] = useState('');
  const [targetStoragePath, setTargetStoragePath] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [isEditingName, setIsEditingName] = useState(false);
  const [editedName, setEditedName] = useState('');
  const [isConfirmingDelete, setIsConfirmingDelete] = useState(false);

  if (!selectedItemId || !database) return null;

  const item = database.items.find(i => i.id === selectedItemId);
  if (!item) return null;

  const room = database.rooms.find(r => r.id === item.roomId);
  const itemHistory = database.history.filter(h => h.itemId === item.id);

  const handleSaveRename = async () => {
    if (!editedName.trim() || editedName.trim() === item.name) {
      setIsEditingName(false);
      return;
    }
    try {
      setIsSaving(true);
      await api.updateItem(item.id, { name: editedName.trim() });
      showAlert('success', `Renamed item to "${editedName.trim()}".`);
      setIsEditingName(false);
      await refreshData();
    } catch (err: any) {
      showAlert('error', err.message || 'Failed to rename item.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleRestoreLocation = async () => {
    try {
      setIsSaving(true);
      await api.restoreItem(item.id);
      showAlert('success', `Restored ${item.name} back to permanent location.`);
      await refreshData();
    } catch (err: any) {
      showAlert('error', err.message || 'Failed to restore item.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleExecuteMove = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetRoomName.trim()) {
      showAlert('error', 'Please select or enter a target room.');
      return;
    }

    const segments = targetStoragePath.split(/[,→>]/).map(s => s.trim()).filter(Boolean);

    try {
      setIsSaving(true);
      await api.moveItem(item.id, targetRoomName.trim(), segments, isTemporaryMove);
      showAlert('success', `${isTemporaryMove ? 'Temporarily moved' : 'Moved'} ${item.name}.`);
      setIsMoving(false);
      await refreshData();
    } catch (err: any) {
      showAlert('error', err.message || 'Failed to move item.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteItem = async () => {
    try {
      setIsSaving(true);
      await api.deleteItem(item.id);
      showAlert('success', `Deleted ${item.name}.`);
      setSelectedItemId(null);
      await refreshData();
    } catch (err: any) {
      showAlert('error', err.message || 'Failed to delete item.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm">
      <div 
        className="bg-white border border-[#E8E6DF] rounded-2xl w-full max-w-lg overflow-hidden shadow-2xl flex flex-col max-h-[90vh] animate-in fade-in zoom-in-95 duration-200"
        role="dialog"
      >
        {/* Header */}
        <div className="flex items-center justify-between p-5 sm:p-6 border-b-2 border-stone-200 dark:border-[#2D3342] bg-stone-50 dark:bg-[#1E222A]">
          <div className="flex items-center gap-3.5 flex-1 min-w-0 pr-2">
            <Heading3DIcon 
              icon={<Package className="w-6 h-6" />} 
              variant={item.isTemporary ? 'amber' : 'emerald'} 
              size="md" 
            />
            <div className="flex-1 min-w-0">
              {isEditingName ? (
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={editedName}
                    onChange={(e) => setEditedName(e.target.value)}
                    className="px-3 py-1.5 text-base sm:text-lg font-bold border-2 rounded-xl bg-white outline-none focus:border-[#2D5A43] w-full"
                    autoFocus
                    placeholder="Enter item name..."
                  />
                  <button
                    onClick={handleSaveRename}
                    disabled={isSaving}
                    className="px-3 py-1.5 bg-[#2D5A43] text-white rounded-xl text-xs sm:text-sm font-black cursor-pointer shadow-2xs shrink-0"
                  >
                    Save
                  </button>
                  <button
                    onClick={() => setIsEditingName(false)}
                    className="px-3 py-1.5 bg-stone-200 text-stone-800 rounded-xl text-xs sm:text-sm font-bold cursor-pointer shrink-0"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="text-xl sm:text-2xl font-black text-[#22211E] dark:text-white tracking-tight truncate">{item.name}</h2>
                  <button
                    onClick={() => {
                      setEditedName(item.name);
                      setIsEditingName(true);
                    }}
                    className="p-1.5 text-stone-400 hover:text-stone-800 hover:bg-stone-200 rounded-lg transition-colors cursor-pointer"
                    title="Rename this item"
                  >
                    <Edit2 className="w-4 h-4" />
                  </button>
                </div>
              )}
              <p className="text-xs sm:text-sm text-[#54524B] dark:text-stone-300 font-semibold">
                {item.quantity && item.quantity > 1 ? `Quantity: ${item.quantity} • ` : ''}
                Added {new Date(item.createdAt).toLocaleDateString()}
              </p>
            </div>
          </div>

          <button
            onClick={() => setSelectedItemId(null)}
            className="p-2.5 text-stone-400 hover:text-stone-800 hover:bg-stone-200/60 rounded-xl transition-all cursor-pointer shrink-0"
          >
            <X className="w-6 h-6" />
          </button>
        </div>

        {/* Content */}
        <div className="p-5 sm:p-6 overflow-y-auto space-y-6 flex-1">

          {/* Current Location & Permanent Spot Card */}
          <div className="bg-white dark:bg-[#1A1D23] p-4 sm:p-5 rounded-2xl border-2 border-stone-200 dark:border-[#2D3342] space-y-3.5 shadow-2xs">
            <div className="flex items-center justify-between">
              <span className="text-xs font-black text-[#737168] dark:text-stone-400 uppercase tracking-wider">CURRENT LOCATION</span>
              {item.isTemporary ? (
                <span className="text-xs px-2.5 py-1 rounded-full font-black bg-amber-100 dark:bg-amber-950/70 text-amber-900 dark:text-amber-300 border border-amber-300 dark:border-amber-700">
                  TEMPORARY PLACEMENT
                </span>
              ) : item.permanentLocationPath && item.permanentLocationPath.join(' > ').toLowerCase() !== item.locationPath.join(' > ').toLowerCase() ? (
                <span className="text-xs px-2.5 py-1 rounded-full font-black bg-blue-100 dark:bg-blue-950/70 text-blue-900 dark:text-blue-300 border border-blue-300 dark:border-blue-700">
                  MOVED AWAY
                </span>
              ) : (
                <span className="text-xs px-2.5 py-1 rounded-full font-black bg-emerald-100 dark:bg-emerald-950/70 text-emerald-900 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-700">
                  IN PERMANENT SPOT
                </span>
              )}
            </div>

            <div className="flex items-center gap-2.5 text-base sm:text-lg font-black text-[#22211E] dark:text-white">
              <MapPin className="w-5 h-5 text-[#2D5A43] dark:text-emerald-400 shrink-0" />
              <span>{item.locationPath.join(' → ')}</span>
            </div>

            {/* Permanent Location Details & Quick Actions */}
            <div className="pt-3 border-t-2 border-stone-100 dark:border-[#282E3A] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="text-xs sm:text-sm text-stone-600 dark:text-stone-300 font-medium">
                <span className="font-bold text-stone-800 dark:text-white">Permanent Home: </span>
                <span>{item.permanentLocationPath?.join(' → ') || 'Initial Location'}</span>
              </div>
              
              <div className="flex items-center gap-2">
                {(item.isTemporary || (item.permanentLocationPath && item.permanentLocationPath.join(' > ').toLowerCase() !== item.locationPath.join(' > ').toLowerCase())) && (
                  <button
                    onClick={handleRestoreLocation}
                    disabled={isSaving}
                    className="px-3.5 py-1.5 bg-[#2D5A43] hover:bg-[#234634] text-white rounded-xl text-xs font-black flex items-center gap-1.5 shadow-2xs cursor-pointer active:scale-95"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Restore</span>
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Description & Aliases */}
          {(item.description || (item.aliases && item.aliases.length > 0)) && (
            <div className="space-y-2.5">
              {item.description && (
                <div className="bg-stone-50 p-4 rounded-2xl border border-stone-200">
                  <span className="text-xs font-black text-stone-500 uppercase tracking-wider">Description</span>
                  <p className="text-sm sm:text-base text-stone-800 mt-1 font-medium">{item.description}</p>
                </div>
              )}
              {item.aliases && item.aliases.length > 0 && (
                <div>
                  <span className="text-xs font-black text-stone-500 uppercase tracking-wider">Alternative Names</span>
                  <div className="flex flex-wrap gap-2 mt-1.5">
                    {item.aliases.map((alias, i) => (
                      <span key={i} className="text-xs sm:text-sm px-3 py-1 bg-stone-100 text-stone-800 rounded-xl font-bold border border-stone-200">
                        {alias}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Move Item Form Toggle */}
          {isMoving ? (
            <form onSubmit={handleExecuteMove} className="p-4 sm:p-5 bg-emerald-50/80 border-2 border-emerald-300 rounded-2xl space-y-3.5 animate-in fade-in duration-150 shadow-2xs">
              <div className="flex items-center justify-between">
                <span className="text-xs sm:text-sm font-black text-emerald-950 uppercase tracking-wider">RELOCATE ITEM</span>
                <button
                  type="button"
                  onClick={() => setIsMoving(false)}
                  className="text-xs sm:text-sm text-stone-600 hover:text-stone-900 font-bold cursor-pointer"
                >
                  Cancel
                </button>
              </div>

              <div>
                <label className="text-xs sm:text-sm font-bold text-stone-800 block mb-1">Target Room *</label>
                <select
                  value={targetRoomName}
                  onChange={(e) => setTargetRoomName(e.target.value)}
                  required
                  className="w-full p-3 text-sm sm:text-base font-semibold border-2 border-stone-300 rounded-xl bg-white text-black outline-none focus:border-[#2D5A43]"
                >
                  <option value="">-- Select Room --</option>
                  {database.rooms.map(r => (
                    <option key={r.id} value={r.name}>{r.name}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-xs sm:text-sm font-bold text-stone-800 block mb-1">Storage Hierarchy (Optional)</label>
                <input
                  type="text"
                  value={targetStoragePath}
                  onChange={(e) => setTargetStoragePath(e.target.value)}
                  placeholder="e.g. Left Almira, Drawer 2"
                  className="w-full p-3 text-sm sm:text-base font-semibold border-2 border-stone-300 rounded-xl bg-white text-black outline-none focus:border-[#2D5A43]"
                />
              </div>

              <div className="flex items-center gap-2.5 pt-1">
                <input
                  type="checkbox"
                  id="temp-move-check"
                  checked={isTemporaryMove}
                  onChange={(e) => setIsTemporaryMove(e.target.checked)}
                  className="w-5 h-5 rounded text-[#2D5A43] focus:ring-[#2D5A43] accent-[#2D5A43]"
                />
                <label htmlFor="temp-move-check" className="text-xs sm:text-sm font-semibold text-stone-800 cursor-pointer">
                  Mark as temporary relocation (keep permanent location remembered)
                </label>
              </div>

              <button
                type="submit"
                disabled={isSaving}
                className="w-full py-3 bg-[#2D5A43] hover:bg-[#234634] text-white rounded-xl text-sm font-black shadow-md cursor-pointer active:scale-95"
              >
                Confirm Move
              </button>
            </form>
          ) : (
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
              <button
                onClick={() => {
                  setIsMoving(true);
                  setIsTemporaryMove(false);
                }}
                className="flex-1 py-3 px-4 bg-white border-2 border-stone-200 hover:bg-stone-50 text-[#22211E] rounded-2xl text-xs sm:text-sm font-black flex items-center justify-center gap-2 shadow-2xs transition-all cursor-pointer active:scale-95"
              >
                <MoveRight className="w-4 h-4 text-[#2D5A43]" />
                <span>Move Location</span>
              </button>

              <button
                onClick={() => {
                  setIsMoving(true);
                  setIsTemporaryMove(true);
                }}
                className="flex-1 py-3 px-4 bg-amber-50 border-2 border-amber-300 hover:bg-amber-100 text-amber-950 rounded-2xl text-xs sm:text-sm font-black flex items-center justify-center gap-2 transition-all cursor-pointer shadow-2xs active:scale-95"
              >
                <Clock className="w-4 h-4 text-amber-800" />
                <span>Move Temp</span>
              </button>

              <button
                onClick={() => {
                  openQRModal({ type: 'ITEM', item });
                }}
                className="py-3 px-4 bg-emerald-50 border-2 border-emerald-300 hover:bg-emerald-100 text-[#2D5A43] rounded-2xl text-xs sm:text-sm font-black flex items-center justify-center gap-2 transition-all cursor-pointer shadow-2xs active:scale-95"
                title="Generate QR Code and Printable PDF Tag for this Item"
              >
                <QrCode className="w-4 h-4 text-[#2D5A43]" />
                <span>QR & PDF Tag</span>
              </button>
            </div>
          )}

          {/* Movement History Log */}
          <div className="space-y-2.5 pt-2 border-t-2 border-stone-100">
            <span className="text-xs sm:text-sm font-black text-[#737168] uppercase tracking-wider flex items-center gap-2">
              <History className="w-4 h-4" />
              <span>Movement History ({itemHistory.length})</span>
            </span>

            {itemHistory.length === 0 ? (
              <p className="text-xs sm:text-sm text-stone-400 italic">No previous movements recorded.</p>
            ) : (
              <div className="divide-y divide-stone-200 border-2 border-stone-200 rounded-2xl overflow-hidden bg-stone-50/50 max-h-48 overflow-y-auto">
                {itemHistory.map((hist) => (
                  <div key={hist.id} className="p-3 text-xs sm:text-sm space-y-1">
                    <div className="flex items-center justify-between text-stone-500">
                      <span className="font-black text-stone-800">{hist.changeType.replace('_', ' ')}</span>
                      <span className="text-[11px] font-semibold">{new Date(hist.timestamp).toLocaleDateString()}</span>
                    </div>
                    <p className="text-stone-700">
                      {hist.oldLocationPath && hist.oldLocationPath.length > 0 && (
                        <span>{hist.oldLocationPath.join(' → ')} ➔ </span>
                      )}
                      <span className="font-bold text-stone-900">
                        {hist.newLocationPath?.join(' → ') || hist.details}
                      </span>
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>

        </div>

        {/* Footer with Delete Action */}
        <div className="p-4 sm:p-5 border-t-2 border-stone-200 bg-stone-50">
          {isConfirmingDelete ? (
            <div className="flex flex-col sm:flex-row items-center justify-between gap-3 p-3 bg-red-50 border-2 border-red-200 rounded-xl">
              <span className="text-xs sm:text-sm font-bold text-red-900">
                Permanently delete "{item.name}" from home memory?
              </span>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  onClick={handleDeleteItem}
                  disabled={isSaving}
                  className="px-3.5 py-1.5 bg-red-600 hover:bg-red-700 text-white rounded-xl text-xs font-black cursor-pointer shadow-2xs"
                >
                  {isSaving ? 'Deleting...' : 'Yes, Delete'}
                </button>
                <button
                  onClick={() => setIsConfirmingDelete(false)}
                  className="px-3.5 py-1.5 bg-white border border-stone-300 text-stone-800 rounded-xl text-xs font-bold cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            </div>
          ) : (
            <div className="flex items-center justify-between">
              <button
                onClick={() => setIsConfirmingDelete(true)}
                disabled={isSaving}
                className="text-xs sm:text-sm text-rose-600 hover:text-rose-800 font-black flex items-center gap-1.5 p-2 rounded-xl hover:bg-rose-50 cursor-pointer transition-colors"
              >
                <Trash2 className="w-4 h-4" />
                <span>Delete Item</span>
              </button>

              <button
                onClick={() => setSelectedItemId(null)}
                className="px-5 py-2.5 bg-stone-900 hover:bg-black text-white rounded-xl text-xs sm:text-sm font-black shadow-2xs cursor-pointer active:scale-95 transition-all"
              >
                Close
              </button>
            </div>
          )}
        </div>

      </div>
    </div>
  );
};

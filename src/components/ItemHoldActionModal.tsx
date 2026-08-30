/**
 * Smart Home Memory - Item Hold / Long-Press Action Modal
 * Triggered when a user holds/long-presses an item in the 2D floor plan or rooms view.
 * Provides direct, working Rename, Delete, Move Room, and Temporary state controls.
 */

import React, { useState, useEffect } from 'react';
import { 
  X, 
  Edit2, 
  Trash2, 
  MoveRight, 
  Clock, 
  Check, 
  AlertTriangle, 
  Layers, 
  ExternalLink, 
  Lock,
  QrCode
} from 'lucide-react';
import { Item, Room } from '../types';
import { useHome } from '../context/HomeContext';
import { api } from '../services/api';
import { getItemMicroIcon } from '../utils/itemIcons';

interface ItemHoldActionModalProps {
  item: Item | null;
  initialMode?: 'ACTIONS' | 'RENAME' | 'DELETE_CONFIRM' | 'MOVE';
  onClose: () => void;
}

export const ItemHoldActionModal: React.FC<ItemHoldActionModalProps> = ({ item, initialMode = 'ACTIONS', onClose }) => {
  const { 
    database, 
    refreshData, 
    showAlert, 
    setSelectedItemId,
    isSecureUnlocked,
    openQRModal
  } = useHome();

  const [mode, setMode] = useState<'ACTIONS' | 'RENAME' | 'DELETE_CONFIRM' | 'MOVE'>(initialMode);
  const [newName, setNewName] = useState('');
  const [targetRoomId, setTargetRoomId] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (item) {
      setNewName(item.name);
      setTargetRoomId(item.roomId);
      setMode(initialMode);
    }
  }, [item, initialMode]);

  if (!item) return null;

  const currentRoom = database?.rooms.find(r => r.id === item.roomId);
  const rooms = database?.rooms || [];
  const micro = getItemMicroIcon(item.name, item.locationPath);

  const handleRename = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!newName.trim() || newName.trim() === item.name) {
      setMode('ACTIONS');
      return;
    }

    setIsSubmitting(true);
    try {
      await api.updateItem(item.id, { name: newName.trim() });
      showAlert('success', `Renamed "${item.name}" to "${newName.trim()}"`);
      await refreshData();
      onClose();
    } catch (err: any) {
      showAlert('error', err.message || 'Failed to rename item.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = async () => {
    setIsSubmitting(true);
    try {
      await api.deleteItem(item.id);
      showAlert('success', `Deleted "${item.name}" from home memory.`);
      await refreshData();
      onClose();
    } catch (err: any) {
      showAlert('error', err.message || 'Failed to delete item.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleMove = async () => {
    const targetRoom = rooms.find(r => r.id === targetRoomId);
    if (!targetRoom || targetRoom.id === item.roomId) {
      setMode('ACTIONS');
      return;
    }

    setIsSubmitting(true);
    try {
      // Direct move to target room without sub-locations
      await api.moveItem(item.id, targetRoom.name, []);
      showAlert('success', `Moved "${item.name}" to ${targetRoom.name}.`);
      await refreshData();
      onClose();
    } catch (err: any) {
      showAlert('error', err.message || 'Failed to move item.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleToggleTemporary = async () => {
    setIsSubmitting(true);
    try {
      if (item.isTemporary) {
        await api.restoreItem(item.id);
        showAlert('success', `Restored "${item.name}" to original location.`);
      } else {
        await api.updateItem(item.id, { isTemporary: true });
        showAlert('info', `Marked "${item.name}" as temporarily moved.`);
      }
      await refreshData();
      onClose();
    } catch (err: any) {
      showAlert('error', err.message || 'Failed to update temporary status.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-150">
      <div 
        className="bg-white w-full max-w-sm rounded-2xl shadow-2xl border border-[#E8E6DF] overflow-hidden animate-in zoom-in-95 duration-150"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-4 py-3 bg-[#FAF9F5] border-b border-[#E8E6DF] flex items-center justify-between">
          <div className="flex items-center gap-2 min-w-0 pr-2">
            <div className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${micro.bgClass} ${micro.textClass} border ${micro.borderClass}`}>
              {micro.icon}
            </div>
            <div className="min-w-0">
              <h3 className="text-xs font-bold text-[#22211E] truncate">
                {item.name}
              </h3>
              <p className="text-[10px] text-stone-500 truncate">
                in {currentRoom?.name || 'Unassigned'}
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-1 rounded-lg text-stone-400 hover:text-stone-700 hover:bg-stone-100 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Content based on active mode */}
        <div className="p-4">
          
          {/* =========================================================================
              1. DEFAULT ACTIONS MENU
             ========================================================================= */}
          {mode === 'ACTIONS' && (
            <div className="space-y-2">
              <p className="text-[11px] font-semibold text-stone-400 uppercase tracking-wider mb-2">
                Quick Actions (Hold Menu)
              </p>

              {/* Rename Button */}
              <button
                id="hold-menu-rename-btn"
                onClick={() => setMode('RENAME')}
                className="w-full px-3 py-2.5 bg-stone-50 hover:bg-stone-100 rounded-xl text-xs font-bold text-[#22211E] flex items-center justify-between border border-stone-200 transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-2.5">
                  <Edit2 className="w-3.5 h-3.5 text-[#2D5A43]" />
                  <span>Rename Item</span>
                </div>
                <span className="text-[10px] text-stone-400 font-medium">Edit name</span>
              </button>

              {/* Move to another room */}
              <button
                id="hold-menu-move-btn"
                onClick={() => setMode('MOVE')}
                className="w-full px-3 py-2.5 bg-stone-50 hover:bg-stone-100 rounded-xl text-xs font-bold text-[#22211E] flex items-center justify-between border border-stone-200 transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-2.5">
                  <MoveRight className="w-3.5 h-3.5 text-blue-600" />
                  <span>Move to Another Room</span>
                </div>
                <span className="text-[10px] text-stone-400 font-medium">{currentRoom?.name}</span>
              </button>

              {/* Temporary Toggle */}
              <button
                id="hold-menu-temp-btn"
                onClick={handleToggleTemporary}
                disabled={isSubmitting}
                className="w-full px-3 py-2.5 bg-stone-50 hover:bg-stone-100 rounded-xl text-xs font-bold text-[#22211E] flex items-center justify-between border border-stone-200 transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-2.5">
                  <Clock className="w-3.5 h-3.5 text-amber-600" />
                  <span>{item.isTemporary ? 'Mark as Returned to Home' : 'Mark as Temporary Location'}</span>
                </div>
                <span className="text-[10px] text-stone-400 font-medium">
                  {item.isTemporary ? 'Active' : 'Off'}
                </span>
              </button>

              {/* QR Code & PDF Tag Button */}
              <button
                id="hold-menu-qr-btn"
                onClick={() => {
                  onClose();
                  openQRModal({ type: 'ITEM', item });
                }}
                className="w-full px-3 py-2.5 bg-emerald-50/70 hover:bg-emerald-100/80 rounded-xl text-xs font-bold text-[#2D5A43] flex items-center justify-between border border-emerald-200 transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-2.5">
                  <QrCode className="w-3.5 h-3.5 text-[#2D5A43]" />
                  <span>Generate QR Code & PDF Tag</span>
                </div>
                <span className="text-[10px] text-emerald-700 font-bold bg-emerald-100 px-1.5 py-0.5 rounded">PDF</span>
              </button>

              {/* Open Full Details */}
              <button
                id="hold-menu-details-btn"
                onClick={() => {
                  onClose();
                  setSelectedItemId(item.id);
                }}
                className="w-full px-3 py-2.5 bg-stone-50 hover:bg-stone-100 rounded-xl text-xs font-bold text-[#22211E] flex items-center justify-between border border-stone-200 transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-2.5">
                  <ExternalLink className="w-3.5 h-3.5 text-stone-600" />
                  <span>View Full Details & History</span>
                </div>
              </button>

              {/* Delete Button (Danger) */}
              <button
                id="hold-menu-delete-btn"
                onClick={() => setMode('DELETE_CONFIRM')}
                className="w-full px-3 py-2.5 bg-red-50 hover:bg-red-100 rounded-xl text-xs font-bold text-red-700 flex items-center justify-between border border-red-200 transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-2.5">
                  <Trash2 className="w-3.5 h-3.5 text-red-600" />
                  <span>Delete Item</span>
                </div>
                <span className="text-[10px] text-red-500 font-medium">Permanent</span>
              </button>
            </div>
          )}

          {/* =========================================================================
              2. RENAME MODE
             ========================================================================= */}
          {mode === 'RENAME' && (
            <form onSubmit={handleRename} className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[#22211E]">Rename Item</span>
                <button
                  type="button"
                  onClick={() => setMode('ACTIONS')}
                  className="text-[11px] text-stone-500 hover:text-stone-800"
                >
                  Back
                </button>
              </div>

              <input
                type="text"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Enter new item name"
                className="w-full px-3 py-2 text-xs font-bold bg-white border border-[#2D5A43] rounded-xl outline-none"
                autoFocus
              />

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setMode('ACTIONS')}
                  className="px-3 py-1.5 bg-stone-100 hover:bg-stone-200 rounded-lg text-xs font-semibold text-stone-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting || !newName.trim()}
                  className="px-4 py-1.5 bg-[#2D5A43] hover:bg-[#234634] text-white rounded-lg text-xs font-bold flex items-center gap-1"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>{isSubmitting ? 'Saving...' : 'Save Name'}</span>
                </button>
              </div>
            </form>
          )}

          {/* =========================================================================
              3. MOVE ROOM MODE
             ========================================================================= */}
          {mode === 'MOVE' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[#22211E]">Move to Room</span>
                <button
                  type="button"
                  onClick={() => setMode('ACTIONS')}
                  className="text-[11px] text-stone-500 hover:text-stone-800"
                >
                  Back
                </button>
              </div>

              <select
                value={targetRoomId}
                onChange={(e) => setTargetRoomId(e.target.value)}
                className="w-full px-3 py-2 text-xs font-semibold bg-stone-50 border border-stone-300 rounded-xl outline-none"
              >
                {rooms.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name} {r.id === item.roomId ? '(Current)' : ''}
                  </option>
                ))}
              </select>

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setMode('ACTIONS')}
                  className="px-3 py-1.5 bg-stone-100 hover:bg-stone-200 rounded-lg text-xs font-semibold text-stone-700"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleMove}
                  disabled={isSubmitting || targetRoomId === item.roomId}
                  className="px-4 py-1.5 bg-[#2D5A43] hover:bg-[#234634] text-white rounded-lg text-xs font-bold flex items-center gap-1 disabled:opacity-50"
                >
                  <MoveRight className="w-3.5 h-3.5" />
                  <span>{isSubmitting ? 'Moving...' : 'Confirm Move'}</span>
                </button>
              </div>
            </div>
          )}

          {/* =========================================================================
              4. DELETE CONFIRMATION MODE
             ========================================================================= */}
          {mode === 'DELETE_CONFIRM' && (
            <div className="space-y-3 text-center py-1">
              <div className="w-10 h-10 rounded-full bg-red-100 text-red-600 flex items-center justify-center mx-auto">
                <AlertTriangle className="w-5 h-5" />
              </div>

              <div>
                <p className="text-xs font-bold text-stone-900">
                  Delete "{item.name}"?
                </p>
                <p className="text-[11px] text-stone-500 mt-1">
                  This will remove the item and add a record to your home history.
                </p>
              </div>

              <div className="flex items-center justify-center gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setMode('ACTIONS')}
                  className="px-3.5 py-1.5 bg-stone-100 hover:bg-stone-200 rounded-lg text-xs font-semibold text-stone-700"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleDelete}
                  disabled={isSubmitting}
                  className="px-4 py-1.5 bg-red-600 hover:bg-red-700 text-white rounded-lg text-xs font-bold"
                >
                  {isSubmitting ? 'Deleting...' : 'Yes, Delete'}
                </button>
              </div>
            </div>
          )}

        </div>
      </div>
    </div>
  );
};

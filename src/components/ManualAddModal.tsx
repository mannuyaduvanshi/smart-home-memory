/**
 * Smart Home Memory - Manual Add Item / Room Modal
 */

import React, { useState } from 'react';
import { X, Plus, Layers, Package, Folder, Shield, Clock } from 'lucide-react';
import { useHome } from '../context/HomeContext';
import { api } from '../services/api';
import { Heading3DIcon } from './Heading3DIcon';

export const ManualAddModal: React.FC = () => {
  const { 
    isManualAddOpen, 
    setIsManualAddOpen, 
    manualAddPrefilledRoom,
    manualAddPrefilledType,
    database, 
    refreshData, 
    showAlert,
    isSecureUnlocked 
  } = useHome();

  const [activeType, setActiveType] = useState<'ITEM' | 'ROOM'>('ITEM');
  
  // Item Form state
  const [itemName, setItemName] = useState('');
  const [roomName, setRoomName] = useState('');
  const [newRoomName, setNewRoomName] = useState('');
  const [storageHierarchy, setStorageHierarchy] = useState('');
  const [description, setDescription] = useState('');
  const [quantity, setQuantity] = useState(1);
  const [isTemporary, setIsTemporary] = useState(false);
  const [isPermanentHome, setIsPermanentHome] = useState(true);
  const [customPermanentRoom, setCustomPermanentRoom] = useState('');
  const [customPermanentHierarchy, setCustomPermanentHierarchy] = useState('');
  const [isSensitive, setIsSensitive] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Room Form state
  const [createRoomName, setCreateRoomName] = useState('');

  // Sync state when opened
  React.useEffect(() => {
    if (isManualAddOpen) {
      setActiveType(manualAddPrefilledType || 'ITEM');
      if (manualAddPrefilledRoom) {
        setRoomName(manualAddPrefilledRoom);
      } else if (!roomName && database?.rooms && database.rooms.length > 0) {
        setRoomName(database.rooms[0].name);
      }
    }
  }, [isManualAddOpen, manualAddPrefilledRoom, manualAddPrefilledType]);

  if (!isManualAddOpen) return null;

  const rooms = database?.rooms || [];

  const handleCreateRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!createRoomName.trim()) return;

    try {
      setIsSubmitting(true);
      await api.createRoom(createRoomName.trim());
      showAlert('success', `Created room: ${createRoomName.trim()}`);
      setCreateRoomName('');
      setIsManualAddOpen(false);
      await refreshData();
    } catch (err: any) {
      showAlert('error', err.message || 'Failed to create room.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCreateItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!itemName.trim()) return;

    const finalRoom = roomName === '__NEW__' ? newRoomName.trim() : roomName.trim();
    if (!finalRoom) {
      showAlert('error', 'Please select or enter a room name.');
      return;
    }

    const segments = storageHierarchy.split(/[,→>]/).map(s => s.trim()).filter(Boolean);

    try {
      setIsSubmitting(true);
      await api.createItem({
        name: itemName.trim(),
        roomName: finalRoom,
        locationPath: segments,
        description: description.trim() || undefined,
        quantity: quantity > 1 ? quantity : undefined,
        isTemporary,
        sensitivity: isSensitive ? 'SENSITIVE' : 'NORMAL'
      });

      showAlert('success', `Added ${itemName.trim()} to ${finalRoom}.`);
      setIsManualAddOpen(false);
      
      // Reset form
      setItemName('');
      setStorageHierarchy('');
      setDescription('');
      setIsTemporary(false);
      setIsSensitive(false);
      await refreshData();
    } catch (err: any) {
      showAlert('error', err.message || 'Failed to add item.');
    } finally {
      setIsSubmitting(false);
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
          <div className="flex items-center gap-3.5">
            <Heading3DIcon 
              icon={<Plus className="w-6 h-6" />} 
              variant="emerald" 
              size="md" 
            />
            <div>
              <h2 className="text-xl sm:text-2xl font-black text-[#22211E] dark:text-white tracking-tight">Manual Entry</h2>
              <p className="text-xs sm:text-sm text-[#54524B] dark:text-stone-300 font-semibold">Add room or household item</p>
            </div>
          </div>

          <button
            onClick={() => setIsManualAddOpen(false)}
            className="p-2.5 text-stone-400 hover:text-stone-800 hover:bg-stone-200/60 rounded-xl transition-all cursor-pointer"
          >
            <X className="w-6 h-6" />
          </button>
        </div>

        {/* Tab Switcher */}
        <div className="flex p-2.5 bg-stone-100/90 border-b-2 border-stone-200 text-xs sm:text-sm font-black gap-2">
          <button
            onClick={() => setActiveType('ITEM')}
            className={`flex-1 py-2.5 rounded-xl flex items-center justify-center gap-2 transition-all cursor-pointer border ${
              activeType === 'ITEM' ? 'bg-white text-[#2D5A43] border-stone-300 shadow-2xs' : 'text-stone-600 hover:text-stone-950 border-transparent'
            }`}
          >
            <Package className="w-4.5 h-4.5" />
            <span>Add Item</span>
          </button>

          <button
            onClick={() => setActiveType('ROOM')}
            className={`flex-1 py-2.5 rounded-xl flex items-center justify-center gap-2 transition-all cursor-pointer border ${
              activeType === 'ROOM' ? 'bg-white text-[#2D5A43] border-stone-300 shadow-2xs' : 'text-stone-600 hover:text-stone-950 border-transparent'
            }`}
          >
            <Layers className="w-4.5 h-4.5" />
            <span>Add Room</span>
          </button>
        </div>

        {/* Forms */}
        <div className="p-5 sm:p-6 overflow-y-auto space-y-4 flex-1 text-xs sm:text-sm">
          {activeType === 'ROOM' ? (
            <form onSubmit={handleCreateRoom} className="space-y-4">
              <div>
                <label className="font-black text-stone-800 block mb-1 text-xs sm:text-sm">Room Name *</label>
                <input
                  type="text"
                  value={createRoomName}
                  onChange={(e) => setCreateRoomName(e.target.value)}
                  placeholder="e.g. Master Bedroom, Kitchen, Attic, Balcony"
                  required
                  autoFocus
                  className="w-full p-3 text-sm sm:text-base font-semibold border-2 border-stone-300 rounded-2xl bg-white text-black outline-none focus:border-[#2D5A43] focus:ring-4 focus:ring-[#2D5A43]/10"
                />
              </div>

              <button
                type="submit"
                disabled={isSubmitting || !createRoomName.trim()}
                className="w-full py-3.5 bg-gradient-to-r from-[#2D5A43] to-[#1F3D2E] hover:from-[#234634] hover:to-[#172E23] text-white rounded-2xl font-black text-sm sm:text-base shadow-md cursor-pointer active:scale-95 transition-all"
              >
                {isSubmitting ? 'Creating Room...' : 'Create Room'}
              </button>
            </form>
          ) : (
            <form onSubmit={handleCreateItem} className="space-y-4">
              <div>
                <label className="font-black text-stone-800 block mb-1 text-xs sm:text-sm">Item Name *</label>
                <input
                  type="text"
                  value={itemName}
                  onChange={(e) => setItemName(e.target.value)}
                  placeholder="e.g. Screwdriver, Winter Blankets, Passport, Iron Box"
                  required
                  autoFocus
                  className="w-full p-3 text-sm sm:text-base font-semibold border-2 border-stone-300 rounded-2xl bg-white text-black outline-none focus:border-[#2D5A43] focus:ring-4 focus:ring-[#2D5A43]/10"
                />
              </div>

              <div>
                <label className="font-black text-stone-800 block mb-1 text-xs sm:text-sm">Room *</label>
                <select
                  value={roomName}
                  onChange={(e) => setRoomName(e.target.value)}
                  required
                  className="w-full p-3 text-sm sm:text-base font-semibold border-2 border-stone-300 rounded-2xl bg-white text-black outline-none focus:border-[#2D5A43]"
                >
                  <option value="">-- Select Room --</option>
                  {rooms.map(r => (
                    <option key={r.id} value={r.name}>{r.name}</option>
                  ))}
                  <option value="__NEW__">+ Create New Room</option>
                </select>
              </div>

              {roomName === '__NEW__' && (
                <div>
                  <label className="font-black text-stone-800 block mb-1 text-xs sm:text-sm">New Room Name *</label>
                  <input
                    type="text"
                    value={newRoomName}
                    onChange={(e) => setNewRoomName(e.target.value)}
                    placeholder="Enter new room name"
                    required
                    className="w-full p-3 text-sm sm:text-base font-semibold border-2 border-stone-300 rounded-2xl bg-white text-black outline-none focus:border-[#2D5A43]"
                  />
                </div>
              )}

              <div>
                <label className="font-black text-stone-800 block mb-1 text-xs sm:text-sm">
                  Storage Hierarchy (Nested Spot)
                </label>
                <input
                  type="text"
                  value={storageHierarchy}
                  onChange={(e) => setStorageHierarchy(e.target.value)}
                  placeholder="e.g. Left Almira, Drawer 2, Blue Box"
                  className="w-full p-3 text-sm sm:text-base font-semibold border-2 border-stone-300 rounded-2xl bg-white text-black outline-none focus:border-[#2D5A43]"
                />
                <p className="text-xs text-stone-500 mt-1 font-medium">Separate hierarchy levels with commas or arrows (→)</p>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-black text-stone-800 block mb-1 text-xs sm:text-sm">Quantity</label>
                  <input
                    type="number"
                    min="1"
                    value={quantity}
                    onChange={(e) => setQuantity(Math.max(1, parseInt(e.target.value) || 1))}
                    className="w-full p-3 text-sm sm:text-base font-semibold border-2 border-stone-300 rounded-2xl bg-white text-black outline-none focus:border-[#2D5A43]"
                  />
                </div>

                <div>
                  <label className="font-black text-stone-800 block mb-1 text-xs sm:text-sm">Description (Optional)</label>
                  <input
                    type="text"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="e.g. Set of 6, black handle"
                    className="w-full p-3 text-sm sm:text-base font-semibold border-2 border-stone-300 rounded-2xl bg-white text-black outline-none focus:border-[#2D5A43]"
                  />
                </div>
              </div>

              {/* Checkboxes for Permanent Home, Temporary & Sensitive */}
              <div className="space-y-3 pt-3 border-t-2 border-stone-100 dark:border-[#2D3342]">
                
                {/* Permanent Home Selector */}
                <div className="p-3 bg-emerald-50/80 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 rounded-xl space-y-2">
                  <label className="flex items-center gap-2.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={isPermanentHome}
                      onChange={(e) => {
                        setIsPermanentHome(e.target.checked);
                        if (e.target.checked) setIsTemporary(false);
                      }}
                      className="w-4 h-4 rounded text-emerald-600 focus:ring-emerald-600 accent-emerald-600"
                    />
                    <span className="font-extrabold text-emerald-950 dark:text-emerald-200 text-xs sm:text-sm">
                      Set as Permanent Home Location (Default)
                    </span>
                  </label>
                  <p className="text-[11px] text-emerald-800 dark:text-emerald-300 font-medium pl-6">
                    Home Memory will remember this exact spot and alert you if the item is moved away.
                  </p>
                </div>

                <label className="flex items-center gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isTemporary}
                    onChange={(e) => {
                      setIsTemporary(e.target.checked);
                      if (e.target.checked) setIsPermanentHome(false);
                    }}
                    className="w-4 h-4 rounded text-amber-600 focus:ring-amber-600 accent-amber-600"
                  />
                  <span className="font-bold text-stone-800 dark:text-stone-200 text-xs sm:text-sm">
                    Mark as Temporary Placement (Displaced from regular spot)
                  </span>
                </label>

                <label className="flex items-center gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isSensitive}
                    onChange={(e) => setIsSensitive(e.target.checked)}
                    className="w-4 h-4 rounded text-rose-600 focus:ring-rose-600 accent-rose-600"
                  />
                  <span className="font-bold text-stone-800 dark:text-stone-200 text-xs sm:text-sm">
                    Protected Sensitive Asset (Gold / Silver / Cash / Docs)
                  </span>
                </label>
              </div>

              <button
                type="submit"
                disabled={isSubmitting || !itemName.trim()}
                className="w-full py-3.5 bg-gradient-to-r from-[#2D5A43] to-[#1F3D2E] hover:from-[#234634] hover:to-[#172E23] text-white rounded-2xl font-black text-sm sm:text-base shadow-md transition-all cursor-pointer active:scale-95"
              >
                {isSubmitting ? 'Saving...' : 'Add Item to Memory'}
              </button>
            </form>
          )}
        </div>

      </div>
    </div>
  );
};

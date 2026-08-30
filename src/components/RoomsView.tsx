/**
 * Smart Home Memory - Rooms & Flexible Hierarchy View
 * Renders expandable & collapsible room hierarchies (Room → Almira → Shelf → Box → Items)
 * with individual & master collapse/expand controls, direct QR generation, PDF export, and item management.
 */

import React, { useState, useMemo, useRef } from 'react';
import { 
  Layers, 
  Plus, 
  Folder, 
  FolderOpen, 
  Package, 
  ChevronRight, 
  ChevronDown, 
  QrCode, 
  FileText, 
  Trash2, 
  Edit2, 
  Printer, 
  ChevronsDownUp, 
  ChevronsUpDown, 
  Search, 
  Lock, 
  Sparkles,
  LayoutGrid,
  Edit3
} from 'lucide-react';
import { useHome } from '../context/HomeContext';
import { Room, Item } from '../types';
import { api } from '../services/api';
import { downloadRoomPDF, printRoomPDF } from '../services/pdf';
import { getItemMicroIcon } from '../utils/itemIcons';
import { ItemHoldActionModal } from './ItemHoldActionModal';
import { Heading3DIcon } from './Heading3DIcon';

export const RoomsView: React.FC = () => {
  const { 
    database, 
    refreshData, 
    setSelectedItemId, 
    openManualAdd,
    setActiveTab,
    selectedRoomId,
    showAlert,
    openQRModal
  } = useHome();

  const [editingRoomId, setEditingRoomId] = useState<string | null>(null);
  const [editRoomName, setEditRoomName] = useState('');
  const [deletingRoomId, setDeletingRoomId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  // Hold Action Modal state
  const [heldItem, setHeldItem] = useState<Item | null>(null);
  const [heldItemMode, setHeldItemMode] = useState<'ACTIONS' | 'RENAME' | 'DELETE_CONFIRM' | 'MOVE'>('ACTIONS');
  const [draggedItemId, setDraggedItemId] = useState<string | null>(null);
  const [dragOverRoomId, setDragOverRoomId] = useState<string | null>(null);

  const holdTimerRef = useRef<NodeJS.Timeout | null>(null);
  const isHoldTriggeredRef = useRef<boolean>(false);

  // Map of expanded state for rooms: { [roomId]: boolean }
  const [expandedRooms, setExpandedRooms] = useState<Record<string, boolean>>({});

  // Map of expanded state for sub-storage locations: { [`${roomId}_${locPath}`]: boolean }
  const [expandedSections, setExpandedSections] = useState<Record<string, boolean>>({});

  const rooms = database?.rooms || [];

  // Filtered rooms if user is searching within rooms
  const filteredRooms = useMemo(() => {
    if (!searchQuery.trim()) return rooms;
    const q = searchQuery.toLowerCase().trim();
    return rooms.filter(r => {
      const matchRoom = r.name.toLowerCase().includes(q);
      const roomItems = database?.items.filter(i => i.roomId === r.id && i.sensitivity !== 'SENSITIVE') || [];
      const matchItem = roomItems.some(i => i.name.toLowerCase().includes(q) || i.locationPath.some(p => p.toLowerCase().includes(q)));
      return matchRoom || matchItem;
    });
  }, [rooms, searchQuery, database?.items]);

  // Expand / Collapse helper for a single room
  const toggleRoom = (roomId: string) => {
    setExpandedRooms(prev => ({
      ...prev,
      [roomId]: prev[roomId] === undefined ? false : !prev[roomId]
    }));
  };

  // Expand / Collapse helper for a storage spot
  const toggleSection = (sectionKey: string) => {
    setExpandedSections(prev => ({
      ...prev,
      [sectionKey]: prev[sectionKey] === undefined ? false : !prev[sectionKey]
    }));
  };

  // Master controls
  const handleExpandAll = () => {
    const allRoomsExpanded: Record<string, boolean> = {};
    const allSectionsExpanded: Record<string, boolean> = {};

    rooms.forEach(r => {
      allRoomsExpanded[r.id] = true;
      const roomItems = database?.items.filter(i => i.roomId === r.id && i.sensitivity !== 'SENSITIVE') || [];
      roomItems.forEach(i => {
        const pathKey = i.locationPath.length > 1 ? i.locationPath.slice(1).join(' → ') : '__direct__';
        allSectionsExpanded[`${r.id}_${pathKey}`] = true;
      });
    });

    setExpandedRooms(allRoomsExpanded);
    setExpandedSections(allSectionsExpanded);
  };

  const handleCollapseAll = () => {
    const allRoomsCollapsed: Record<string, boolean> = {};
    const allSectionsCollapsed: Record<string, boolean> = {};

    rooms.forEach(r => {
      allRoomsCollapsed[r.id] = false;
      const roomItems = database?.items.filter(i => i.roomId === r.id && i.sensitivity !== 'SENSITIVE') || [];
      roomItems.forEach(i => {
        const pathKey = i.locationPath.length > 1 ? i.locationPath.slice(1).join(' → ') : '__direct__';
        allSectionsCollapsed[`${r.id}_${pathKey}`] = false;
      });
    });

    setExpandedRooms(allRoomsCollapsed);
    setExpandedSections(allSectionsCollapsed);
  };

  const handleRenameRoom = async (roomId: string) => {
    if (!editRoomName.trim()) return;
    try {
      await api.renameRoom(roomId, editRoomName.trim());
      showAlert('success', 'Room renamed successfully.');
      setEditingRoomId(null);
      await refreshData();
    } catch (err: any) {
      showAlert('error', err.message || 'Failed to rename room.');
    }
  };

  const handleDeleteRoom = async (roomId: string) => {
    try {
      const res = await api.deleteRoom(roomId, true);
      showAlert('success', `Deleted room and ${res.itemsDeleted} items.`);
      setDeletingRoomId(null);
      await refreshData();
    } catch (err: any) {
      showAlert('error', err.message || 'Failed to delete room.');
    }
  };

  const handleDownloadPDF = (room: Room) => {
    const roomItems = database?.items.filter(i => i.roomId === room.id && i.sensitivity !== 'SENSITIVE') || [];
    const roomLocations = database?.locations.filter(l => l.roomId === room.id) || [];
    downloadRoomPDF(room, roomItems, roomLocations);
    showAlert('success', `Generated PDF for ${room.name}`);
  };

  const handlePrintPDF = (room: Room) => {
    const roomItems = database?.items.filter(i => i.roomId === room.id && i.sensitivity !== 'SENSITIVE') || [];
    const roomLocations = database?.locations.filter(l => l.roomId === room.id) || [];
    printRoomPDF(room, roomItems, roomLocations);
  };

  const handleItemDragStart = (e: React.DragEvent, item: Item) => {
    e.dataTransfer.setData('application/json', JSON.stringify({ itemId: item.id, fromRoomId: item.roomId }));
    e.dataTransfer.effectAllowed = 'move';
    setDraggedItemId(item.id);
  };

  const handleItemDragEnd = () => {
    setDraggedItemId(null);
    setDragOverRoomId(null);
  };

  const handleRoomDragOver = (e: React.DragEvent, roomId: string) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    if (dragOverRoomId !== roomId) {
      setDragOverRoomId(roomId);
    }
  };

  const handleRoomDragLeave = (e: React.DragEvent, roomId: string) => {
    if (dragOverRoomId === roomId) {
      setDragOverRoomId(null);
    }
  };

  const handleItemDropOnRoom = async (e: React.DragEvent, targetRoom: Room) => {
    e.preventDefault();
    setDragOverRoomId(null);
    setDraggedItemId(null);

    try {
      const dataStr = e.dataTransfer.getData('application/json');
      if (!dataStr) return;
      const { itemId, fromRoomId } = JSON.parse(dataStr);

      if (!itemId || fromRoomId === targetRoom.id) return;

      const draggedItem = database?.items.find(i => i.id === itemId);
      // Direct move to room without sub-locations
      await api.moveItem(itemId, targetRoom.name, []);
      showAlert('success', `Moved "${draggedItem?.name || 'Item'}" to ${targetRoom.name}!`);
      await refreshData();
    } catch (err: any) {
      showAlert('error', err.message || 'Failed to move item.');
    }
  };

  const handleItemPointerDown = (item: Item) => {
    isHoldTriggeredRef.current = false;
    if (holdTimerRef.current) clearTimeout(holdTimerRef.current);

    holdTimerRef.current = setTimeout(() => {
      isHoldTriggeredRef.current = true;
      setHeldItem(item);
    }, 450);
  };

  const handleItemPointerUp = (item: Item, e: React.MouseEvent) => {
    if (holdTimerRef.current) {
      clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }

    if (isHoldTriggeredRef.current) {
      e.preventDefault();
      e.stopPropagation();
      return;
    }
  };

  const handleItemClick = (item: Item, e: React.MouseEvent) => {
    if (isHoldTriggeredRef.current) {
      e.preventDefault();
      e.stopPropagation();
      return;
    }
    setSelectedItemId(item.id);
  };

  if (rooms.length === 0) {
    return (
      <div className="max-w-xl mx-auto text-center py-16 px-6 bg-white rounded-3xl border border-[#E8E6DF] shadow-2xs space-y-6">
        <div className="w-16 h-16 rounded-2xl bg-stone-100 flex items-center justify-center text-[#2D5A43] mx-auto">
          <Layers className="w-8 h-8" />
        </div>
        <div className="space-y-2">
          <h2 className="text-2xl font-bold text-[#22211E]">No rooms in home memory yet.</h2>
          <p className="text-sm text-[#737168]">
            Add your bedrooms, kitchen, living room, or storage room. You can also use voice to add rooms and items.
          </p>
        </div>
        <button
          onClick={() => openManualAdd(undefined, 'ROOM')}
          className="px-6 py-3 bg-[#2D5A43] text-white rounded-xl font-bold hover:bg-[#234634] transition-all text-sm shadow-sm inline-flex items-center gap-2 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Create First Room</span>
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-6xl mx-auto pb-12">
      
      {/* Header Bar with Master Expand/Collapse and Add Room */}
      <div className="bg-white dark:bg-[#1E222A] rounded-3xl p-5 sm:p-6 border-2 border-stone-200 dark:border-[#2D3342] shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <Heading3DIcon 
            icon={<Layers className="w-7 h-7" />} 
            variant="emerald" 
            size="md" 
            badge={<span className="flex h-3 w-3 relative"><span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span><span className="relative inline-flex rounded-full h-3 w-3 bg-emerald-500"></span></span>}
          />
          <div>
            <h2 className="text-2xl sm:text-3xl font-black text-[#22211E] dark:text-white tracking-tight">Rooms & Storage Spaces</h2>
            <p className="text-sm sm:text-base text-[#54524B] dark:text-stone-300 mt-1 font-medium">
              Organized hierarchy of almiras, shelves, boxes, and items across {rooms.length} room{rooms.length > 1 ? 's' : ''}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Master Expand & Collapse Buttons */}
          <div className="inline-flex items-center bg-stone-100 dark:bg-[#252A34] p-1.5 rounded-2xl border-2 border-stone-200 dark:border-[#353D4E] text-xs sm:text-sm font-bold text-stone-700 dark:text-stone-300 shadow-2xs">
            <button
              onClick={handleExpandAll}
              className="px-3 py-1 rounded-xl hover:bg-white dark:hover:bg-[#1E222A] hover:text-[#2D5A43] dark:hover:text-[#388E5E] hover:shadow-2xs transition-all flex items-center gap-1.5 cursor-pointer font-bold"
              title="Expand all room cards and storage sections"
            >
              <ChevronsUpDown className="w-4 h-4" />
              <span>Expand All</span>
            </button>
            <span className="text-stone-300 dark:text-stone-600 mx-0.5 font-normal">|</span>
            <button
              onClick={handleCollapseAll}
              className="px-3 py-1 rounded-xl hover:bg-white dark:hover:bg-[#1E222A] hover:text-stone-900 dark:hover:text-white hover:shadow-2xs transition-all flex items-center gap-1.5 cursor-pointer font-bold"
              title="Collapse all room cards and storage sections"
            >
              <ChevronsDownUp className="w-4 h-4" />
              <span>Collapse All</span>
            </button>
          </div>

          {/* Add Room Button */}
          <button
            onClick={() => openManualAdd(undefined, 'ROOM')}
            className="px-4 py-2.5 bg-gradient-to-r from-stone-100 to-stone-200 dark:from-[#252A34] dark:to-[#2F3644] hover:from-stone-200 hover:to-stone-300 dark:hover:from-[#2F3644] dark:hover:to-[#384152] text-stone-900 dark:text-stone-100 rounded-2xl font-black text-xs sm:text-sm flex items-center gap-2 transition-all cursor-pointer border-2 border-stone-300 dark:border-[#3D4758] shadow-2xs active:scale-95"
          >
            <Plus className="w-4 h-4 text-stone-700 dark:text-stone-300" />
            <span>Add Room</span>
          </button>

          {/* Add Item Button */}
          <button
            onClick={() => openManualAdd(undefined, 'ITEM')}
            className="px-4.5 py-2.5 bg-gradient-to-r from-[#2D5A43] to-[#1F3D2E] dark:from-[#388E5E] dark:to-[#1B402B] text-white rounded-2xl font-black hover:from-[#234634] hover:to-[#172E23] transition-all text-xs sm:text-sm flex items-center gap-2 shadow-md cursor-pointer active:scale-95"
          >
            <Plus className="w-4.5 h-4.5" />
            <span>Add Item</span>
          </button>
        </div>
      </div>

      {/* Filter / Search Bar */}
      <div className="relative">
        <Search className="w-5 h-5 text-stone-400 absolute left-4 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Filter rooms or items inside..."
          className="w-full pl-12 pr-12 py-3.5 bg-white border-2 border-stone-200 rounded-2xl text-sm font-semibold text-[#22211E] outline-none focus:border-[#2D5A43] focus:ring-4 focus:ring-[#2D5A43]/10 shadow-2xs"
        />
        {searchQuery && (
          <button
            onClick={() => setSearchQuery('')}
            className="absolute right-4 top-1/2 -translate-y-1/2 text-xs text-stone-400 hover:text-stone-700 font-bold px-2 py-1"
          >
            CLEAR
          </button>
        )}
      </div>

      {/* Rooms List Grid */}
      <div className="space-y-4">
        {filteredRooms.length === 0 ? (
          <div className="bg-white rounded-2xl p-8 text-center border border-[#E8E6DF]">
            <p className="text-sm font-semibold text-stone-600">No rooms or items match "{searchQuery}"</p>
          </div>
        ) : (
          filteredRooms.map((room) => {
            const roomItems = database?.items.filter(i => i.roomId === room.id && i.sensitivity !== 'SENSITIVE') || [];
            const roomLocations = database?.locations.filter(l => l.roomId === room.id) || [];
            const isSelected = selectedRoomId === room.id;
            
            // Is this room expanded? (Default to true if undefined)
            const isRoomExpanded = expandedRooms[room.id] !== false;

            // Group items by sub-path
            const itemsByPath: Record<string, Item[]> = {};
            for (const item of roomItems) {
              const pathKey = item.locationPath.length > 1 ? item.locationPath.slice(1).join(' → ') : '__direct__';
              if (!itemsByPath[pathKey]) itemsByPath[pathKey] = [];
              itemsByPath[pathKey].push(item);
            }

            const pathCount = Object.keys(itemsByPath).length;

            return (
              <div 
                key={room.id}
                onDragOver={(e) => handleRoomDragOver(e, room.id)}
                onDragLeave={(e) => handleRoomDragLeave(e, room.id)}
                onDrop={(e) => handleItemDropOnRoom(e, room)}
                className={`bg-white rounded-2xl border transition-all overflow-hidden shadow-2xs ${
                  dragOverRoomId === room.id 
                    ? 'border-emerald-600 ring-4 ring-emerald-400/30 bg-emerald-50/50' 
                    : isSelected 
                    ? 'border-[#2D5A43] ring-2 ring-[#2D5A43]/15' 
                    : 'border-[#E8E6DF]'
                }`}
              >
                {/* Drag over drop prompt */}
                {dragOverRoomId === room.id && (
                  <div className="bg-[#2D5A43] text-white text-xs font-bold text-center py-2 animate-pulse flex items-center justify-center gap-2">
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Drop item to move into {room.name}</span>
                  </div>
                )}
                {/* Room Card Header with Expand/Collapse & Actions */}
                <div className="p-4 sm:p-5 bg-gradient-to-r from-stone-50 via-white to-stone-50 border-b-2 border-stone-200 flex flex-wrap items-center justify-between gap-3.5">
                  
                  {/* Left: Expand/Collapse toggle & Room Title */}
                  <div className="flex items-center gap-3.5">
                    {/* Room Chevron Toggle Button */}
                    <button
                      onClick={() => toggleRoom(room.id)}
                      className="w-10 h-10 rounded-2xl bg-white border-2 border-stone-300 hover:bg-stone-100 flex items-center justify-center text-stone-800 transition-all cursor-pointer shadow-2xs active:scale-95"
                      title={isRoomExpanded ? 'Collapse Room' : 'Expand Room'}
                    >
                      {isRoomExpanded ? (
                        <ChevronDown className="w-5 h-5 text-[#2D5A43]" />
                      ) : (
                        <ChevronRight className="w-5 h-5 text-stone-600" />
                      )}
                    </button>

                    <div>
                      {editingRoomId === room.id ? (
                        <div className="flex items-center gap-2">
                          <input
                            type="text"
                            value={editRoomName}
                            onChange={(e) => setEditRoomName(e.target.value)}
                            className="px-3 py-1.5 text-base font-bold border-2 rounded-xl bg-white outline-none focus:border-[#2D5A43]"
                            autoFocus
                          />
                          <button
                            onClick={() => handleRenameRoom(room.id)}
                            className="px-3 py-1.5 text-xs sm:text-sm bg-[#2D5A43] text-white rounded-xl font-black cursor-pointer shadow-2xs"
                          >
                            Save
                          </button>
                          <button
                            onClick={() => setEditingRoomId(null)}
                            className="px-3 py-1.5 text-xs sm:text-sm bg-stone-200 text-stone-800 rounded-xl font-bold cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <div className="flex items-center gap-2">
                          <h3 
                            onClick={() => toggleRoom(room.id)}
                            className="text-lg sm:text-xl font-black text-[#22211E] tracking-tight cursor-pointer hover:text-[#2D5A43] transition-colors"
                          >
                            {room.name}
                          </h3>
                          <button
                            onClick={() => {
                              setEditingRoomId(room.id);
                              setEditRoomName(room.name);
                            }}
                            className="text-stone-400 hover:text-stone-700 p-1 cursor-pointer"
                            title="Rename room"
                          >
                            <Edit2 className="w-4 h-4" />
                          </button>
                        </div>
                      )}

                      <div className="flex items-center gap-2 text-xs sm:text-sm text-[#54524B] mt-0.5 font-bold">
                        <span className="text-[#2D5A43]">{roomItems.length} item{roomItems.length !== 1 ? 's' : ''}</span>
                        <span>•</span>
                        <span>{pathCount} storage section{pathCount !== 1 ? 's' : ''}</span>
                      </div>
                    </div>
                  </div>

                  {/* Right: Room Actions (Quick Add Item, QR, PDF, Collapse/Expand Pill) */}
                  <div className="flex flex-wrap items-center gap-2">
                    {/* Quick Add Item in this Room */}
                    <button
                      onClick={() => openManualAdd(room.name, 'ITEM')}
                      className="px-3 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-950 text-xs sm:text-sm font-black flex items-center gap-1.5 transition-all cursor-pointer border border-emerald-300 shadow-2xs active:scale-95"
                      title={`Add item specifically to ${room.name}`}
                    >
                      <Plus className="w-4 h-4 text-emerald-700" />
                      <span className="hidden sm:inline">Add Item Here</span>
                    </button>

                    {/* QR Code Action */}
                    <button
                      onClick={() => openQRModal({ type: 'ROOM', room })}
                      className="px-3 py-2 rounded-xl border-2 border-emerald-200 bg-white hover:bg-emerald-50 text-xs sm:text-sm font-bold text-[#2D5A43] flex items-center gap-1.5 transition-all shadow-2xs cursor-pointer active:scale-95"
                      title="Generate / View Room QR & PDF Inventory"
                    >
                      <QrCode className="w-4 h-4 text-[#2D5A43]" />
                      <span className="hidden sm:inline">QR Code</span>
                    </button>

                    {/* PDF Download */}
                    <button
                      onClick={() => handleDownloadPDF(room)}
                      className="px-3 py-2 rounded-xl border-2 border-blue-200 bg-blue-50/50 hover:bg-blue-100 text-xs sm:text-sm font-bold text-blue-950 flex items-center gap-1.5 transition-all shadow-2xs cursor-pointer active:scale-95"
                      title="Download Official Room Inventory PDF"
                    >
                      <FileText className="w-4 h-4 text-blue-700" />
                      <span className="hidden sm:inline">PDF</span>
                    </button>

                    {/* Print Inventory */}
                    <button
                      onClick={() => handlePrintPDF(room)}
                      className="p-2 rounded-xl border-2 border-stone-200 bg-white hover:bg-stone-100 text-xs text-[#22211E] transition-all shadow-2xs cursor-pointer active:scale-95"
                      title="Print Room Inventory"
                    >
                      <Printer className="w-4 h-4 text-stone-700" />
                    </button>

                    {/* Delete Room */}
                    <button
                      onClick={() => setDeletingRoomId(room.id)}
                      className="p-2 rounded-xl border-2 border-rose-200 bg-rose-50 hover:bg-rose-100 text-xs text-rose-700 transition-all cursor-pointer active:scale-95"
                      title="Delete room"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>

                    {/* Collapse / Expand Toggle Button */}
                    <button
                      onClick={() => toggleRoom(room.id)}
                      className="px-3 py-2 rounded-xl bg-stone-100 hover:bg-stone-200 border border-stone-300 text-stone-800 text-xs sm:text-sm font-extrabold flex items-center gap-1 transition-all cursor-pointer shadow-2xs active:scale-95"
                    >
                      <span>{isRoomExpanded ? 'Collapse' : 'Expand'}</span>
                      {isRoomExpanded ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                {/* Confirm Room Deletion Warning */}
                {deletingRoomId === room.id && (
                  <div className="p-4 bg-red-50 border-b border-red-200 text-xs text-red-900 flex items-center justify-between gap-4">
                    <div>
                      <p className="font-bold">Delete "{room.name}" and all {roomItems.length} items inside it?</p>
                      <p className="text-red-700 mt-0.5">This will permanently remove all storage locations and recorded items in this room.</p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        onClick={() => handleDeleteRoom(room.id)}
                        className="px-3 py-1.5 bg-red-600 text-white rounded-lg font-bold hover:bg-red-700 cursor-pointer"
                      >
                        Yes, Delete Room
                      </button>
                      <button
                        onClick={() => setDeletingRoomId(null)}
                        className="px-3 py-1.5 bg-white border border-stone-300 text-stone-700 rounded-lg font-medium cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}

                {/* Collapsed Room Quick Summary Preview */}
                {!isRoomExpanded && roomItems.length > 0 && (
                  <div 
                    onClick={() => toggleRoom(room.id)}
                    className="p-3 bg-stone-50/40 hover:bg-stone-50 cursor-pointer flex items-center justify-between text-xs text-[#737168] transition-colors"
                  >
                    <div className="flex items-center gap-2 truncate">
                      <Folder className="w-3.5 h-3.5 text-stone-400 shrink-0" />
                      <span className="truncate">
                        Items inside: {roomItems.slice(0, 5).map(i => i.name).join(', ')}
                        {roomItems.length > 5 && ` +${roomItems.length - 5} more`}
                      </span>
                    </div>
                    <span className="text-[#2D5A43] font-bold shrink-0 ml-2">Click to expand</span>
                  </div>
                )}

                {/* Expanded Content: Room Nested Storage Hierarchy & Items */}
                {isRoomExpanded && (
                  <div className="p-5 space-y-4 animate-in fade-in duration-150">
                    {roomItems.length === 0 ? (
                      <div className="py-6 px-4 text-center bg-stone-50/50 rounded-xl border border-dashed border-stone-200 space-y-2">
                        <p className="text-xs text-stone-500 font-medium">No items stored in {room.name} yet.</p>
                        <button
                          onClick={() => openManualAdd(room.name, 'ITEM')}
                          className="px-3.5 py-1.5 bg-[#2D5A43] text-white rounded-lg text-xs font-bold hover:bg-[#234634] inline-flex items-center gap-1.5 cursor-pointer shadow-2xs"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Add Item to {room.name}</span>
                        </button>
                      </div>
                    ) : (
                      <div className="space-y-3">
                        {Object.entries(itemsByPath).map(([locPath, items]) => {
                          const sectionKey = `${room.id}_${locPath}`;
                          // Default to expanded (true) unless explicitly collapsed
                          const isSectionExpanded = expandedSections[sectionKey] !== false;

                          return (
                            <div key={locPath} className="border border-[#E8E6DF] rounded-xl overflow-hidden bg-white shadow-2xs">
                              {/* Storage Spot Header with individual collapse/expand */}
                              <div 
                                onClick={() => toggleSection(sectionKey)}
                                className="px-4 sm:px-5 py-3.5 bg-gradient-to-r from-stone-50 to-white hover:bg-stone-100 border-b-2 border-stone-200 flex items-center justify-between cursor-pointer transition-colors"
                              >
                                <div className="flex items-center gap-3">
                                  {isSectionExpanded ? (
                                    <FolderOpen className="w-5 h-5 text-[#2D5A43]" />
                                  ) : (
                                    <Folder className="w-5 h-5 text-stone-500" />
                                  )}
                                  <div>
                                    <span className="font-black text-sm sm:text-base text-[#22211E]">
                                      {locPath === '__direct__' ? `General ${room.name} Area` : locPath}
                                    </span>
                                  </div>
                                </div>

                                <div className="flex items-center gap-3">
                                  <span className="text-xs font-black text-stone-700 bg-white px-2.5 py-1 rounded-full border border-stone-300 shadow-2xs">
                                    {items.length} item{items.length !== 1 ? 's' : ''}
                                  </span>
                                  <div className="text-stone-500">
                                    {isSectionExpanded ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                                  </div>
                                </div>
                              </div>

                              {/* Items list inside this storage spot */}
                              {isSectionExpanded && (
                                <div className="divide-y divide-stone-100 p-2 animate-in fade-in duration-100">
                                  {items.map((item) => {
                                    const micro = getItemMicroIcon(item.name, item.locationPath);
                                    return (
                                      <div
                                        key={item.id}
                                        draggable={true}
                                        onDragStart={(e) => handleItemDragStart(e, item)}
                                        onDragEnd={handleItemDragEnd}
                                        onMouseDown={() => handleItemPointerDown(item)}
                                        onMouseUp={(e) => handleItemPointerUp(item, e)}
                                        onClick={(e) => handleItemClick(item, e)}
                                        onContextMenu={(e) => {
                                          e.preventDefault();
                                          setHeldItem(item);
                                        }}
                                        className="p-3 sm:p-3.5 rounded-2xl hover:bg-stone-50 flex flex-col sm:flex-row sm:items-center justify-between gap-3 cursor-grab active:cursor-grabbing transition-all group select-none border border-transparent hover:border-stone-200 shadow-2xs"
                                        title={`"${item.name}" (Drag to another room header to move • Hold or right-click to Rename / Delete)`}
                                      >
                                        <div className="flex items-center gap-3 min-w-0">
                                          <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border-2 ${micro.bgClass} ${micro.textClass} ${micro.borderClass}`}>
                                            {micro.icon}
                                          </div>
                                          <div className="min-w-0">
                                            <div className="flex items-center gap-2 flex-wrap">
                                              <span className="text-base sm:text-lg font-black text-[#22211E] group-hover:text-[#2D5A43] transition-colors truncate">
                                                {item.name}
                                              </span>
                                              {item.quantity && item.quantity > 1 && (
                                                <span className="text-xs font-bold text-stone-500">(Qty: {item.quantity})</span>
                                              )}
                                              {item.isTemporary && (
                                                <span className="text-xs font-black px-2 py-0.5 bg-amber-100 text-amber-900 border border-amber-300 rounded-full shrink-0">
                                                  Temporary
                                                </span>
                                              )}
                                              {item.sensitivity === 'SENSITIVE' && (
                                                <span className="text-xs font-black px-2 py-0.5 bg-rose-100 text-rose-900 border border-rose-300 rounded-full flex items-center gap-1 shrink-0">
                                                  <Lock className="w-3 h-3" />
                                                  Protected
                                                </span>
                                              )}
                                            </div>
                                            {item.description && (
                                              <p className="text-xs sm:text-sm text-stone-600 mt-0.5 truncate font-medium">{item.description}</p>
                                            )}
                                          </div>
                                        </div>

                                        <div className="flex items-center gap-1.5 shrink-0 self-end sm:self-auto flex-wrap">
                                          {/* Quick Rename Button */}
                                          <button
                                            type="button"
                                            onClick={(e) => {
                                              e.stopPropagation();
                                              setHeldItemMode('RENAME');
                                              setHeldItem(item);
                                            }}
                                            className="p-1.5 sm:p-2 hover:bg-stone-200 text-stone-700 rounded-xl text-xs font-bold flex items-center gap-1 transition-colors cursor-pointer border border-stone-300 bg-stone-50 shadow-2xs active:scale-95"
                                            title="Rename this item"
                                          >
                                            <Edit2 className="w-3.5 h-3.5 text-[#2D5A43]" />
                                            <span className="text-[11px] font-bold hidden sm:inline">Rename</span>
                                          </button>

                                          {/* Quick Delete Button */}
                                          <button
                                            type="button"
                                            onClick={(e) => {
                                              e.stopPropagation();
                                              setHeldItemMode('DELETE_CONFIRM');
                                              setHeldItem(item);
                                            }}
                                            className="p-1.5 sm:p-2 hover:bg-rose-100 text-rose-700 rounded-xl text-xs font-bold flex items-center gap-1 transition-colors cursor-pointer border border-rose-200 bg-rose-50 shadow-2xs active:scale-95"
                                            title="Delete this item from room"
                                          >
                                            <Trash2 className="w-3.5 h-3.5 text-rose-600" />
                                            <span className="text-[11px] font-bold hidden sm:inline">Delete</span>
                                          </button>

                                          {/* Item QR Code Action */}
                                          <button
                                            type="button"
                                            onClick={(e) => {
                                              e.stopPropagation();
                                              openQRModal({ type: 'ITEM', item });
                                            }}
                                            className="p-1.5 sm:p-2 hover:bg-emerald-100 text-emerald-900 rounded-xl text-xs font-bold flex items-center gap-1 transition-colors cursor-pointer border border-emerald-200 bg-emerald-50/50 shadow-2xs active:scale-95"
                                            title="Generate QR & Printable PDF Tag for this item"
                                          >
                                            <QrCode className="w-3.5 h-3.5 text-emerald-700" />
                                            <span className="text-[11px] font-bold hidden sm:inline">QR Tag</span>
                                          </button>

                                          {/* Hold Quick Action Button */}
                                          <button
                                            type="button"
                                            onClick={(e) => {
                                              e.stopPropagation();
                                              setHeldItemMode('ACTIONS');
                                              setHeldItem(item);
                                            }}
                                            className="p-1.5 sm:p-2 hover:bg-stone-200 text-stone-800 rounded-xl text-xs font-bold flex items-center gap-1 transition-colors cursor-pointer border border-stone-300 bg-stone-100 shadow-2xs active:scale-95"
                                            title="More Options (Move, Temporary, Full History)"
                                          >
                                            <Edit3 className="w-3.5 h-3.5 text-stone-600" />
                                            <span className="text-[11px] font-bold hidden sm:inline">Options</span>
                                          </button>

                                          <div className="flex items-center gap-0.5 text-xs text-stone-400 group-hover:text-[#2D5A43] font-bold pl-0.5">
                                            <ChevronRight className="w-4 h-4" />
                                          </div>
                                        </div>
                                      </div>
                                    );
                                  })}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Hold / Quick Action Modal */}
      {heldItem && (
        <ItemHoldActionModal
          item={heldItem}
          initialMode={heldItemMode}
          onClose={() => {
            setHeldItem(null);
            setHeldItemMode('ACTIONS');
          }}
        />
      )}

    </div>
  );
};

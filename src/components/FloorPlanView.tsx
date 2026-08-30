/**
 * Smart Home Memory - 2D Floor Plan & Canvas Layout Generator
 * Provides an interactive 2D floor plan view where users can:
 * 1. Define and rearrange room shapes on a canvas grid.
 * 2. Drag & drop items between room boxes to update their locations.
 * 3. Hold (long-press) any item to Rename, Delete, or Move it.
 * 4. Micro-density layout with contextual icons for organizing many items in small spaces.
 */

import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { 
  Maximize2, 
  ZoomIn, 
  ZoomOut, 
  RotateCcw, 
  Plus, 
  Move, 
  Layers, 
  Search, 
  Grid, 
  Download, 
  Printer, 
  Lock, 
  Sparkles, 
  Trash2, 
  Edit3, 
  Check, 
  X, 
  ChevronRight, 
  HelpCircle,
  Clock,
  LayoutGrid,
  Info,
  FolderOpen,
  ArrowRight,
  MapPin
} from 'lucide-react';
import { useHome } from '../context/HomeContext';
import { Room, Item, FloorPlanRoomShape } from '../types';
import { api } from '../services/api';
import { getItemMicroIcon } from '../utils/itemIcons';
import { ItemHoldActionModal } from './ItemHoldActionModal';
import { Heading3DIcon } from './Heading3DIcon';

const DEFAULT_ROOM_COLORS = [
  '#F0FDF4', // Emerald soft
  '#EFF6FF', // Blue soft
  '#FEFCE8', // Amber soft
  '#FAF5FF', // Purple soft
  '#FFF1F2', // Rose soft
  '#F0FDFA', // Teal soft
  '#F5F5F4', // Stone soft
  '#FFF7ED', // Orange soft
];

const STORAGE_KEY = 'smart_home_floorplan_shapes_v2';

// Global memory for reliable drag-and-drop across browsers and iframes
let activeDragItemGlobal: Item | null = null;

export const FloorPlanView: React.FC = () => {
  const { 
    database, 
    refreshData, 
    showAlert, 
    setSelectedItemId, 
    openManualAdd,
    setActiveTab,
    isSecureUnlocked
  } = useHome();

  const rooms = database?.rooms || [];
  const items = database?.items.filter(i => isSecureUnlocked || i.sensitivity !== 'SENSITIVE') || [];

  // Canvas Viewport State (Zoom & Pan)
  const [zoom, setZoom] = useState<number>(1);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isPanning, setIsPanning] = useState(false);
  const [startPanPos, setStartPanPos] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [snapToGrid, setSnapToGrid] = useState(true);

  // Search filter across floor plan items
  const [searchFilter, setSearchFilter] = useState('');

  // Selected & Held Items
  const [heldItem, setHeldItem] = useState<Item | null>(null);
  const [draggedItemId, setDraggedItemId] = useState<string | null>(null);
  const [dragOverRoomId, setDragOverRoomId] = useState<string | null>(null);

  // Long press timer ref
  const holdTimerRef = useRef<NodeJS.Timeout | null>(null);
  const isHoldTriggeredRef = useRef<boolean>(false);

  // Room Shapes on Canvas
  const [roomShapes, setRoomShapes] = useState<FloorPlanRoomShape[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // ignore
    }
    return [];
  });

  // Active dragging / resizing room shape
  const [activeDraggingShapeId, setActiveDraggingShapeId] = useState<string | null>(null);
  const [dragOffset, setDragOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [resizingShapeId, setResizingShapeId] = useState<string | null>(null);
  const [initialResizeDims, setInitialResizeDims] = useState<{ width: number; height: number; mouseX: number; mouseY: number }>({ width: 0, height: 0, mouseX: 0, mouseY: 0 });

  // Add Room Shape Modal state
  const [isAddShapeModalOpen, setIsAddShapeModalOpen] = useState(false);
  const [selectedRoomIdForShape, setSelectedRoomIdForShape] = useState<string>('');

  const canvasContainerRef = useRef<HTMLDivElement>(null);

  // Synchronize room shapes with database rooms:
  // If rooms exist in database but have no shape on canvas, auto-generate positions.
  useEffect(() => {
    if (rooms.length === 0) return;

    setRoomShapes((prev) => {
      const existingRoomIds = new Set(prev.map(s => s.roomId));
      const newShapes = [...prev];

      let addedAny = false;
      let col = (prev.length % 3);
      let row = Math.floor(prev.length / 3);

      rooms.forEach((r, idx) => {
        if (!existingRoomIds.has(r.id)) {
          addedAny = true;
          const x = 40 + (col * 310);
          const y = 40 + (row * 240);
          newShapes.push({
            id: `shape_${r.id}_${Date.now()}`,
            roomId: r.id,
            x: Math.max(20, x),
            y: Math.max(20, y),
            width: 290,
            height: 220,
            color: DEFAULT_ROOM_COLORS[(prev.length + idx) % DEFAULT_ROOM_COLORS.length]
          });
          col = (col + 1) % 3;
          if (col === 0) row++;
        }
      });

      if (addedAny) {
        try {
          localStorage.setItem(STORAGE_KEY, JSON.stringify(newShapes));
        } catch {
          // ignore
        }
        return newShapes;
      }
      return prev;
    });
  }, [rooms]);

  // Persist shapes to localStorage
  const saveShapes = useCallback((updated: FloorPlanRoomShape[]) => {
    setRoomShapes(updated);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
    } catch {
      // ignore
    }
  }, []);

  // Preset Layout Generators
  const applyPresetLayout = (type: 'auto' | 'studio' | '2bhk' | 'compact') => {
    if (rooms.length === 0) {
      showAlert('info', 'Create at least one room first to generate a layout.');
      return;
    }

    let generated: FloorPlanRoomShape[] = [];

    if (type === 'studio') {
      // 1 Main room + side rooms
      rooms.forEach((r, idx) => {
        const color = DEFAULT_ROOM_COLORS[idx % DEFAULT_ROOM_COLORS.length];
        if (idx === 0) {
          generated.push({ id: `shape_${r.id}`, roomId: r.id, x: 40, y: 40, width: 440, height: 280, color });
        } else if (idx === 1) {
          generated.push({ id: `shape_${r.id}`, roomId: r.id, x: 500, y: 40, width: 280, height: 280, color });
        } else {
          generated.push({ id: `shape_${r.id}`, roomId: r.id, x: 40 + ((idx - 2) * 260), y: 340, width: 240, height: 200, color });
        }
      });
    } else if (type === '2bhk') {
      // Living in center, bedrooms and kitchen around
      rooms.forEach((r, idx) => {
        const color = DEFAULT_ROOM_COLORS[idx % DEFAULT_ROOM_COLORS.length];
        if (idx === 0) {
          generated.push({ id: `shape_${r.id}`, roomId: r.id, x: 340, y: 40, width: 360, height: 270, color }); // Central Living
        } else if (idx === 1) {
          generated.push({ id: `shape_${r.id}`, roomId: r.id, x: 40, y: 40, width: 280, height: 230, color }); // Bed 1
        } else if (idx === 2) {
          generated.push({ id: `shape_${r.id}`, roomId: r.id, x: 40, y: 290, width: 280, height: 230, color }); // Bed 2
        } else if (idx === 3) {
          generated.push({ id: `shape_${r.id}`, roomId: r.id, x: 720, y: 40, width: 260, height: 230, color }); // Kitchen
        } else {
          generated.push({ id: `shape_${r.id}`, roomId: r.id, x: 340 + ((idx - 4) * 260), y: 330, width: 240, height: 190, color });
        }
      });
    } else {
      // Auto / Compact Grid Layout
      const cols = Math.max(2, Math.ceil(Math.sqrt(rooms.length)));
      rooms.forEach((r, idx) => {
        const row = Math.floor(idx / cols);
        const col = idx % cols;
        const color = DEFAULT_ROOM_COLORS[idx % DEFAULT_ROOM_COLORS.length];
        generated.push({
          id: `shape_${r.id}`,
          roomId: r.id,
          x: 40 + (col * 310),
          y: 40 + (row * 240),
          width: 290,
          height: 220,
          color
        });
      });
    }

    saveShapes(generated);
    setPan({ x: 0, y: 0 });
    setZoom(1);
    showAlert('success', 'Generated floor plan layout.');
  };

  // Drag & Drop Items Between Rooms
  const handleItemDragStart = (e: React.DragEvent, item: Item) => {
    if (holdTimerRef.current) {
      clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
    isHoldTriggeredRef.current = false;

    activeDragItemGlobal = item;
    try {
      e.dataTransfer.setData('text/plain', item.id);
      e.dataTransfer.setData('application/json', JSON.stringify({ itemId: item.id, fromRoomId: item.roomId, itemName: item.name }));
      e.dataTransfer.effectAllowed = 'move';
    } catch (err) {
      console.warn('DataTransfer error:', err);
    }
    setDraggedItemId(item.id);
  };

  const handleItemDragEnd = () => {
    activeDragItemGlobal = null;
    setDraggedItemId(null);
    setDragOverRoomId(null);
  };

  const handleRoomDragOver = (e: React.DragEvent, roomId: string) => {
    e.preventDefault();
    e.stopPropagation();
    try {
      e.dataTransfer.dropEffect = 'move';
    } catch {
      // ignore
    }
    if (dragOverRoomId !== roomId) {
      setDragOverRoomId(roomId);
    }
  };

  const handleRoomDragLeave = (e: React.DragEvent, roomId: string) => {
    e.preventDefault();
    e.stopPropagation();
    // Only reset if leaving the room boundary itself
    const relatedTarget = e.relatedTarget as HTMLElement | null;
    const roomElement = document.getElementById(`room-shape-${roomId}`);
    if (roomElement && relatedTarget && roomElement.contains(relatedTarget)) {
      return;
    }
    if (dragOverRoomId === roomId) {
      setDragOverRoomId(null);
    }
  };

  const handleItemDropOnRoom = async (e: React.DragEvent, targetRoom: Room) => {
    e.preventDefault();
    e.stopPropagation();
    setDragOverRoomId(null);
    const draggingId = draggedItemId || activeDragItemGlobal?.id;
    setDraggedItemId(null);
    activeDragItemGlobal = null;

    try {
      let resolvedItemId: string | null = draggingId || null;

      try {
        const jsonStr = e.dataTransfer.getData('application/json');
        if (jsonStr) {
          const parsed = JSON.parse(jsonStr);
          if (parsed.itemId) resolvedItemId = parsed.itemId;
        }
      } catch {
        // ignore
      }

      if (!resolvedItemId) {
        const textStr = e.dataTransfer.getData('text/plain');
        if (textStr) resolvedItemId = textStr;
      }

      if (!resolvedItemId) {
        return;
      }

      const draggedItem = items.find(i => i.id === resolvedItemId);
      if (!draggedItem) return;

      if (draggedItem.roomId === targetRoom.id) {
        showAlert('info', `"${draggedItem.name}" is already in ${targetRoom.name}.`);
        return;
      }

      const fromRoom = rooms.find(r => r.id === draggedItem.roomId);

      // Perform move directly to room with NO inside sub-location hierarchy: targetLocationHierarchy = []
      await api.moveItem(draggedItem.id, targetRoom.name, []);
      showAlert('success', `Moved "${draggedItem.name}" from ${fromRoom?.name || 'Previous Room'} to ${targetRoom.name}!`);
      await refreshData();
    } catch (err: any) {
      showAlert('error', err.message || 'Failed to move item.');
    }
  };

  // Hold / Long Press Interaction for Items
  const handleItemPointerDown = (item: Item) => {
    isHoldTriggeredRef.current = false;
    if (holdTimerRef.current) clearTimeout(holdTimerRef.current);

    holdTimerRef.current = setTimeout(() => {
      isHoldTriggeredRef.current = true;
      setHeldItem(item);
    }, 450); // 450ms hold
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
    // Normal single click opens item details
    setSelectedItemId(item.id);
  };

  // Canvas Pan & Zoom (Mouse & Touch)
  const handleCanvasMouseDown = (e: React.MouseEvent) => {
    if ((e.target as HTMLElement).id === 'canvas-grid-bg') {
      setIsPanning(true);
      setStartPanPos({ x: e.clientX - pan.x, y: e.clientY - pan.y });
    }
  };

  const handleCanvasMouseMove = (e: React.MouseEvent) => {
    if (isPanning) {
      setPan({
        x: e.clientX - startPanPos.x,
        y: e.clientY - startPanPos.y
      });
    } else if (activeDraggingShapeId) {
      // Dragging a room shape
      const gridSize = snapToGrid ? 20 : 1;
      const rawX = (e.clientX - dragOffset.x) / zoom;
      const rawY = (e.clientY - dragOffset.y) / zoom;

      const snappedX = Math.max(10, Math.round(rawX / gridSize) * gridSize);
      const snappedY = Math.max(10, Math.round(rawY / gridSize) * gridSize);

      setRoomShapes(prev => prev.map(s => s.id === activeDraggingShapeId ? { ...s, x: snappedX, y: snappedY } : s));
    } else if (resizingShapeId) {
      // Resizing a room shape
      const gridSize = snapToGrid ? 20 : 1;
      const deltaX = (e.clientX - initialResizeDims.mouseX) / zoom;
      const deltaY = (e.clientY - initialResizeDims.mouseY) / zoom;

      const newW = Math.max(180, Math.round((initialResizeDims.width + deltaX) / gridSize) * gridSize);
      const newH = Math.max(140, Math.round((initialResizeDims.height + deltaY) / gridSize) * gridSize);

      setRoomShapes(prev => prev.map(s => s.id === resizingShapeId ? { ...s, width: newW, height: newH } : s));
    }
  };

  const handleCanvasMouseUp = () => {
    if (isPanning) setIsPanning(false);
    if (activeDraggingShapeId) {
      setActiveDraggingShapeId(null);
      saveShapes(roomShapes);
    }
    if (resizingShapeId) {
      setResizingShapeId(null);
      saveShapes(roomShapes);
    }
  };

  // Touch Handlers for Mobile Canvas
  const [touchPinchDist, setTouchPinchDist] = useState<number | null>(null);

  const handleCanvasTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length === 1) {
      const t = e.touches[0];
      setIsPanning(true);
      setStartPanPos({ x: t.clientX - pan.x, y: t.clientY - pan.y });
      setTouchPinchDist(null);
    } else if (e.touches.length === 2) {
      setIsPanning(false);
      const dist = Math.hypot(
        e.touches[0].clientX - e.touches[1].clientX,
        e.touches[0].clientY - e.touches[1].clientY
      );
      setTouchPinchDist(dist);
    }
  };

  const handleCanvasTouchMove = (e: React.TouchEvent) => {
    if (e.touches.length === 1 && isPanning) {
      const t = e.touches[0];
      setPan({
        x: t.clientX - startPanPos.x,
        y: t.clientY - startPanPos.y
      });
    } else if (e.touches.length === 2 && touchPinchDist !== null) {
      const dist = Math.hypot(
        e.touches[0].clientX - e.touches[1].clientX,
        e.touches[0].clientY - e.touches[1].clientY
      );
      const factor = dist / touchPinchDist;
      setZoom(prev => Math.min(2, Math.max(0.5, prev * factor)));
      setTouchPinchDist(dist);
    }
  };

  const handleCanvasTouchEnd = () => {
    setIsPanning(false);
    setTouchPinchDist(null);
  };

  // Room Shape Drag & Resize handlers
  const handleRoomShapeDragStart = (e: React.MouseEvent, shape: FloorPlanRoomShape) => {
    e.stopPropagation();
    setActiveDraggingShapeId(shape.id);
    setDragOffset({
      x: e.clientX - (shape.x * zoom),
      y: e.clientY - (shape.y * zoom)
    });
  };

  const handleRoomShapeResizeStart = (e: React.MouseEvent, shape: FloorPlanRoomShape) => {
    e.stopPropagation();
    setResizingShapeId(shape.id);
    setInitialResizeDims({
      width: shape.width,
      height: shape.height,
      mouseX: e.clientX,
      mouseY: e.clientY
    });
  };

  const handleRemoveShape = (shapeId: string) => {
    const updated = roomShapes.filter(s => s.id !== shapeId);
    saveShapes(updated);
    showAlert('info', 'Removed room shape from floor plan canvas.');
  };

  const handleAddRoomShape = (roomId: string) => {
    const room = rooms.find(r => r.id === roomId);
    if (!room) return;

    const newShape: FloorPlanRoomShape = {
      id: `shape_${roomId}_${Date.now()}`,
      roomId,
      x: 60,
      y: 60,
      width: 290,
      height: 220,
      color: DEFAULT_ROOM_COLORS[roomShapes.length % DEFAULT_ROOM_COLORS.length]
    };

    const updated = [...roomShapes, newShape];
    saveShapes(updated);
    setIsAddShapeModalOpen(false);
    showAlert('success', `Added ${room.name} shape to floor plan.`);
  };

  // Filtered items highlighting
  const matchingItemIds = useMemo(() => {
    if (!searchFilter.trim()) return new Set<string>();
    const q = searchFilter.toLowerCase().trim();
    const set = new Set<string>();
    items.forEach(i => {
      if (
        i.name.toLowerCase().includes(q) || 
        i.locationPath.some(p => p.toLowerCase().includes(q)) ||
        (i.tags && i.tags.some(t => t.toLowerCase().includes(q)))
      ) {
        set.add(i.id);
      }
    });
    return set;
  }, [items, searchFilter]);

  return (
    <div className="space-y-4 pb-12">
      
      {/* =========================================================================
          TOP TOOLBAR & CONTROLS
         ========================================================================= */}
      <div className="bg-white dark:bg-[#1E222A] rounded-3xl p-5 sm:p-6 border-2 border-stone-200 dark:border-[#2D3342] shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <Heading3DIcon 
            icon={<LayoutGrid className="w-7 h-7" />} 
            variant="teal" 
            size="md" 
            badge={<span className="flex h-3 w-3 relative"><span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-teal-400 opacity-75"></span><span className="relative inline-flex rounded-full h-3 w-3 bg-teal-500"></span></span>}
          />
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-2xl sm:text-3xl font-black text-[#22211E] dark:text-white tracking-tight">
                2D Floor Plan & Layout Canvas
              </h2>
              <span className="text-xs font-black px-2.5 py-0.5 rounded-full bg-teal-100 dark:bg-teal-950/60 text-teal-800 dark:text-teal-300 border border-teal-300 dark:border-teal-700">
                Interactive Drag & Drop
              </span>
            </div>
            <p className="text-sm sm:text-base text-[#54524B] dark:text-stone-300 mt-1 font-medium">
              Drag & drop items between room boxes to move them directly • Hold or click any item to Rename, Move, or Delete
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          
          {/* Preset Layout Generator Dropdown / Buttons */}
          <div className="inline-flex items-center bg-stone-100 p-1 rounded-xl border border-stone-200 text-xs font-semibold text-stone-700">
            <button
              onClick={() => applyPresetLayout('auto')}
              className="px-2.5 py-1.5 rounded-lg hover:bg-white hover:text-[#2D5A43] hover:shadow-2xs transition-all flex items-center gap-1 cursor-pointer"
              title="Auto-arrange all rooms in a clean grid"
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              <span>Auto Arrange</span>
            </button>
            <span className="text-stone-300">|</span>
            <button
              onClick={() => applyPresetLayout('2bhk')}
              className="px-2.5 py-1.5 rounded-lg hover:bg-white hover:text-stone-900 hover:shadow-2xs transition-all cursor-pointer"
              title="Apply 2BHK Apartment Layout"
            >
              <span>2 BHK Plan</span>
            </button>
            <span className="text-stone-300">|</span>
            <button
              onClick={() => applyPresetLayout('studio')}
              className="px-2.5 py-1.5 rounded-lg hover:bg-white hover:text-stone-900 hover:shadow-2xs transition-all cursor-pointer"
              title="Apply Studio / Open Layout"
            >
              <span>Studio</span>
            </button>
          </div>

          {/* Add Room Shape */}
          <button
            id="add-room-shape-btn"
            onClick={() => setIsAddShapeModalOpen(true)}
            className="px-3.5 py-2 bg-[#2D5A43] text-white rounded-xl font-bold hover:bg-[#234634] transition-all text-xs flex items-center gap-1.5 shadow-2xs cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Room Shape</span>
          </button>

        </div>
      </div>

      {/* =========================================================================
          CANVAS TOOLBAR (Zoom, Grid Snap, Search, Stats)
         ========================================================================= */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-[#FAF9F5] p-3 rounded-2xl border border-[#E8E6DF]">
        
        {/* Search filter in 2D layout */}
        <div className="relative flex-1 min-w-[200px] max-w-sm">
          <Search className="w-3.5 h-3.5 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchFilter}
            onChange={(e) => setSearchFilter(e.target.value)}
            placeholder="Highlight items on floor plan..."
            className="w-full pl-8 pr-7 py-1.5 text-xs bg-white border border-stone-200 rounded-xl outline-none focus:border-[#2D5A43]"
          />
          {searchFilter && (
            <button
              onClick={() => setSearchFilter('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-700"
            >
              <X className="w-3 h-3" />
            </button>
          )}
        </div>

        {/* Canvas Navigation Tools */}
        <div className="flex items-center gap-2">
          
          {/* Zoom controls */}
          <div className="flex items-center bg-white border border-stone-200 rounded-xl px-2 py-1 gap-1 text-xs text-stone-600">
            <button
              onClick={() => setZoom(prev => Math.max(0.5, prev - 0.15))}
              className="p-1 hover:bg-stone-100 rounded text-stone-700 cursor-pointer"
              title="Zoom Out"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <span className="font-bold text-[11px] w-12 text-center">{Math.round(zoom * 100)}%</span>
            <button
              onClick={() => setZoom(prev => Math.min(2, prev + 0.15))}
              className="p-1 hover:bg-stone-100 rounded text-stone-700 cursor-pointer"
              title="Zoom In"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => { setZoom(1); setPan({ x: 0, y: 0 }); }}
              className="p-1 hover:bg-stone-100 rounded text-stone-500 ml-1 cursor-pointer"
              title="Reset View"
            >
              <RotateCcw className="w-3 h-3" />
            </button>
          </div>

          {/* Grid Snap Toggle */}
          <button
            onClick={() => setSnapToGrid(!snapToGrid)}
            className={`px-2.5 py-1.5 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer ${
              snapToGrid 
                ? 'bg-emerald-50 text-emerald-800 border-emerald-200' 
                : 'bg-white text-stone-600 border-stone-200'
            }`}
            title="Snap room shapes to 20px grid"
          >
            <Grid className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Grid Snap {snapToGrid ? 'On' : 'Off'}</span>
          </button>

          {/* Switch to Hierarchy List */}
          <button
            onClick={() => setActiveTab('rooms')}
            className="px-3 py-1.5 rounded-xl border border-stone-200 bg-white hover:bg-stone-50 text-xs font-semibold text-stone-700 flex items-center gap-1.5 transition-all cursor-pointer shadow-2xs"
          >
            <Layers className="w-3.5 h-3.5 text-[#2D5A43]" />
            <span className="hidden sm:inline">Hierarchy View</span>
          </button>

        </div>
      </div>

      {/* =========================================================================
          MAIN 2D CANVAS CONTAINER
         ========================================================================= */}
      <div 
        ref={canvasContainerRef}
        id="canvas-viewport"
        onMouseDown={handleCanvasMouseDown}
        onMouseMove={handleCanvasMouseMove}
        onMouseUp={handleCanvasMouseUp}
        onTouchStart={handleCanvasTouchStart}
        onTouchMove={handleCanvasTouchMove}
        onTouchEnd={handleCanvasTouchEnd}
        className="relative w-full h-[620px] bg-[#F7F6F0] rounded-3xl border-2 border-[#E8E6DF] shadow-inner overflow-hidden select-none cursor-default touch-none"
        style={{
          backgroundImage: snapToGrid 
            ? 'radial-gradient(circle, #D8D6CE 1px, transparent 1px)' 
            : 'none',
          backgroundSize: '20px 20px',
          backgroundPosition: `${pan.x}px ${pan.y}px`
        }}
      >
        
        {/* Invisible Grid Click Area for Panning */}
        <div 
          id="canvas-grid-bg"
          className="absolute inset-0 z-0"
        />

        {/* Empty Canvas Prompt */}
        {roomShapes.length === 0 && (
          <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none p-6 text-center z-10">
            <div className="w-16 h-16 rounded-2xl bg-white/80 shadow-md flex items-center justify-center text-[#2D5A43] mb-3">
              <LayoutGrid className="w-8 h-8" />
            </div>
            <h3 className="text-lg font-bold text-[#22211E]">No room shapes on canvas yet.</h3>
            <p className="text-xs text-stone-500 max-w-sm mt-1 mb-4">
              Generate a layout automatically or add individual room shapes to start placing and dragging items.
            </p>
            <button
              onClick={() => applyPresetLayout('auto')}
              className="pointer-events-auto px-4 py-2 bg-[#2D5A43] hover:bg-[#234634] text-white text-xs font-bold rounded-xl shadow-md cursor-pointer"
            >
              Auto-Generate 2D Floor Plan
            </button>
          </div>
        )}

        {/* Scaled & Panned Canvas Workspace */}
        <div
          id="canvas-workspace"
          className="absolute inset-0 origin-top-left transition-transform duration-75 pointer-events-none"
          style={{
            transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`
          }}
        >
          {roomShapes.map((shape) => {
            const room = rooms.find(r => r.id === shape.roomId);
            if (!room) return null;

            const roomItems = items.filter(i => i.roomId === room.id);
            const isDragOver = dragOverRoomId === room.id;
            const isDraggingThisShape = activeDraggingShapeId === shape.id;

            return (
              <div
                key={shape.id}
                id={`room-shape-${shape.id}`}
                onDragOver={(e) => handleRoomDragOver(e, room.id)}
                onDragLeave={(e) => handleRoomDragLeave(e, room.id)}
                onDrop={(e) => handleItemDropOnRoom(e, room)}
                className={`absolute rounded-2xl border-2 transition-shadow pointer-events-auto flex flex-col overflow-hidden ${
                  isDragOver
                    ? 'border-emerald-600 ring-4 ring-emerald-400/40 bg-emerald-50/90 shadow-2xl scale-[1.01]'
                    : isDraggingThisShape
                    ? 'border-[#2D5A43] shadow-2xl ring-2 ring-[#2D5A43]/20 opacity-90'
                    : 'border-stone-300/90 shadow-md hover:shadow-lg'
                }`}
                style={{
                  left: `${shape.x}px`,
                  top: `${shape.y}px`,
                  width: `${shape.width}px`,
                  height: `${shape.height}px`,
                  backgroundColor: shape.color || '#FFFFFF'
                }}
              >
                {/* Room Shape Header & Drag Bar */}
                <div 
                  onMouseDown={(e) => handleRoomShapeDragStart(e, shape)}
                  className="px-3 py-2 bg-stone-900/5 hover:bg-stone-900/10 border-b border-stone-200/70 flex items-center justify-between cursor-grab active:cursor-grabbing transition-colors"
                >
                  <div className="flex items-center gap-1.5 min-w-0 pr-1">
                    <Move className="w-3 h-3 text-stone-400 shrink-0" />
                    <span className="text-xs font-black text-[#22211E] truncate tracking-tight">
                      {shape.customLabel || room.name}
                    </span>
                    <span className="text-[10px] font-bold px-1.5 py-0.2 rounded-full bg-white/80 text-stone-700 border border-stone-200 shrink-0">
                      {roomItems.length}
                    </span>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        openManualAdd(room.name, 'ITEM');
                      }}
                      className="p-1 text-stone-500 hover:text-[#2D5A43] hover:bg-white/80 rounded transition-colors"
                      title={`Add item to ${room.name}`}
                    >
                      <Plus className="w-3 h-3" />
                    </button>

                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        handleRemoveShape(shape.id);
                      }}
                      className="p-1 text-stone-400 hover:text-red-600 hover:bg-white/80 rounded transition-colors"
                      title="Remove room shape from canvas"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                </div>

                {/* Drop Zone Live Overlay */}
                {isDragOver && (
                  <div className="p-2 bg-emerald-600 text-white text-center text-xs font-bold animate-pulse flex items-center justify-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Drop to move item to {room.name}</span>
                  </div>
                )}

                {/* =========================================================================
                    HIGH-DENSITY ITEMS MICRO-GRID (Arranges many items in small spaces)
                   ========================================================================= */}
                <div className="flex-1 p-2.5 overflow-y-auto no-scrollbar">
                  {roomItems.length === 0 ? (
                    <div className="h-full flex flex-col items-center justify-center text-center p-2 text-stone-400 border border-dashed border-stone-300/80 rounded-xl">
                      <p className="text-[11px] font-medium">Empty Room</p>
                      <p className="text-[9px] text-stone-400">Drag items here or click +</p>
                    </div>
                  ) : (
                    <div className="flex flex-wrap gap-1.5">
                      {roomItems.map((item) => {
                        const micro = getItemMicroIcon(item.name, item.locationPath);
                        const isMatch = matchingItemIds.size > 0 && matchingItemIds.has(item.id);
                        const isFaded = matchingItemIds.size > 0 && !matchingItemIds.has(item.id);

                        return (
                          <div
                            key={item.id}
                            id={`floorplan-item-${item.id}`}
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
                            className={`group relative flex items-center gap-1.5 px-2 py-1 rounded-lg border text-[11px] font-bold cursor-grab active:cursor-grabbing transition-all hover:scale-105 hover:shadow-xs active:scale-95 select-none ${
                              micro.bgClass
                            } ${micro.textClass} ${micro.borderClass} ${
                              isMatch ? 'ring-2 ring-[#2D5A43] shadow-md scale-105' : ''
                            } ${isFaded ? 'opacity-30' : 'opacity-100'}`}
                            title={`"${item.name}"\nLocation: ${item.locationPath.join(' > ')}\n(Hold or right-click to Rename / Delete)`}
                          >
                            {/* Micro Icon */}
                            <span className="shrink-0">
                              {micro.icon}
                            </span>

                            {/* Item Name */}
                            <span className="truncate max-w-[120px]">
                              {item.name}
                            </span>

                            {/* Temporary Indicator */}
                            {item.isTemporary && (
                              <span className="w-1.5 h-1.5 rounded-full bg-amber-500 shrink-0" title="Temporary location" />
                            )}

                            {/* Hold Quick Action Button (Hover) */}
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setHeldItem(item);
                              }}
                              className="opacity-0 group-hover:opacity-100 ml-0.5 p-0.5 hover:bg-black/10 rounded text-stone-600 transition-opacity"
                              title="Hold / Quick Options"
                            >
                              <Edit3 className="w-2.5 h-2.5" />
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Resize Handle (Bottom-Right Corner) */}
                <div
                  onMouseDown={(e) => handleRoomShapeResizeStart(e, shape)}
                  className="absolute bottom-0 right-0 w-4 h-4 cursor-se-resize flex items-center justify-center text-stone-400 hover:text-stone-800"
                  title="Drag to resize room"
                >
                  <svg className="w-3 h-3" viewBox="0 0 6 6" fill="currentColor">
                    <circle cx="5" cy="5" r="1" />
                    <circle cx="5" cy="2" r="1" />
                    <circle cx="2" cy="5" r="1" />
                  </svg>
                </div>

              </div>
            );
          })}
        </div>

        {/* Floating Canvas Helper Pill */}
        <div className="absolute bottom-3 left-3 z-10 flex items-center gap-2 bg-white/90 backdrop-blur-md px-3 py-1.5 rounded-full border border-stone-300/80 shadow-md text-[11px] text-stone-600 font-medium">
          <Info className="w-3.5 h-3.5 text-[#2D5A43]" />
          <span>Hold any item chip to Rename / Delete • Drag item to another room to move</span>
        </div>

      </div>

      {/* =========================================================================
          ITEM HOLD / LONG-PRESS ACTION MODAL (Rename, Delete, Move)
         ========================================================================= */}
      {heldItem && (
        <ItemHoldActionModal
          item={heldItem}
          onClose={() => setHeldItem(null)}
        />
      )}

      {/* =========================================================================
          ADD ROOM SHAPE MODAL
         ========================================================================= */}
      {isAddShapeModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in">
          <div 
            className="bg-white w-full max-w-sm rounded-2xl shadow-2xl border border-[#E8E6DF] p-5 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#22211E]">Add Room Shape to Floor Plan</h3>
              <button onClick={() => setIsAddShapeModalOpen(false)} className="text-stone-400 hover:text-stone-700">
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-stone-500">
              Select which room from your home memory you would like to place on the 2D layout canvas:
            </p>

            <div className="space-y-2 max-h-60 overflow-y-auto">
              {rooms.map((r) => {
                const isAlreadyOnCanvas = roomShapes.some(s => s.roomId === r.id);
                return (
                  <button
                    key={r.id}
                    onClick={() => handleAddRoomShape(r.id)}
                    className="w-full px-3 py-2.5 bg-stone-50 hover:bg-stone-100 rounded-xl text-xs font-bold text-[#22211E] flex items-center justify-between border border-stone-200 transition-colors cursor-pointer text-left"
                  >
                    <div>
                      <span>{r.name}</span>
                      {isAlreadyOnCanvas && (
                        <span className="text-[10px] text-stone-400 font-normal ml-2">(Already on plan)</span>
                      )}
                    </div>
                    <Plus className="w-3.5 h-3.5 text-[#2D5A43]" />
                  </button>
                );
              })}
            </div>

            <div className="pt-2 border-t border-stone-100 flex items-center justify-between">
              <button
                onClick={() => {
                  setIsAddShapeModalOpen(false);
                  openManualAdd(undefined, 'ROOM');
                }}
                className="text-xs text-[#2D5A43] font-bold hover:underline"
              >
                + Create New Room in DB
              </button>

              <button
                onClick={() => setIsAddShapeModalOpen(false)}
                className="px-3 py-1.5 bg-stone-100 hover:bg-stone-200 text-stone-700 text-xs font-semibold rounded-lg"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};

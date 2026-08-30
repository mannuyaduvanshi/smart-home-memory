/**
 * Smart Home Memory - Permanent Locations & Moved Items Analysis Dashboard
 * High-density layout displaying complete movement timelines (when it was there, when moved, where it is now),
 * concise micro-cards in less squared area, permanent hierarchy management, and analysis charts.
 */

import React, { useState, useMemo } from 'react';
import { 
  Clock, 
  RotateCcw, 
  Package, 
  MapPin, 
  ArrowRight, 
  CheckCircle2, 
  BarChart3, 
  PieChart as PieIcon, 
  Layers, 
  FolderTree, 
  Calendar, 
  TrendingUp, 
  AlertTriangle, 
  Search, 
  Filter, 
  SlidersHorizontal,
  Home, 
  Edit3, 
  History as HistoryIcon,
  ChevronRight,
  Shield,
  ArrowUpDown,
  Sparkles,
  Info
} from 'lucide-react';
import { 
  BarChart, 
  Bar, 
  XAxis, 
  YAxis, 
  Tooltip as RechartsTooltip, 
  ResponsiveContainer, 
  Cell, 
  PieChart, 
  Pie, 
  Legend 
} from 'recharts';
import { useHome } from '../context/HomeContext';
import { api } from '../services/api';
import { Item, HistoryRecord } from '../types';
import { Heading3DIcon } from './Heading3DIcon';
import { ItemMobilityChart } from './ItemMobilityChart';

type ViewMode = 'MOVED' | 'PERMANENT_MAP' | 'ANALYTICS';
type FilterStatus = 'ALL' | 'TEMPORARY' | 'CHANGED_LOCATION' | 'AT_HOME';

export interface PermanentRelocationsViewProps {
  initialMode?: ViewMode;
  initialFilter?: FilterStatus;
}

export const PermanentRelocationsView: React.FC<PermanentRelocationsViewProps> = ({
  initialMode = 'MOVED',
  initialFilter = 'ALL'
}) => {
  const { 
    database, 
    refreshData, 
    showAlert, 
    setSelectedItemId, 
    setActiveTab, 
    triggerHaptic 
  } = useHome();

  const [viewMode, setViewMode] = useState<ViewMode>(initialMode);
  const [filterStatus, setFilterStatus] = useState<FilterStatus>(initialFilter);

  React.useEffect(() => {
    if (initialMode) setViewMode(initialMode);
  }, [initialMode]);

  React.useEffect(() => {
    if (initialFilter) setFilterStatus(initialFilter);
  }, [initialFilter]);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedRoomFilter, setSelectedRoomFilter] = useState<string>('ALL');
  const [isRestoringAll, setIsRestoringAll] = useState(false);
  const [activeItemHistory, setActiveItemHistory] = useState<Item | null>(null);
  
  // Permanent location editor state
  const [editingPermanentItem, setEditingPermanentItem] = useState<Item | null>(null);
  const [editPermanentRoom, setEditPermanentRoom] = useState('');
  const [editPermanentHierarchy, setEditPermanentHierarchy] = useState('');
  const [editAlsoMoveCurrent, setEditAlsoMoveCurrent] = useState(true);
  const [isSubmittingPermanent, setIsSubmittingPermanent] = useState(false);

  const items = database?.items || [];
  const rooms = database?.rooms || [];
  const history = database?.history || [];

  // Helper to determine item displaced status
  const getDisplacedStatus = (item: Item) => {
    if (item.status === 'UNPLACED' || item.locationPath.length === 0) return 'UNPLACED';
    if (item.isTemporary) return 'TEMPORARY';
    
    // Check if permanent path is defined and differs from current location path
    if (item.permanentLocationPath && item.permanentLocationPath.length > 0) {
      const isMatch = item.permanentLocationPath.join(' > ').toLowerCase() === item.locationPath.join(' > ').toLowerCase();
      if (!isMatch) return 'CHANGED_LOCATION';
    }
    return 'AT_HOME';
  };

  // Enriched items with exact movement metadata
  const enrichedItems = useMemo(() => {
    return items.map(item => {
      const status = getDisplacedStatus(item);
      const isDisplaced = status === 'TEMPORARY' || status === 'CHANGED_LOCATION' || status === 'UNPLACED';
      
      // Calculate time away and move date
      const moveTime = item.lastMovedAt ? new Date(item.lastMovedAt).getTime() : new Date(item.updatedAt).getTime();
      const now = Date.now();
      const diffMs = Math.max(0, now - moveTime);
      const diffMinutes = Math.floor(diffMs / (1000 * 60));
      const diffHours = Math.floor(diffMinutes / 60);
      const diffDays = Math.floor(diffHours / 24);

      let durationAwayStr = 'Just moved';
      if (diffDays > 0) {
        durationAwayStr = `${diffDays}d ${diffHours % 24}h away`;
      } else if (diffHours > 0) {
        durationAwayStr = `${diffHours}h ${diffMinutes % 60}m away`;
      } else if (diffMinutes > 0) {
        durationAwayStr = `${diffMinutes}m away`;
      }

      // Permanent spot established date
      const permanentSetDate = item.createdAt 
        ? new Date(item.createdAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
        : 'Initial';

      const movedDateStr = item.lastMovedAt 
        ? new Date(item.lastMovedAt).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })
        : new Date(item.updatedAt).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });

      // Count total move count in history
      const itemMovesCount = history.filter(h => h.itemId === item.id && (h.changeType === 'MOVED' || h.changeType === 'TEMPORARY_MOVE')).length;

      return {
        ...item,
        computedStatus: status,
        isDisplaced,
        durationAwayStr,
        permanentSetDate,
        movedDateStr,
        itemMovesCount,
        hoursAway: Math.max(1, Math.round(diffMs / (1000 * 60 * 60)))
      };
    });
  }, [items, history]);

  // Displaced items only
  const displacedItems = useMemo(() => {
    return enrichedItems.filter(i => i.isDisplaced);
  }, [enrichedItems]);

  // Filtered items based on active view and filters
  const displayedItems = useMemo(() => {
    let list = viewMode === 'MOVED' ? displacedItems : enrichedItems;

    if (filterStatus !== 'ALL') {
      list = list.filter(i => i.computedStatus === filterStatus);
    }

    if (selectedRoomFilter !== 'ALL') {
      const room = rooms.find(r => r.id === selectedRoomFilter);
      if (room) {
        list = list.filter(i => i.roomId === room.id || (i.locationPath && i.locationPath[0]?.toLowerCase() === room.name.toLowerCase()));
      }
    }

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      list = list.filter(i => 
        i.name.toLowerCase().includes(q) ||
        i.locationPath.join(' ').toLowerCase().includes(q) ||
        (i.permanentLocationPath && i.permanentLocationPath.join(' ').toLowerCase().includes(q))
      );
    }

    return list;
  }, [viewMode, displacedItems, enrichedItems, filterStatus, selectedRoomFilter, searchQuery, rooms]);

  // Analytics Computations
  const analyticsData = useMemo(() => {
    // 1. Status Pie breakdown
    const atHomeCount = enrichedItems.filter(i => i.computedStatus === 'AT_HOME').length;
    const tempCount = enrichedItems.filter(i => i.computedStatus === 'TEMPORARY').length;
    const changedCount = enrichedItems.filter(i => i.computedStatus === 'CHANGED_LOCATION').length;
    const unplacedCount = enrichedItems.filter(i => i.computedStatus === 'UNPLACED').length;

    const statusChartData = [
      { name: 'In Permanent Home', value: atHomeCount, color: '#10B981' },
      { name: 'Temporary Relocation', value: tempCount, color: '#F59E0B' },
      { name: 'Moved to Other Spot', value: changedCount, color: '#3B82F6' },
      { name: 'Unplaced / Missing', value: unplacedCount, color: '#EF4444' }
    ].filter(d => d.value > 0);

    // 2. Displaced Items by Current Destination Room
    const roomDisplacementCounts: Record<string, number> = {};
    displacedItems.forEach(item => {
      const currentRoom = item.locationPath[0] || 'Unknown Room';
      roomDisplacementCounts[currentRoom] = (roomDisplacementCounts[currentRoom] || 0) + 1;
    });

    const roomDisplacementChartData = Object.entries(roomDisplacementCounts).map(([room, count]) => ({
      room,
      displacedCount: count
    })).sort((a, b) => b.displacedCount - a.displacedCount).slice(0, 6);

    // 3. Top Most Moved / Away the Longest Items
    const topMovedItemsChartData = [...displacedItems]
      .sort((a, b) => b.hoursAway - a.hoursAway)
      .slice(0, 6)
      .map(item => ({
        name: item.name.length > 12 ? item.name.substring(0, 11) + '…' : item.name,
        fullName: item.name,
        hoursAway: item.hoursAway,
        moves: item.itemMovesCount
      }));

    // 4. Room Organization Health
    const roomHealth = rooms.map(room => {
      const roomItems = enrichedItems.filter(i => i.roomId === room.id || (i.locationPath[0] && i.locationPath[0].toLowerCase() === room.name.toLowerCase()));
      const homeInThisRoom = roomItems.filter(i => i.computedStatus === 'AT_HOME').length;
      const totalInRoom = roomItems.length;
      const healthPct = totalInRoom > 0 ? Math.round((homeInThisRoom / totalInRoom) * 100) : 100;
      return {
        roomId: room.id,
        roomName: room.name,
        totalItems: totalInRoom,
        homeItems: homeInThisRoom,
        healthPct
      };
    });

    const totalCount = items.length;
    const orgScore = totalCount > 0 ? Math.round((atHomeCount / totalCount) * 100) : 100;

    return {
      statusChartData,
      roomDisplacementChartData,
      topMovedItemsChartData,
      roomHealth,
      orgScore,
      atHomeCount,
      displacedCount: displacedItems.length
    };
  }, [enrichedItems, displacedItems, rooms, items.length]);

  // Actions
  const handleRestoreItem = async (itemId: string, itemName: string) => {
    triggerHaptic('tap');
    try {
      await api.restoreItem(itemId);
      showAlert('success', `Restored "${itemName}" back to its permanent location.`);
      await refreshData();
    } catch (err: any) {
      showAlert('error', err.message || 'Failed to restore item.');
    }
  };

  const handleRestoreAll = async () => {
    if (displacedItems.length === 0) return;
    triggerHaptic('success');
    try {
      setIsRestoringAll(true);
      const res = await api.returnAllMisplacedItems();
      showAlert('success', res.message || `Returned ${displacedItems.length} items to permanent homes.`);
      await refreshData();
    } catch (err: any) {
      showAlert('error', err.message || 'Failed to return items.');
    } finally {
      setIsRestoringAll(false);
    }
  };

  const openPermanentEditor = (item: Item) => {
    triggerHaptic('tap');
    setEditingPermanentItem(item);
    const initialRoom = item.permanentLocationPath?.[0] || item.locationPath?.[0] || (rooms[0]?.name || '');
    setEditPermanentRoom(initialRoom);
    const initialHierarchy = item.permanentLocationPath && item.permanentLocationPath.length > 1
      ? item.permanentLocationPath.slice(1).join(' > ')
      : (item.locationPath.length > 1 ? item.locationPath.slice(1).join(' > ') : '');
    setEditPermanentHierarchy(initialHierarchy);
    setEditAlsoMoveCurrent(true);
  };

  const handleSavePermanentLocation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingPermanentItem || !editPermanentRoom.trim()) return;

    try {
      setIsSubmittingPermanent(true);
      const segments = [
        editPermanentRoom.trim(),
        ...editPermanentHierarchy.split(/[,→>]/).map(s => s.trim()).filter(Boolean)
      ];

      await api.setPermanentLocation(
        editingPermanentItem.id,
        editPermanentRoom.trim(),
        segments,
        editAlsoMoveCurrent
      );

      showAlert('success', `Saved permanent location for "${editingPermanentItem.name}".`);
      setEditingPermanentItem(null);
      await refreshData();
    } catch (err: any) {
      showAlert('error', err.message || 'Failed to update permanent location.');
    } finally {
      setIsSubmittingPermanent(false);
    }
  };

  return (
    <div className="space-y-6 max-w-6xl mx-auto pb-16">
      
      {/* Top Banner & Control Deck */}
      <div className="bg-white dark:bg-[#1A1D23] rounded-3xl p-5 sm:p-7 border-2 border-stone-200 dark:border-[#2D3342] shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-5 transition-colors">
        <div className="flex items-start sm:items-center gap-4">
          <Heading3DIcon 
            icon={<FolderTree className="w-7 h-7 sm:w-8 sm:h-8" />} 
            variant="emerald" 
            size="lg" 
            badge={
              displacedItems.length > 0 ? (
                <span className="flex h-3.5 w-3.5 relative">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75"></span>
                  <span className="relative inline-flex rounded-full h-3.5 w-3.5 bg-amber-500"></span>
                </span>
              ) : undefined
            }
          />
          <div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <h2 className="text-2xl sm:text-3xl font-black text-[#22211E] dark:text-white tracking-tight">
                Permanent Locations & Displaced Items
              </h2>
              <span className="px-3 py-1 text-xs font-black bg-emerald-100 dark:bg-emerald-950/70 text-emerald-900 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-700 rounded-full shadow-2xs">
                {analyticsData.orgScore}% Organized
              </span>
            </div>
            <p className="text-xs sm:text-sm text-[#54524B] dark:text-stone-300 mt-1 font-semibold">
              Track item home spots, departure timelines, current whereabouts, and movement diagnostics
            </p>
          </div>
        </div>

        {/* Global Action Button */}
        {displacedItems.length > 0 && (
          <button
            id="restore-all-displaced-btn"
            onClick={handleRestoreAll}
            disabled={isRestoringAll}
            className="px-5 py-3.5 bg-gradient-to-r from-emerald-700 to-emerald-800 hover:from-emerald-800 hover:to-emerald-900 text-white rounded-2xl font-black text-xs sm:text-sm flex items-center justify-center gap-2.5 shadow-md hover:shadow-lg transition-all cursor-pointer active:scale-95 shrink-0"
          >
            <RotateCcw className={`w-4 h-4 ${isRestoringAll ? 'animate-spin' : ''}`} />
            <span>Return All Displaced ({displacedItems.length})</span>
          </button>
        )}
      </div>

      {/* Metrics Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="bg-white dark:bg-[#1E222A] p-4 rounded-2xl border-2 border-stone-200 dark:border-[#2D3342] shadow-2xs flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 flex items-center justify-center font-black">
            <CheckCircle2 className="w-6 h-6" />
          </div>
          <div>
            <div className="text-xl sm:text-2xl font-black text-stone-900 dark:text-white">
              {analyticsData.atHomeCount} <span className="text-xs text-stone-400 font-semibold">/ {items.length}</span>
            </div>
            <div className="text-[11px] font-bold text-stone-500 dark:text-stone-400 uppercase tracking-wide">
              In Permanent Home
            </div>
          </div>
        </div>

        <div className="bg-white dark:bg-[#1E222A] p-4 rounded-2xl border-2 border-stone-200 dark:border-[#2D3342] shadow-2xs flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-400 flex items-center justify-center font-black">
            <Clock className="w-6 h-6" />
          </div>
          <div>
            <div className="text-xl sm:text-2xl font-black text-amber-700 dark:text-amber-300">
              {displacedItems.length}
            </div>
            <div className="text-[11px] font-bold text-stone-500 dark:text-stone-400 uppercase tracking-wide">
              Displaced / Away
            </div>
          </div>
        </div>

        <div className="bg-white dark:bg-[#1E222A] p-4 rounded-2xl border-2 border-stone-200 dark:border-[#2D3342] shadow-2xs flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-400 flex items-center justify-center font-black">
            <Layers className="w-6 h-6" />
          </div>
          <div>
            <div className="text-xl sm:text-2xl font-black text-stone-900 dark:text-white">
              {rooms.length}
            </div>
            <div className="text-[11px] font-bold text-stone-500 dark:text-stone-400 uppercase tracking-wide">
              Household Rooms
            </div>
          </div>
        </div>

        <div className="bg-white dark:bg-[#1E222A] p-4 rounded-2xl border-2 border-stone-200 dark:border-[#2D3342] shadow-2xs flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-purple-50 dark:bg-purple-950/60 text-purple-700 dark:text-purple-400 flex items-center justify-center font-black">
            <TrendingUp className="w-6 h-6" />
          </div>
          <div>
            <div className="text-xl sm:text-2xl font-black text-purple-700 dark:text-purple-300">
              {analyticsData.orgScore}%
            </div>
            <div className="text-[11px] font-bold text-stone-500 dark:text-stone-400 uppercase tracking-wide">
              Organization Rate
            </div>
          </div>
        </div>
      </div>

      {/* Navigation Sub-Tabs & Filter Bar */}
      <div className="bg-white dark:bg-[#1E222A] rounded-2xl p-3 sm:p-4 border-2 border-stone-200 dark:border-[#2D3342] shadow-2xs flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
        
        {/* Mode Selector Tabs */}
        <div className="flex items-center gap-1.5 p-1 bg-stone-100 dark:bg-[#14171C] rounded-xl overflow-x-auto no-scrollbar">
          <button
            id="view-moved-items-tab"
            onClick={() => {
              triggerHaptic('tap');
              setViewMode('MOVED');
            }}
            className={`px-3.5 py-2 rounded-lg text-xs sm:text-sm font-black transition-all flex items-center gap-2 whitespace-nowrap cursor-pointer ${
              viewMode === 'MOVED'
                ? 'bg-white dark:bg-[#2A303C] text-stone-900 dark:text-white shadow-2xs'
                : 'text-stone-500 hover:text-stone-900 dark:hover:text-white'
            }`}
          >
            <Clock className="w-4 h-4 text-amber-600 dark:text-amber-400" />
            <span>Moved & Away ({displacedItems.length})</span>
          </button>

          <button
            id="view-permanent-map-tab"
            onClick={() => {
              triggerHaptic('tap');
              setViewMode('PERMANENT_MAP');
            }}
            className={`px-3.5 py-2 rounded-lg text-xs sm:text-sm font-black transition-all flex items-center gap-2 whitespace-nowrap cursor-pointer ${
              viewMode === 'PERMANENT_MAP'
                ? 'bg-white dark:bg-[#2A303C] text-stone-900 dark:text-white shadow-2xs'
                : 'text-stone-500 hover:text-stone-900 dark:hover:text-white'
            }`}
          >
            <FolderTree className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            <span>Permanent Map ({items.length})</span>
          </button>

          <button
            id="view-analytics-tab"
            onClick={() => {
              triggerHaptic('tap');
              setViewMode('ANALYTICS');
            }}
            className={`px-3.5 py-2 rounded-lg text-xs sm:text-sm font-black transition-all flex items-center gap-2 whitespace-nowrap cursor-pointer ${
              viewMode === 'ANALYTICS'
                ? 'bg-white dark:bg-[#2A303C] text-stone-900 dark:text-white shadow-2xs'
                : 'text-stone-500 hover:text-stone-900 dark:hover:text-white'
            }`}
          >
            <BarChart3 className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            <span>Analysis Tools & Charts</span>
          </button>
        </div>

        {/* Search & Room Filter Controls */}
        {viewMode !== 'ANALYTICS' && (
          <div className="flex items-center gap-2 flex-1 md:max-w-md">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search item, room, spot..."
                className="w-full pl-9 pr-3 py-2 text-xs sm:text-sm font-semibold rounded-xl border border-stone-300 dark:border-[#384152] bg-stone-50 dark:bg-[#14171C] text-stone-900 dark:text-white outline-none focus:border-emerald-600 transition-colors"
              />
            </div>

            <select
              value={selectedRoomFilter}
              onChange={(e) => setSelectedRoomFilter(e.target.value)}
              className="py-2 px-2.5 text-xs sm:text-sm font-semibold rounded-xl border border-stone-300 dark:border-[#384152] bg-stone-50 dark:bg-[#14171C] text-stone-900 dark:text-white outline-none cursor-pointer"
            >
              <option value="ALL">All Rooms</option>
              {rooms.map(r => (
                <option key={r.id} value={r.id}>{r.name}</option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* VIEW 1 & 2: CONCISE HIGH-DENSITY ITEM CARDS (In Less Squared Area) */}
      {(viewMode === 'MOVED' || viewMode === 'PERMANENT_MAP') && (
        <>
          {displayedItems.length === 0 ? (
            <div className="bg-white dark:bg-[#1E222A] rounded-3xl p-12 text-center border-2 border-stone-200 dark:border-[#2D3342] shadow-2xs space-y-3">
              <div className="w-14 h-14 rounded-2xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-7 h-7" />
              </div>
              <h3 className="text-lg font-black text-stone-900 dark:text-white">
                {viewMode === 'MOVED' 
                  ? 'All items are in their permanent home locations!' 
                  : 'No items found matching the current search.'}
              </h3>
              <p className="text-xs sm:text-sm text-stone-500 max-w-md mx-auto font-medium">
                {viewMode === 'MOVED'
                  ? 'When an item moves temporarily or changes position, complete timeline details and return actions will automatically appear here.'
                  : 'Try adjusting your search query or room filter.'}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {displayedItems.map((item) => {
                const isItemDisplaced = item.isDisplaced;
                const permStr = item.permanentLocationPath && item.permanentLocationPath.length > 0
                  ? item.permanentLocationPath.join(' → ')
                  : 'Default (Added Spot)';
                const currentStr = item.locationPath.length > 0
                  ? item.locationPath.join(' → ')
                  : 'Unknown Location';

                return (
                  <div
                    key={item.id}
                    id={`item-card-${item.id}`}
                    className={`bg-white dark:bg-[#1E222A] rounded-2xl p-4 border-2 transition-all shadow-2xs hover:shadow-xs flex flex-col justify-between gap-3 ${
                      isItemDisplaced 
                        ? 'border-amber-300/80 dark:border-amber-900/60 bg-gradient-to-br from-white to-amber-50/20 dark:from-[#1E222A] dark:to-amber-950/10'
                        : 'border-stone-200 dark:border-[#2D3342]'
                    }`}
                  >
                    {/* Top Row: Title, Status Badge & Action Controls */}
                    <div className="flex items-start justify-between gap-2.5">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className={`w-9 h-9 rounded-xl flex items-center justify-center font-bold shrink-0 ${
                          isItemDisplaced
                            ? 'bg-amber-100 dark:bg-amber-950/80 text-amber-800 dark:text-amber-300'
                            : 'bg-emerald-100 dark:bg-emerald-950/80 text-emerald-800 dark:text-emerald-300'
                        }`}>
                          <Package className="w-4 h-4" />
                        </div>

                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <h4 
                              onClick={() => setSelectedItemId(item.id)}
                              className="text-sm sm:text-base font-black text-stone-900 dark:text-white hover:text-emerald-700 dark:hover:text-emerald-400 cursor-pointer truncate transition-colors"
                              title={item.name}
                            >
                              {item.name}
                            </h4>
                            {item.quantity && item.quantity > 1 && (
                              <span className="text-[10px] font-extrabold px-1.5 py-0.5 bg-stone-100 dark:bg-stone-800 text-stone-600 dark:text-stone-300 rounded-md">
                                ×{item.quantity}
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] font-semibold text-stone-500 dark:text-stone-400 flex items-center gap-1.5 flex-wrap">
                            {isItemDisplaced ? (
                              <span className="text-amber-700 dark:text-amber-400 font-black flex items-center gap-1">
                                <Clock className="w-3 h-3" />
                                {item.durationAwayStr}
                              </span>
                            ) : (
                              <span className="text-emerald-700 dark:text-emerald-400 font-bold flex items-center gap-1">
                                <CheckCircle2 className="w-3 h-3" />
                                In Home Location
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Header Actions: Restore / Edit Permanent Location */}
                      <div className="flex items-center gap-1.5 shrink-0">
                        {isItemDisplaced && (
                          <button
                            onClick={() => handleRestoreItem(item.id, item.name)}
                            className="px-2.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-black flex items-center gap-1 shadow-2xs cursor-pointer transition-all active:scale-95"
                            title="Return to Permanent Location"
                          >
                            <RotateCcw className="w-3 h-3" />
                            <span>Return</span>
                          </button>
                        )}
                        <button
                          onClick={() => openPermanentEditor(item)}
                          className="p-1.5 text-stone-500 hover:text-stone-900 dark:hover:text-white bg-stone-100 dark:bg-[#2A303C] hover:bg-stone-200 rounded-lg text-xs font-bold transition-all cursor-pointer"
                          title="Set / Edit Permanent Location"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {/* Middle Section: Concise Location Breadcrumbs & Timelines */}
                    <div className="bg-stone-50 dark:bg-[#16181D] rounded-xl p-2.5 border border-stone-200/80 dark:border-[#2D3342] space-y-2 text-xs">
                      
                      {/* Permanent Home Spot */}
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <span className="text-[10px] uppercase font-black text-emerald-800 dark:text-emerald-400 block tracking-wider">
                            PERMANENT HOME SPOT
                          </span>
                          <div className="font-bold text-stone-900 dark:text-stone-200 truncate flex items-center gap-1 mt-0.5">
                            <Home className="w-3 h-3 text-emerald-600 shrink-0" />
                            <span className="truncate">{permStr}</span>
                          </div>
                        </div>
                        <span className="text-[10px] font-semibold text-stone-400 whitespace-nowrap pt-0.5">
                          Since {item.permanentSetDate}
                        </span>
                      </div>

                      {/* Current Location (If displaced) */}
                      {isItemDisplaced && (
                        <div className="pt-2 border-t border-stone-200 dark:border-[#282E3A] flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <span className="text-[10px] uppercase font-black text-amber-800 dark:text-amber-400 block tracking-wider">
                              CURRENT LOCATION ({item.computedStatus === 'TEMPORARY' ? 'TEMPORARY' : 'MOVED'})
                            </span>
                            <div className="font-bold text-amber-900 dark:text-amber-200 truncate flex items-center gap-1 mt-0.5">
                              <MapPin className="w-3 h-3 text-amber-600 shrink-0" />
                              <span className="truncate">{currentStr}</span>
                            </div>
                          </div>
                          <span className="text-[10px] font-semibold text-amber-700 dark:text-amber-400 whitespace-nowrap pt-0.5">
                            {item.movedDateStr}
                          </span>
                        </div>
                      )}
                    </div>

                    {/* Bottom Metadata & History Trigger */}
                    <div className="flex items-center justify-between text-[11px] text-stone-500 dark:text-stone-400 font-medium px-1">
                      <span className="flex items-center gap-1">
                        <Calendar className="w-3 h-3" />
                        {item.itemMovesCount > 0 ? `${item.itemMovesCount} recorded move(s)` : 'No moves recorded'}
                      </span>
                      <button
                        onClick={() => setActiveItemHistory(item)}
                        className="text-emerald-700 dark:text-emerald-400 hover:underline font-bold flex items-center gap-1 cursor-pointer"
                      >
                        <HistoryIcon className="w-3 h-3" />
                        <span>View Details</span>
                      </button>
                    </div>

                  </div>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* VIEW 3: BEST ANALYSIS CHARTS & MOVEMENT DIAGNOSTICS */}
      {viewMode === 'ANALYTICS' && (
        <div className="space-y-6 animate-in fade-in duration-200">
          
          {/* D3 Item Movement Frequency & Mobility Matrix */}
          <ItemMobilityChart />

          {/* Charts Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            
            {/* Chart 1: Placement Status Breakdown (Donut Pie) */}
            <div className="bg-white dark:bg-[#1E222A] p-5 sm:p-6 rounded-3xl border-2 border-stone-200 dark:border-[#2D3342] shadow-2xs space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-base sm:text-lg font-black text-stone-900 dark:text-white">Household Placement Status</h3>
                  <p className="text-xs text-stone-500 font-semibold">Proportion of items in permanent vs displaced locations</p>
                </div>
                <div className="w-9 h-9 rounded-xl bg-emerald-50 dark:bg-emerald-950 text-emerald-700 flex items-center justify-center font-bold">
                  <PieIcon className="w-5 h-5" />
                </div>
              </div>

              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={analyticsData.statusChartData}
                      cx="50%"
                      cy="50%"
                      innerRadius={60}
                      outerRadius={85}
                      paddingAngle={4}
                      dataKey="value"
                    >
                      {analyticsData.statusChartData.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={entry.color} />
                      ))}
                    </Pie>
                    <RechartsTooltip 
                      contentStyle={{
                        backgroundColor: '#1E222A',
                        borderColor: '#2D3342',
                        borderRadius: '12px',
                        color: '#FFF',
                        fontSize: '12px',
                        fontWeight: 'bold'
                      }}
                    />
                    <Legend 
                      wrapperStyle={{ fontSize: '11px', fontWeight: 600, paddingTop: '10px' }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Chart 2: Displaced Hotspots (Where are items getting displaced to?) */}
            <div className="bg-white dark:bg-[#1E222A] p-5 sm:p-6 rounded-3xl border-2 border-stone-200 dark:border-[#2D3342] shadow-2xs space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-base sm:text-lg font-black text-stone-900 dark:text-white">Displaced Items by Room</h3>
                  <p className="text-xs text-stone-500 font-semibold">Current accumulation hotspots of moved household items</p>
                </div>
                <div className="w-9 h-9 rounded-xl bg-amber-50 dark:bg-amber-950 text-amber-700 flex items-center justify-center font-bold">
                  <BarChart3 className="w-5 h-5" />
                </div>
              </div>

              <div className="h-64 w-full">
                {analyticsData.roomDisplacementChartData.length > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={analyticsData.roomDisplacementChartData} layout="vertical" margin={{ left: 10, right: 20, top: 10, bottom: 10 }}>
                      <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11, fill: '#888' }} />
                      <YAxis type="category" dataKey="room" tick={{ fontSize: 11, fill: '#888' }} width={90} />
                      <RechartsTooltip 
                        contentStyle={{
                          backgroundColor: '#1E222A',
                          borderColor: '#2D3342',
                          borderRadius: '12px',
                          color: '#FFF',
                          fontSize: '12px',
                          fontWeight: 'bold'
                        }}
                      />
                      <Bar dataKey="displacedCount" name="Displaced Items" fill="#F59E0B" radius={[0, 8, 8, 0]}>
                        {analyticsData.roomDisplacementChartData.map((_, index) => (
                          <Cell key={`cell-${index}`} fill={index === 0 ? '#D97706' : '#F59E0B'} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="h-full flex items-center justify-center text-center text-xs text-stone-400 font-semibold">
                    No displaced items found across rooms.
                  </div>
                )}
              </div>
            </div>

          </div>

          {/* Room Organization Health Cards */}
          <div className="bg-white dark:bg-[#1E222A] p-5 sm:p-6 rounded-3xl border-2 border-stone-200 dark:border-[#2D3342] shadow-2xs space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base sm:text-lg font-black text-stone-900 dark:text-white">Room Organization Health</h3>
                <p className="text-xs text-stone-500 font-semibold">Real-time percentage of items located in their designated permanent spots</p>
              </div>
              <span className="px-3 py-1 bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 font-black text-xs rounded-full">
                {rooms.length} Rooms Analyzed
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
              {analyticsData.roomHealth.map((r) => (
                <div key={r.roomId} className="p-4 rounded-2xl bg-stone-50 dark:bg-[#14171C] border border-stone-200 dark:border-[#2D3342] space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="font-black text-sm text-stone-900 dark:text-white">{r.roomName}</span>
                    <span className={`text-xs font-black px-2 py-0.5 rounded-full ${
                      r.healthPct >= 90
                        ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/80 dark:text-emerald-300'
                        : r.healthPct >= 60
                        ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/80 dark:text-amber-300'
                        : 'bg-rose-100 text-rose-800 dark:bg-rose-950/80 dark:text-rose-300'
                    }`}>
                      {r.healthPct}%
                    </span>
                  </div>

                  {/* Progress Bar */}
                  <div className="w-full h-2 bg-stone-200 dark:bg-stone-800 rounded-full overflow-hidden">
                    <div 
                      className={`h-full rounded-full transition-all duration-500 ${
                        r.healthPct >= 90 ? 'bg-emerald-600' : r.healthPct >= 60 ? 'bg-amber-500' : 'bg-rose-500'
                      }`}
                      style={{ width: `${r.healthPct}%` }}
                    />
                  </div>

                  <div className="flex items-center justify-between text-[11px] text-stone-500 dark:text-stone-400 font-semibold">
                    <span>{r.homeItems} / {r.totalItems} at home</span>
                    <span>{r.totalItems - r.homeItems} displaced</span>
                  </div>
                </div>
              ))}
            </div>
          </div>

        </div>
      )}

      {/* MODAL 1: Permanent Location & Hierarchy Editor */}
      {editingPermanentItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
          <div className="bg-white dark:bg-[#1E222A] border-2 border-stone-200 dark:border-[#2D3342] rounded-3xl w-full max-w-lg overflow-hidden shadow-2xl animate-in zoom-in-95 duration-150">
            <div className="p-5 sm:p-6 border-b border-stone-200 dark:border-[#2D3342] bg-stone-50 dark:bg-[#16181D] flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-emerald-100 dark:bg-emerald-950 text-emerald-700 flex items-center justify-center font-bold">
                  <FolderTree className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-lg font-black text-stone-900 dark:text-white">
                    Set Permanent Home & Hierarchy
                  </h3>
                  <p className="text-xs text-stone-500 font-semibold">
                    Configuring permanent location for "{editingPermanentItem.name}"
                  </p>
                </div>
              </div>
              <button
                onClick={() => setEditingPermanentItem(null)}
                className="text-stone-400 hover:text-stone-800 dark:hover:text-white font-bold p-1"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSavePermanentLocation} className="p-5 sm:p-6 space-y-4">
              <div>
                <label className="text-xs font-black uppercase text-stone-700 dark:text-stone-300 block mb-1">
                  Permanent Room *
                </label>
                <select
                  value={editPermanentRoom}
                  onChange={(e) => setEditPermanentRoom(e.target.value)}
                  required
                  className="w-full p-3 text-sm font-bold border-2 border-stone-300 dark:border-[#384152] rounded-xl bg-white dark:bg-[#14171C] text-stone-900 dark:text-white outline-none focus:border-emerald-600"
                >
                  <option value="">-- Choose Room --</option>
                  {rooms.map(r => (
                    <option key={r.id} value={r.name}>{r.name}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-xs font-black uppercase text-stone-700 dark:text-stone-300 block mb-1">
                  Storage Hierarchy / Shelf / Drawer Path
                </label>
                <input
                  type="text"
                  value={editPermanentHierarchy}
                  onChange={(e) => setEditPermanentHierarchy(e.target.value)}
                  placeholder="e.g. Left Almira > Shelf 2 > Blue Box"
                  className="w-full p-3 text-sm font-bold border-2 border-stone-300 dark:border-[#384152] rounded-xl bg-white dark:bg-[#14171C] text-stone-900 dark:text-white outline-none focus:border-emerald-600"
                />
                <p className="text-[11px] text-stone-500 mt-1 font-medium">
                  Separate nested levels with commas or arrows (e.g. "Main Wardrobe, Top Shelf, Box A")
                </p>
              </div>

              <div className="p-3 bg-emerald-50 dark:bg-emerald-950/40 rounded-xl border border-emerald-200 dark:border-emerald-800 flex items-center gap-2.5">
                <input
                  type="checkbox"
                  id="also-move-current"
                  checked={editAlsoMoveCurrent}
                  onChange={(e) => setEditAlsoMoveCurrent(e.target.checked)}
                  className="w-4 h-4 rounded text-emerald-600 accent-emerald-600 cursor-pointer"
                />
                <label htmlFor="also-move-current" className="text-xs font-bold text-emerald-950 dark:text-emerald-200 cursor-pointer">
                  Also update current location to this permanent spot immediately
                </label>
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingPermanentItem(null)}
                  className="px-4 py-2.5 text-xs font-bold text-stone-600 dark:text-stone-300 hover:bg-stone-100 rounded-xl cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingPermanent}
                  className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-black shadow-md cursor-pointer active:scale-95"
                >
                  {isSubmittingPermanent ? 'Saving...' : 'Save Permanent Home'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 2: Complete Movement Timeline & History Viewer */}
      {activeItemHistory && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
          <div className="bg-white dark:bg-[#1E222A] border-2 border-stone-200 dark:border-[#2D3342] rounded-3xl w-full max-w-lg max-h-[85vh] flex flex-col overflow-hidden shadow-2xl animate-in zoom-in-95 duration-150">
            <div className="p-5 border-b border-stone-200 dark:border-[#2D3342] bg-stone-50 dark:bg-[#16181D] flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-purple-100 dark:bg-purple-950 text-purple-700 flex items-center justify-center font-bold">
                  <HistoryIcon className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-lg font-black text-stone-900 dark:text-white">
                    Movement Timeline
                  </h3>
                  <p className="text-xs text-stone-500 font-semibold">
                    Complete movement log for "{activeItemHistory.name}"
                  </p>
                </div>
              </div>
              <button
                onClick={() => setActiveItemHistory(null)}
                className="text-stone-400 hover:text-stone-800 dark:hover:text-white font-bold p-1"
              >
                ✕
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4 flex-1">
              {/* Permanent vs Current summary block */}
              <div className="p-3.5 bg-stone-50 dark:bg-[#14171C] rounded-2xl border border-stone-200 dark:border-[#2D3342] space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-stone-500">Permanent Home:</span>
                  <span className="font-black text-emerald-700 dark:text-emerald-400">
                    {activeItemHistory.permanentLocationPath?.join(' → ') || 'Initial Location'}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="font-bold text-stone-500">Current Whereabouts:</span>
                  <span className="font-black text-amber-700 dark:text-amber-400">
                    {activeItemHistory.locationPath.join(' → ')}
                  </span>
                </div>
              </div>

              {/* History events */}
              <div className="space-y-3">
                <span className="text-xs font-black uppercase text-stone-400 tracking-wider">
                  Timeline Events
                </span>

                {history.filter(h => h.itemId === activeItemHistory.id).length === 0 ? (
                  <p className="text-xs text-stone-400 italic">No historical movements logged for this item yet.</p>
                ) : (
                  <div className="space-y-2.5">
                    {history
                      .filter(h => h.itemId === activeItemHistory.id)
                      .map((record) => (
                        <div key={record.id} className="p-3 bg-white dark:bg-[#16181D] rounded-xl border border-stone-200 dark:border-[#2D3342] text-xs space-y-1">
                          <div className="flex items-center justify-between">
                            <span className="font-black text-stone-900 dark:text-white">
                              {record.changeType.replace('_', ' ')}
                            </span>
                            <span className="text-[10px] text-stone-400 font-semibold">
                              {new Date(record.timestamp).toLocaleString()}
                            </span>
                          </div>
                          {record.oldLocationPath && record.newLocationPath && (
                            <div className="text-[11px] text-stone-600 dark:text-stone-300 flex items-center gap-1.5 flex-wrap">
                              <span className="line-through text-stone-400">{record.oldLocationPath.join(' → ')}</span>
                              <ArrowRight className="w-3 h-3 text-stone-400" />
                              <span className="font-bold text-emerald-600 dark:text-emerald-400">{record.newLocationPath.join(' → ')}</span>
                            </div>
                          )}
                          {record.details && (
                            <p className="text-[11px] text-stone-500 italic mt-0.5">{record.details}</p>
                          )}
                        </div>
                      ))}
                  </div>
                )}
              </div>
            </div>

            <div className="p-4 border-t border-stone-200 dark:border-[#2D3342] bg-stone-50 dark:bg-[#16181D] flex justify-end">
              <button
                onClick={() => setActiveItemHistory(null)}
                className="px-4 py-2 bg-stone-200 dark:bg-stone-800 text-stone-800 dark:text-stone-200 rounded-xl text-xs font-bold"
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

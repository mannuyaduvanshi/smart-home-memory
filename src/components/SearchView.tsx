/**
 * Smart Home Memory - Global Search & Filtering Screen
 */

import React, { useState } from 'react';
import { Search, MapPin, Package, Clock, Filter, ArrowRight, ShieldCheck, Tag, Camera, QrCode } from 'lucide-react';
import { useHome } from '../context/HomeContext';
import { Item } from '../types';
import { Heading3DIcon } from './Heading3DIcon';

export const SearchView: React.FC = () => {
  const { 
    database, 
    isSecureUnlocked, 
    setSelectedItemId, 
    setSelectedRoomId, 
    setActiveTab, 
    openQRScanner, 
    openQRModal,
    globalSearchQuery,
    setGlobalSearchQuery,
    triggerHaptic
  } = useHome();
  const [selectedRoomFilter, setSelectedRoomFilter] = useState<string>('ALL');
  const [filterTemporaryOnly, setFilterTemporaryOnly] = useState(false);

  const searchTerm = globalSearchQuery;
  const setSearchTerm = setGlobalSearchQuery;

  const rooms = database?.rooms || [];
  const items = (database?.items || []).filter(i => isSecureUnlocked ? true : i.sensitivity !== 'SENSITIVE');

  const filteredItems = items.filter(item => {
    // Room filter
    if (selectedRoomFilter !== 'ALL' && item.roomId !== selectedRoomFilter) return false;
    // Temporary filter
    if (filterTemporaryOnly && !item.isTemporary) return false;

    // Search query filter (matches name, description, tags, aliases, location path)
    if (!searchTerm.trim()) return true;
    const query = searchTerm.toLowerCase();

    const inName = item.name.toLowerCase().includes(query);
    const inDesc = item.description?.toLowerCase().includes(query);
    const inAliases = item.aliases?.some(a => a.toLowerCase().includes(query));
    const inTags = item.tags?.some(t => t.toLowerCase().includes(query));
    const inLocation = item.locationPath.some(loc => loc.toLowerCase().includes(query));

    return inName || inDesc || inAliases || inTags || inLocation;
  });

  return (
    <div className="space-y-6 max-w-5xl mx-auto pb-12">
      
      {/* Header */}
      <div className="bg-white dark:bg-[#1E222A] rounded-3xl p-5 sm:p-6 border-2 border-stone-200 dark:border-[#2D3342] shadow-sm flex items-center gap-4">
        <Heading3DIcon 
          icon={<Search className="w-7 h-7" />} 
          variant="blue" 
          size="md" 
        />
        <div>
          <h2 className="text-2xl sm:text-3xl font-black text-[#22211E] dark:text-white tracking-tight">Search Household Items</h2>
          <p className="text-sm sm:text-base text-[#54524B] dark:text-stone-300 mt-1 font-medium">
            Locate tools, electronics, keys, documents, groceries, or seasonal items across all rooms instantly
          </p>
        </div>
      </div>

      {/* Search Input Box with Camera QR Button */}
      <div className="flex items-center gap-3">
        <div className="relative flex-1">
          <Search className="w-6 h-6 text-stone-400 absolute left-4 top-1/2 -translate-y-1/2" />
          <input
            id="inventory-search-input"
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search item, room, drawer, box, or tag..."
            className="w-full pl-13 pr-16 py-4 bg-white rounded-2xl border-2 border-stone-300 focus:border-[#2D5A43] focus:ring-4 focus:ring-[#2D5A43]/15 outline-none text-base font-semibold shadow-sm transition-all text-black"
            autoFocus
          />
          {searchTerm && (
            <button
              onClick={() => setSearchTerm('')}
              className="absolute right-4 top-1/2 -translate-y-1/2 text-xs font-black text-stone-400 hover:text-stone-700 cursor-pointer px-2 py-1 rounded-lg hover:bg-stone-100"
            >
              CLEAR
            </button>
          )}
        </div>

        <button
          id="search-scan-qr-btn"
          onClick={openQRScanner}
          className="flex items-center gap-2.5 px-5 py-4 bg-gradient-to-r from-indigo-50 to-purple-50 hover:from-indigo-100 hover:to-purple-100 text-indigo-950 rounded-2xl border-2 border-indigo-200 hover:border-indigo-400 transition-all font-black text-sm sm:text-base shadow-xs cursor-pointer shrink-0 active:scale-95"
          title="Scan QR sticker to find room or item"
        >
          <Camera className="w-5 h-5 text-indigo-600 shrink-0" />
          <span className="hidden sm:inline">Scan QR</span>
        </button>
      </div>

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 p-4 bg-white rounded-2xl border-2 border-stone-200 text-sm shadow-2xs">
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar py-0.5">
          <span className="font-extrabold text-stone-500 shrink-0 text-xs uppercase tracking-wider">Room:</span>
          <button
            onClick={() => setSelectedRoomFilter('ALL')}
            className={`px-3.5 py-1.5 rounded-xl font-bold whitespace-nowrap transition-all cursor-pointer border ${
              selectedRoomFilter === 'ALL' 
                ? 'bg-[#2D5A43] text-white border-[#2D5A43] shadow-2xs' 
                : 'bg-stone-50 text-stone-700 border-stone-200 hover:bg-stone-100'
            }`}
          >
            All Rooms
          </button>
          {rooms.map(room => (
            <button
              key={room.id}
              onClick={() => setSelectedRoomFilter(room.id)}
              className={`px-3.5 py-1.5 rounded-xl font-bold whitespace-nowrap transition-all cursor-pointer border ${
                selectedRoomFilter === room.id 
                  ? 'bg-[#2D5A43] text-white border-[#2D5A43] shadow-2xs' 
                  : 'bg-stone-50 text-stone-700 border-stone-200 hover:bg-stone-100'
              }`}
            >
              {room.name}
            </button>
          ))}
        </div>

        <label className="flex items-center gap-2.5 cursor-pointer select-none bg-amber-50 px-3 py-1.5 rounded-xl border border-amber-200 hover:bg-amber-100 transition-colors">
          <input
            type="checkbox"
            checked={filterTemporaryOnly}
            onChange={(e) => setFilterTemporaryOnly(e.target.checked)}
            className="w-4 h-4 rounded text-amber-600 focus:ring-amber-500 cursor-pointer"
          />
          <span className="font-extrabold text-amber-950 text-xs sm:text-sm">Temporary Only</span>
        </label>
      </div>

      {/* Results Feed */}
      <div className="space-y-3.5">
        <div className="flex items-center justify-between text-sm font-bold text-[#54524B]">
          <span>Found {filteredItems.length} matching item{filteredItems.length === 1 ? '' : 's'}</span>
        </div>

        {filteredItems.length === 0 ? (
          <div className="text-center py-16 px-6 bg-white rounded-3xl border-2 border-stone-200 space-y-3">
            <Package className="w-14 h-14 text-stone-300 mx-auto" />
            <p className="text-base sm:text-lg font-bold text-stone-800">No items found matching "{searchTerm}"</p>
            <p className="text-sm text-stone-500">Try searching with a broader term or add this item using Voice/Manual.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filteredItems.map((item) => (
              <div
                key={item.id}
                onClick={() => setSelectedItemId(item.id)}
                className="bg-white p-5 rounded-2xl border-2 border-stone-200 hover:border-[#2D5A43] hover:shadow-md transition-all cursor-pointer space-y-3 group shadow-2xs"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-emerald-50 text-[#2D5A43] flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                      <Package className="w-5 h-5" />
                    </div>
                    <div>
                      <span className="font-black text-base sm:text-lg text-[#22211E] group-hover:text-[#2D5A43] transition-colors">
                        {item.name}
                      </span>
                      {item.quantity && item.quantity > 1 && (
                        <span className="text-xs font-bold text-stone-500 ml-2">(Qty: {item.quantity})</span>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    {item.isTemporary && (
                      <span className="text-xs font-black px-2.5 py-0.5 bg-amber-100 text-amber-900 border border-amber-300 rounded-full">
                        Temporary
                      </span>
                    )}
                    {item.sensitivity === 'SENSITIVE' && (
                      <span className="text-xs font-black px-2.5 py-0.5 bg-rose-100 text-rose-900 border border-rose-300 rounded-full">
                        Protected
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        openQRModal({ type: 'ITEM', item });
                      }}
                      className="p-1.5 rounded-lg text-stone-500 hover:text-[#2D5A43] hover:bg-emerald-50 transition-colors border border-stone-200"
                      title="Generate QR code & printable PDF tag for this item"
                    >
                      <QrCode className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="flex items-center gap-2 text-sm text-stone-800 bg-stone-50 p-3 rounded-xl font-bold border border-stone-200">
                  <MapPin className="w-4 h-4 text-[#2D5A43] shrink-0" />
                  <span className="truncate">{item.locationPath.join(' → ')}</span>
                </div>

                {item.description && (
                  <p className="text-sm text-stone-600 line-clamp-1 font-medium">{item.description}</p>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

    </div>
  );
};

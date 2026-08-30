/**
 * Smart Home Memory - Public Read-Only Room Inventory & PDF View
 * Loaded when scanning a Room QR code or visiting `/public/room/:token`.
 * No login required, instant mobile-responsive view, strictly excludes sensitive items.
 */

import React, { useState, useEffect } from 'react';
import { 
  Home, 
  Layers, 
  Package, 
  Folder, 
  FileText, 
  Printer, 
  Clock, 
  AlertCircle, 
  CheckCircle2, 
  ShieldCheck,
  Download,
  Search,
  ExternalLink,
  Smartphone,
  ChevronDown
} from 'lucide-react';
import { api } from '../services/api';
import { Room, Item, LocationNode } from '../types';
import { downloadRoomPDF, printRoomPDF, getRoomPDFBlobUrl } from '../services/pdf';

interface PublicRoomViewProps {
  token: string;
}

export const PublicRoomView: React.FC<PublicRoomViewProps> = ({ token }) => {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [room, setRoom] = useState<Room | null>(null);
  const [items, setItems] = useState<Item[]>([]);
  const [locations, setLocations] = useState<LocationNode[]>([]);
  const [lastUpdated, setLastUpdated] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState('');
  const [viewMode, setViewMode] = useState<'interactive' | 'pdf'>('interactive');
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);

  useEffect(() => {
    async function loadData() {
      try {
        setLoading(true);
        setError(null);
        const data = await api.getPublicRoom(token);
        setRoom(data.room);
        const publicOnly = (data.items || []).filter((i: Item) => i.sensitivity !== 'SENSITIVE');
        setItems(publicOnly);
        setLocations(data.locations || []);
        setLastUpdated(data.room?.updatedAt || data.qrRecord?.createdAt || new Date().toISOString());
      } catch (err: any) {
        setError(err.message || 'QR code is invalid or has been revoked.');
      } finally {
        setLoading(false);
      }
    }
    loadData();
  }, [token]);

  // Generate PDF URL when switching to PDF mode
  useEffect(() => {
    if (viewMode === 'pdf' && room) {
      try {
        const url = getRoomPDFBlobUrl(room, items, locations);
        setPdfUrl(url);
        return () => {
          if (url) URL.revokeObjectURL(url);
        };
      } catch (err) {
        console.error('Error creating PDF preview:', err);
      }
    }
  }, [viewMode, room, items, locations]);

  if (loading) {
    return (
      <div className="min-h-screen bg-[#FAF9F5] flex flex-col items-center justify-center p-4">
        <div className="w-12 h-12 rounded-2xl bg-[#2D5A43] text-white flex items-center justify-center animate-pulse mb-4">
          <Layers className="w-6 h-6" />
        </div>
        <p className="text-sm font-bold text-[#22211E]">Loading Live Room Inventory...</p>
        <p className="text-xs text-stone-500 mt-1">Verifying room QR security token</p>
      </div>
    );
  }

  if (error || !room) {
    return (
      <div className="min-h-screen bg-[#FAF9F5] flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-white rounded-3xl border border-red-200 p-8 text-center space-y-4 shadow-sm">
          <div className="w-16 h-16 rounded-2xl bg-red-50 text-red-600 flex items-center justify-center mx-auto">
            <AlertCircle className="w-8 h-8" />
          </div>
          <h2 className="text-xl font-bold text-stone-900">Unable to Load Room</h2>
          <p className="text-xs text-stone-600 leading-relaxed">{error}</p>
          <a
            href="/"
            className="inline-block px-5 py-2.5 bg-[#2D5A43] text-white rounded-xl text-xs font-bold hover:bg-[#234634]"
          >
            Go to Smart Home Memory
          </a>
        </div>
      </div>
    );
  }

  // Filter items by local search query
  const filteredItems = items.filter(item => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      item.name.toLowerCase().includes(q) ||
      item.description?.toLowerCase().includes(q) ||
      item.locationPath.some(loc => loc.toLowerCase().includes(q))
    );
  });

  // Group items by sub-hierarchy
  const grouped: Record<string, Item[]> = {};
  for (const item of filteredItems) {
    const locPath = item.locationPath.length > 1 
      ? item.locationPath.slice(1).join(' → ') 
      : 'General Room Area';
    if (!grouped[locPath]) grouped[locPath] = [];
    grouped[locPath].push(item);
  }

  return (
    <div className="min-h-screen bg-[#FAF9F5] text-[#22211E] font-sans antialiased pb-12">
      
      {/* Top Mobile-Friendly Header */}
      <header className="bg-white border-b border-[#E8E6DF] sticky top-0 z-30 shadow-2xs">
        <div className="max-w-4xl mx-auto px-4 h-16 flex items-center justify-between gap-2">
          
          <div className="flex items-center gap-2.5 truncate">
            <div className="w-9 h-9 rounded-xl bg-[#2D5A43] text-white flex items-center justify-center shrink-0">
              <Home className="w-5 h-5" />
            </div>
            <div className="truncate">
              <span className="font-extrabold text-[#22211E] text-sm tracking-tight block truncate">
                SMART HOME MEMORY
              </span>
              <span className="text-[10px] text-emerald-800 font-semibold uppercase flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 animate-pulse" />
                Live QR Verified
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {/* Download PDF Button */}
            <button
              onClick={() => downloadRoomPDF(room, items, locations)}
              className="px-3 py-1.5 bg-[#2D5A43] text-white rounded-xl text-xs font-bold flex items-center gap-1.5 hover:bg-[#234634] shadow-2xs active:scale-95 transition-all"
              title="Download PDF File"
            >
              <Download className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Download</span>
              <span>PDF</span>
            </button>

            {/* Print Button */}
            <button
              onClick={() => printRoomPDF(room, items, locations)}
              className="p-2 bg-stone-100 hover:bg-stone-200 text-stone-700 rounded-xl text-xs transition-colors"
              title="Print Inventory"
            >
              <Printer className="w-4 h-4" />
            </button>
          </div>

        </div>
      </header>

      {/* Main Content Container */}
      <main className="max-w-4xl mx-auto px-4 pt-6 space-y-6">
        
        {/* Room Title Header Card */}
        <div className="bg-white rounded-3xl border border-[#E8E6DF] p-6 shadow-2xs space-y-4">
          
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold uppercase tracking-wider text-[#2D5A43] bg-emerald-50 px-2.5 py-0.5 rounded-full border border-emerald-100">
                  ROOM INVENTORY
                </span>
                <span className="text-xs px-2.5 py-0.5 rounded-full bg-stone-100 font-bold text-stone-700">
                  {items.length} Total Items
                </span>
              </div>

              <h1 className="text-2xl sm:text-3xl font-extrabold text-[#22211E] tracking-tight mt-2">
                {room.name}
              </h1>

              <p className="text-xs text-stone-500 mt-1">
                Last updated: {new Date(lastUpdated).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}
              </p>
            </div>

            {/* Direct Quick PDF Actions on Card */}
            <div className="flex items-center gap-2 self-start sm:self-auto">
              <button
                onClick={() => setViewMode(viewMode === 'interactive' ? 'pdf' : 'interactive')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 border transition-all ${
                  viewMode === 'pdf' 
                    ? 'bg-[#2D5A43] text-white border-[#2D5A43]' 
                    : 'bg-stone-50 text-stone-700 border-stone-200 hover:bg-stone-100'
                }`}
              >
                <FileText className="w-3.5 h-3.5" />
                <span>{viewMode === 'pdf' ? 'Interactive View' : 'PDF Document View'}</span>
              </button>
            </div>
          </div>

          {/* Privacy Security Note */}
          <div className="flex items-center gap-2 text-xs text-emerald-900 bg-emerald-50/70 border border-emerald-200/70 p-2.5 rounded-xl">
            <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>Protected vault items are strictly excluded from public QR scans.</span>
          </div>

        </div>

        {/* View Switcher: Interactive List or PDF Embed */}
        {viewMode === 'pdf' ? (
          <div className="bg-white rounded-3xl border border-[#E8E6DF] p-4 sm:p-6 shadow-2xs space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <FileText className="w-4 h-4 text-[#2D5A43]" />
                <h2 className="text-sm font-bold text-[#22211E]">Organized PDF Document Preview</h2>
              </div>
              <button
                onClick={() => downloadRoomPDF(room, items, locations)}
                className="text-xs font-bold text-[#2D5A43] hover:underline flex items-center gap-1"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Save to Device</span>
              </button>
            </div>

            {pdfUrl ? (
              <div className="w-full h-[650px] rounded-2xl overflow-hidden border border-stone-200 bg-stone-100">
                <iframe
                  src={pdfUrl}
                  title={`${room.name} PDF Inventory`}
                  className="w-full h-full border-0"
                />
              </div>
            ) : (
              <div className="py-16 text-center text-xs text-stone-500">
                Generating PDF Preview...
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-4">
            
            {/* Search within room */}
            {items.length > 3 && (
              <div className="relative">
                <Search className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={`Search within ${room.name} (e.g. screwdriver, drawer, box)...`}
                  className="w-full pl-10 pr-4 py-2.5 bg-white rounded-2xl border border-[#E8E6DF] text-xs focus:border-[#2D5A43] outline-none shadow-2xs"
                />
              </div>
            )}

            {/* Contents List */}
            {items.length === 0 ? (
              <div className="bg-white rounded-3xl border border-[#E8E6DF] p-12 text-center space-y-3 shadow-2xs">
                <Package className="w-12 h-12 text-stone-300 mx-auto" />
                <h3 className="text-base font-bold text-stone-800">No items recorded in this room.</h3>
                <p className="text-xs text-stone-500">
                  Items added to this room by the household administrator will automatically appear here.
                </p>
              </div>
            ) : filteredItems.length === 0 ? (
              <div className="bg-white rounded-3xl border border-[#E8E6DF] p-8 text-center space-y-2 shadow-2xs">
                <p className="text-sm font-bold text-stone-700">No items matching "{searchQuery}"</p>
                <button
                  onClick={() => setSearchQuery('')}
                  className="text-xs text-[#2D5A43] font-bold hover:underline"
                >
                  Clear search
                </button>
              </div>
            ) : (
              <div className="space-y-4">
                {Object.entries(grouped).map(([storagePath, locItems]) => (
                  <div key={storagePath} className="bg-white rounded-2xl border border-[#E8E6DF] overflow-hidden shadow-2xs">
                    
                    {/* Storage Header */}
                    <div className="px-5 py-3.5 bg-stone-50/90 border-b border-[#E8E6DF] flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Folder className="w-4 h-4 text-[#2D5A43]" />
                        <span className="font-bold text-xs text-[#22211E] uppercase tracking-wide">
                          {storagePath}
                        </span>
                      </div>
                      <span className="text-[11px] font-bold px-2 py-0.5 rounded-md bg-white border border-stone-200 text-stone-600">
                        {locItems.length} {locItems.length === 1 ? 'item' : 'items'}
                      </span>
                    </div>

                    {/* Items Table / Cards */}
                    <div className="divide-y divide-stone-100">
                      {locItems.map((item) => (
                        <div key={item.id} className="p-4 flex items-start justify-between gap-3 hover:bg-stone-50/40 transition-colors">
                          <div className="space-y-1">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-bold text-sm text-[#22211E]">{item.name}</span>
                              
                              {item.isTemporary && (
                                <span className="text-[10px] font-bold px-2 py-0.5 bg-amber-50 text-amber-800 border border-amber-200 rounded-full flex items-center gap-1">
                                  <Clock className="w-2.5 h-2.5" />
                                  <span>Temporary Placement</span>
                                </span>
                              )}
                            </div>

                            {item.description && (
                              <p className="text-xs text-stone-600 leading-relaxed">{item.description}</p>
                            )}
                          </div>

                          {item.quantity && item.quantity > 1 && (
                            <span className="text-xs font-bold text-stone-700 shrink-0 bg-stone-100 px-2.5 py-1 rounded-lg border border-stone-200">
                              Qty: {item.quantity}
                            </span>
                          )}
                        </div>
                      ))}
                    </div>

                  </div>
                ))}
              </div>
            )}

          </div>
        )}

        {/* Footer info */}
        <div className="text-center py-6 text-xs text-stone-400 space-y-1">
          <p className="font-semibold text-stone-500">Smart Home Memory • Instant QR Verification</p>
          <p>No login or app install needed. Open in any mobile browser or download PDF.</p>
        </div>

      </main>

    </div>
  );
};

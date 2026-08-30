/**
 * Smart Home Memory - Public Read-Only Single Item & PDF View
 * Loaded when scanning an Item QR code or visiting `/public/item/:id`.
 * No login required, instant mobile-responsive view, strictly excludes sensitive items.
 */

import React, { useState, useEffect } from 'react';
import { 
  Package, 
  Layers, 
  FileText, 
  Printer, 
  Clock, 
  AlertCircle, 
  ShieldCheck,
  Download,
  Home,
  CheckCircle2,
  Tag,
  ArrowRight,
  ExternalLink
} from 'lucide-react';
import { api } from '../services/api';
import { Item, Room } from '../types';
import { downloadItemPDF, printItemPDF, getItemPDFBlobUrl } from '../services/pdf';

interface PublicItemViewProps {
  itemId: string;
}

export const PublicItemView: React.FC<PublicItemViewProps> = ({ itemId }) => {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [item, setItem] = useState<Item | null>(null);
  const [room, setRoom] = useState<Room | null>(null);
  const [viewMode, setViewMode] = useState<'interactive' | 'pdf'>('interactive');
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);

  useEffect(() => {
    async function loadItem() {
      try {
        setLoading(true);
        setError(null);
        const data = await api.getPublicItem(itemId);
        if (!data.valid || !data.item) {
          throw new Error(data.error || 'Item not found in inventory.');
        }
        setItem(data.item);
        setRoom(data.room || null);
      } catch (err: any) {
        setError(err.message || 'Unable to load item record.');
      } finally {
        setLoading(false);
      }
    }
    loadItem();
  }, [itemId]);

  // Generate PDF URL when in PDF mode
  useEffect(() => {
    if (viewMode === 'pdf' && item) {
      try {
        const url = getItemPDFBlobUrl(item, room?.name);
        setPdfUrl(url);
        return () => {
          if (url) URL.revokeObjectURL(url);
        };
      } catch (err) {
        console.error('Error creating Item PDF preview:', err);
      }
    }
  }, [viewMode, item, room]);

  if (loading) {
    return (
      <div className="min-h-screen bg-[#FAF9F5] flex flex-col items-center justify-center p-4">
        <div className="w-12 h-12 rounded-2xl bg-[#2D5A43] text-white flex items-center justify-center animate-pulse mb-4">
          <Package className="w-6 h-6" />
        </div>
        <p className="text-sm font-bold text-[#22211E]">Verifying Stored Item...</p>
        <p className="text-xs text-stone-500 mt-1">Loading live QR record</p>
      </div>
    );
  }

  if (error || !item) {
    return (
      <div className="min-h-screen bg-[#FAF9F5] flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-white rounded-3xl border border-red-200 p-8 text-center space-y-4 shadow-sm">
          <div className="w-16 h-16 rounded-2xl bg-red-50 text-red-600 flex items-center justify-center mx-auto">
            <AlertCircle className="w-8 h-8" />
          </div>
          <h2 className="text-xl font-bold text-stone-900">Item Unavailable</h2>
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

  return (
    <div className="min-h-screen bg-[#FAF9F5] text-[#22211E] font-sans antialiased pb-12">
      
      {/* Top Header */}
      <header className="bg-white border-b border-[#E8E6DF] sticky top-0 z-30 shadow-2xs">
        <div className="max-w-3xl mx-auto px-4 h-16 flex items-center justify-between gap-2">
          
          <div className="flex items-center gap-2.5 truncate">
            <div className="w-9 h-9 rounded-xl bg-[#2D5A43] text-white flex items-center justify-center shrink-0">
              <Package className="w-5 h-5" />
            </div>
            <div className="truncate">
              <span className="font-extrabold text-[#22211E] text-sm tracking-tight block truncate">
                SMART HOME MEMORY
              </span>
              <span className="text-[10px] text-emerald-800 font-semibold uppercase flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 animate-pulse" />
                Live Item Verified
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {/* Download PDF Button */}
            <button
              onClick={() => downloadItemPDF(item, room?.name)}
              className="px-3 py-1.5 bg-[#2D5A43] text-white rounded-xl text-xs font-bold flex items-center gap-1.5 hover:bg-[#234634] shadow-2xs active:scale-95 transition-all"
              title="Download Item PDF Tag"
            >
              <Download className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Download</span>
              <span>PDF</span>
            </button>

            {/* Print Button */}
            <button
              onClick={() => printItemPDF(item, room?.name)}
              className="p-2 bg-stone-100 hover:bg-stone-200 text-stone-700 rounded-xl text-xs transition-colors"
              title="Print Item Tag"
            >
              <Printer className="w-4 h-4" />
            </button>
          </div>

        </div>
      </header>

      {/* Main Content Container */}
      <main className="max-w-3xl mx-auto px-4 pt-6 space-y-6">
        
        {/* Item Main Card */}
        <div className="bg-white rounded-3xl border border-[#E8E6DF] p-6 shadow-2xs space-y-5">
          
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-xs font-bold uppercase tracking-wider text-[#2D5A43] bg-emerald-50 px-2.5 py-0.5 rounded-full border border-emerald-100">
                  OFFICIAL ITEM RECORD
                </span>

                {item.isTemporary ? (
                  <span className="text-xs font-bold px-2.5 py-0.5 bg-amber-50 text-amber-800 border border-amber-200 rounded-full flex items-center gap-1">
                    <Clock className="w-3 h-3" />
                    <span>Temporary Placement</span>
                  </span>
                ) : (
                  <span className="text-xs font-bold px-2.5 py-0.5 bg-stone-100 text-stone-700 rounded-full">
                    Permanent Storage
                  </span>
                )}
              </div>

              <h1 className="text-2xl sm:text-3xl font-extrabold text-[#22211E] tracking-tight pt-1">
                {item.name}
              </h1>

              <p className="text-xs text-stone-500">
                Item ID: <span className="font-mono text-stone-700">{item.id}</span>
              </p>
            </div>

            {/* View Mode Toggle */}
            <div className="flex items-center gap-2 self-start sm:self-auto shrink-0">
              <button
                onClick={() => setViewMode(viewMode === 'interactive' ? 'pdf' : 'interactive')}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 border transition-all ${
                  viewMode === 'pdf' 
                    ? 'bg-[#2D5A43] text-white border-[#2D5A43]' 
                    : 'bg-stone-50 text-stone-700 border-stone-200 hover:bg-stone-100'
                }`}
              >
                <FileText className="w-3.5 h-3.5" />
                <span>{viewMode === 'pdf' ? 'Interactive View' : 'PDF Tag View'}</span>
              </button>
            </div>
          </div>

          {/* Privacy Security Note */}
          <div className="flex items-center gap-2 text-xs text-emerald-900 bg-emerald-50/70 border border-emerald-200/70 p-2.5 rounded-xl">
            <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>Verified Public Household Tag • Secure Vault Items Restricted</span>
          </div>

        </div>

        {/* View Switcher: Interactive View or PDF Document View */}
        {viewMode === 'pdf' ? (
          <div className="bg-white rounded-3xl border border-[#E8E6DF] p-4 sm:p-6 shadow-2xs space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <FileText className="w-4 h-4 text-[#2D5A43]" />
                <h2 className="text-sm font-bold text-[#22211E]">Official PDF Tag Document</h2>
              </div>
              <button
                onClick={() => downloadItemPDF(item, room?.name)}
                className="text-xs font-bold text-[#2D5A43] hover:underline flex items-center gap-1"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Save to Device</span>
              </button>
            </div>

            {pdfUrl ? (
              <div className="w-full h-[600px] rounded-2xl overflow-hidden border border-stone-200 bg-stone-100">
                <iframe
                  src={pdfUrl}
                  title={`${item.name} PDF Certificate`}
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
            
            {/* Storage Hierarchy Box */}
            <div className="bg-white rounded-2xl border border-[#E8E6DF] p-5 shadow-2xs space-y-3">
              <div className="flex items-center gap-2 text-xs font-bold text-stone-500 uppercase tracking-wider">
                <Layers className="w-4 h-4 text-[#2D5A43]" />
                <span>Exact Stored Location</span>
              </div>

              {/* Visual Breadcrumb Trail */}
              <div className="p-4 rounded-xl bg-[#FAF9F5] border border-stone-200/80 flex flex-wrap items-center gap-2">
                {item.locationPath.map((segment, idx) => (
                  <React.Fragment key={idx}>
                    <span className={`text-xs sm:text-sm font-bold px-3 py-1.5 rounded-lg ${
                      idx === 0 
                        ? 'bg-[#2D5A43] text-white' 
                        : idx === item.locationPath.length - 1
                        ? 'bg-emerald-100 text-emerald-950 border border-emerald-200'
                        : 'bg-white text-stone-800 border border-stone-200'
                    }`}>
                      {segment}
                    </span>
                    {idx < item.locationPath.length - 1 && (
                      <ArrowRight className="w-3.5 h-3.5 text-stone-400 shrink-0" />
                    )}
                  </React.Fragment>
                ))}
              </div>

              {item.isTemporary && item.permanentLocationPath && item.permanentLocationPath.length > 0 && (
                <div className="text-xs text-amber-900 bg-amber-50/80 border border-amber-200/80 p-3 rounded-xl space-y-1">
                  <p className="font-bold flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-amber-700" />
                    <span>Permanent Home Location:</span>
                  </p>
                  <p className="text-stone-700 font-medium pl-5">
                    {item.permanentLocationPath.join(' ➔ ')}
                  </p>
                </div>
              )}
            </div>

            {/* Item Details Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              
              <div className="bg-white rounded-2xl border border-[#E8E6DF] p-4 shadow-2xs space-y-1">
                <span className="text-[11px] font-bold text-stone-400 uppercase tracking-wider">Quantity</span>
                <p className="text-base font-extrabold text-[#22211E]">{item.quantity || 1} unit(s)</p>
              </div>

              <div className="bg-white rounded-2xl border border-[#E8E6DF] p-4 shadow-2xs space-y-1">
                <span className="text-[11px] font-bold text-stone-400 uppercase tracking-wider">Last Recorded Update</span>
                <p className="text-xs font-semibold text-stone-700">
                  {new Date(item.updatedAt || item.createdAt || new Date()).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}
                </p>
              </div>

            </div>

            {/* Description & Tags */}
            {(item.description || (item.tags && item.tags.length > 0) || (item.aliases && item.aliases.length > 0)) && (
              <div className="bg-white rounded-2xl border border-[#E8E6DF] p-5 shadow-2xs space-y-3">
                {item.description && (
                  <div>
                    <h3 className="text-xs font-bold text-stone-400 uppercase tracking-wider mb-1">
                      Notes & Description
                    </h3>
                    <p className="text-xs sm:text-sm text-stone-700 leading-relaxed whitespace-pre-wrap">
                      {item.description}
                    </p>
                  </div>
                )}

                {item.aliases && item.aliases.length > 0 && (
                  <div className="pt-2">
                    <h3 className="text-xs font-bold text-stone-400 uppercase tracking-wider mb-1.5">
                      Aliases / Other Names
                    </h3>
                    <div className="flex flex-wrap gap-1.5">
                      {item.aliases.map((alias, i) => (
                        <span key={i} className="text-xs px-2.5 py-0.5 bg-stone-100 text-stone-700 rounded-md font-medium">
                          {alias}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {item.tags && item.tags.length > 0 && (
                  <div className="pt-2">
                    <h3 className="text-xs font-bold text-stone-400 uppercase tracking-wider mb-1.5">
                      Category Tags
                    </h3>
                    <div className="flex flex-wrap gap-1.5">
                      {item.tags.map((tag, i) => (
                        <span key={i} className="text-xs px-2.5 py-0.5 bg-emerald-50 text-emerald-800 border border-emerald-200 rounded-md font-medium flex items-center gap-1">
                          <Tag className="w-2.5 h-2.5" />
                          <span>{tag}</span>
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

          </div>
        )}

        {/* Footer */}
        <div className="text-center py-6 text-xs text-stone-400 space-y-1">
          <p className="font-semibold text-stone-500">Smart Home Memory • Instant Item Verification</p>
          <p>Scanned on an external device. No login or installation required.</p>
        </div>

      </main>

    </div>
  );
};

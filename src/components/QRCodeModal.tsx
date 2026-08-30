/**
 * Smart Home Memory - Universal QR Code & PDF Generator Modal
 * Supports generating and displaying QR stickers and PDF documents for ANY Room or ANY Item.
 * Allows instant QR generation, PDF download, direct printing, public link copying, and live preview.
 */

import React, { useState, useEffect, useRef } from 'react';
import QRCode from 'qrcode';
import { 
  X, 
  QrCode, 
  Download, 
  Printer, 
  Copy, 
  Check, 
  ExternalLink, 
  FileText, 
  Layers, 
  Package, 
  ShieldCheck, 
  Sparkles,
  RotateCw,
  Eye,
  Clock,
  ArrowRight
} from 'lucide-react';
import { useHome } from '../context/HomeContext';
import { api } from '../services/api';
import { Room, Item, QRCodeRecord } from '../types';
import { 
  downloadRoomPDF, 
  printRoomPDF, 
  getRoomPDFBlobUrl, 
  downloadItemPDF, 
  printItemPDF, 
  getItemPDFBlobUrl 
} from '../services/pdf';
import { Heading3DIcon } from './Heading3DIcon';

export const QRCodeModal: React.FC = () => {
  const { 
    selectedQRTarget, 
    closeQRModal, 
    database, 
    showAlert, 
    refreshData 
  } = useHome();

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [copied, setCopied] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [qrRecord, setQrRecord] = useState<QRCodeRecord | null>(null);
  const [viewTab, setViewTab] = useState<'STICKER' | 'PDF_PREVIEW' | 'SETTINGS'>('STICKER');
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);

  const isRoom = selectedQRTarget?.type === 'ROOM';
  const targetRoom: Room | undefined = isRoom 
    ? (selectedQRTarget?.room || database?.rooms.find(r => r.id === selectedQRTarget?.roomId))
    : undefined;
  
  const targetItem: Item | undefined = !isRoom
    ? (selectedQRTarget?.item || database?.items.find(i => i.id === selectedQRTarget?.itemId))
    : undefined;

  const itemRoom = targetItem ? database?.rooms.find(r => r.id === targetItem.roomId) : undefined;
  const roomItems = targetRoom ? (database?.items.filter(i => i.roomId === targetRoom.id && i.sensitivity !== 'SENSITIVE') || []) : [];
  const roomLocations = targetRoom ? (database?.locations.filter(l => l.roomId === targetRoom.id) || []) : [];

  // Determine the Public URL for QR code
  // For Rooms: uses token-based public URL (or room id fallback)
  // For Items: uses item public URL
  let publicUrl = '';
  if (isRoom && targetRoom) {
    if (qrRecord && !qrRecord.isRevoked) {
      publicUrl = `${window.location.origin}/public/room/${qrRecord.token}`;
    }
  } else if (targetItem) {
    publicUrl = `${window.location.origin}/public/item/${targetItem.id}`;
  }

  // Load existing QR record for room if target is a room
  useEffect(() => {
    if (isRoom && targetRoom) {
      const existing = database?.qrCodes.find(q => q.roomId === targetRoom.id && !q.isRevoked);
      if (existing) {
        setQrRecord(existing);
      } else {
        // Auto-generate room QR if not yet existing
        handleAutoGenerateRoomQR(targetRoom.id);
      }
    }
  }, [selectedQRTarget, targetRoom, database]);

  const handleAutoGenerateRoomQR = async (roomId: string) => {
    try {
      setIsGenerating(true);
      const res = await api.generateRoomQR(roomId);
      setQrRecord(res.qr);
      refreshData();
    } catch (err: any) {
      console.error('Failed to generate room QR:', err);
    } finally {
      setIsGenerating(false);
    }
  };

  // Render QR Code onto Canvas
  useEffect(() => {
    if (canvasRef.current && publicUrl) {
      QRCode.toCanvas(
        canvasRef.current, 
        publicUrl, 
        {
          width: 220,
          margin: 1.5,
          color: {
            dark: '#1E2922',
            light: '#FFFFFF'
          }
        }, 
        (err) => {
          if (err) console.error('QR rendering error:', err);
        }
      );
    }
  }, [publicUrl, viewTab]);

  // Create PDF Blob URL when in PDF preview tab
  useEffect(() => {
    if (viewTab === 'PDF_PREVIEW') {
      try {
        let url = '';
        if (isRoom && targetRoom) {
          url = getRoomPDFBlobUrl(targetRoom, roomItems, roomLocations);
        } else if (targetItem) {
          url = getItemPDFBlobUrl(targetItem, itemRoom?.name);
        }
        setPdfUrl(url);
        return () => {
          if (url) URL.revokeObjectURL(url);
        };
      } catch (err) {
        console.error('Failed to generate PDF URL:', err);
      }
    }
  }, [viewTab, isRoom, targetRoom, targetItem, roomItems, roomLocations, itemRoom]);

  if (!selectedQRTarget) return null;

  const handleDownloadPDF = () => {
    if (isRoom && targetRoom) {
      downloadRoomPDF(targetRoom, roomItems, roomLocations);
      showAlert('success', `Downloaded ${targetRoom.name} Inventory PDF`);
    } else if (targetItem) {
      downloadItemPDF(targetItem, itemRoom?.name);
      showAlert('success', `Downloaded ${targetItem.name} PDF Tag`);
    }
  };

  const handlePrint = () => {
    if (isRoom && targetRoom) {
      printRoomPDF(targetRoom, roomItems, roomLocations);
    } else if (targetItem) {
      printItemPDF(targetItem, itemRoom?.name);
    }
  };

  const handleCopyLink = () => {
    if (!publicUrl) return;
    navigator.clipboard.writeText(publicUrl);
    setCopied(true);
    showAlert('success', 'Public URL copied to clipboard! (Works on any device without login)');
    setTimeout(() => setCopied(false), 2500);
  };

  const handleRegenerate = async () => {
    if (!targetRoom) return;
    if (!window.confirm(`Regenerate new QR for ${targetRoom.name}? The old sticker will stop working.`)) return;
    try {
      setIsGenerating(true);
      const res = await api.regenerateQR(targetRoom.id);
      setQrRecord(res.qr);
      showAlert('success', `Regenerated new QR code for ${targetRoom.name}`);
      refreshData();
    } catch (err: any) {
      showAlert('error', err.message || 'Failed to regenerate QR');
    } finally {
      setIsGenerating(false);
    }
  };

  const title = isRoom ? (targetRoom?.name || 'Room') : (targetItem?.name || 'Item');

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto animate-in fade-in duration-150">
      
      <div className="bg-white rounded-3xl border border-[#E8E6DF] max-w-xl w-full shadow-2xl overflow-hidden my-auto animate-in zoom-in-95 duration-200">
        
        {/* Modal Top Header */}
        <div className="p-5 sm:p-6 border-b-2 border-stone-200 dark:border-[#2D3342] flex items-center justify-between bg-stone-50 dark:bg-[#1E222A]">
          <div className="flex items-center gap-3.5">
            <Heading3DIcon 
              icon={isRoom ? <Layers className="w-6 h-6" /> : <Package className="w-6 h-6" />} 
              variant={isRoom ? 'emerald' : 'blue'} 
              size="md" 
            />
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-black tracking-wider uppercase text-[#2D5A43] dark:text-emerald-300 bg-emerald-100/90 dark:bg-emerald-950/80 border border-emerald-300 dark:border-emerald-700 px-2.5 py-0.5 rounded-full">
                  {isRoom ? 'Room QR & PDF' : 'Item QR & PDF Tag'}
                </span>
                <span className="text-xs text-stone-600 dark:text-stone-300 font-bold flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-emerald-600 animate-pulse" />
                  No Login Required
                </span>
              </div>
              <h2 className="text-xl sm:text-2xl font-black text-[#22211E] dark:text-white tracking-tight leading-tight mt-1 truncate max-w-[260px] sm:max-w-md">
                {title}
              </h2>
            </div>
          </div>

          <button
            onClick={closeQRModal}
            className="w-10 h-10 rounded-2xl bg-white border-2 border-stone-200 hover:bg-stone-100 flex items-center justify-center text-stone-700 transition-all cursor-pointer shadow-2xs active:scale-95"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* View Mode Switcher */}
        <div className="px-5 sm:px-6 pt-4 flex items-center gap-2 border-b-2 border-stone-200 bg-stone-50/50">
          <button
            onClick={() => setViewTab('STICKER')}
            className={`px-4 py-2.5 rounded-t-2xl text-xs sm:text-sm font-black flex items-center gap-2 border-b-2 transition-all cursor-pointer ${
              viewTab === 'STICKER'
                ? 'border-[#2D5A43] text-[#2D5A43] bg-white shadow-2xs'
                : 'border-transparent text-stone-500 hover:text-stone-900'
            }`}
          >
            <QrCode className="w-4 h-4" />
            <span>Printable QR Sticker</span>
          </button>

          <button
            onClick={() => setViewTab('PDF_PREVIEW')}
            className={`px-4 py-2.5 rounded-t-2xl text-xs sm:text-sm font-black flex items-center gap-2 border-b-2 transition-all cursor-pointer ${
              viewTab === 'PDF_PREVIEW'
                ? 'border-[#2D5A43] text-[#2D5A43] bg-white shadow-2xs'
                : 'border-transparent text-stone-500 hover:text-stone-900'
            }`}
          >
            <FileText className="w-4 h-4" />
            <span>PDF Document View</span>
          </button>

          {isRoom && (
            <button
              onClick={() => setViewTab('SETTINGS')}
              className={`px-4 py-2.5 rounded-t-2xl text-xs sm:text-sm font-black flex items-center gap-2 border-b-2 transition-all cursor-pointer ${
                viewTab === 'SETTINGS'
                  ? 'border-[#2D5A43] text-[#2D5A43] bg-white shadow-2xs'
                  : 'border-transparent text-stone-500 hover:text-stone-900'
              }`}
            >
              <RotateCw className="w-4 h-4" />
              <span>Token Settings</span>
            </button>
          )}
        </div>

        {/* Body Content */}
        <div className="p-6 space-y-5">
          
          {/* TAB 1: PRINTABLE STICKER VIEW */}
          {viewTab === 'STICKER' && (
            <div className="space-y-5">
              
              {/* Sticker Card Preview */}
              <div className="p-5 rounded-2xl border-2 border-dashed border-stone-300 bg-[#FAF9F5] text-center space-y-3 relative group">
                <div className="text-[10px] font-black tracking-widest text-[#2D5A43] uppercase">
                  SMART HOME MEMORY • QR VERIFIED
                </div>

                <div className="text-base sm:text-lg font-extrabold text-[#22211E] tracking-tight">
                  {title}
                </div>

                {/* Subtitle / Path */}
                {isRoom ? (
                  <p className="text-xs text-stone-500 font-medium">
                    {roomItems.length} stored items in this room
                  </p>
                ) : (
                  <div className="text-xs text-stone-600 font-medium flex items-center justify-center gap-1.5">
                    <span>{targetItem?.locationPath.join(' ➔ ')}</span>
                  </div>
                )}

                {/* QR Canvas */}
                <div className="flex justify-center py-2">
                  <canvas 
                    ref={canvasRef} 
                    className="rounded-2xl shadow-sm bg-white p-2 border border-stone-200" 
                  />
                </div>

                <div className="text-[11px] font-semibold text-emerald-800 bg-emerald-50/80 border border-emerald-100 py-1.5 px-3 rounded-xl inline-block">
                  Scan on any phone camera to view full PDF & inventory
                </div>

                <p className="text-[10px] text-stone-400">
                  Zero login or app download required • Works on all mobile devices
                </p>
              </div>

              {/* Public Link Copy Bar */}
              <div className="bg-stone-50 rounded-2xl border border-stone-200 p-3 flex items-center justify-between gap-2">
                <div className="truncate text-xs font-mono text-stone-600 pl-1 select-all">
                  {publicUrl || 'Generating secure link...'}
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    onClick={handleCopyLink}
                    className="px-3 py-1.5 bg-white border border-stone-300 hover:bg-stone-100 rounded-xl text-xs font-bold text-stone-800 flex items-center gap-1 transition-all cursor-pointer"
                    title="Copy direct public link"
                  >
                    {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copied ? 'Copied' : 'Copy'}</span>
                  </button>

                  {publicUrl && (
                    <button
                      onClick={() => window.open(publicUrl, '_blank')}
                      className="p-1.5 bg-white border border-stone-300 hover:bg-stone-100 rounded-xl text-stone-700 transition-all cursor-pointer"
                      title="Open public page in new tab"
                    >
                      <ExternalLink className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>

            </div>
          )}

          {/* TAB 2: PDF PREVIEW & DIRECT PDF ACTIONS */}
          {viewTab === 'PDF_PREVIEW' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <FileText className="w-4 h-4 text-[#2D5A43]" />
                  <span className="text-xs font-bold text-[#22211E]">
                    {isRoom ? 'Complete Room Inventory PDF' : 'Official Item Tag PDF'}
                  </span>
                </div>
                <span className="text-[11px] text-stone-500 font-medium">
                  Ready for print & offline archiving
                </span>
              </div>

              {pdfUrl ? (
                <div className="w-full h-[400px] sm:h-[450px] rounded-2xl overflow-hidden border border-stone-200 bg-stone-100 shadow-inner">
                  <iframe
                    src={pdfUrl}
                    title={`${title} PDF Preview`}
                    className="w-full h-full border-0"
                  />
                </div>
              ) : (
                <div className="py-20 text-center text-xs text-stone-500">
                  Generating PDF preview...
                </div>
              )}
            </div>
          )}

          {/* TAB 3: TOKEN SETTINGS (For Rooms) */}
          {viewTab === 'SETTINGS' && isRoom && (
            <div className="space-y-4">
              <div className="bg-stone-50 rounded-2xl p-4 border border-stone-200 space-y-2">
                <h4 className="text-xs font-bold text-stone-800 uppercase tracking-wider">
                  Security Token Management
                </h4>
                <p className="text-xs text-stone-600 leading-relaxed">
                  Every room has a cryptographically secure random token that allows anyone with the QR sticker to see public room items without logging in.
                </p>
                <div className="pt-2 flex items-center gap-3">
                  <button
                    onClick={handleRegenerate}
                    disabled={isGenerating}
                    className="px-4 py-2 bg-stone-800 hover:bg-black text-white rounded-xl text-xs font-bold flex items-center gap-2 transition-all cursor-pointer"
                  >
                    <RotateCw className={`w-3.5 h-3.5 ${isGenerating ? 'animate-spin' : ''}`} />
                    <span>Regenerate QR Token</span>
                  </button>
                </div>
              </div>

              <div className="flex items-center gap-2 text-xs text-emerald-900 bg-emerald-50/70 border border-emerald-200/70 p-3 rounded-xl">
                <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>Protected PIN Vault items are strictly hidden from public QR scans.</span>
              </div>
            </div>
          )}

        </div>

        {/* Modal Action Buttons */}
        <div className="px-5 sm:px-6 py-4.5 border-t-2 border-stone-200 bg-stone-50 flex flex-wrap items-center justify-between gap-3">
          
          <div className="flex flex-wrap items-center gap-2.5">
            {/* Download PDF Button */}
            <button
              onClick={handleDownloadPDF}
              className="px-5 py-3 bg-gradient-to-r from-[#2D5A43] to-[#1F3D2E] hover:from-[#234634] hover:to-[#172E23] text-white rounded-2xl text-xs sm:text-sm font-black flex items-center gap-2 shadow-md active:scale-95 transition-all cursor-pointer"
            >
              <Download className="w-4.5 h-4.5" />
              <span>Download PDF</span>
            </button>

            {/* Print Button */}
            <button
              onClick={handlePrint}
              className="px-5 py-3 bg-white border-2 border-stone-300 hover:bg-stone-100 text-stone-900 rounded-2xl text-xs sm:text-sm font-black flex items-center gap-2 transition-all cursor-pointer shadow-2xs active:scale-95"
            >
              <Printer className="w-4.5 h-4.5 text-stone-700" />
              <span>Print Sticker / PDF</span>
            </button>
          </div>

          <button
            onClick={closeQRModal}
            className="px-5 py-2.5 text-stone-700 hover:text-stone-950 text-xs sm:text-sm font-black cursor-pointer rounded-xl hover:bg-stone-200/60 transition-colors"
          >
            Close
          </button>

        </div>

      </div>

    </div>
  );
};

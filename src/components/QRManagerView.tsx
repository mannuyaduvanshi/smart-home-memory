/**
 * Smart Home Memory - QR Codes & Room Stickers Manager
 * Generates high-res QR codes for each room with printable sticker cards and secure revocable public links.
 */

import React, { useState, useEffect, useRef } from 'react';
import QRCode from 'qrcode';
import { 
  QrCode, 
  Camera,
  Printer, 
  Copy, 
  Check, 
  RotateCw, 
  ShieldAlert, 
  FileText, 
  ExternalLink, 
  Layers, 
  Package,
  Sparkles,
  Eye,
  Plus,
  Search
} from 'lucide-react';
import { useHome } from '../context/HomeContext';
import { api } from '../services/api';
import { Room, Item, QRCodeRecord } from '../types';
import { downloadRoomPDF } from '../services/pdf';
import { Heading3DIcon } from './Heading3DIcon';

interface QRCardProps {
  room: Room;
  qrRecord?: QRCodeRecord;
  onRefresh: () => void;
}

const QRCard: React.FC<QRCardProps> = ({ room, qrRecord, onRefresh }) => {
  const { database, showAlert } = useHome();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [copied, setCopied] = useState(false);
  const [isBusy, setIsBusy] = useState(false);

  const publicUrl = qrRecord && !qrRecord.isRevoked
    ? `${window.location.origin}/public/room/${qrRecord.token}`
    : '';

  useEffect(() => {
    if (canvasRef.current && publicUrl) {
      QRCode.toCanvas(canvasRef.current, publicUrl, {
        width: 180,
        margin: 1,
        color: {
          dark: '#22211E',
          light: '#FFFFFF'
        }
      }, (err) => {
        if (err) console.error('QR rendering error:', err);
      });
    }
  }, [publicUrl]);

  const handleGenerate = async () => {
    try {
      setIsBusy(true);
      await api.generateRoomQR(room.id);
      showAlert('success', `Generated QR code for ${room.name}`);
      onRefresh();
    } catch (err: any) {
      showAlert('error', err.message || 'Failed to generate QR');
    } finally {
      setIsBusy(false);
    }
  };

  const handleRegenerate = async () => {
    if (!window.confirm(`Regenerate QR for ${room.name}? The previous QR sticker will stop working.`)) return;
    try {
      setIsBusy(true);
      await api.regenerateQR(room.id);
      showAlert('success', `Regenerated new QR code for ${room.name}`);
      onRefresh();
    } catch (err: any) {
      showAlert('error', err.message || 'Failed to regenerate QR');
    } finally {
      setIsBusy(false);
    }
  };

  const handleRevoke = async () => {
    if (!qrRecord) return;
    if (!window.confirm(`Revoke QR code for ${room.name}? Anyone scanning it will no longer see the inventory.`)) return;
    try {
      setIsBusy(true);
      await api.revokeQR(qrRecord.token);
      showAlert('info', `Revoked QR code for ${room.name}`);
      onRefresh();
    } catch (err: any) {
      showAlert('error', err.message || 'Failed to revoke QR');
    } finally {
      setIsBusy(false);
    }
  };

  const handleCopyLink = () => {
    if (!publicUrl) return;
    navigator.clipboard.writeText(publicUrl);
    setCopied(true);
    showAlert('success', 'Public room link copied to clipboard!');
    setTimeout(() => setCopied(false), 2500);
  };

  const handlePrintCard = () => {
    window.print();
  };

  const roomItems = database?.items.filter(i => i.roomId === room.id && i.sensitivity !== 'SENSITIVE') || [];
  const roomLocations = database?.locations.filter(l => l.roomId === room.id) || [];

  return (
    <div className="bg-white rounded-2xl border border-[#E8E6DF] p-6 shadow-2xs space-y-6 flex flex-col justify-between">
      
      <div>
        <div className="flex items-center justify-between border-b border-stone-100 pb-3">
          <div className="flex items-center gap-2">
            <Layers className="w-5 h-5 text-[#2D5A43]" />
            <h3 className="text-lg font-bold text-[#22211E]">{room.name}</h3>
          </div>
          <span className="text-xs px-2.5 py-0.5 rounded-full bg-stone-100 text-stone-700 font-semibold">
            {roomItems.length} items
          </span>
        </div>

        {/* QR Code Printable Sticker Card */}
        {qrRecord && !qrRecord.isRevoked ? (
          <div className="mt-4 p-4 rounded-xl border-2 border-stone-200 bg-[#FAF9F5] text-center space-y-3 print:border-black print:m-0">
            <div className="text-[11px] font-black tracking-widest text-[#2D5A43] uppercase">
              SMART HOME MEMORY
            </div>
            <div className="text-base font-extrabold text-[#22211E] uppercase tracking-wide">
              {room.name}
            </div>

            <div className="flex justify-center py-2">
              <canvas ref={canvasRef} className="rounded-lg shadow-2xs bg-white p-2" />
            </div>

            <p className="text-[11px] font-medium text-stone-600">
              Scan to view current room inventory
            </p>

            <div className="text-[10px] text-stone-400 font-mono">
              Live & Automatic Sync
            </div>
          </div>
        ) : (
          <div className="mt-4 p-8 rounded-xl border border-dashed border-stone-300 text-center space-y-3 bg-stone-50/50">
            <QrCode className="w-10 h-10 text-stone-400 mx-auto" />
            <p className="text-xs text-stone-600 font-medium">
              {qrRecord?.isRevoked ? 'QR Code has been revoked.' : 'No QR code generated for this room yet.'}
            </p>
            <button
              onClick={handleGenerate}
              disabled={isBusy}
              className="px-4 py-2 bg-[#2D5A43] text-white rounded-xl text-xs font-bold hover:bg-[#234634] shadow-2xs transition-all"
            >
              Generate QR Sticker
            </button>
          </div>
        )}
      </div>

      {/* Actions */}
      {qrRecord && !qrRecord.isRevoked && (
        <div className="space-y-2 pt-2 border-t border-stone-100">
          <div className="grid grid-cols-2 gap-2">
            <button
              onClick={() => window.open(`/public/room/${qrRecord.token}`, '_blank')}
              className="px-3 py-2 bg-stone-100 hover:bg-stone-200 text-stone-800 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-all"
            >
              <Eye className="w-3.5 h-3.5" />
              <span>Preview</span>
            </button>

            <button
              onClick={handleCopyLink}
              className="px-3 py-2 bg-stone-100 hover:bg-stone-200 text-stone-800 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-all"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied ? 'Copied!' : 'Copy Link'}</span>
            </button>
          </div>

          <div className="flex items-center justify-between pt-2 text-[11px]">
            <button
              onClick={() => downloadRoomPDF(room, roomItems, roomLocations)}
              className="text-[#2D5A43] font-bold hover:underline flex items-center gap-1"
            >
              <FileText className="w-3 h-3" />
              <span>PDF Inventory</span>
            </button>

            <div className="flex items-center gap-3">
              <button
                onClick={handleRegenerate}
                className="text-stone-500 hover:text-stone-800 flex items-center gap-1"
                title="Regenerate new secure token"
              >
                <RotateCw className="w-3 h-3" />
                <span>Regenerate</span>
              </button>

              <button
                onClick={handleRevoke}
                className="text-red-500 hover:text-red-700"
              >
                Revoke
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};

interface ItemQRCardProps {
  item: Item;
}

const ItemQRCard: React.FC<ItemQRCardProps> = ({ item }) => {
  const { database } = useHome();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [copied, setCopied] = useState(false);

  const room = database?.rooms.find(r => r.id === item.roomId);
  const qrPayload = JSON.stringify({
    type: 'ITEM',
    id: item.id,
    name: item.name,
    room: room?.name,
    path: item.locationPath
  });

  useEffect(() => {
    if (canvasRef.current) {
      QRCode.toCanvas(canvasRef.current, qrPayload, {
        width: 140,
        margin: 1,
        color: {
          dark: '#22211E',
          light: '#FFFFFF'
        }
      }, (err) => {
        if (err) console.error('QR rendering error:', err);
      });
    }
  }, [qrPayload]);

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="bg-white rounded-2xl border border-[#E8E6DF] p-4 shadow-2xs flex flex-col justify-between space-y-3">
      <div>
        <div className="flex items-center justify-between border-b border-stone-100 pb-2">
          <div className="flex items-center gap-1.5 truncate">
            <Package className="w-4 h-4 text-[#2D5A43] shrink-0" />
            <h4 className="text-sm font-bold text-[#22211E] truncate">{item.name}</h4>
          </div>
          {item.isTemporary && (
            <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 font-bold">
              Temp
            </span>
          )}
        </div>

        {/* Printable Sticker Tag */}
        <div className="mt-3 p-3 rounded-xl border border-stone-200 bg-[#FAF9F5] text-center space-y-1.5">
          <div className="text-[9px] font-black tracking-widest text-[#2D5A43] uppercase">
            ITEM STICKER
          </div>
          <div className="text-xs font-extrabold text-[#22211E] truncate">
            {item.name}
          </div>

          <div className="flex justify-center py-1">
            <canvas ref={canvasRef} className="rounded-lg shadow-2xs bg-white p-1" />
          </div>

          <p className="text-[10px] text-stone-500 truncate">
            {item.locationPath.join(' → ')}
          </p>
        </div>
      </div>

      <div className="pt-2 border-t border-stone-100 flex items-center justify-between text-xs">
        <span className="text-stone-400 text-[11px] truncate">{room?.name || 'Home'}</span>
        <button
          onClick={handlePrint}
          className="text-stone-600 hover:text-stone-900 font-semibold flex items-center gap-1 cursor-pointer"
        >
          <Printer className="w-3 h-3" />
          <span>Print Tag</span>
        </button>
      </div>
    </div>
  );
};

export const QRManagerView: React.FC = () => {
  const { database, refreshData, openQRScanner } = useHome();
  const [activeTabSection, setActiveTabSection] = useState<'ROOMS' | 'ITEMS'>('ROOMS');
  const [itemSearchQuery, setItemSearchQuery] = useState('');

  const rooms = database?.rooms || [];
  const qrCodes = database?.qrCodes || [];
  const items = database?.items.filter(i => i.sensitivity !== 'SENSITIVE') || [];

  const filteredItems = itemSearchQuery.trim()
    ? items.filter(i => i.name.toLowerCase().includes(itemSearchQuery.toLowerCase()) || i.locationPath.some(p => p.toLowerCase().includes(itemSearchQuery.toLowerCase())))
    : items;

  return (
    <div className="space-y-6 max-w-6xl mx-auto pb-12">
      
      {/* Top Banner: Camera QR Scanner & Intro */}
      <div className="bg-gradient-to-r from-[#2D5A43] to-[#1E3E2E] rounded-3xl p-6 text-white shadow-md flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div className="flex items-center gap-4">
          <Heading3DIcon 
            icon={<QrCode className="w-8 h-8" />} 
            variant="violet" 
            size="lg" 
            badge={<span className="flex h-3 w-3 relative"><span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-violet-300 opacity-75"></span><span className="relative inline-flex rounded-full h-3 w-3 bg-violet-400"></span></span>}
          />
          <div className="space-y-1 max-w-xl">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/15 text-emerald-200 text-xs font-bold uppercase tracking-wider backdrop-blur-xs">
              <Sparkles className="w-3.5 h-3.5" />
              <span>Instant Camera Retrieval</span>
            </div>
            <h2 className="text-2xl sm:text-3xl font-black tracking-tight">QR Stickers & Camera Scanner</h2>
            <p className="text-emerald-100/90 text-xs sm:text-sm leading-relaxed">
              Point your phone or webcam at any door sticker or item tag to immediately see room contents or find stored items without searching.
            </p>
          </div>
        </div>

        <button
          onClick={openQRScanner}
          className="px-6 py-4 bg-white hover:bg-emerald-50 text-[#2D5A43] rounded-2xl font-black text-sm sm:text-base flex items-center justify-center gap-2.5 shadow-lg active:scale-95 transition-all cursor-pointer shrink-0"
        >
          <Camera className="w-5 h-5 text-[#2D5A43]" />
          <span>Launch Camera Scanner</span>
        </button>
      </div>

      {/* Tabs for Room Stickers vs Item Tags */}
      <div className="flex items-center justify-between border-b border-[#E8E6DF] pb-3">
        <div className="flex items-center gap-2">
          <button
            onClick={() => setActiveTabSection('ROOMS')}
            className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition-all cursor-pointer ${
              activeTabSection === 'ROOMS'
                ? 'bg-[#2D5A43] text-white shadow-2xs'
                : 'bg-stone-100 text-stone-600 hover:bg-stone-200'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>Room Door Stickers ({rooms.length})</span>
          </button>

          <button
            onClick={() => setActiveTabSection('ITEMS')}
            className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition-all cursor-pointer ${
              activeTabSection === 'ITEMS'
                ? 'bg-[#2D5A43] text-white shadow-2xs'
                : 'bg-stone-100 text-stone-600 hover:bg-stone-200'
            }`}
          >
            <Package className="w-3.5 h-3.5" />
            <span>Item & Box Tags ({items.length})</span>
          </button>
        </div>
      </div>

      {/* SECTION 1: ROOM DOOR STICKERS */}
      {activeTabSection === 'ROOMS' && (
        <>
          {rooms.length === 0 ? (
            <div className="text-center py-16 px-6 bg-white rounded-3xl border border-[#E8E6DF] space-y-3">
              <QrCode className="w-12 h-12 text-stone-300 mx-auto" />
              <p className="text-sm font-bold text-stone-700">No rooms available to generate QR codes.</p>
              <p className="text-xs text-stone-500">Create rooms first via Voice or Manual Add.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {rooms.map((room) => {
                const qrRecord = qrCodes.find(q => q.roomId === room.id && !q.isRevoked);
                return (
                  <QRCard
                    key={room.id}
                    room={room}
                    qrRecord={qrRecord}
                    onRefresh={refreshData}
                  />
                );
              })}
            </div>
          )}
        </>
      )}

      {/* SECTION 2: ITEM & CONTAINER QR TAGS */}
      {activeTabSection === 'ITEMS' && (
        <div className="space-y-4">
          <div className="relative max-w-md">
            <Search className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={itemSearchQuery}
              onChange={(e) => setItemSearchQuery(e.target.value)}
              placeholder="Filter items to generate stickers..."
              className="w-full pl-10 pr-4 py-2 bg-white border border-[#E8E6DF] rounded-xl text-xs font-medium text-[#22211E] outline-none focus:border-[#2D5A43] shadow-2xs"
            />
          </div>

          {filteredItems.length === 0 ? (
            <div className="text-center py-12 px-6 bg-white rounded-2xl border border-[#E8E6DF]">
              <p className="text-sm font-semibold text-stone-600">No items match "{itemSearchQuery}"</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
              {filteredItems.map((item) => (
                <ItemQRCard key={item.id} item={item} />
              ))}
            </div>
          )}
        </div>
      )}

    </div>
  );
};

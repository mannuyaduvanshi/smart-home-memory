/**
 * Smart Home Memory - Camera QR Code Scanner Modal
 * Uses device camera stream (or photo upload) to scan room and item QR stickers,
 * instantly retrieving full inventory, location hierarchies, and item details without manual search.
 */

import React, { useState, useEffect, useRef, useCallback } from 'react';
import jsQR from 'jsqr';
import { 
  Camera, 
  X, 
  FlipHorizontal, 
  Zap, 
  ZapOff, 
  Upload, 
  Layers, 
  Package, 
  MapPin, 
  CheckCircle2, 
  AlertCircle, 
  ExternalLink, 
  FileText, 
  Plus, 
  Search, 
  RefreshCw, 
  Clock, 
  History, 
  Sparkles,
  ArrowRight,
  Shield,
  Eye,
  Sliders,
  ChevronRight
} from 'lucide-react';
import { useHome } from '../context/HomeContext';
import { Room, Item, QRCodeRecord } from '../types';
import { downloadRoomPDF } from '../services/pdf';
import { Heading3DIcon } from './Heading3DIcon';

interface ScanResult {
  rawText: string;
  type: 'ROOM' | 'ITEM' | 'SEARCH_MATCH' | 'UNKNOWN';
  room?: Room;
  item?: Item;
  searchMatches?: { items: Item[]; rooms: Room[] };
  qrRecord?: QRCodeRecord;
  timestamp: string;
}

export const QRScannerModal: React.FC = () => {
  const { 
    isQRScannerOpen, 
    setIsQRScannerOpen, 
    database, 
    setSelectedItemId, 
    setSelectedRoomId, 
    setActiveTab, 
    openManualAdd,
    setIsVoiceModalOpen,
    showAlert 
  } = useHome();

  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const animationFrameRef = useRef<number | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  // Camera settings
  const [cameras, setCameras] = useState<MediaDeviceInfo[]>([]);
  const [selectedCameraId, setSelectedCameraId] = useState<string>('');
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [isTorchOn, setIsTorchOn] = useState(false);
  const [hasTorch, setHasTorch] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [isCameraActive, setIsCameraActive] = useState(false);

  // Scanner state
  const [isScanning, setIsScanning] = useState(true);
  const [activeResult, setActiveResult] = useState<ScanResult | null>(null);
  const [continuousMode, setContinuousMode] = useState(false);
  const [scanHistory, setScanHistory] = useState<ScanResult[]>([]);
  const [roomFilterQuery, setRoomFilterQuery] = useState('');

  // Audio tone synthesizer for scan confirmation
  const playScanBeep = useCallback(() => {
    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      
      osc.type = 'sine';
      osc.frequency.setValueAtTime(880, ctx.currentTime); // A5
      osc.frequency.exponentialRampToValueAtTime(1760, ctx.currentTime + 0.12); // A6
      
      gain.gain.setValueAtTime(0.15, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.15);
      
      osc.connect(gain);
      gain.connect(ctx.destination);
      
      osc.start();
      osc.stop(ctx.currentTime + 0.16);
    } catch {
      // Audio context might be restricted
    }
  }, []);

  // Stop camera helper
  const stopCamera = useCallback(() => {
    if (animationFrameRef.current) {
      cancelAnimationFrame(animationFrameRef.current);
      animationFrameRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => {
        track.stop();
      });
      streamRef.current = null;
    }
    setIsCameraActive(false);
    setIsTorchOn(false);
  }, []);

  // Decode and resolve scanned payload into Room or Item
  const resolveScannedText = useCallback((text: string): ScanResult => {
    const trimmed = text.trim();
    const timestamp = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    const rooms = database?.rooms || [];
    const items = database?.items || [];
    const qrCodes = database?.qrCodes || [];

    // 1. Check if it's a Public Room URL or token
    // e.g. https://domain/public/room/:token or /public/room/:token or direct token
    const tokenMatch = trimmed.match(/\/public\/room\/([a-zA-Z0-9_-]+)/);
    const token = tokenMatch ? tokenMatch[1] : trimmed;

    const matchedQR = qrCodes.find(q => q.token === token && !q.isRevoked);
    if (matchedQR) {
      const room = rooms.find(r => r.id === matchedQR.roomId);
      if (room) {
        return {
          rawText: text,
          type: 'ROOM',
          room,
          qrRecord: matchedQR,
          timestamp
        };
      }
    }

    // 2. Check JSON payload (e.g. {"type":"ROOM","id":"..."} or {"type":"ITEM","id":"..."})
    if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
      try {
        const parsed = JSON.parse(trimmed);
        if (parsed.type === 'ROOM' && parsed.id) {
          const room = rooms.find(r => r.id === parsed.id || r.name.toLowerCase() === parsed.id.toLowerCase());
          if (room) {
            return { rawText: text, type: 'ROOM', room, timestamp };
          }
        }
        if (parsed.type === 'ITEM' && parsed.id) {
          const item = items.find(i => i.id === parsed.id || i.name.toLowerCase() === parsed.id.toLowerCase());
          if (item) {
            return { rawText: text, type: 'ITEM', item, timestamp };
          }
        }
      } catch {
        // Not JSON
      }
    }

    // 3. Check direct Room ID or exact Room Name
    const directRoom = rooms.find(r => 
      r.id.toLowerCase() === trimmed.toLowerCase() || 
      r.name.toLowerCase() === trimmed.toLowerCase()
    );
    if (directRoom) {
      return { rawText: text, type: 'ROOM', room: directRoom, timestamp };
    }

    // 4. Check direct Item ID or exact Item Name
    const directItem = items.find(i => 
      i.id.toLowerCase() === trimmed.toLowerCase() || 
      i.name.toLowerCase() === trimmed.toLowerCase() ||
      i.aliases.some(a => a.toLowerCase() === trimmed.toLowerCase())
    );
    if (directItem) {
      return { rawText: text, type: 'ITEM', item: directItem, timestamp };
    }

    // 5. Check fuzzy matching or partial query in items and rooms
    const q = trimmed.toLowerCase();
    const matchingItems = items.filter(i => 
      i.name.toLowerCase().includes(q) || 
      i.aliases.some(a => a.toLowerCase().includes(q)) ||
      i.locationPath.some(p => p.toLowerCase().includes(q))
    );
    const matchingRooms = rooms.filter(r => r.name.toLowerCase().includes(q));

    if (matchingItems.length > 0 || matchingRooms.length > 0) {
      if (matchingItems.length === 1 && matchingRooms.length === 0) {
        return { rawText: text, type: 'ITEM', item: matchingItems[0], timestamp };
      }
      if (matchingRooms.length === 1 && matchingItems.length === 0) {
        return { rawText: text, type: 'ROOM', room: matchingRooms[0], timestamp };
      }
      return {
        rawText: text,
        type: 'SEARCH_MATCH',
        searchMatches: { items: matchingItems, rooms: matchingRooms },
        timestamp
      };
    }

    // 6. Unknown text payload
    return {
      rawText: text,
      type: 'UNKNOWN',
      timestamp
    };
  }, [database]);

  // Handle successful scan detection
  const handleDecodedQR = useCallback((decodedText: string) => {
    if (!decodedText) return;

    // Trigger feedback
    playScanBeep();
    if (navigator.vibrate) {
      navigator.vibrate(100);
    }

    const result = resolveScannedText(decodedText);
    setActiveResult(result);
    setScanHistory(prev => [result, ...prev.slice(0, 9)]);

    if (!continuousMode) {
      setIsScanning(false);
    }

    if (result.type === 'ROOM' && result.room) {
      showAlert('success', `Scanned Room: ${result.room.name}`);
    } else if (result.type === 'ITEM' && result.item) {
      showAlert('success', `Scanned Item: ${result.item.name}`);
    } else {
      showAlert('info', `Scanned QR Code`);
    }
  }, [continuousMode, playScanBeep, resolveScannedText, showAlert]);

  // Continuous frame analysis loop
  const scanFrame = useCallback(() => {
    if (!videoRef.current || !canvasRef.current || !isScanning) {
      return;
    }

    const video = videoRef.current;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });

    if (video.readyState === video.HAVE_ENOUGH_DATA && ctx) {
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

      const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const code = jsQR(imageData.data, imageData.width, imageData.height, {
        inversionAttempts: 'dontInvert'
      });

      if (code && code.data) {
        handleDecodedQR(code.data);
        if (!continuousMode) {
          return; // Stop animation loop until resumed
        }
      }
    }

    animationFrameRef.current = requestAnimationFrame(scanFrame);
  }, [isScanning, continuousMode, handleDecodedQR]);

  // Start Camera Stream
  const startCamera = useCallback(async () => {
    stopCamera();
    setCameraError(null);

    try {
      // Find available cameras
      if (navigator.mediaDevices && navigator.mediaDevices.enumerateDevices) {
        const devices = await navigator.mediaDevices.enumerateDevices();
        const videoDevices = devices.filter(d => d.kind === 'videoinput');
        setCameras(videoDevices);
      }

      const constraints: MediaStreamConstraints = {
        video: selectedCameraId 
          ? { deviceId: { exact: selectedCameraId } }
          : { 
              facingMode: facingMode,
              width: { ideal: 1280 },
              height: { ideal: 720 }
            },
        audio: false
      };

      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      streamRef.current = stream;

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.setAttribute('playsinline', 'true');
        await videoRef.current.play();
        setIsCameraActive(true);
        setIsScanning(true);

        // Check torch capability
        const track = stream.getVideoTracks()[0];
        const capabilities: any = track.getCapabilities ? track.getCapabilities() : {};
        if (capabilities.torch) {
          setHasTorch(true);
        } else {
          setHasTorch(false);
        }

        // Start scanning loop
        animationFrameRef.current = requestAnimationFrame(scanFrame);
      }
    } catch (err: any) {
      console.error('Camera access error:', err);
      let msg = 'Unable to access device camera.';
      if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError') {
        msg = 'Camera permission was denied. Please allow camera access in your browser settings to scan QR stickers.';
      } else if (err.name === 'NotFoundError' || err.name === 'DevicesNotFoundError') {
        msg = 'No camera hardware found on this device. You can upload an image of the QR code below.';
      } else if (err.name === 'NotReadableError') {
        msg = 'Camera is currently in use by another application.';
      }
      setCameraError(msg);
      setIsCameraActive(false);
    }
  }, [selectedCameraId, facingMode, stopCamera, scanFrame]);

  // Toggle Torch
  const toggleTorch = async () => {
    if (!streamRef.current) return;
    try {
      const track = streamRef.current.getVideoTracks()[0];
      const nextTorch = !isTorchOn;
      await (track as any).applyConstraints({
        advanced: [{ torch: nextTorch }]
      });
      setIsTorchOn(nextTorch);
    } catch (err) {
      console.error('Torch toggle failed:', err);
    }
  };

  // Flip Camera (Front / Rear)
  const flipCamera = () => {
    setFacingMode(prev => prev === 'environment' ? 'user' : 'environment');
  };

  // File Upload Decoder Fallback
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = img.width;
        canvas.height = img.height;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0, img.width, img.height);
          const imageData = ctx.getImageData(0, 0, img.width, img.height);
          const code = jsQR(imageData.data, imageData.width, imageData.height);
          if (code && code.data) {
            handleDecodedQR(code.data);
          } else {
            showAlert('error', 'No QR code could be detected in the uploaded image.');
          }
        }
      };
      img.src = event.target?.result as string;
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  // Lifecycle when modal opens / closes
  useEffect(() => {
    if (isQRScannerOpen) {
      setActiveResult(null);
      startCamera();
    } else {
      stopCamera();
    }
    return () => {
      stopCamera();
    };
  }, [isQRScannerOpen, facingMode, selectedCameraId, startCamera, stopCamera]);

  // Handle re-scanning when resumed
  const handleResumeScan = () => {
    setActiveResult(null);
    setIsScanning(true);
    if (!animationFrameRef.current) {
      animationFrameRef.current = requestAnimationFrame(scanFrame);
    }
  };

  if (!isQRScannerOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/70 backdrop-blur-sm transition-all">
      <div 
        className="bg-[#FAF9F5] border border-[#E8E6DF] rounded-3xl w-full max-w-2xl overflow-hidden shadow-2xl flex flex-col max-h-[92vh] animate-in fade-in zoom-in-95 duration-200"
        role="dialog"
        aria-modal="true"
      >
        {/* Modal Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#E8E6DF] dark:border-[#2D3342] bg-white/80 dark:bg-[#1E222A]/90">
          <div className="flex items-center gap-3">
            <Heading3DIcon 
              icon={<Camera className="w-5 h-5" />} 
              variant="emerald" 
              size="sm" 
            />
            <div>
              <h2 className="text-base font-extrabold text-[#22211E] dark:text-white tracking-tight">Home QR Scanner</h2>
              <p className="text-xs text-[#737168] dark:text-stone-300">Instant Room Inventory & Item Retrieval</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Continuous Scan Toggle */}
            <button
              onClick={() => setContinuousMode(!continuousMode)}
              className={`px-2.5 py-1 rounded-lg text-xs font-bold border transition-all ${
                continuousMode 
                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200' 
                  : 'bg-stone-100 text-stone-600 border-stone-200'
              }`}
              title="Continuous scanning mode for auditing multiple rooms without closing"
            >
              <span>{continuousMode ? '● Continuous' : 'Single Scan'}</span>
            </button>

            {/* Close Button */}
            <button
              onClick={() => setIsQRScannerOpen(false)}
              className="p-2 text-stone-400 hover:text-stone-800 hover:bg-stone-100 rounded-xl transition-all cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">

          {/* Camera Viewfinder Box */}
          <div className="relative rounded-2xl overflow-hidden bg-black aspect-4/3 sm:aspect-16/10 flex items-center justify-center shadow-inner border border-stone-800">
            
            {/* Live Video Feed */}
            <video 
              ref={videoRef}
              className={`w-full h-full object-cover ${facingMode === 'user' ? 'scale-x-[-1]' : ''}`}
              muted
              playsInline
            />

            {/* Hidden Canvas for Decoding Frames */}
            <canvas ref={canvasRef} className="hidden" />

            {/* Viewfinder Target Frame Overlay */}
            {isCameraActive && isScanning && (
              <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
                {/* Darkened Outer Vignette */}
                <div className="relative w-56 h-56 sm:w-64 sm:h-64 border-2 border-white/60 rounded-2xl shadow-2xl flex flex-col justify-between p-3">
                  
                  {/* Glowing Corner Brackets */}
                  <div className="absolute -top-1 -left-1 w-6 h-6 border-t-4 border-l-4 border-emerald-400 rounded-tl-lg" />
                  <div className="absolute -top-1 -right-1 w-6 h-6 border-t-4 border-r-4 border-emerald-400 rounded-tr-lg" />
                  <div className="absolute -bottom-1 -left-1 w-6 h-6 border-b-4 border-l-4 border-emerald-400 rounded-bl-lg" />
                  <div className="absolute -bottom-1 -right-1 w-6 h-6 border-b-4 border-r-4 border-emerald-400 rounded-br-lg" />

                  {/* Animated Laser Scanning Beam */}
                  <div 
                    className="w-full h-0.5 bg-gradient-to-r from-transparent via-emerald-400 to-transparent shadow-[0_0_12px_#34d399] animate-bounce"
                    style={{ animationDuration: '1.8s' }}
                  />

                  <div className="text-center">
                    <span className="text-[11px] font-bold text-white/90 bg-black/60 px-2.5 py-0.5 rounded-full backdrop-blur-xs">
                      Align QR sticker in frame
                    </span>
                  </div>
                </div>
              </div>
            )}

            {/* Camera Error Message Display */}
            {cameraError && (
              <div className="absolute inset-0 bg-stone-900/90 text-white p-6 flex flex-col items-center justify-center text-center space-y-3 z-20">
                <AlertCircle className="w-10 h-10 text-amber-400" />
                <p className="text-sm font-bold">{cameraError}</p>
                <div className="flex flex-wrap gap-2 justify-center pt-2">
                  <button
                    onClick={startCamera}
                    className="px-4 py-2 bg-[#2D5A43] hover:bg-[#234634] text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-sm"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Try Again</span>
                  </button>
                  <label className="px-4 py-2 bg-white/10 hover:bg-white/20 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer border border-white/20">
                    <Upload className="w-3.5 h-3.5" />
                    <span>Upload QR Photo</span>
                    <input type="file" accept="image/*" onChange={handleFileUpload} className="hidden" />
                  </label>
                </div>
              </div>
            )}

            {/* Quick On-Screen Camera Controls Bar */}
            {isCameraActive && (
              <div className="absolute bottom-3 inset-x-3 flex items-center justify-between pointer-events-auto z-10">
                <div className="flex items-center gap-1.5 bg-black/50 backdrop-blur-md p-1 rounded-xl border border-white/10">
                  {/* Torch Toggle */}
                  {hasTorch && (
                    <button
                      onClick={toggleTorch}
                      className={`p-2 rounded-lg text-white transition-colors ${
                        isTorchOn ? 'bg-amber-500 text-black' : 'hover:bg-white/20'
                      }`}
                      title="Toggle Torch / Flashlight"
                    >
                      {isTorchOn ? <Zap className="w-4 h-4" /> : <ZapOff className="w-4 h-4" />}
                    </button>
                  )}

                  {/* Flip Front/Back Camera */}
                  <button
                    onClick={flipCamera}
                    className="p-2 rounded-lg text-white hover:bg-white/20 transition-colors"
                    title="Switch Front/Back Camera"
                  >
                    <FlipHorizontal className="w-4 h-4" />
                  </button>

                  {/* Upload Image Option */}
                  <label className="p-2 rounded-lg text-white hover:bg-white/20 transition-colors cursor-pointer" title="Scan from Image File">
                    <Upload className="w-4 h-4" />
                    <input type="file" accept="image/*" onChange={handleFileUpload} className="hidden" />
                  </label>
                </div>

                {/* Scan Status Pill */}
                <div className="bg-black/60 backdrop-blur-md px-3 py-1.5 rounded-xl border border-white/10 text-white text-xs font-bold flex items-center gap-2">
                  <span className={`w-2 h-2 rounded-full ${isScanning ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400'}`} />
                  <span>{isScanning ? 'Scanning Live' : 'Scan Paused'}</span>
                </div>
              </div>
            )}
          </div>

          {/* SCANNED RESULT PRESENTATION CARD */}
          {activeResult && (
            <div className="space-y-3 animate-in fade-in slide-in-from-bottom-2 duration-150">
              
              {/* 1. ROOM DETECTED RESULT */}
              {activeResult.type === 'ROOM' && activeResult.room && (() => {
                const room = activeResult.room;
                const roomItems = database?.items.filter(i => i.roomId === room.id && i.sensitivity !== 'SENSITIVE') || [];
                const roomLocations = database?.locations.filter(l => l.roomId === room.id) || [];
                const filteredRoomItems = roomFilterQuery.trim()
                  ? roomItems.filter(i => i.name.toLowerCase().includes(roomFilterQuery.toLowerCase()) || i.locationPath.some(p => p.toLowerCase().includes(roomFilterQuery.toLowerCase())))
                  : roomItems;

                return (
                  <div className="bg-white rounded-2xl border-2 border-[#2D5A43] p-5 shadow-sm space-y-4">
                    {/* Header with Room Info */}
                    <div className="flex flex-wrap items-start justify-between gap-3 border-b border-stone-100 pb-3">
                      <div className="flex items-center gap-3">
                        <div className="w-12 h-12 rounded-2xl bg-[#2D5A43] text-white flex items-center justify-center shadow-xs">
                          <Layers className="w-6 h-6" />
                        </div>
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="text-[10px] uppercase font-black px-2 py-0.5 bg-emerald-100 text-emerald-800 rounded-md">
                              ROOM RECOGNIZED
                            </span>
                            <span className="text-xs text-stone-400 font-medium">Scanned at {activeResult.timestamp}</span>
                          </div>
                          <h3 className="text-xl font-extrabold text-[#22211E] tracking-tight mt-0.5">
                            {room.name}
                          </h3>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => {
                            setSelectedRoomId(room.id);
                            setActiveTab('rooms');
                            setIsQRScannerOpen(false);
                          }}
                          className="px-3 py-1.5 bg-[#2D5A43] text-white rounded-xl text-xs font-bold hover:bg-[#234634] flex items-center gap-1.5 shadow-2xs cursor-pointer"
                        >
                          <span>Explore in Rooms</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {/* Room Stats & Actions Bar */}
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center text-xs">
                      <div className="p-2.5 rounded-xl bg-stone-50 border border-stone-100">
                        <span className="text-stone-400 block text-[10px] uppercase font-bold">Total Items</span>
                        <span className="text-base font-extrabold text-[#22211E]">{roomItems.length}</span>
                      </div>
                      <div className="p-2.5 rounded-xl bg-stone-50 border border-stone-100">
                        <span className="text-stone-400 block text-[10px] uppercase font-bold">Storage Spots</span>
                        <span className="text-base font-extrabold text-[#22211E]">{roomLocations.length}</span>
                      </div>
                      <button
                        onClick={() => openManualAdd(room.name, 'ITEM')}
                        className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 hover:bg-emerald-100 font-bold flex flex-col items-center justify-center gap-0.5 cursor-pointer transition-colors"
                      >
                        <Plus className="w-4 h-4" />
                        <span>Add Item Here</span>
                      </button>
                      <button
                        onClick={() => downloadRoomPDF(room, roomItems, roomLocations)}
                        className="p-2.5 rounded-xl bg-blue-50 border border-blue-200 text-blue-800 hover:bg-blue-100 font-bold flex flex-col items-center justify-center gap-0.5 cursor-pointer transition-colors"
                      >
                        <FileText className="w-4 h-4" />
                        <span>Export PDF</span>
                      </button>
                    </div>

                    {/* Room Items List with Instant Filter */}
                    <div className="space-y-2 pt-1">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-stone-700 uppercase tracking-wider">
                          Items Inside {room.name} ({roomItems.length})
                        </span>
                        {activeResult.qrRecord && (
                          <button
                            onClick={() => window.open(`/public/room/${activeResult.qrRecord!.token}`, '_blank')}
                            className="text-xs text-[#2D5A43] font-bold hover:underline flex items-center gap-1"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>Public Sticker View</span>
                          </button>
                        )}
                      </div>

                      {roomItems.length > 5 && (
                        <div className="relative">
                          <Search className="w-3.5 h-3.5 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
                          <input
                            type="text"
                            value={roomFilterQuery}
                            onChange={(e) => setRoomFilterQuery(e.target.value)}
                            placeholder={`Filter items in ${room.name}...`}
                            className="w-full pl-9 pr-3 py-1.5 bg-stone-50 border border-stone-200 rounded-lg text-xs font-medium outline-none focus:border-[#2D5A43]"
                          />
                        </div>
                      )}

                      {roomItems.length === 0 ? (
                        <div className="py-6 text-center bg-stone-50 rounded-xl border border-dashed border-stone-200 text-xs text-stone-500">
                          No items stored in this room yet. Tap "Add Item Here" to register objects.
                        </div>
                      ) : (
                        <div className="max-h-48 overflow-y-auto divide-y divide-stone-100 border border-stone-200 rounded-xl bg-[#FAF9F5]/40">
                          {filteredRoomItems.map((item) => (
                            <div
                              key={item.id}
                              onClick={() => {
                                setSelectedItemId(item.id);
                                setIsQRScannerOpen(false);
                              }}
                              className="p-2.5 hover:bg-stone-100 flex items-center justify-between cursor-pointer transition-colors"
                            >
                              <div className="flex items-center gap-2.5">
                                <Package className="w-4 h-4 text-stone-500 shrink-0" />
                                <div>
                                  <span className="text-xs font-bold text-[#22211E]">{item.name}</span>
                                  <p className="text-[11px] text-stone-500">
                                    {item.locationPath.length > 1 ? item.locationPath.slice(1).join(' → ') : 'Direct Room Floor'}
                                  </p>
                                </div>
                              </div>
                              <ChevronRight className="w-4 h-4 text-stone-400" />
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })()}

              {/* 2. ITEM DETECTED RESULT */}
              {activeResult.type === 'ITEM' && activeResult.item && (() => {
                const item = activeResult.item;
                const room = database?.rooms.find(r => r.id === item.roomId);

                return (
                  <div className="bg-white rounded-2xl border-2 border-[#2D5A43] p-5 shadow-sm space-y-4">
                    <div className="flex items-start justify-between gap-3 border-b border-stone-100 pb-3">
                      <div className="flex items-center gap-3">
                        <div className="w-12 h-12 rounded-2xl bg-[#2D5A43] text-white flex items-center justify-center shadow-xs">
                          <Package className="w-6 h-6" />
                        </div>
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="text-[10px] uppercase font-black px-2 py-0.5 bg-emerald-100 text-emerald-800 rounded-md">
                              ITEM RECOGNIZED
                            </span>
                            {item.isTemporary && (
                              <span className="text-[10px] uppercase font-bold px-2 py-0.5 bg-amber-100 text-amber-900 rounded-md">
                                TEMPORARY
                              </span>
                            )}
                            {item.sensitivity === 'SENSITIVE' && (
                              <span className="text-[10px] uppercase font-bold px-2 py-0.5 bg-red-100 text-red-900 rounded-md flex items-center gap-1">
                                <Shield className="w-2.5 h-2.5" />
                                VAULT PROTECTED
                              </span>
                            )}
                          </div>
                          <h3 className="text-xl font-extrabold text-[#22211E] tracking-tight mt-0.5">
                            {item.name}
                          </h3>
                        </div>
                      </div>

                      <button
                        onClick={() => {
                          setSelectedItemId(item.id);
                          setIsQRScannerOpen(false);
                        }}
                        className="px-3.5 py-1.5 bg-[#2D5A43] text-white rounded-xl text-xs font-bold hover:bg-[#234634] flex items-center gap-1.5 shadow-2xs cursor-pointer"
                      >
                        <span>Full Details & Move</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    {/* Exact Location Breadcrumb */}
                    <div className="bg-[#FAF9F5] p-3.5 rounded-xl border border-stone-200 space-y-1">
                      <span className="text-[10px] font-bold text-stone-400 uppercase tracking-wider">Exact Location</span>
                      <div className="flex items-center gap-2 text-sm font-bold text-[#22211E]">
                        <MapPin className="w-4 h-4 text-[#2D5A43] shrink-0" />
                        <span>{item.locationPath.join(' → ')}</span>
                      </div>
                      {item.isTemporary && item.permanentLocationPath && (
                        <p className="text-xs text-stone-500 pt-1 border-t border-stone-200">
                          Permanent spot: {item.permanentLocationPath.join(' → ')}
                        </p>
                      )}
                    </div>

                    {item.description && (
                      <p className="text-xs text-stone-600 leading-relaxed bg-stone-50 p-3 rounded-lg border border-stone-100">
                        {item.description}
                      </p>
                    )}
                  </div>
                );
              })()}

              {/* 3. MULTIPLE SEARCH MATCHES DETECTED */}
              {activeResult.type === 'SEARCH_MATCH' && activeResult.searchMatches && (
                <div className="bg-white rounded-2xl border border-stone-300 p-5 shadow-sm space-y-3">
                  <div>
                    <span className="text-[10px] uppercase font-bold px-2 py-0.5 bg-blue-100 text-blue-800 rounded-md">
                      MATCHING OBJECTS FOUND
                    </span>
                    <h3 className="text-base font-bold text-[#22211E] mt-1">
                      Payload: "{activeResult.rawText}"
                    </h3>
                  </div>

                  <div className="space-y-1 max-h-48 overflow-y-auto divide-y divide-stone-100">
                    {activeResult.searchMatches.rooms.map(room => (
                      <div 
                        key={room.id} 
                        onClick={() => {
                          setSelectedRoomId(room.id);
                          setActiveTab('rooms');
                          setIsQRScannerOpen(false);
                        }}
                        className="p-2.5 hover:bg-stone-50 rounded-lg flex items-center justify-between cursor-pointer"
                      >
                        <div className="flex items-center gap-2">
                          <Layers className="w-4 h-4 text-[#2D5A43]" />
                          <span className="text-xs font-bold text-[#22211E]">{room.name} (Room)</span>
                        </div>
                        <ChevronRight className="w-4 h-4 text-stone-400" />
                      </div>
                    ))}
                    {activeResult.searchMatches.items.map(item => (
                      <div 
                        key={item.id} 
                        onClick={() => {
                          setSelectedItemId(item.id);
                          setIsQRScannerOpen(false);
                        }}
                        className="p-2.5 hover:bg-stone-50 rounded-lg flex items-center justify-between cursor-pointer"
                      >
                        <div className="flex items-center gap-2">
                          <Package className="w-4 h-4 text-stone-600" />
                          <div>
                            <span className="text-xs font-bold text-[#22211E]">{item.name}</span>
                            <span className="text-[11px] text-stone-400 block">{item.locationPath.join(' → ')}</span>
                          </div>
                        </div>
                        <ChevronRight className="w-4 h-4 text-stone-400" />
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* 4. UNKNOWN TEXT PAYLOAD */}
              {activeResult.type === 'UNKNOWN' && (
                <div className="bg-white rounded-2xl border border-stone-200 p-5 shadow-sm space-y-3">
                  <div className="flex items-start gap-2.5 text-amber-800 bg-amber-50 p-3 rounded-xl border border-amber-200">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <div>
                      <p className="text-xs font-bold">Unrecognized QR Payload</p>
                      <p className="text-[11px] text-amber-900 mt-0.5 font-mono break-all">{activeResult.rawText}</p>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <button
                      onClick={() => {
                        setIsQRScannerOpen(false);
                        setIsVoiceModalOpen(true);
                      }}
                      className="px-3.5 py-1.5 bg-[#2D5A43] text-white rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>Ask Voice AI Assistant</span>
                    </button>
                    <button
                      onClick={() => {
                        setIsQRScannerOpen(false);
                        setActiveTab('search');
                      }}
                      className="px-3.5 py-1.5 bg-stone-100 text-stone-800 hover:bg-stone-200 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                    >
                      <Search className="w-3.5 h-3.5" />
                      <span>Search Household Database</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Resume / Scan Again Button when in single scan mode */}
              {!isScanning && (
                <button
                  onClick={handleResumeScan}
                  className="w-full py-2.5 bg-[#2D5A43] text-white rounded-xl text-xs font-bold hover:bg-[#234634] shadow-2xs flex items-center justify-center gap-2 transition-all cursor-pointer"
                >
                  <RefreshCw className="w-4 h-4" />
                  <span>Scan Another QR Sticker</span>
                </button>
              )}
            </div>
          )}

          {/* RECENT SESSION SCAN HISTORY */}
          {scanHistory.length > 1 && (
            <div className="border border-[#E8E6DF] rounded-xl bg-white p-3 space-y-2">
              <span className="text-[11px] font-bold text-stone-500 uppercase tracking-wider flex items-center gap-1.5">
                <History className="w-3.5 h-3.5" />
                <span>Recent Scans this Session ({scanHistory.length})</span>
              </span>
              <div className="divide-y divide-stone-100 text-xs">
                {scanHistory.slice(1, 5).map((hist, idx) => (
                  <div 
                    key={idx} 
                    onClick={() => setActiveResult(hist)}
                    className="py-1.5 flex items-center justify-between text-stone-700 hover:text-[#2D5A43] cursor-pointer"
                  >
                    <span className="font-semibold">
                      {hist.room ? `Room: ${hist.room.name}` : hist.item ? `Item: ${hist.item.name}` : hist.rawText}
                    </span>
                    <span className="text-[10px] text-stone-400">{hist.timestamp}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

        </div>

        {/* Modal Footer */}
        <div className="px-5 py-3 border-t border-[#E8E6DF] bg-white/80 flex items-center justify-between text-xs text-[#737168]">
          <span>Point device camera at any Smart Home Memory QR sticker</span>
          <button
            onClick={() => setIsQRScannerOpen(false)}
            className="px-4 py-1.5 bg-stone-200 hover:bg-stone-300 text-stone-700 rounded-lg font-bold transition-all cursor-pointer"
          >
            Done
          </button>
        </div>

      </div>
    </div>
  );
};

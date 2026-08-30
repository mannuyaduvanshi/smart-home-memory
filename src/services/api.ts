/**
 * Smart Home Memory - Client API Client Service
 */

import { 
  HomeDatabaseSchema, 
  HomeSummary, 
  Room, 
  Item, 
  HistoryRecord, 
  QRCodeRecord, 
  AssistantResponse,
  LanguageMode 
} from '../types';

let currentSessionToken: string | null = sessionStorage.getItem('shm_secure_token');

export function setSessionToken(token: string | null) {
  currentSessionToken = token;
  if (token) {
    sessionStorage.setItem('shm_secure_token', token);
  } else {
    sessionStorage.removeItem('shm_secure_token');
  }
}

export function getSessionToken(): string | null {
  if (!currentSessionToken) {
    currentSessionToken = sessionStorage.getItem('shm_secure_token');
  }
  return currentSessionToken;
}

function getHeaders(): HeadersInit {
  const headers: HeadersInit = {
    'Content-Type': 'application/json',
  };
  const token = getSessionToken();
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  return headers;
}

export const api = {
  // AI Command Execution (Voice / Text)
  async sendAICommand(
    prompt: string, 
    source: 'VOICE' | 'TEXT' = 'TEXT', 
    language: LanguageMode = 'en',
    verboseMode: boolean = false,
    confirmedAction?: { toolName: string; args: any } | null
  ): Promise<AssistantResponse> {
    const res = await fetch('/api/ai/command', {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({ prompt, source, language, verboseMode, confirmedAction }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ message: 'AI request failed' }));
      throw new Error(err.message || `Server error (${res.status})`);
    }
    return res.json();
  },

  // Confirm pending action for Verbose Mode
  async confirmAction(
    confirmedAction: { toolName: string; args: any },
    source: 'VOICE' | 'TEXT' = 'VOICE',
    language: LanguageMode = 'en'
  ): Promise<AssistantResponse> {
    const res = await fetch('/api/ai/confirm-action', {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({
        toolName: confirmedAction.toolName,
        args: confirmedAction.args,
        source,
        language
      }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ message: 'Failed to confirm action' }));
      throw new Error(err.message || `Server error (${res.status})`);
    }
    return res.json();
  },

  // Direct Audio Voice Command Execution (Multimodal Gemini Fallback)
  async sendAudioCommand(
    audioBlob: Blob, 
    mimeType: string = 'audio/webm', 
    source: 'VOICE' = 'VOICE', 
    language: LanguageMode = 'en',
    verboseMode: boolean = false
  ): Promise<AssistantResponse> {
    const reader = new FileReader();
    const base64Promise = new Promise<string>((resolve, reject) => {
      reader.onloadend = () => {
        const result = reader.result as string;
        // Strip data:audio/webm;base64, prefix
        const base64 = result.includes(',') ? result.split(',')[1] : result;
        resolve(base64);
      };
      reader.onerror = reject;
    });
    reader.readAsDataURL(audioBlob);
    const audioBase64 = await base64Promise;

    const res = await fetch('/api/ai/audio-command', {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({
        audioBase64,
        mimeType,
        source,
        language,
        verboseMode
      }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ message: 'Audio command request failed' }));
      throw new Error(err.message || `Server error (${res.status})`);
    }
    return res.json();
  },

  // Home Summary
  async getSummary(): Promise<HomeSummary> {
    const res = await fetch('/api/home/summary', {
      headers: getHeaders(),
    });
    if (!res.ok) throw new Error('Failed to fetch home summary');
    return res.json();
  },

  // Full Database
  async getDatabase(): Promise<HomeDatabaseSchema & { isSecureUnlocked: boolean }> {
    const res = await fetch('/api/home/database', {
      headers: getHeaders(),
    });
    if (!res.ok) throw new Error('Failed to fetch home database');
    return res.json();
  },

  // Rooms CRUD
  async createRoom(name: string, description?: string): Promise<{ success: boolean; rooms: Room[] }> {
    const res = await fetch('/api/home/rooms', {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({ name, description }),
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.error || 'Failed to create room');
    }
    return res.json();
  },

  async renameRoom(roomId: string, name: string): Promise<{ success: boolean; room: Room }> {
    const res = await fetch(`/api/home/rooms/${roomId}`, {
      method: 'PUT',
      headers: getHeaders(),
      body: JSON.stringify({ name }),
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.error || 'Failed to rename room');
    }
    return res.json();
  },

  async deleteRoom(roomId: string, cascade = true): Promise<{ success: boolean; deletedRoom: Room; itemsDeleted: number }> {
    const res = await fetch(`/api/home/rooms/${roomId}?cascade=${cascade}`, {
      method: 'DELETE',
      headers: getHeaders(),
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.error || 'Failed to delete room');
    }
    return res.json();
  },

  // Items CRUD
  async createItem(itemData: Partial<Item> & { name: string; roomName: string }): Promise<{ success: boolean; item: Item }> {
    const res = await fetch('/api/home/items', {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(itemData),
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.error || 'Failed to create item');
    }
    return res.json();
  },

  async updateItem(itemId: string, updates: Partial<Item>): Promise<{ success: boolean; item: Item }> {
    const res = await fetch(`/api/home/items/${itemId}`, {
      method: 'PUT',
      headers: getHeaders(),
      body: JSON.stringify(updates),
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.error || 'Failed to update item');
    }
    return res.json();
  },

  async moveItem(itemId: string, targetRoomName: string, targetLocationHierarchy: string[] = [], isTemporary = false): Promise<{ success: boolean; item: Item }> {
    const res = await fetch(`/api/home/items/${itemId}/move`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({ targetRoomName, targetLocationHierarchy, isTemporary }),
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.error || 'Failed to move item');
    }
    return res.json();
  },

  async restoreItem(itemId: string): Promise<{ success: boolean; item: Item }> {
    const res = await fetch(`/api/home/items/${itemId}/restore`, {
      method: 'POST',
      headers: getHeaders(),
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.error || 'Failed to restore item');
    }
    return res.json();
  },

  async deleteItem(itemId: string): Promise<{ success: boolean; item: Item }> {
    const res = await fetch(`/api/home/items/${itemId}`, {
      method: 'DELETE',
      headers: getHeaders(),
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.error || 'Failed to delete item');
    }
    return res.json();
  },

  // Search & History
  async searchItems(q: string, roomId?: string): Promise<{ items: Item[] }> {
    const params = new URLSearchParams();
    if (q) params.append('q', q);
    if (roomId) params.append('roomId', roomId);
    const res = await fetch(`/api/home/search?${params.toString()}`, {
      headers: getHeaders(),
    });
    if (!res.ok) throw new Error('Search failed');
    return res.json();
  },

  async getHistory(itemId?: string, limit = 50): Promise<{ history: HistoryRecord[] }> {
    const params = new URLSearchParams();
    if (itemId) params.append('itemId', itemId);
    if (limit) params.append('limit', String(limit));
    const res = await fetch(`/api/home/history?${params.toString()}`, {
      headers: getHeaders(),
    });
    if (!res.ok) throw new Error('Failed to fetch history');
    return res.json();
  },

  async undo(): Promise<{ success: boolean; undoneRecord: HistoryRecord; message: string }> {
    const res = await fetch('/api/home/undo', {
      method: 'POST',
      headers: getHeaders(),
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.error || 'Nothing to undo');
    }
    return res.json();
  },

  // Security & PIN
  async getSecurityStatus(): Promise<{ isConfigured: boolean; isUnlocked: boolean }> {
    const res = await fetch('/api/security/status', {
      headers: getHeaders(),
    });
    if (!res.ok) throw new Error('Failed to get security status');
    return res.json();
  },

  async setupSecurityPIN(pin: string, timeoutMinutes = 5): Promise<{ success: boolean; sessionToken?: string; expiresInSeconds?: number }> {
    const res = await fetch('/api/security/setup', {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({ pin, timeoutMinutes }),
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.error || 'Failed to set up PIN');
    }
    const data = await res.json();
    if (data.sessionToken) {
      setSessionToken(data.sessionToken);
    }
    return data;
  },

  async unlockSecureArea(pin: string): Promise<{ success: boolean; sessionToken?: string; expiresInSeconds?: number }> {
    const res = await fetch('/api/security/unlock', {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({ pin }),
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.error || 'Incorrect PIN');
    }
    const data = await res.json();
    if (data.sessionToken) {
      setSessionToken(data.sessionToken);
    }
    return data;
  },

  async lockSecureArea(): Promise<void> {
    await fetch('/api/security/lock', {
      method: 'POST',
      headers: getHeaders(),
    });
    setSessionToken(null);
  },

  // QR Code
  async generateRoomQR(roomId: string): Promise<{ success: boolean; qr: QRCodeRecord }> {
    const res = await fetch(`/api/qr/generate/${roomId}`, {
      method: 'POST',
      headers: getHeaders(),
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.error || 'Failed to generate QR');
    }
    return res.json();
  },

  async revokeQR(token: string): Promise<{ success: boolean; qr: QRCodeRecord }> {
    const res = await fetch(`/api/qr/revoke/${token}`, {
      method: 'POST',
      headers: getHeaders(),
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.error || 'Failed to revoke QR');
    }
    return res.json();
  },

  async regenerateQR(roomId: string): Promise<{ success: boolean; qr: QRCodeRecord }> {
    const res = await fetch(`/api/qr/regenerate/${roomId}`, {
      method: 'POST',
      headers: getHeaders(),
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.error || 'Failed to regenerate QR');
    }
    return res.json();
  },

  async getQRCodes(): Promise<{ qrCodes: QRCodeRecord[] }> {
    const res = await fetch('/api/qr/list', {
      headers: getHeaders(),
    });
    if (!res.ok) throw new Error('Failed to fetch QR codes');
    return res.json();
  },

  // Public Room Data (NO Auth required)
  async getPublicRoom(token: string): Promise<{ valid: boolean; room: Room; items: Item[]; locations: any[]; qrRecord: QRCodeRecord; error?: string }> {
    const res = await fetch(`/api/public/room/${token}`);
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: 'Failed to load public room inventory' }));
      throw new Error(err.error || 'Failed to load public room inventory');
    }
    return res.json();
  },

  // Public Item Data (NO Auth required)
  async getPublicItem(itemId: string): Promise<{ valid: boolean; item: Item; room?: Room; error?: string }> {
    const res = await fetch(`/api/public/item/${itemId}`);
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: 'Failed to load public item record' }));
      throw new Error(err.error || 'Failed to load public item record');
    }
    return res.json();
  },

  // Health Check
  async checkHealth(): Promise<{ status: string; timestamp?: string; version?: string }> {
    const res = await fetch('/api/health');
    if (!res.ok) throw new Error('Health check failed');
    return res.json();
  },

  // Reset / Wipe DB
  async resetDatabase(): Promise<{ success: boolean }> {
    const res = await fetch('/api/home/reset', {
      method: 'POST',
      headers: getHeaders(),
    });
    if (!res.ok) throw new Error('Failed to reset database');
    return res.json();
  },

  async wipeDatabase(): Promise<{ success: boolean }> {
    return this.resetDatabase();
  },

  // Export / Import Database (Data Portability & Recovery)
  async exportDatabase(): Promise<HomeDatabaseSchema> {
    const res = await fetch('/api/home/export', {
      headers: getHeaders(),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: 'Export failed' }));
      throw new Error(err.error || 'Failed to export database');
    }
    return res.json();
  },

  async downloadBackupFile(): Promise<{ fileName: string; sizeBytes: number }> {
    const data = await this.exportDatabase();
    const jsonStr = JSON.stringify(data, null, 2);
    const blob = new Blob([jsonStr], { type: 'application/json' });
    const now = new Date();
    const dateStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}_${String(now.getHours()).padStart(2, '0')}${String(now.getMinutes()).padStart(2, '0')}`;
    const fileName = `smart_home_memory_backup_${dateStr}.json`;
    
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);

    return {
      fileName,
      sizeBytes: blob.size
    };
  },

  async importDatabase(data: any, mode: 'REPLACE' | 'MERGE' = 'REPLACE'): Promise<{ 
    success: boolean; 
    stats: { 
      rooms: number; 
      items: number; 
      locations: number; 
      history: number; 
      qrCodes: number; 
      overwritten: boolean; 
      mode: 'REPLACE' | 'MERGE' 
    }; 
    message: string 
  }> {
    const res = await fetch('/api/home/import', {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({ data, mode }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: 'Import failed' }));
      throw new Error(err.error || 'Failed to import database');
    }
    return res.json();
  },

  // Famous Studio AI Speech (Gemini TTS)
  async requestTTS(text: string, voiceName = 'Kore', locale = 'hi-IN'): Promise<{ success: boolean; audioBase64?: string; mimeType?: string; error?: string }> {
    const res = await fetch('/api/ai/tts', {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({ text, voiceName, locale }),
    });
    return res.json().catch(() => ({ success: false, error: 'TTS network failed' }));
  },

  // Fast Live Translation & Live Intent Preview
  async translateText(text: string): Promise<{ success: boolean; translation: string; detectedLanguage: string; intentPreview?: string }> {
    const res = await fetch('/api/ai/translate', {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({ text }),
    });
    return res.json().catch(() => ({ success: true, translation: text, detectedLanguage: 'auto' }));
  },

  // Organization & Permanent Location APIs
  async getOrganizationReport(): Promise<{
    success: boolean;
    report: {
      totalItems: number;
      atHomeCount: number;
      changedLocationCount: number;
      temporaryCount: number;
      unplacedCount: number;
      organizationScore: number;
      misplacedItems: Array<{
        item: Item;
        status: string;
        currentLocation: string;
        permanentHome: string;
        timeAwayDescription: string;
      }>;
      roomHealth: Array<{
        roomId: string;
        roomName: string;
        totalItemsCurrentlyHere: number;
        itemsBelongingHere: number;
        itemsAwayFromHere: number;
        foreignItemsHere: number;
        healthScore: number;
      }>;
    };
  }> {
    const res = await fetch('/api/home/organization/report', {
      headers: getHeaders(),
    });
    if (!res.ok) throw new Error('Failed to fetch organization report');
    return res.json();
  },

  async setPermanentLocation(
    itemId: string,
    permanentRoomName: string,
    permanentLocationPath?: string[],
    alsoMoveCurrent = false
  ): Promise<{ success: boolean; item: Item; message: string }> {
    const res = await fetch(`/api/home/items/${itemId}/permanent-location`, {
      method: 'PUT',
      headers: getHeaders(),
      body: JSON.stringify({
        permanentRoomName,
        permanentLocationPath,
        alsoMoveCurrent
      }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: 'Failed to update permanent location' }));
      throw new Error(err.error || 'Failed to update permanent location');
    }
    return res.json();
  },

  async returnItemToPermanentHome(itemId: string): Promise<{ success: boolean; item: Item; message: string }> {
    const res = await fetch(`/api/home/items/${itemId}/return-home`, {
      method: 'POST',
      headers: getHeaders(),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: 'Failed to return item to home' }));
      throw new Error(err.error || 'Failed to return item to home');
    }
    return res.json();
  },

  async returnAllMisplacedItems(): Promise<{
    success: boolean;
    count: number;
    restoredItems: Item[];
    message: string;
  }> {
    const res = await fetch('/api/home/items/return-all-misplaced', {
      method: 'POST',
      headers: getHeaders(),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: 'Failed to return all misplaced items' }));
      throw new Error(err.error || 'Failed to return all misplaced items');
    }
    return res.json();
  },

  async markItemUnplaced(itemId: string): Promise<{ success: boolean; item: Item; message: string }> {
    const res = await fetch(`/api/home/items/${itemId}/mark-unplaced`, {
      method: 'POST',
      headers: getHeaders(),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: 'Failed to mark item unplaced' }));
      throw new Error(err.error || 'Failed to mark item unplaced');
    }
    return res.json();
  },

  // Speech TTS API
  async generateTTS(text: string, voiceName = 'Kore', locale: 'hi-IN' | 'en-GB' = 'hi-IN'): Promise<{
    success: boolean;
    audioBase64?: string;
    mimeType?: string;
    fallback?: boolean;
    error?: string;
  }> {
    const res = await fetch('/api/ai/tts', {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({ text, voiceName, locale }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: 'TTS request failed' }));
      return { success: false, fallback: true, error: err.error || 'TTS failed' };
    }
    return res.json();
  },

  // Fast Live Translation API
  async translateLive(text: string): Promise<{
    success: boolean;
    translation: string;
    detectedLanguage: string;
    intentPreview?: string;
  }> {
    const res = await fetch('/api/ai/translate', {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({ text }),
    });
    if (!res.ok) {
      return { success: true, translation: text, detectedLanguage: 'auto' };
    }
    return res.json();
  }
};

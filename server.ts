/**
 * Smart Home Memory - Full-Stack Express Server
 * Handles API routes for inventory, AI reasoning, voice assistance, QR codes, security, and Vite middleware.
 */

import express from 'express';
import path from 'path';
import dotenv from 'dotenv';
import { createServer as createViteServer } from 'vite';

import * as db from './server/db.js';
import * as security from './server/security.js';
import * as ai from './server/ai.js';

dotenv.config();

// Initialize DB on boot
db.initDatabase();

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json({ limit: '30mb' }));
  app.use(express.urlencoded({ extended: true, limit: '30mb' }));

  // Helper middleware to extract security session token
  const extractSession = (req: express.Request, res: express.Response, next: express.NextFunction) => {
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      (req as any).sessionToken = authHeader.substring(7);
    } else if (req.query.sessionToken) {
      (req as any).sessionToken = String(req.query.sessionToken);
    }
    next();
  };

  app.use(extractSession);

  // ==========================================
  // HEALTH & STATUS
  // ==========================================
  app.get('/api/health', (req, res) => {
    res.json({ 
      status: 'ok', 
      timestamp: new Date().toISOString(),
      version: '1.0.0'
    });
  });

  // ==========================================
  // AI COMMAND PROCESSING (VOICE & TEXT)
  // ==========================================
  app.post('/api/ai/command', async (req, res) => {
    try {
      const { prompt, source, language, verboseMode, confirmedAction } = req.body;
      const sessionToken = (req as any).sessionToken;
      const result = await ai.processUserCommand(
        prompt, 
        source || 'TEXT', 
        sessionToken, 
        language || 'en',
        Boolean(verboseMode),
        confirmedAction || null
      );
      res.json(result);
    } catch (err: any) {
      console.error('API Error in /api/ai/command:', err);
      res.status(500).json({
        success: false,
        message: 'Internal server error processing AI command.',
        error: err.message
      });
    }
  });

  // Direct Confirmation Endpoint for Verbose Mode
  app.post('/api/ai/confirm-action', async (req, res) => {
    try {
      const { toolName, args, source, language } = req.body;
      const sessionToken = (req as any).sessionToken;
      const result = await ai.executeConfirmedAction(
        toolName,
        args,
        source || 'VOICE',
        sessionToken,
        language || 'en'
      );
      res.json(result);
    } catch (err: any) {
      console.error('API Error in /api/ai/confirm-action:', err);
      res.status(500).json({
        success: false,
        message: 'Failed to execute confirmed action.',
        error: err.message
      });
    }
  });

  // Direct Multimodal Voice Audio Command Endpoint
  app.post('/api/ai/audio-command', async (req, res) => {
    try {
      const { audioBase64, mimeType, source, language, verboseMode } = req.body;
      const sessionToken = (req as any).sessionToken;
      const result = await ai.processAudioCommand(
        audioBase64,
        mimeType || 'audio/webm',
        source || 'VOICE',
        sessionToken,
        language || 'en',
        Boolean(verboseMode)
      );
      res.json(result);
    } catch (err: any) {
      console.error('API Error in /api/ai/audio-command:', err);
      res.status(500).json({
        success: false,
        message: 'Internal server error processing audio voice command.',
        error: err.message
      });
    }
  });

  // Famous AI Speech Synthesis (Gemini TTS: Kore, Zephyr, Puck, Fenrir)
  app.post('/api/ai/tts', async (req, res) => {
    try {
      const { text, voiceName, locale } = req.body;
      if (!text || !text.trim()) {
        return res.status(400).json({ success: false, error: 'Text is required for TTS' });
      }
      const ttsResult = await ai.generateSpeechAudio(text, voiceName || 'Kore', locale || 'hi-IN');
      res.json(ttsResult);
    } catch (err: any) {
      console.error('API Error in /api/ai/tts:', err);
      res.status(500).json({ success: false, error: err.message || 'TTS generation failed' });
    }
  });

  // Fast Live Translation & Live Intent Preview
  app.post('/api/ai/translate', async (req, res) => {
    try {
      const { text } = req.body;
      if (!text || !text.trim()) {
        return res.json({ success: true, translation: '', detectedLanguage: 'en' });
      }
      const transResult = await ai.translateAndInterpret(text);
      res.json(transResult);
    } catch (err: any) {
      console.error('API Error in /api/ai/translate:', err);
      res.status(500).json({ success: false, error: err.message || 'Translation failed' });
    }
  });

  // ==========================================
  // HOME INVENTORY & HIERARCHY
  // ==========================================
  app.get('/api/home/summary', (req, res) => {
    const sessionToken = (req as any).sessionToken;
    const isUnlocked = security.validateSessionToken(sessionToken);
    const summary = db.getHomeSummary(isUnlocked);
    res.json(summary);
  });

  app.get('/api/home/database', (req, res) => {
    const sessionToken = (req as any).sessionToken;
    const isUnlocked = security.validateSessionToken(sessionToken);
    const database = db.getDatabase();
    
    // Filter sensitive items and sensitive history if not authorized
    const filteredItems = isUnlocked 
      ? database.items 
      : database.items.filter(i => i.sensitivity !== 'SENSITIVE');

    const filteredHistory = isUnlocked
      ? database.history
      : database.history.filter(h => !h.isSensitive);

    res.json({
      ...database,
      items: filteredItems,
      history: filteredHistory,
      isSecureUnlocked: isUnlocked
    });
  });

  app.post('/api/home/rooms', async (req, res) => {
    try {
      const { rooms } = req.body;
      const created = await db.createRooms(rooms || [req.body], 'MANUAL');
      res.json({ success: true, rooms: created });
    } catch (err: any) {
      res.status(400).json({ success: false, error: err.message });
    }
  });

  app.put('/api/home/rooms/:id', async (req, res) => {
    try {
      const { name } = req.body;
      const updated = await db.renameRoom(req.params.id, name, 'MANUAL');
      if (!updated) {
        return res.status(404).json({ success: false, error: 'Room not found' });
      }
      res.json({ success: true, room: updated });
    } catch (err: any) {
      res.status(400).json({ success: false, error: err.message });
    }
  });

  app.delete('/api/home/rooms/:id', async (req, res) => {
    try {
      const cascade = req.query.cascade !== 'false';
      const result = await db.deleteRoom(req.params.id, cascade, 'MANUAL');
      res.json({ success: true, ...result });
    } catch (err: any) {
      res.status(400).json({ success: false, error: err.message });
    }
  });

  app.post('/api/home/items', async (req, res) => {
    try {
      const sessionToken = (req as any).sessionToken;
      const isUnlocked = security.validateSessionToken(sessionToken);
      const isSensitive = req.body.sensitivity === 'SENSITIVE' || security.isSensitiveText(req.body.name);

      if (isSensitive && !isUnlocked) {
        return res.status(403).json({
          success: false,
          securityRequired: true,
          error: 'Please unlock the Secure Area to create sensitive items.'
        });
      }

      const item = await db.createItem({
        ...req.body,
        sensitivity: isSensitive ? 'SENSITIVE' : 'NORMAL'
      }, 'MANUAL');

      res.json({ success: true, item });
    } catch (err: any) {
      res.status(400).json({ success: false, error: err.message });
    }
  });

  app.put('/api/home/items/:id', async (req, res) => {
    try {
      const sessionToken = (req as any).sessionToken;
      const isUnlocked = security.validateSessionToken(sessionToken);
      const database = db.getDatabase();
      const existing = database.items.find(i => i.id === req.params.id);

      if (!existing) {
        return res.status(404).json({ success: false, error: 'Item not found.' });
      }

      if ((existing.sensitivity === 'SENSITIVE' || req.body.sensitivity === 'SENSITIVE') && !isUnlocked) {
        return res.status(403).json({
          success: false,
          securityRequired: true,
          error: 'Please unlock the Secure Area to edit sensitive items.'
        });
      }

      const updated = await db.updateItem(req.params.id, req.body, 'MANUAL');
      res.json({ success: true, item: updated });
    } catch (err: any) {
      res.status(400).json({ success: false, error: err.message });
    }
  });

  app.post('/api/home/items/:id/move', async (req, res) => {
    try {
      const { targetRoomName, targetLocationHierarchy, isTemporary } = req.body;
      const sessionToken = (req as any).sessionToken;
      const isUnlocked = security.validateSessionToken(sessionToken);
      const database = db.getDatabase();
      const existing = database.items.find(i => i.id === req.params.id);

      if (!existing) {
        return res.status(404).json({ success: false, error: 'Item not found.' });
      }

      if (existing.sensitivity === 'SENSITIVE' && !isUnlocked) {
        return res.status(403).json({
          success: false,
          securityRequired: true,
          error: 'Please unlock the Secure Area to move sensitive items.'
        });
      }

      const moved = await db.moveItem(
        req.params.id,
        targetRoomName,
        targetLocationHierarchy || [],
        Boolean(isTemporary),
        'MANUAL'
      );
      res.json({ success: true, item: moved });
    } catch (err: any) {
      res.status(400).json({ success: false, error: err.message });
    }
  });

  app.post('/api/home/items/:id/restore', async (req, res) => {
    try {
      const sessionToken = (req as any).sessionToken;
      const isUnlocked = security.validateSessionToken(sessionToken);
      const database = db.getDatabase();
      const existing = database.items.find(i => i.id === req.params.id);

      if (!existing) {
        return res.status(404).json({ success: false, error: 'Item not found.' });
      }

      if (existing.sensitivity === 'SENSITIVE' && !isUnlocked) {
        return res.status(403).json({
          success: false,
          securityRequired: true,
          error: 'Please unlock the Secure Area to restore sensitive items.'
        });
      }

      const restored = await db.restoreItemLocation(req.params.id, 'MANUAL');
      res.json({ success: true, item: restored });
    } catch (err: any) {
      res.status(400).json({ success: false, error: err.message });
    }
  });

  // Set / Change Permanent Location
  const handleSetPermanentLocation = async (req: express.Request, res: express.Response) => {
    try {
      const targetRoomName = req.body.targetRoomName || req.body.permanentRoomName;
      const targetLocationHierarchy = req.body.targetLocationHierarchy || req.body.permanentLocationPath || [];
      const alsoMoveCurrent = req.body.alsoMoveCurrent;

      const sessionToken = (req as any).sessionToken;
      const isUnlocked = security.validateSessionToken(sessionToken);
      const database = db.getDatabase();
      const existing = database.items.find(i => i.id === req.params.id);

      if (!existing) {
        return res.status(404).json({ success: false, error: 'Item not found.' });
      }

      if (existing.sensitivity === 'SENSITIVE' && !isUnlocked) {
        return res.status(403).json({
          success: false,
          securityRequired: true,
          error: 'Please unlock the Secure Area to set permanent locations for sensitive items.'
        });
      }

      const updated = await db.setPermanentLocation(
        req.params.id,
        targetRoomName,
        targetLocationHierarchy,
        Boolean(alsoMoveCurrent),
        'MANUAL'
      );
      res.json({ success: true, item: updated, message: `Updated permanent location of ${updated.name}` });
    } catch (err: any) {
      res.status(400).json({ success: false, error: err.message });
    }
  };

  app.post('/api/home/items/:id/permanent-location', handleSetPermanentLocation);
  app.put('/api/home/items/:id/permanent-location', handleSetPermanentLocation);

  // Return item to its permanent home
  app.post('/api/home/items/:id/return-home', async (req, res) => {
    try {
      const sessionToken = (req as any).sessionToken;
      const isUnlocked = security.validateSessionToken(sessionToken);
      const database = db.getDatabase();
      const existing = database.items.find(i => i.id === req.params.id);

      if (!existing) {
        return res.status(404).json({ success: false, error: 'Item not found.' });
      }

      if (existing.sensitivity === 'SENSITIVE' && !isUnlocked) {
        return res.status(403).json({
          success: false,
          securityRequired: true,
          error: 'Please unlock the Secure Area to return sensitive items.'
        });
      }

      const restored = await db.restoreItemLocation(req.params.id, 'MANUAL');
      res.json({ success: true, item: restored });
    } catch (err: any) {
      res.status(400).json({ success: false, error: err.message });
    }
  });

  // Mark item as unplaced / location unknown
  app.post('/api/home/items/:id/mark-unplaced', async (req, res) => {
    try {
      const sessionToken = (req as any).sessionToken;
      const isUnlocked = security.validateSessionToken(sessionToken);
      const database = db.getDatabase();
      const existing = database.items.find(i => i.id === req.params.id);

      if (!existing) {
        return res.status(404).json({ success: false, error: 'Item not found.' });
      }

      if (existing.sensitivity === 'SENSITIVE' && !isUnlocked) {
        return res.status(403).json({
          success: false,
          securityRequired: true,
          error: 'Please unlock the Secure Area to modify sensitive items.'
        });
      }

      const unplaced = await db.markItemUnplaced(req.params.id, 'MANUAL');
      res.json({ success: true, item: unplaced });
    } catch (err: any) {
      res.status(400).json({ success: false, error: err.message });
    }
  });

  // Batch return all misplaced items to their permanent homes
  app.post('/api/home/items/return-all-misplaced', async (req, res) => {
    try {
      const result = await db.returnAllMisplacedItems('MANUAL');
      res.json({ success: true, ...result });
    } catch (err: any) {
      res.status(400).json({ success: false, error: err.message });
    }
  });

  // Organization Health & Misplaced Items Diagnostic Report
  app.get('/api/home/organization/report', (req, res) => {
    const sessionToken = (req as any).sessionToken;
    const isUnlocked = security.validateSessionToken(sessionToken);
    const report = db.getMisplacedItemsReport(isUnlocked);
    res.json(report);
  });

  // Room Organization Health
  app.get('/api/home/organization/room-health', (req, res) => {
    const sessionToken = (req as any).sessionToken;
    const isUnlocked = security.validateSessionToken(sessionToken);
    const health = db.getRoomOrganizationHealth(isUnlocked);
    res.json(health);
  });

  // Permanent Location Reference Map ("Where Things Belong")
  app.get('/api/home/organization/permanent-map', (req, res) => {
    const sessionToken = (req as any).sessionToken;
    const isUnlocked = security.validateSessionToken(sessionToken);
    const map = db.getPermanentLocationMap(isUnlocked);
    res.json(map);
  });

  app.delete('/api/home/items/:id', async (req, res) => {
    try {
      const sessionToken = (req as any).sessionToken;
      const isUnlocked = security.validateSessionToken(sessionToken);
      const database = db.getDatabase();
      const existing = database.items.find(i => i.id === req.params.id);

      if (!existing) {
        return res.status(404).json({ success: false, error: 'Item not found.' });
      }

      if (existing.sensitivity === 'SENSITIVE' && !isUnlocked) {
        return res.status(403).json({
          success: false,
          securityRequired: true,
          error: 'Please unlock the Secure Area to delete sensitive items.'
        });
      }

      const deleted = await db.deleteItem(req.params.id, 'MANUAL');
      res.json({ success: true, item: deleted });
    } catch (err: any) {
      res.status(400).json({ success: false, error: err.message });
    }
  });

  app.get('/api/home/search', (req, res) => {
    const query = String(req.query.q || '');
    const roomId = req.query.roomId ? String(req.query.roomId) : undefined;
    const sessionToken = (req as any).sessionToken;
    const isUnlocked = security.validateSessionToken(sessionToken);

    const items = db.searchItems(query, isUnlocked, roomId);
    res.json({ items });
  });

  app.get('/api/home/history', (req, res) => {
    const itemId = req.query.itemId ? String(req.query.itemId) : undefined;
    const limit = req.query.limit ? parseInt(String(req.query.limit), 10) : 50;
    const sessionToken = (req as any).sessionToken;
    const isUnlocked = security.validateSessionToken(sessionToken);
    const history = db.getItemHistory(itemId, limit, isUnlocked);
    res.json({ history });
  });

  app.post('/api/home/undo', async (req, res) => {
    try {
      const undoRes = await db.undoLastAction('MANUAL');
      res.json({ success: true, ...undoRes });
    } catch (err: any) {
      res.status(400).json({ success: false, error: err.message });
    }
  });

  // ==========================================
  // SECURITY & PIN LOCK
  // ==========================================
  app.get('/api/security/status', (req, res) => {
    const isConfigured = security.isSecurityConfigured();
    const sessionToken = (req as any).sessionToken;
    const isUnlocked = security.validateSessionToken(sessionToken);
    res.json({
      isConfigured,
      isUnlocked
    });
  });

  app.post('/api/security/setup', async (req, res) => {
    try {
      const { pin, timeoutMinutes } = req.body;
      await security.setSecurityPin(pin, timeoutMinutes || 5);
      const unlockRes = security.verifySecurityPin(pin);
      res.json({ success: true, ...unlockRes });
    } catch (err: any) {
      res.status(400).json({ success: false, error: err.message });
    }
  });

  app.post('/api/security/unlock', (req, res) => {
    const { pin } = req.body;
    const result = security.verifySecurityPin(pin);
    if (!result.success) {
      return res.status(401).json(result);
    }
    res.json(result);
  });

  app.post('/api/security/lock', (req, res) => {
    const sessionToken = (req as any).sessionToken;
    security.revokeSessionToken(sessionToken);
    res.json({ success: true, message: 'Secure Area locked.' });
  });

  // ==========================================
  // QR CODE & PUBLIC ROOM API
  // ==========================================
  app.post('/api/qr/generate/:roomId', async (req, res) => {
    try {
      const qrRecord = await db.generateRoomQR(req.params.roomId);
      res.json({ success: true, qr: qrRecord });
    } catch (err: any) {
      res.status(400).json({ success: false, error: err.message });
    }
  });

  app.post('/api/qr/revoke/:token', async (req, res) => {
    try {
      const qrRecord = await db.revokeRoomQR(req.params.token);
      res.json({ success: true, qr: qrRecord });
    } catch (err: any) {
      res.status(400).json({ success: false, error: err.message });
    }
  });

  app.post('/api/qr/regenerate/:roomId', async (req, res) => {
    try {
      const qrRecord = await db.regenerateRoomQR(req.params.roomId);
      res.json({ success: true, qr: qrRecord });
    } catch (err: any) {
      res.status(400).json({ success: false, error: err.message });
    }
  });

  app.get('/api/qr/list', (req, res) => {
    const database = db.getDatabase();
    res.json({ qrCodes: database.qrCodes });
  });

  // Public Room Data Endpoint (Accessible by token, NO authentication needed, strictly read-only, NO sensitive items)
  app.get('/api/public/room/:token', (req, res) => {
    const result = db.getPublicRoomDataByToken(req.params.token);
    if (!result.valid) {
      return res.status(404).json(result);
    }
    res.json(result);
  });

  // Public Item Data Endpoint (Accessible by ID, NO authentication needed, strictly read-only, NO sensitive items)
  app.get('/api/public/item/:id', (req, res) => {
    const result = db.getPublicItemData(req.params.id);
    if (!result.valid) {
      return res.status(404).json(result);
    }
    res.json(result);
  });

  // Database Reset (For dev / testing / settings)
  app.post('/api/home/reset', async (req, res) => {
    try {
      const resetDb = await db.resetDatabase();
      res.json({ success: true, database: resetDb });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  // ==========================================
  // DATABASE EXPORT & IMPORT (DATA PORTABILITY & RECOVERY)
  // ==========================================
  app.get('/api/home/export', (req, res) => {
    try {
      const sessionToken = (req as any).sessionToken;
      const isUnlocked = security.validateSessionToken(sessionToken);
      const backup = db.exportFullDatabase(isUnlocked);
      
      const dateStr = new Date().toISOString().replace(/[:.]/g, '-');
      res.setHeader('Content-Type', 'application/json');
      res.setHeader('Content-Disposition', `attachment; filename="smart_home_memory_backup_${dateStr}.json"`);
      res.json(backup);
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  app.post('/api/home/import', async (req, res) => {
    try {
      const { data, mode } = req.body;
      if (!data) {
        return res.status(400).json({ success: false, error: 'Missing import data payload.' });
      }
      const importMode = mode === 'MERGE' ? 'MERGE' : 'REPLACE';
      const result = await db.importDatabase(data, importMode, 'MANUAL');
      res.json(result);
    } catch (err: any) {
      console.error('Import error:', err);
      res.status(400).json({ success: false, error: err.message || 'Failed to import database.' });
    }
  });

  // ==========================================
  // VITE MIDDLEWARE SETUP
  // ==========================================
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Smart Home Memory server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch(err => {
  console.error('Failed to start server:', err);
});

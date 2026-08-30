/**
 * Smart Home Memory - Server-Side Database & Persistence Engine
 * Single Source of Truth for all home inventory, locations, history, QR codes, and security.
 */

import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { 
  HomeDatabaseSchema, 
  Room, 
  LocationNode, 
  Item, 
  ItemStatus,
  ItemPriority,
  HistoryRecord, 
  QRCodeRecord, 
  SecurityConfig, 
  HomeSummary,
  ChangeSource,
  ChangeType
} from '../src/types.js';

const DATA_DIR = path.join(process.cwd(), 'data');
const DB_FILE = path.join(DATA_DIR, 'home_memory_store.json');

// Ensure empty default database schema (0 items, 0 rooms)
function getEmptyDatabase(): HomeDatabaseSchema {
  const now = new Date().toISOString();
  return {
    version: 1,
    homeName: "My Home",
    rooms: [],
    locations: [],
    items: [],
    history: [],
    qrCodes: [],
    securityConfig: {
      isConfigured: false,
      lockTimeoutMinutes: 5,
      updatedAt: now
    },
    createdAt: now,
    updatedAt: now
  };
}

let inMemoryDb: HomeDatabaseSchema | null = null;
let writeQueue: Promise<void> = Promise.resolve();

export function normalize(str: string): string {
  return (str || '')
    .toLowerCase()
    .trim()
    .replace(/[^\w\s\u0900-\u097F]/gi, '') // preserve devanagari characters and alphanumeric
    .replace(/\s+/g, ' ');
}

// Ensure data folder and initialize database
export function initDatabase(): HomeDatabaseSchema {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }

    if (!fs.existsSync(DB_FILE)) {
      const empty = getEmptyDatabase();
      fs.writeFileSync(DB_FILE, JSON.stringify(empty, null, 2), 'utf-8');
      inMemoryDb = empty;
    } else {
      const raw = fs.readFileSync(DB_FILE, 'utf-8');
      inMemoryDb = JSON.parse(raw);
    }
  } catch (err) {
    console.error('Error loading database, initializing fresh empty database:', err);
    inMemoryDb = getEmptyDatabase();
    try {
      fs.writeFileSync(DB_FILE, JSON.stringify(inMemoryDb, null, 2), 'utf-8');
    } catch (e) {
      console.error('Failed to write empty db file:', e);
    }
  }

  return inMemoryDb!;
}

// Atomic async save to disk
export async function persistDatabase(): Promise<void> {
  if (!inMemoryDb) return;
  inMemoryDb.updatedAt = new Date().toISOString();
  const snapshot = JSON.stringify(inMemoryDb, null, 2);

  writeQueue = writeQueue.then(async () => {
    try {
      if (!fs.existsSync(DATA_DIR)) {
        await fs.promises.mkdir(DATA_DIR, { recursive: true });
      }
      const tempFile = `${DB_FILE}.tmp.${Date.now()}`;
      await fs.promises.writeFile(tempFile, snapshot, 'utf-8');
      await fs.promises.rename(tempFile, DB_FILE);
    } catch (err) {
      console.error('Failed to atomically write database file:', err);
    }
  });

  await writeQueue;
}

export function getDatabase(): HomeDatabaseSchema {
  if (!inMemoryDb) {
    return initDatabase();
  }
  return inMemoryDb;
}

export function getItemStatus(item: Item): ItemStatus {
  if (item.isTemporary) {
    return 'TEMPORARY';
  }
  if (!item.roomId || !item.locationPath || item.locationPath.length === 0) {
    return 'UNPLACED';
  }
  if (item.permanentLocationPath && item.permanentLocationPath.length > 0) {
    const currentStr = item.locationPath.map(s => normalize(s)).join(' > ');
    const permStr = item.permanentLocationPath.map(s => normalize(s)).join(' > ');
    if (currentStr === permStr) {
      return 'AT_HOME';
    }
    return 'CHANGED_LOCATION';
  }
  return 'AT_HOME';
}

export function getHomeSummary(includeSensitive = false): HomeSummary {
  const db = getDatabase();
  const visibleItems = includeSensitive 
    ? db.items 
    : db.items.filter(i => i.sensitivity !== 'SENSITIVE');

  let atHomeCount = 0;
  let changedLocationCount = 0;
  let tempCount = 0;
  let unplacedCount = 0;

  for (const item of visibleItems) {
    const st = getItemStatus(item);
    item.status = st;
    item.currentLocationPath = item.locationPath;
    if (st === 'AT_HOME') atHomeCount++;
    else if (st === 'CHANGED_LOCATION') changedLocationCount++;
    else if (st === 'TEMPORARY') tempCount++;
    else if (st === 'UNPLACED') unplacedCount++;
  }

  const totalItems = visibleItems.length;
  const orgScore = totalItems > 0 ? Math.round((atHomeCount / totalItems) * 100) : 100;
  const needsAttention = changedLocationCount + tempCount + unplacedCount;
  const sensitiveItems = db.items.filter(i => i.sensitivity === 'SENSITIVE');

  return {
    roomCount: db.rooms.length,
    locationCount: db.locations.length,
    itemCount: totalItems,
    atHomeCount,
    changedLocationCount,
    temporaryItemCount: tempCount,
    unplacedItemCount: unplacedCount,
    organizationScore: orgScore,
    needsAttentionCount: needsAttention,
    sensitiveItemCount: sensitiveItems.length,
    recentActivityCount: db.history.length,
    qrCodeCount: db.qrCodes.filter(q => !q.isRevoked).length
  };
}

// ==========================================
// ROOM MANAGEMENT
// ==========================================

export async function createRooms(
  roomsToCreate: Array<{ name: string; description?: string; color?: string; icon?: string }>,
  source: ChangeSource = 'MANUAL'
): Promise<Room[]> {
  const db = getDatabase();
  const created: Room[] = [];
  const now = new Date().toISOString();

  for (const r of roomsToCreate) {
    if (!r.name || !r.name.trim()) continue;
    const cleanName = r.name.trim();
    const norm = normalize(cleanName);

    // Check if room with same normalized name already exists
    const existing = db.rooms.find(x => x.normalizedName === norm);
    if (existing) {
      created.push(existing);
      continue;
    }

    const newRoom: Room = {
      id: `room_${crypto.randomUUID()}`,
      name: cleanName,
      normalizedName: norm,
      description: r.description || '',
      icon: r.icon || 'home',
      color: r.color || '#2D5A43',
      createdAt: now,
      updatedAt: now
    };

    db.rooms.push(newRoom);
    created.push(newRoom);

    // Record history
    db.history.unshift({
      id: `hist_${crypto.randomUUID()}`,
      itemId: newRoom.id,
      itemName: newRoom.name,
      changeType: 'CREATED',
      newLocationPath: [newRoom.name],
      timestamp: now,
      source,
      details: `Created room ${newRoom.name}`
    });
  }

  await persistDatabase();
  return created;
}

export function findRoom(query: string): Room | null {
  const db = getDatabase();
  const norm = normalize(query);
  if (!norm) return null;

  // Exact normalized match
  let room = db.rooms.find(r => r.normalizedName === norm);
  if (room) return room;

  // Includes / partial match
  room = db.rooms.find(r => r.normalizedName.includes(norm) || norm.includes(r.normalizedName));
  return room || null;
}

export async function renameRoom(roomId: string, newName: string, source: ChangeSource = 'MANUAL'): Promise<Room | null> {
  const db = getDatabase();
  const room = db.rooms.find(r => r.id === roomId);
  if (!room) return null;

  const oldName = room.name;
  room.name = newName.trim();
  room.normalizedName = normalize(newName);
  room.updatedAt = new Date().toISOString();

  // Update paths of all locations & items in this room
  for (const loc of db.locations) {
    if (loc.roomId === roomId && loc.path.length > 0 && loc.path[0] === oldName) {
      loc.path[0] = room.name;
      loc.updatedAt = room.updatedAt;
    }
  }

  for (const item of db.items) {
    if (item.roomId === roomId && item.locationPath.length > 0 && item.locationPath[0] === oldName) {
      item.locationPath[0] = room.name;
      item.updatedAt = room.updatedAt;
    }
    if (item.permanentRoomId === roomId && item.permanentLocationPath && item.permanentLocationPath[0] === oldName) {
      item.permanentLocationPath[0] = room.name;
    }
  }

  // Record history
  db.history.unshift({
    id: `hist_${crypto.randomUUID()}`,
    itemId: room.id,
    itemName: room.name,
    changeType: 'RENAMED',
    oldLocationPath: [oldName],
    newLocationPath: [room.name],
    timestamp: room.updatedAt,
    source,
    details: `Renamed room from "${oldName}" to "${room.name}"`
  });

  await persistDatabase();
  return room;
}

export async function deleteRoom(roomId: string, cascade = true, source: ChangeSource = 'MANUAL'): Promise<{ deletedRoom: Room; itemsDeleted: number }> {
  const db = getDatabase();
  const roomIndex = db.rooms.findIndex(r => r.id === roomId);
  if (roomIndex === -1) {
    throw new Error(`Room with ID ${roomId} not found.`);
  }

  const room = db.rooms[roomIndex];
  db.rooms.splice(roomIndex, 1);

  // Clean up locations
  db.locations = db.locations.filter(loc => loc.roomId !== roomId);

  // Clean up or reassign items
  let itemsDeleted = 0;
  if (cascade) {
    const itemsToDelete = db.items.filter(item => item.roomId === roomId);
    itemsDeleted = itemsToDelete.length;
    db.items = db.items.filter(item => item.roomId !== roomId);
  }

  // Clean up QR codes
  db.qrCodes = db.qrCodes.filter(q => q.roomId !== roomId);

  // Record history
  db.history.unshift({
    id: `hist_${crypto.randomUUID()}`,
    itemId: room.id,
    itemName: room.name,
    changeType: 'DELETED',
    oldLocationPath: [room.name],
    timestamp: new Date().toISOString(),
    source,
    details: `Deleted room ${room.name} and ${itemsDeleted} items`
  });

  await persistDatabase();
  return { deletedRoom: room, itemsDeleted };
}

// ==========================================
// LOCATION HIERARCHY MANAGEMENT
// ==========================================

export async function findOrCreateLocationPath(
  roomId: string, 
  roomName: string, 
  pathSegments: string[]
): Promise<{ locationNodeIds: string[]; locationPath: string[] }> {
  const db = getDatabase();
  const locationNodeIds: string[] = [];
  const fullPath: string[] = [roomName];
  const now = new Date().toISOString();

  let parentId: string | null = null;

  for (const segment of pathSegments) {
    const cleanSegment = segment.trim();
    if (!cleanSegment) continue;
    fullPath.push(cleanSegment);
    const norm = normalize(cleanSegment);

    // Look for existing node with matching roomId, parentId, and name
    let node = db.locations.find(l => 
      l.roomId === roomId && 
      (l.parentId || null) === parentId && 
      l.normalizedName === norm
    );

    if (!node) {
      // Determine type based on name keywords (almira, drawer, shelf, box, cabinet, etc.)
      let type: LocationNode['type'] = 'storage';
      const low = cleanSegment.toLowerCase();
      if (low.includes('drawer') || low.includes('daraj')) type = 'drawer';
      else if (low.includes('shelf') || low.includes('rack')) type = 'shelf';
      else if (low.includes('almira') || low.includes('almirah') || low.includes('wardrobe') || low.includes('cupboard') || low.includes('almirah')) type = 'almira';
      else if (low.includes('box') || low.includes('dabba') || low.includes('container') || low.includes('carton')) type = 'box';
      else if (low.includes('cabinet')) type = 'cabinet';

      node = {
        id: `loc_${crypto.randomUUID()}`,
        roomId,
        parentId,
        name: cleanSegment,
        normalizedName: norm,
        type,
        path: [...fullPath],
        createdAt: now,
        updatedAt: now
      };

      db.locations.push(node);
    }

    locationNodeIds.push(node.id);
    parentId = node.id;
  }

  await persistDatabase();
  return { locationNodeIds, locationPath: fullPath };
}

// ==========================================
// ITEM MANAGEMENT
// ==========================================

export async function createItem(
  itemData: {
    name: string;
    roomName?: string;
    locationPath?: string[];
    permanentRoomName?: string;
    permanentLocationPath?: string[];
    aliases?: string[];
    description?: string;
    sensitivity?: 'NORMAL' | 'SENSITIVE';
    quantity?: number;
    tags?: string[];
    priority?: 'LOW' | 'NORMAL' | 'HIGH';
    isUnplaced?: boolean;
  },
  source: ChangeSource = 'MANUAL'
): Promise<Item> {
  const db = getDatabase();
  const now = new Date().toISOString();
  const cleanName = itemData.name.trim();
  const norm = normalize(cleanName);

  let roomId = '';
  let locationNodeIds: string[] = [];
  let locationPath: string[] = [];
  let permRoomId = '';
  let permLocationPath: string[] = [];
  let permLocationNodeIds: string[] = [];

  const isUnplaced = Boolean(itemData.isUnplaced || (!itemData.roomName && !itemData.locationPath));

  if (!isUnplaced && itemData.roomName) {
    // 1. Ensure room exists
    let room = findRoom(itemData.roomName);
    if (!room) {
      const createdRooms = await createRooms([{ name: itemData.roomName }], source);
      room = createdRooms[0];
    }
    roomId = room.id;

    // 2. Ensure location hierarchy exists
    const rawSegments = itemData.locationPath || [];
    const segments = rawSegments.filter(s => s && s.toLowerCase() !== room!.name.toLowerCase());
    
    const locResult = await findOrCreateLocationPath(
      room.id,
      room.name,
      segments
    );
    locationNodeIds = locResult.locationNodeIds;
    locationPath = locResult.locationPath;

    permRoomId = room.id;
    permLocationPath = [...locationPath];
    permLocationNodeIds = [...locationNodeIds];
  } else if (itemData.permanentRoomName) {
    // Has permanent home but is currently unplaced
    let permRoom = findRoom(itemData.permanentRoomName);
    if (!permRoom) {
      const createdRooms = await createRooms([{ name: itemData.permanentRoomName }], source);
      permRoom = createdRooms[0];
    }
    permRoomId = permRoom.id;
    const rawSegments = itemData.permanentLocationPath || [];
    const segments = rawSegments.filter(s => s && s.toLowerCase() !== permRoom!.name.toLowerCase());
    const locResult = await findOrCreateLocationPath(
      permRoom.id,
      permRoom.name,
      segments
    );
    permLocationPath = locResult.locationPath;
    permLocationNodeIds = locResult.locationNodeIds;
  }

  const newItem: Item = {
    id: `item_${crypto.randomUUID()}`,
    name: cleanName,
    normalizedName: norm,
    aliases: (itemData.aliases || []).map(a => a.trim()).filter(Boolean),
    description: itemData.description || '',
    roomId,
    locationNodeIds,
    locationPath,
    currentLocationPath: [...locationPath],
    isTemporary: false,
    permanentRoomId: permRoomId || (roomId || undefined),
    permanentLocationNodeIds: permLocationNodeIds.length > 0 ? permLocationNodeIds : undefined,
    permanentLocationPath: permLocationPath.length > 0 ? [...permLocationPath] : (locationPath.length > 0 ? [...locationPath] : undefined),
    status: isUnplaced ? 'UNPLACED' : 'AT_HOME',
    priority: itemData.priority || 'NORMAL',
    sensitivity: itemData.sensitivity || 'NORMAL',
    quantity: itemData.quantity || 1,
    tags: itemData.tags || [],
    createdAt: now,
    updatedAt: now,
    lastPlacedAt: isUnplaced ? undefined : now,
    lastMovedAt: isUnplaced ? undefined : now,
    createdBy: source
  };

  newItem.status = getItemStatus(newItem);

  db.items.push(newItem);

  // Record history
  db.history.unshift({
    id: `hist_${crypto.randomUUID()}`,
    itemId: newItem.id,
    itemName: newItem.name,
    changeType: 'CREATED',
    newLocationPath: locationPath.length > 0 ? locationPath : undefined,
    timestamp: now,
    source,
    details: isUnplaced 
      ? `Added unplaced item ${newItem.name}${permLocationPath.length > 0 ? ` (Permanent Home: ${permLocationPath.join(' → ')})` : ''}`
      : `Added ${newItem.name} to ${locationPath.join(' → ')} (Permanent Home Set)`,
    isSensitive: newItem.sensitivity === 'SENSITIVE'
  });

  await persistDatabase();
  return newItem;
}

export async function createMultipleItems(
  items: Array<{
    name: string;
    roomName?: string;
    locationPath?: string[];
    permanentRoomName?: string;
    permanentLocationPath?: string[];
    aliases?: string[];
    description?: string;
    sensitivity?: 'NORMAL' | 'SENSITIVE';
    priority?: 'LOW' | 'NORMAL' | 'HIGH';
  }>,
  source: ChangeSource = 'MANUAL'
): Promise<Item[]> {
  const created: Item[] = [];
  for (const it of items) {
    if (!it.name) continue;
    const item = await createItem(it, source);
    created.push(item);
  }
  return created;
}

export function searchItems(
  query: string, 
  includeSensitive = false,
  roomId?: string
): Item[] {
  const db = getDatabase();
  const norm = normalize(query);

  let pool = db.items;
  if (!includeSensitive) {
    pool = pool.filter(i => i.sensitivity !== 'SENSITIVE');
  }

  if (roomId) {
    pool = pool.filter(i => i.roomId === roomId);
  }

  if (!norm) return pool;

  return pool.filter(item => {
    if (item.normalizedName.includes(norm) || norm.includes(item.normalizedName)) return true;
    if (item.aliases.some(a => normalize(a).includes(norm) || norm.includes(normalize(a)))) return true;
    if (item.locationPath.some(seg => normalize(seg).includes(norm))) return true;
    if (item.permanentLocationPath?.some(seg => normalize(seg).includes(norm))) return true;
    if (item.description && normalize(item.description).includes(norm)) return true;
    return false;
  });
}

export function findItemByNameOrAlias(
  name: string, 
  includeSensitive = false, 
  roomId?: string
): { 
  exact: Item | null; 
  candidates: Item[];
  allExact: Item[];
  hasMultipleSameName: boolean;
} {
  const db = getDatabase();
  const norm = normalize(name);
  if (!norm) return { exact: null, candidates: [], allExact: [], hasMultipleSameName: false };

  let pool = db.items;
  if (!includeSensitive) {
    pool = pool.filter(i => i.sensitivity !== 'SENSITIVE');
  }

  if (roomId) {
    pool = pool.filter(i => i.roomId === roomId);
  }

  // Exact name matches (could be in multiple rooms!)
  const exactNames = pool.filter(i => i.normalizedName === norm);
  if (exactNames.length > 0) {
    return {
      exact: exactNames.length === 1 ? exactNames[0] : null,
      candidates: exactNames,
      allExact: exactNames,
      hasMultipleSameName: exactNames.length > 1
    };
  }

  // Exact alias matches
  const exactAliases = pool.filter(i => i.aliases.some(a => normalize(a) === norm));
  if (exactAliases.length > 0) {
    return {
      exact: exactAliases.length === 1 ? exactAliases[0] : null,
      candidates: exactAliases,
      allExact: exactAliases,
      hasMultipleSameName: exactAliases.length > 1
    };
  }

  // Fuzzy candidates
  const candidates = pool.filter(item => {
    if (item.normalizedName.includes(norm) || norm.includes(item.normalizedName)) return true;
    if (item.aliases.some(a => normalize(a).includes(norm))) return true;
    return false;
  });

  const hasMultipleSameName = candidates.length > 1 && candidates.every(c => c.normalizedName === candidates[0].normalizedName);

  return {
    exact: candidates.length === 1 ? candidates[0] : null,
    candidates,
    allExact: [],
    hasMultipleSameName
  };
}

export async function moveItem(
  itemId: string,
  targetRoomName: string,
  targetLocationSegments: string[] = [],
  isTemporary = false,
  source: ChangeSource = 'MANUAL'
): Promise<Item> {
  const db = getDatabase();
  const item = db.items.find(i => i.id === itemId);
  if (!item) {
    throw new Error(`Item with ID ${itemId} not found.`);
  }

  // 1. Ensure target room exists
  let targetRoom = findRoom(targetRoomName);
  if (!targetRoom) {
    const created = await createRooms([{ name: targetRoomName }], source);
    targetRoom = created[0];
  }

  // 2. Ensure target hierarchy exists
  const cleanSegments = targetLocationSegments.filter(s => s && s.toLowerCase() !== targetRoom!.name.toLowerCase());
  const { locationNodeIds, locationPath } = await findOrCreateLocationPath(
    targetRoom.id,
    targetRoom.name,
    cleanSegments
  );

  const oldLocationPath = [...item.locationPath];
  const now = new Date().toISOString();

  // Save previous location for history / undo
  item.previousRoomId = item.roomId || undefined;
  item.previousLocationPath = oldLocationPath.length > 0 ? [...oldLocationPath] : undefined;

  // IMPORTANT: Do NOT overwrite permanentLocationPath on normal moves!
  // If the item had no permanent location set previously and was already at a place, preserve old place as permanent home.
  if (!item.permanentLocationPath || item.permanentLocationPath.length === 0) {
    if (oldLocationPath.length > 0 && item.roomId) {
      item.permanentRoomId = item.roomId;
      item.permanentLocationPath = [...oldLocationPath];
    } else {
      // First placement of an unplaced item: set as permanent home
      item.permanentRoomId = targetRoom.id;
      item.permanentLocationPath = [...locationPath];
    }
  }

  item.roomId = targetRoom.id;
  item.locationNodeIds = locationNodeIds;
  item.locationPath = locationPath;
  item.currentLocationPath = [...locationPath];
  item.isTemporary = Boolean(isTemporary);
  item.status = getItemStatus(item);
  item.lastMovedAt = now;
  item.updatedAt = now;

  // Record history
  db.history.unshift({
    id: `hist_${crypto.randomUUID()}`,
    itemId: item.id,
    itemName: item.name,
    changeType: isTemporary ? 'TEMPORARY_MOVE' : 'MOVED',
    oldLocationPath: oldLocationPath.length > 0 ? oldLocationPath : undefined,
    newLocationPath: locationPath,
    timestamp: now,
    source,
    details: `${isTemporary ? 'Temporarily moved' : 'Moved'} ${item.name} from ${oldLocationPath.join(' → ') || 'Unplaced'} to ${locationPath.join(' → ')}${item.status === 'CHANGED_LOCATION' ? ' (Away from Permanent Home)' : ''}`,
    reversible: true,
    isSensitive: item.sensitivity === 'SENSITIVE'
  });

  await persistDatabase();
  return item;
}

export async function setPermanentLocation(
  itemId: string,
  targetRoomName: string,
  targetLocationSegments: string[] = [],
  alsoMoveCurrent = false,
  source: ChangeSource = 'MANUAL'
): Promise<Item> {
  const db = getDatabase();
  const item = db.items.find(i => i.id === itemId);
  if (!item) {
    throw new Error(`Item with ID ${itemId} not found.`);
  }

  // 1. Ensure target room exists
  let targetRoom = findRoom(targetRoomName);
  if (!targetRoom) {
    const created = await createRooms([{ name: targetRoomName }], source);
    targetRoom = created[0];
  }

  // 2. Ensure target hierarchy exists
  const cleanSegments = targetLocationSegments.filter(s => s && s.toLowerCase() !== targetRoom!.name.toLowerCase());
  const { locationNodeIds, locationPath } = await findOrCreateLocationPath(
    targetRoom.id,
    targetRoom.name,
    cleanSegments
  );

  const oldPermPath = item.permanentLocationPath ? [...item.permanentLocationPath] : [];
  const now = new Date().toISOString();

  item.permanentRoomId = targetRoom.id;
  item.permanentLocationNodeIds = locationNodeIds;
  item.permanentLocationPath = [...locationPath];
  item.updatedAt = now;

  // If alsoMoveCurrent is requested or if the item was UNPLACED, update current location too
  if (alsoMoveCurrent || item.status === 'UNPLACED' || !item.roomId || item.locationPath.length === 0) {
    item.roomId = targetRoom.id;
    item.locationNodeIds = locationNodeIds;
    item.locationPath = [...locationPath];
    item.currentLocationPath = [...locationPath];
    item.isTemporary = false;
    item.lastPlacedAt = now;
    item.lastMovedAt = now;
  }

  item.status = getItemStatus(item);

  // Record history
  db.history.unshift({
    id: `hist_${crypto.randomUUID()}`,
    itemId: item.id,
    itemName: item.name,
    changeType: 'SET_PERMANENT_LOCATION',
    oldLocationPath: oldPermPath.length > 0 ? oldPermPath : undefined,
    newLocationPath: locationPath,
    timestamp: now,
    source,
    details: `Updated permanent home of ${item.name} to ${locationPath.join(' → ')}${alsoMoveCurrent ? ' (and moved present item there)' : ''}`,
    isSensitive: item.sensitivity === 'SENSITIVE'
  });

  await persistDatabase();
  return item;
}

export async function restoreItemLocation(itemId: string, source: ChangeSource = 'MANUAL'): Promise<Item> {
  const db = getDatabase();
  const item = db.items.find(i => i.id === itemId);
  if (!item) {
    throw new Error(`Item with ID ${itemId} not found.`);
  }

  if (!item.permanentLocationPath || item.permanentLocationPath.length === 0) {
    throw new Error(`No permanent home location recorded for ${item.name}`);
  }

  const oldLocationPath = [...item.locationPath];
  const targetRoomName = item.permanentLocationPath[0];
  const targetSegments = item.permanentLocationPath.slice(1);

  let targetRoom = findRoom(targetRoomName);
  if (!targetRoom) {
    const created = await createRooms([{ name: targetRoomName }], source);
    targetRoom = created[0];
  }

  const { locationNodeIds, locationPath } = await findOrCreateLocationPath(
    targetRoom.id,
    targetRoom.name,
    targetSegments
  );

  const now = new Date().toISOString();
  item.previousRoomId = item.roomId || undefined;
  item.previousLocationPath = oldLocationPath.length > 0 ? [...oldLocationPath] : undefined;

  item.roomId = targetRoom.id;
  item.locationNodeIds = locationNodeIds;
  item.locationPath = [...locationPath];
  item.currentLocationPath = [...locationPath];
  item.isTemporary = false;
  item.status = 'AT_HOME';
  item.lastPlacedAt = now;
  item.lastMovedAt = now;
  item.updatedAt = now;

  // Record history
  db.history.unshift({
    id: `hist_${crypto.randomUUID()}`,
    itemId: item.id,
    itemName: item.name,
    changeType: 'RESTORED',
    oldLocationPath: oldLocationPath.length > 0 ? oldLocationPath : undefined,
    newLocationPath: locationPath,
    timestamp: now,
    source,
    details: `Returned ${item.name} back to permanent home: ${locationPath.join(' → ')}`,
    reversible: true,
    isSensitive: item.sensitivity === 'SENSITIVE'
  });

  await persistDatabase();
  return item;
}

export async function returnAllMisplacedItems(source: ChangeSource = 'MANUAL'): Promise<{ count: number; restoredItems: Item[] }> {
  const db = getDatabase();
  const misplaced = db.items.filter(i => 
    (getItemStatus(i) === 'CHANGED_LOCATION' || getItemStatus(i) === 'TEMPORARY') &&
    i.permanentLocationPath && i.permanentLocationPath.length > 0
  );

  const restoredList: Item[] = [];
  for (const item of misplaced) {
    try {
      const res = await restoreItemLocation(item.id, source);
      restoredList.push(res);
    } catch (e) {
      console.error(`Failed to restore item ${item.name}:`, e);
    }
  }

  return {
    count: restoredList.length,
    restoredItems: restoredList
  };
}

export async function markItemUnplaced(itemId: string, source: ChangeSource = 'MANUAL'): Promise<Item> {
  const db = getDatabase();
  const item = db.items.find(i => i.id === itemId);
  if (!item) {
    throw new Error(`Item with ID ${itemId} not found.`);
  }

  const oldLocationPath = [...item.locationPath];
  const now = new Date().toISOString();

  item.previousRoomId = item.roomId || undefined;
  item.previousLocationPath = oldLocationPath.length > 0 ? [...oldLocationPath] : undefined;

  item.roomId = '';
  item.locationNodeIds = [];
  item.locationPath = [];
  item.currentLocationPath = [];
  item.isTemporary = false;
  item.status = 'UNPLACED';
  item.updatedAt = now;

  db.history.unshift({
    id: `hist_${crypto.randomUUID()}`,
    itemId: item.id,
    itemName: item.name,
    changeType: 'MARKED_UNPLACED',
    oldLocationPath: oldLocationPath.length > 0 ? oldLocationPath : undefined,
    timestamp: now,
    source,
    details: `Marked current location of ${item.name} as unknown / unplaced (Permanent Home: ${item.permanentLocationPath?.join(' → ') || 'None'})`,
    isSensitive: item.sensitivity === 'SENSITIVE'
  });

  await persistDatabase();
  return item;
}

export function getMisplacedItemsReport(includeSensitive = false): {
  totalItems: number;
  atHomeCount: number;
  changedLocationCount: number;
  temporaryCount: number;
  unplacedCount: number;
  organizationScore: number;
  misplacedItems: Array<{
    item: Item;
    status: ItemStatus;
    currentLocation: string;
    permanentHome: string;
    timeAwayDescription: string;
  }>;
} {
  const db = getDatabase();
  const visible = includeSensitive ? db.items : db.items.filter(i => i.sensitivity !== 'SENSITIVE');
  const summary = getHomeSummary(includeSensitive);

  const misplacedList: Array<{
    item: Item;
    status: ItemStatus;
    currentLocation: string;
    permanentHome: string;
    timeAwayDescription: string;
  }> = [];

  for (const item of visible) {
    const st = getItemStatus(item);
    if (st !== 'AT_HOME') {
      let timeAway = 'Recently';
      if (item.lastMovedAt) {
        const diffMs = Date.now() - new Date(item.lastMovedAt).getTime();
        const diffMins = Math.floor(diffMs / 60000);
        const diffHours = Math.floor(diffMins / 60);
        const diffDays = Math.floor(diffHours / 24);
        if (diffDays > 0) timeAway = `${diffDays} day${diffDays > 1 ? 's' : ''} ago`;
        else if (diffHours > 0) timeAway = `${diffHours} hour${diffHours > 1 ? 's' : ''} ago`;
        else if (diffMins > 0) timeAway = `${diffMins} min ago`;
        else timeAway = 'Just now';
      }

      misplacedList.push({
        item,
        status: st,
        currentLocation: item.locationPath.length > 0 ? item.locationPath.join(' → ') : 'Location Unknown (Unplaced)',
        permanentHome: item.permanentLocationPath?.join(' → ') || 'No permanent home assigned',
        timeAwayDescription: timeAway
      });
    }
  }

  // Sort by priority (HIGH first), then UNPLACED first, then longest moved
  misplacedList.sort((a, b) => {
    const pWeight = { HIGH: 3, NORMAL: 2, LOW: 1 };
    const aP = pWeight[a.item.priority || 'NORMAL'];
    const bP = pWeight[b.item.priority || 'NORMAL'];
    if (aP !== bP) return bP - aP;
    if (a.status === 'UNPLACED' && b.status !== 'UNPLACED') return -1;
    if (b.status === 'UNPLACED' && a.status !== 'UNPLACED') return 1;
    return 0;
  });

  return {
    totalItems: summary.itemCount,
    atHomeCount: summary.atHomeCount,
    changedLocationCount: summary.changedLocationCount,
    temporaryCount: summary.temporaryItemCount,
    unplacedCount: summary.unplacedItemCount,
    organizationScore: summary.organizationScore,
    misplacedItems: misplacedList
  };
}

export function getRoomOrganizationHealth(includeSensitive = false): Array<{
  roomId: string;
  roomName: string;
  expectedItemCount: number; // items whose permanent home is this room
  currentPresentCount: number; // items currently in this room
  itemsAwayCount: number; // permanent home here, but currently elsewhere
  unplacedCount: number; // permanent home here, but location unknown
  organizationScore: number;
  expectedItems: Item[];
  presentItems: Item[];
  awayItems: Item[];
}> {
  const db = getDatabase();
  const visible = includeSensitive ? db.items : db.items.filter(i => i.sensitivity !== 'SENSITIVE');

  return db.rooms.map(room => {
    // Items whose permanent home is this room
    const expected = visible.filter(i => 
      i.permanentRoomId === room.id || 
      (i.permanentLocationPath && i.permanentLocationPath[0]?.toLowerCase() === room.name.toLowerCase())
    );

    // Items currently residing in this room
    const present = visible.filter(i => i.roomId === room.id && i.locationPath.length > 0);

    // Items whose home is here, but are currently elsewhere
    const away = expected.filter(i => i.roomId !== room.id && i.roomId !== '' && i.locationPath.length > 0);

    // Items whose home is here, but are currently unplaced
    const unplaced = expected.filter(i => getItemStatus(i) === 'UNPLACED');

    const inPlace = expected.filter(i => getItemStatus(i) === 'AT_HOME');
    const score = expected.length > 0 ? Math.round((inPlace.length / expected.length) * 100) : 100;

    return {
      roomId: room.id,
      roomName: room.name,
      expectedItemCount: expected.length,
      currentPresentCount: present.length,
      itemsAwayCount: away.length,
      unplacedCount: unplaced.length,
      organizationScore: score,
      expectedItems: expected,
      presentItems: present,
      awayItems: away
    };
  });
}

export function getPermanentLocationMap(includeSensitive = false): Array<{
  roomId: string;
  roomName: string;
  spots: Array<{
    path: string;
    items: Array<{
      id: string;
      name: string;
      status: ItemStatus;
      currentLocation: string;
      isAway: boolean;
      priority?: ItemPriority;
    }>;
  }>;
}> {
  const db = getDatabase();
  const visible = includeSensitive ? db.items : db.items.filter(i => i.sensitivity !== 'SENSITIVE');

  return db.rooms.map(room => {
    const roomItems = visible.filter(i => 
      i.permanentRoomId === room.id || 
      (i.permanentLocationPath && i.permanentLocationPath[0]?.toLowerCase() === room.name.toLowerCase())
    );

    const spotMap = new Map<string, Array<{
      id: string;
      name: string;
      status: ItemStatus;
      currentLocation: string;
      isAway: boolean;
      priority?: ItemPriority;
    }>>();

    for (const item of roomItems) {
      const spotKey = item.permanentLocationPath && item.permanentLocationPath.length > 1
        ? item.permanentLocationPath.slice(1).join(' → ')
        : 'Main Area';

      const st = getItemStatus(item);
      const isAway = st !== 'AT_HOME';
      const curLoc = item.locationPath.length > 0 ? item.locationPath.join(' → ') : 'Unknown';

      if (!spotMap.has(spotKey)) {
        spotMap.set(spotKey, []);
      }
      spotMap.get(spotKey)!.push({
        id: item.id,
        name: item.name,
        status: st,
        currentLocation: curLoc,
        isAway,
        priority: item.priority
      });
    }

    const spots = Array.from(spotMap.entries()).map(([path, items]) => ({
      path,
      items
    }));

    return {
      roomId: room.id,
      roomName: room.name,
      spots
    };
  });
}

export async function updateItem(
  itemId: string, 
  updates: Partial<Item>, 
  source: ChangeSource = 'MANUAL'
): Promise<Item> {
  const db = getDatabase();
  const item = db.items.find(i => i.id === itemId);
  if (!item) {
    throw new Error(`Item with ID ${itemId} not found.`);
  }

  const oldName = item.name;
  if (updates.name && updates.name.trim()) {
    item.name = updates.name.trim();
    item.normalizedName = normalize(item.name);
  }
  if (updates.description !== undefined) item.description = updates.description;
  if (updates.aliases !== undefined) item.aliases = updates.aliases;
  if (updates.sensitivity !== undefined) item.sensitivity = updates.sensitivity;
  if (updates.quantity !== undefined) item.quantity = updates.quantity;
  if (updates.tags !== undefined) item.tags = updates.tags;

  item.updatedAt = new Date().toISOString();

  db.history.unshift({
    id: `hist_${crypto.randomUUID()}`,
    itemId: item.id,
    itemName: item.name,
    changeType: 'UPDATED',
    oldLocationPath: item.locationPath,
    newLocationPath: item.locationPath,
    timestamp: item.updatedAt,
    source,
    details: `Updated details for ${item.name}`,
    isSensitive: item.sensitivity === 'SENSITIVE'
  });

  await persistDatabase();
  return item;
}

export async function renameItem(
  itemId: string,
  newName: string,
  source: ChangeSource = 'MANUAL'
): Promise<{ item: Item; oldName: string; newName: string }> {
  const db = getDatabase();
  const item = db.items.find(i => i.id === itemId);
  if (!item) {
    throw new Error(`Item with ID ${itemId} not found.`);
  }

  const oldName = item.name;
  const cleanNewName = newName.trim();
  if (!cleanNewName) {
    throw new Error('New item name cannot be empty.');
  }

  item.name = cleanNewName;
  item.normalizedName = normalize(cleanNewName);
  item.updatedAt = new Date().toISOString();

  db.history.unshift({
    id: `hist_${crypto.randomUUID()}`,
    itemId: item.id,
    itemName: item.name,
    changeType: 'UPDATED',
    oldLocationPath: item.locationPath,
    newLocationPath: item.locationPath,
    timestamp: item.updatedAt,
    source,
    details: `Renamed item from "${oldName}" to "${cleanNewName}"`,
    isSensitive: item.sensitivity === 'SENSITIVE'
  });

  await persistDatabase();
  return { item, oldName, newName: cleanNewName };
}

export async function deleteItem(itemId: string, source: ChangeSource = 'MANUAL'): Promise<Item> {
  const db = getDatabase();
  const itemIndex = db.items.findIndex(i => i.id === itemId);
  if (itemIndex === -1) {
    throw new Error(`Item with ID ${itemId} not found.`);
  }

  const item = db.items[itemIndex];
  db.items.splice(itemIndex, 1);

  db.history.unshift({
    id: `hist_${crypto.randomUUID()}`,
    itemId: item.id,
    itemName: item.name,
    changeType: 'DELETED',
    oldLocationPath: item.locationPath,
    timestamp: new Date().toISOString(),
    source,
    details: `Deleted ${item.name} from ${item.locationPath.join(' → ')}`,
    isSensitive: item.sensitivity === 'SENSITIVE'
  });

  await persistDatabase();
  return item;
}

// ==========================================
// HISTORY & UNDO
// ==========================================

export function getItemHistory(itemId?: string, limit = 50, includeSensitive = false): HistoryRecord[] {
  const db = getDatabase();
  let pool = db.history;
  if (!includeSensitive) {
    pool = pool.filter(h => !h.isSensitive);
  }
  if (itemId) {
    return pool.filter(h => h.itemId === itemId).slice(0, limit);
  }
  return pool.slice(0, limit);
}

export async function undoLastAction(source: ChangeSource = 'MANUAL'): Promise<{ undoneRecord: HistoryRecord; message: string }> {
  const db = getDatabase();
  const candidateIndex = db.history.findIndex(h => h.reversible && (h.changeType === 'MOVED' || h.changeType === 'TEMPORARY_MOVE' || h.changeType === 'RESTORED'));
  
  if (candidateIndex === -1) {
    throw new Error('No reversible move action found to undo.');
  }

  const record = db.history[candidateIndex];
  const item = db.items.find(i => i.id === record.itemId);
  if (!item || !record.oldLocationPath || record.oldLocationPath.length === 0) {
    throw new Error(`Cannot undo: original item or previous location is no longer available.`);
  }

  const targetRoomName = record.oldLocationPath[0];
  const targetSegments = record.oldLocationPath.slice(1);

  let targetRoom = findRoom(targetRoomName);
  if (!targetRoom) {
    const created = await createRooms([{ name: targetRoomName }], source);
    targetRoom = created[0];
  }

  const { locationNodeIds, locationPath } = await findOrCreateLocationPath(
    targetRoom.id,
    targetRoom.name,
    targetSegments
  );

  const currentPath = [...item.locationPath];
  item.roomId = targetRoom.id;
  item.locationNodeIds = locationNodeIds;
  item.locationPath = locationPath;
  item.updatedAt = new Date().toISOString();
  item.lastMovedAt = item.updatedAt;

  // Mark record as no longer reversible
  record.reversible = false;

  // Add undo history record
  const undoHist: HistoryRecord = {
    id: `hist_${crypto.randomUUID()}`,
    itemId: item.id,
    itemName: item.name,
    changeType: 'MOVED',
    oldLocationPath: currentPath,
    newLocationPath: locationPath,
    timestamp: item.updatedAt,
    source,
    details: `Undid previous move: returned ${item.name} to ${locationPath.join(' → ')}`,
    isSensitive: item.sensitivity === 'SENSITIVE'
  };
  db.history.unshift(undoHist);

  await persistDatabase();
  return {
    undoneRecord: record,
    message: `Reversed action: moved ${item.name} back to ${locationPath.join(' → ')}`
  };
}

// ==========================================
// QR CODE MANAGEMENT
// ==========================================

export async function generateRoomQR(roomId: string): Promise<QRCodeRecord> {
  const db = getDatabase();
  const room = db.rooms.find(r => r.id === roomId);
  if (!room) {
    throw new Error(`Room with ID ${roomId} not found.`);
  }

  // Check if active QR already exists for this room
  let existing = db.qrCodes.find(q => q.roomId === roomId && !q.isRevoked);
  if (existing) {
    return existing;
  }

  // Create cryptographically secure random public token (32 bytes hex)
  const token = crypto.randomBytes(24).toString('hex');
  const qrRecord: QRCodeRecord = {
    id: `qr_${crypto.randomUUID()}`,
    roomId: room.id,
    roomName: room.name,
    token,
    createdAt: new Date().toISOString(),
    isRevoked: false,
    accessCount: 0
  };

  db.qrCodes.push(qrRecord);
  await persistDatabase();
  return qrRecord;
}

export async function revokeRoomQR(tokenOrRoomId: string): Promise<QRCodeRecord> {
  const db = getDatabase();
  const qr = db.qrCodes.find(q => (q.token === tokenOrRoomId || q.roomId === tokenOrRoomId) && !q.isRevoked);
  if (!qr) {
    throw new Error('Active QR code not found.');
  }

  qr.isRevoked = true;
  qr.revokedAt = new Date().toISOString();
  await persistDatabase();
  return qr;
}

export async function regenerateRoomQR(roomId: string): Promise<QRCodeRecord> {
  const db = getDatabase();
  // Revoke existing
  const existing = db.qrCodes.filter(q => q.roomId === roomId && !q.isRevoked);
  for (const q of existing) {
    q.isRevoked = true;
    q.revokedAt = new Date().toISOString();
  }

  // Generate new
  return await generateRoomQR(roomId);
}

export function getPublicRoomDataByToken(token: string): { 
  valid: boolean; 
  room?: Room; 
  items?: Item[]; 
  locations?: LocationNode[];
  qrRecord?: QRCodeRecord; 
  error?: string 
} {
  const db = getDatabase();
  const qr = db.qrCodes.find(q => q.token === token);
  if (!qr) {
    return { valid: false, error: 'QR Code not found or invalid.' };
  }
  if (qr.isRevoked) {
    return { valid: false, error: 'This QR code has been revoked by the home owner.' };
  }

  const room = db.rooms.find(r => r.id === qr.roomId);
  if (!room) {
    return { valid: false, error: 'Room no longer exists in home memory.' };
  }

  // Public inventory: ONLY normal items (never leak SENSITIVE items to public QR viewers)
  const items = db.items
    .filter(i => i.roomId === room.id && i.sensitivity !== 'SENSITIVE')
    .map(i => ({ ...i })); // clone

  const locations = db.locations.filter(l => l.roomId === room.id);

  // Increment view count
  qr.accessCount = (qr.accessCount || 0) + 1;
  persistDatabase();

  return {
    valid: true,
    room,
    items,
    locations,
    qrRecord: qr
  };
}

export function getPublicItemData(itemId: string): {
  valid: boolean;
  item?: Item;
  room?: Room;
  error?: string;
} {
  const db = getDatabase();
  const item = db.items.find(i => i.id === itemId);
  if (!item) {
    return { valid: false, error: 'Item not found in household inventory.' };
  }
  if (item.sensitivity === 'SENSITIVE') {
    return { valid: false, error: 'This item is protected in the secure vault and cannot be viewed publicly.' };
  }
  const room = db.rooms.find(r => r.id === item.roomId);
  return {
    valid: true,
    item: { ...item },
    room
  };
}

// Reset database for development / settings wipe
export async function resetDatabase(): Promise<HomeDatabaseSchema> {
  inMemoryDb = getEmptyDatabase();
  await persistDatabase();
  return inMemoryDb;
}

// ==========================================
// DATABASE EXPORT & IMPORT (BACKUP & RECOVERY)
// ==========================================

export function exportFullDatabase(includeSensitive = true): HomeDatabaseSchema {
  const db = getDatabase();
  const now = new Date().toISOString();

  const exported: HomeDatabaseSchema = {
    version: db.version || 1,
    homeName: db.homeName || "My Home",
    rooms: db.rooms.map(r => ({ ...r })),
    locations: db.locations.map(l => ({ ...l })),
    items: (includeSensitive ? db.items : db.items.filter(i => i.sensitivity !== 'SENSITIVE')).map(i => ({ ...i })),
    history: (includeSensitive ? db.history : db.history.filter(h => !h.isSensitive)).map(h => ({ ...h })),
    qrCodes: db.qrCodes.map(q => ({ ...q })),
    securityConfig: {
      isConfigured: db.securityConfig?.isConfigured || false,
      lockTimeoutMinutes: db.securityConfig?.lockTimeoutMinutes || 5,
      updatedAt: db.securityConfig?.updatedAt || now
    },
    createdAt: db.createdAt || now,
    updatedAt: now
  };

  return exported;
}

export interface ImportStats {
  rooms: number;
  items: number;
  locations: number;
  history: number;
  qrCodes: number;
  overwritten: boolean;
  mode: 'REPLACE' | 'MERGE';
}

export async function importDatabase(
  importedData: any,
  mode: 'REPLACE' | 'MERGE' = 'REPLACE',
  source: ChangeSource = 'MANUAL'
): Promise<{ success: boolean; stats: ImportStats; message: string }> {
  if (!importedData || typeof importedData !== 'object') {
    throw new Error('Invalid backup file: Payload must be a valid JSON object.');
  }

  // Basic validation
  if (!Array.isArray(importedData.rooms) && !Array.isArray(importedData.items)) {
    throw new Error('Invalid backup file: Missing rooms or items collections.');
  }

  const now = new Date().toISOString();
  const currentDb = getDatabase();

  // Sanitize and validate imported rooms
  const rawRooms: any[] = Array.isArray(importedData.rooms) ? importedData.rooms : [];
  const validRooms: Room[] = rawRooms.map((r, idx) => ({
    id: typeof r.id === 'string' && r.id ? r.id : `room_${crypto.randomUUID()}`,
    name: typeof r.name === 'string' && r.name.trim() ? r.name.trim() : `Imported Room ${idx + 1}`,
    normalizedName: typeof r.normalizedName === 'string' && r.normalizedName ? r.normalizedName : normalize(r.name || `Imported Room ${idx + 1}`),
    description: typeof r.description === 'string' ? r.description : '',
    icon: typeof r.icon === 'string' ? r.icon : 'home',
    color: typeof r.color === 'string' ? r.color : '#2D5A43',
    createdAt: r.createdAt || now,
    updatedAt: r.updatedAt || now
  }));

  // Sanitize and validate imported locations
  const rawLocations: any[] = Array.isArray(importedData.locations) ? importedData.locations : [];
  const validLocations: LocationNode[] = rawLocations.map(l => ({
    id: typeof l.id === 'string' && l.id ? l.id : `loc_${crypto.randomUUID()}`,
    roomId: typeof l.roomId === 'string' ? l.roomId : (validRooms[0]?.id || 'unknown_room'),
    parentId: typeof l.parentId === 'string' ? l.parentId : null,
    name: typeof l.name === 'string' ? l.name : 'Storage',
    normalizedName: typeof l.normalizedName === 'string' ? l.normalizedName : normalize(l.name || 'Storage'),
    type: l.type || 'storage',
    path: Array.isArray(l.path) ? l.path : [l.name || 'Storage'],
    createdAt: l.createdAt || now,
    updatedAt: l.updatedAt || now
  }));

  // Sanitize and validate imported items
  const rawItems: any[] = Array.isArray(importedData.items) ? importedData.items : [];
  const validItems: Item[] = rawItems.map((it, idx) => {
    const itemName = typeof it.name === 'string' && it.name.trim() ? it.name.trim() : `Imported Item ${idx + 1}`;
    const itemRoomId = typeof it.roomId === 'string' ? it.roomId : (validRooms[0]?.id || 'unknown_room');
    const path = Array.isArray(it.locationPath) && it.locationPath.length > 0 ? it.locationPath : ['Home', itemName];
    
    return {
      id: typeof it.id === 'string' && it.id ? it.id : `item_${crypto.randomUUID()}`,
      name: itemName,
      normalizedName: typeof it.normalizedName === 'string' && it.normalizedName ? it.normalizedName : normalize(itemName),
      aliases: Array.isArray(it.aliases) ? it.aliases.filter((a: any) => typeof a === 'string') : [],
      description: typeof it.description === 'string' ? it.description : '',
      roomId: itemRoomId,
      locationNodeIds: Array.isArray(it.locationNodeIds) ? it.locationNodeIds : [],
      locationPath: path,
      isTemporary: Boolean(it.isTemporary),
      permanentRoomId: typeof it.permanentRoomId === 'string' ? it.permanentRoomId : itemRoomId,
      permanentLocationPath: Array.isArray(it.permanentLocationPath) ? it.permanentLocationPath : [...path],
      previousRoomId: typeof it.previousRoomId === 'string' ? it.previousRoomId : undefined,
      previousLocationPath: Array.isArray(it.previousLocationPath) ? it.previousLocationPath : undefined,
      sensitivity: it.sensitivity === 'SENSITIVE' ? 'SENSITIVE' : 'NORMAL',
      quantity: typeof it.quantity === 'number' ? it.quantity : 1,
      tags: Array.isArray(it.tags) ? it.tags.filter((t: any) => typeof t === 'string') : [],
      createdAt: it.createdAt || now,
      updatedAt: it.updatedAt || now,
      lastMovedAt: it.lastMovedAt || now,
      createdBy: it.createdBy || source
    };
  });

  // Sanitize QR codes
  const rawQRs: any[] = Array.isArray(importedData.qrCodes) ? importedData.qrCodes : [];
  const validQRs: QRCodeRecord[] = rawQRs.map(q => ({
    id: typeof q.id === 'string' && q.id ? q.id : `qr_${crypto.randomUUID()}`,
    roomId: typeof q.roomId === 'string' ? q.roomId : '',
    roomName: typeof q.roomName === 'string' ? q.roomName : 'Room',
    token: typeof q.token === 'string' ? q.token : crypto.randomBytes(24).toString('hex'),
    createdAt: q.createdAt || now,
    isRevoked: Boolean(q.isRevoked),
    revokedAt: q.revokedAt,
    accessCount: typeof q.accessCount === 'number' ? q.accessCount : 0
  }));

  // Sanitize History records
  const rawHistory: any[] = Array.isArray(importedData.history) ? importedData.history : [];
  const validHistory: HistoryRecord[] = rawHistory.map(h => ({
    id: typeof h.id === 'string' && h.id ? h.id : `hist_${crypto.randomUUID()}`,
    itemId: typeof h.itemId === 'string' ? h.itemId : '',
    itemName: typeof h.itemName === 'string' ? h.itemName : 'Item',
    changeType: h.changeType || 'UPDATED',
    oldLocationPath: Array.isArray(h.oldLocationPath) ? h.oldLocationPath : undefined,
    newLocationPath: Array.isArray(h.newLocationPath) ? h.newLocationPath : undefined,
    timestamp: h.timestamp || now,
    source: h.source || source,
    details: typeof h.details === 'string' ? h.details : 'Imported history event',
    reversible: Boolean(h.reversible),
    isSensitive: Boolean(h.isSensitive)
  }));

  let finalRooms: Room[] = [];
  let finalLocations: LocationNode[] = [];
  let finalItems: Item[] = [];
  let finalQRs: QRCodeRecord[] = [];
  let finalHistory: HistoryRecord[] = [];

  if (mode === 'REPLACE') {
    finalRooms = validRooms;
    finalLocations = validLocations;
    finalItems = validItems;
    finalQRs = validQRs;
    finalHistory = validHistory;

    // Log recovery action
    finalHistory.unshift({
      id: `hist_${crypto.randomUUID()}`,
      itemId: 'system_backup',
      itemName: 'Database Backup',
      changeType: 'RESTORED',
      timestamp: now,
      source,
      details: `Database completely restored from backup (${validRooms.length} rooms, ${validItems.length} items).`
    });

    inMemoryDb = {
      version: typeof importedData.version === 'number' ? importedData.version : 1,
      homeName: typeof importedData.homeName === 'string' ? importedData.homeName : "My Home",
      rooms: finalRooms,
      locations: finalLocations,
      items: finalItems,
      history: finalHistory,
      qrCodes: finalQRs,
      securityConfig: {
        isConfigured: Boolean(importedData.securityConfig?.isConfigured ?? currentDb.securityConfig?.isConfigured),
        lockTimeoutMinutes: importedData.securityConfig?.lockTimeoutMinutes || currentDb.securityConfig?.lockTimeoutMinutes || 5,
        updatedAt: now
      },
      createdAt: importedData.createdAt || currentDb.createdAt || now,
      updatedAt: now
    };
  } else {
    // MERGE MODE
    // 1. Rooms: add if not exists by ID and by normalized name
    finalRooms = [...currentDb.rooms];
    for (const r of validRooms) {
      if (!finalRooms.some(x => x.id === r.id || x.normalizedName === r.normalizedName)) {
        finalRooms.push(r);
      }
    }

    // 2. Locations: add if not exists by ID and path
    finalLocations = [...currentDb.locations];
    for (const loc of validLocations) {
      if (!finalLocations.some(l => l.id === loc.id || (l.roomId === loc.roomId && l.normalizedName === loc.normalizedName))) {
        finalLocations.push(loc);
      }
    }

    // 3. Items: add if not exists by ID or by normalized name + roomId
    finalItems = [...currentDb.items];
    for (const it of validItems) {
      if (!finalItems.some(i => i.id === it.id || (i.roomId === it.roomId && i.normalizedName === it.normalizedName))) {
        finalItems.push(it);
      }
    }

    // 4. QR Codes: add non-duplicate tokens
    finalQRs = [...currentDb.qrCodes];
    for (const q of validQRs) {
      if (!finalQRs.some(existing => existing.token === q.token || (existing.roomId === q.roomId && !existing.isRevoked))) {
        finalQRs.push(q);
      }
    }

    // 5. History: merge non-duplicate history IDs
    finalHistory = [...currentDb.history];
    for (const h of validHistory) {
      if (!finalHistory.some(existing => existing.id === h.id)) {
        finalHistory.push(h);
      }
    }

    finalHistory.unshift({
      id: `hist_${crypto.randomUUID()}`,
      itemId: 'system_backup',
      itemName: 'Database Backup',
      changeType: 'UPDATED',
      timestamp: now,
      source,
      details: `Database merged with backup file (${validRooms.length} imported rooms, ${validItems.length} imported items).`
    });

    inMemoryDb = {
      ...currentDb,
      rooms: finalRooms,
      locations: finalLocations,
      items: finalItems,
      history: finalHistory,
      qrCodes: finalQRs,
      updatedAt: now
    };
  }

  await persistDatabase();

  const stats: ImportStats = {
    rooms: finalRooms.length,
    items: finalItems.length,
    locations: finalLocations.length,
    history: finalHistory.length,
    qrCodes: finalQRs.length,
    overwritten: mode === 'REPLACE',
    mode
  };

  return {
    success: true,
    stats,
    message: mode === 'REPLACE' 
      ? `Database fully restored from backup with ${finalRooms.length} rooms and ${finalItems.length} items.`
      : `Database merged with backup: now contains ${finalRooms.length} rooms and ${finalItems.length} items.`
  };
}


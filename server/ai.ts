/**
 * Smart Home Memory - AI Assistant & Natural Language Engine
 * Powered by Gemini 3.7 / 2.5 Flash with direct, zero-hallucination database operations.
 * Fully supports natural conversational commands in English, Hindi (हिन्दी), and Hinglish.
 */

import { GoogleGenAI, Type, FunctionDeclaration, Modality } from '@google/genai';
import * as db from './db.js';
import * as security from './security.js';
import { AssistantResponse, ChangeSource, Item } from '../src/types.js';

let genAIClient: GoogleGenAI | null = null;

function getAIClient(): GoogleGenAI {
  if (!genAIClient) {
    const apiKey = process.env.GEMINI_API_KEY || '';
    genAIClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        }
      }
    });
  }
  return genAIClient;
}

// ==========================================
// GEMINI TOOL / FUNCTION DECLARATIONS
// ==========================================

const createRoomsTool: FunctionDeclaration = {
  name: 'create_rooms',
  description: 'Create or register new room spaces in the home (e.g. "Create room Kitchen", "Add Balcony and Guest Room", "Humare ghar me 3 rooms hain: Bedroom, Hall, Kitchen"). Do NOT use this tool if the user is storing or placing specific items.',
  parameters: {
    type: Type.OBJECT,
    properties: {
      rooms: {
        type: Type.ARRAY,
        description: 'List of room objects to create',
        items: {
          type: Type.OBJECT,
          properties: {
            name: { type: Type.STRING, description: 'Name of the room (e.g. Bedroom, Kitchen, Living Room)' },
            description: { type: Type.STRING, description: 'Optional description or notes about the room' }
          },
          required: ['name']
        }
      }
    },
    required: ['rooms']
  }
};

const addLocationsAndItemsTool: FunctionDeclaration = {
  name: 'add_locations_and_items',
  description: 'Add, store, or place items in a room and optional nested storage hierarchy (e.g. "Add screwdriver in bedroom drawer 2", "Kitchen me chai patti add karo", "Put 2 tables and 4 chairs in living room"). Automatically creates room and hierarchy if not present.',
  parameters: {
    type: Type.OBJECT,
    properties: {
      roomName: { type: Type.STRING, description: 'Name of the room (e.g. Bedroom, Kitchen, Living Room)' },
      locationHierarchy: {
        type: Type.ARRAY,
        description: 'Ordered path of storage areas from top to bottom (e.g. ["Left Almira", "Drawer 2", "Plastic Box"])',
        items: { type: Type.STRING }
      },
      items: {
        type: Type.ARRAY,
        description: 'List of items to add',
        items: {
          type: Type.OBJECT,
          properties: {
            name: { type: Type.STRING, description: 'Name of the item (e.g. Screwdriver, Fast Charger, Chai Patti, Hammer)' },
            description: { type: Type.STRING, description: 'Optional details, brand, color, or attributes' },
            aliases: { 
              type: Type.ARRAY, 
              items: { type: Type.STRING },
              description: 'Alternative names or synonyms (e.g. ["पेचकश", "tester"])'
            },
            quantity: { type: Type.NUMBER, description: 'Quantity count (defaults to 1)' },
            sensitivity: { 
              type: Type.STRING, 
              enum: ['NORMAL', 'SENSITIVE'], 
              description: 'Mark SENSITIVE if item is gold, silver, jewellery, cash, property papers, etc.' 
            }
          },
          required: ['name']
        }
      }
    },
    required: ['roomName', 'items']
  }
};

const searchAndFindItemTool: FunctionDeclaration = {
  name: 'search_and_find_item',
  description: 'Find where an item is located in the home. Returns current room, exact storage path, permanent location, and whether it is temporarily moved (e.g. "Where is my screwdriver?", "Keys kidhar hain?", "Find my charger").',
  parameters: {
    type: Type.OBJECT,
    properties: {
      query: { type: Type.STRING, description: 'Item name, alias, or search keyword (e.g. "screwdriver", "keys", "charger")' },
      roomName: { type: Type.STRING, description: 'Optional room name to filter search' }
    },
    required: ['query']
  }
};

const moveItemLocationTool: FunctionDeclaration = {
  name: 'move_item_location',
  description: 'Move an item to a new room or storage location. Can be permanent or temporary (e.g. "Move screwdriver to kitchen cabinet", "Screwdriver temporarily balcony me rakh diya", "Shift table to dining room").',
  parameters: {
    type: Type.OBJECT,
    properties: {
      itemName: { type: Type.STRING, description: 'Name of the item to move' },
      targetRoomName: { type: Type.STRING, description: 'Destination room name' },
      targetLocationHierarchy: {
        type: Type.ARRAY,
        description: 'Destination storage hierarchy path (e.g. ["Cabinet 2", "Upper Shelf"])',
        items: { type: Type.STRING }
      },
      isTemporary: { 
        type: Type.BOOLEAN, 
        description: 'True if moved temporarily (e.g. "temporarily", "kuch der ke liye", "temporary rakha hai")' 
      }
    },
    required: ['itemName', 'targetRoomName']
  }
};

const restoreItemToOriginalTool: FunctionDeclaration = {
  name: 'restore_item_to_original',
  description: 'Restore a temporarily moved item back to its permanent original location (e.g. "Restore screwdriver", "Screwdriver ko wapas original jagah rakh do").',
  parameters: {
    type: Type.OBJECT,
    properties: {
      itemName: { type: Type.STRING, description: 'Name of the item to restore' }
    },
    required: ['itemName']
  }
};

const getRoomInventoryTool: FunctionDeclaration = {
  name: 'get_room_inventory',
  description: 'Get a list of all items and storage containers inside a specific room (e.g. "What is in the Kitchen?", "Master bedroom me kya saman hai?").',
  parameters: {
    type: Type.OBJECT,
    properties: {
      roomName: { type: Type.STRING, description: 'Name of the room (e.g. Kitchen, Bedroom)' }
    },
    required: ['roomName']
  }
};

const deleteItemsTool: FunctionDeclaration = {
  name: 'delete_items',
  description: 'Delete or remove an item or room from the database (e.g. "Delete broken chair from balcony", "Remove kitchen").',
  parameters: {
    type: Type.OBJECT,
    properties: {
      itemName: { type: Type.STRING, description: 'Name of item to delete' },
      roomName: { type: Type.STRING, description: 'Name of room to delete if deleting a room' }
    }
  }
};

const checkItemCountTool: FunctionDeclaration = {
  name: 'check_item_count',
  description: 'Count items in the home or within a specific room (e.g. "How many chairs do I have?", "Ghar me kitne screwdrivers hain?").',
  parameters: {
    type: Type.OBJECT,
    properties: {
      query: { type: Type.STRING, description: 'Item name or keyword to count' },
      roomName: { type: Type.STRING, description: 'Optional room name filter' }
    },
    required: ['query']
  }
};

const getItemHistoryTool: FunctionDeclaration = {
  name: 'get_item_history',
  description: 'Show movement and relocation audit history for an item (e.g. "Where has the screwdriver been moved recently?", "Show history of keys").',
  parameters: {
    type: Type.OBJECT,
    properties: {
      itemName: { type: Type.STRING, description: 'Name of the item' }
    },
    required: ['itemName']
  }
};

const renameEntityTool: FunctionDeclaration = {
  name: 'rename_entity',
  description: 'Rename an existing room or item in the database (e.g. "Rename Wooden Box to Tool Box", "Bedroom ka naam Master Bedroom kar do", "Kitchen wali sugar ko Kitchen Sugar kar do").',
  parameters: {
    type: Type.OBJECT,
    properties: {
      entityType: { type: Type.STRING, enum: ['ROOM', 'ITEM'], description: 'Whether renaming a room or an item' },
      oldName: { type: Type.STRING, description: 'Current name' },
      newName: { type: Type.STRING, description: 'New name' },
      roomName: { type: Type.STRING, description: 'Optional room name to target specific item when multiple items have the same name in different rooms (e.g. "Kitchen" vs "Dining Room")' },
      itemId: { type: Type.STRING, description: 'Optional specific item ID if known' }
    },
    required: ['entityType', 'oldName', 'newName']
  }
};

const ALL_TOOLS = [{
  functionDeclarations: [
    createRoomsTool,
    addLocationsAndItemsTool,
    searchAndFindItemTool,
    moveItemLocationTool,
    restoreItemToOriginalTool,
    getRoomInventoryTool,
    deleteItemsTool,
    checkItemCountTool,
    getItemHistoryTool,
    renameEntityTool
  ]
}];

const MUTATION_TOOLS = new Set([
  'create_rooms',
  'add_locations_and_items',
  'move_item_location',
  'restore_item_to_original',
  'delete_items',
  'rename_entity'
]);

// ==========================================
// DATABASE TOOL EXECUTION LOGIC
// ==========================================

export async function executeToolCall(
  toolName: string,
  args: any,
  source: ChangeSource = 'VOICE',
  isSecure = false
): Promise<{ result: any; requiresSecurityUnlock?: boolean }> {
  try {
    switch (toolName) {
      case 'create_rooms': {
        const rawRooms = args?.rooms || [];
        if (rawRooms.length === 0) {
          return { result: { success: false, message: 'No rooms specified to create.' } };
        }
        const created = await db.createRooms(rawRooms, source);
        const names = created.map(r => r.name).join(', ');
        return {
          result: {
            success: true,
            createdRooms: created,
            message: `Created room(s): ${names}.`
          }
        };
      }

      case 'add_locations_and_items': {
        const roomName = args?.roomName?.trim();
        const hierarchy = args?.locationHierarchy || [];
        const rawItems = args?.items || [];

        if (!roomName || rawItems.length === 0) {
          return { result: { success: false, message: 'Room name and at least one item are required.' } };
        }

        // Check for sensitive items when secure area is locked
        const hasSensitive = rawItems.some((i: any) => 
          i.sensitivity === 'SENSITIVE' || 
          security.isSensitiveText(i.name) ||
          security.isSensitiveText(i.description || '')
        );

        if (hasSensitive && !isSecure) {
          return {
            requiresSecurityUnlock: true,
            result: {
              success: false,
              securityRequired: true,
              message: 'This operation involves sensitive assets. Please unlock the Secure Area with your PIN.'
            }
          };
        }

        const itemsToAdd = rawItems.map((it: any) => ({
          name: it.name?.trim(),
          roomName,
          locationPath: hierarchy,
          description: it.description || '',
          aliases: it.aliases || [],
          quantity: it.quantity || 1,
          sensitivity: (it.sensitivity === 'SENSITIVE' || security.isSensitiveText(it.name)) ? 'SENSITIVE' as const : 'NORMAL' as const
        }));

        const createdItems = await db.createMultipleItems(itemsToAdd, source);
        const itemNames = createdItems.map(i => `${i.name}${i.quantity && i.quantity > 1 ? ` (x${i.quantity})` : ''}`).join(', ');
        const fullLocation = [roomName, ...hierarchy].join(' → ');

        return {
          result: {
            success: true,
            createdItems,
            message: `Added ${itemNames} to ${fullLocation}.`
          }
        };
      }

      case 'search_and_find_item': {
        const query = args?.query?.trim();
        const roomFilter = args?.roomName ? db.findRoom(args.roomName)?.id : undefined;

        if (!query) {
          return { result: { success: false, message: 'Please provide an item name or keyword to search.' } };
        }

        const exactMatch = db.findItemByNameOrAlias(query, isSecure, roomFilter);
        let items: any[] = [];

        if (exactMatch.allExact && exactMatch.allExact.length > 0) {
          items = exactMatch.allExact;
        } else if (exactMatch.exact) {
          items = [exactMatch.exact];
        } else if (exactMatch.candidates.length > 0) {
          items = exactMatch.candidates;
        } else {
          items = db.searchItems(query, isSecure, roomFilter);
        }

        if (items.length === 0) {
          return {
            result: {
              success: true,
              found: false,
              items: [],
              message: `Could not find any item matching "${query}" in the house inventory.`
            }
          };
        }

        const itemSummaries = items.map(item => {
          const loc = item.locationPath?.join(' → ') || 'Unplaced';
          const perm = item.permanentLocationPath?.join(' → ') || loc;
          const isTemp = item.isTemporary;
          const status = item.status;
          const roomObj = db.getDatabase().rooms.find(r => r.id === item.roomId);
          const roomName = roomObj?.name || (item.locationPath?.[0]) || 'Home';
          
          let desc = `${item.name} is in ${loc}`;
          if (isTemp) {
            desc += ` (Temporarily kept here, permanent home is ${perm})`;
          } else if (status === 'CHANGED_LOCATION') {
            desc += ` (Moved from permanent home ${perm})`;
          }
          return {
            id: item.id,
            name: item.name,
            roomName,
            location: loc,
            locationPath: item.locationPath || [],
            permanentLocation: perm,
            status,
            isTemporary: isTemp,
            quantity: item.quantity || 1,
            summary: desc
          };
        });

        // Check if there are duplicate items with the same normalized name across distinct rooms or locations
        const nameGroups = new Map<string, typeof itemSummaries>();
        for (const it of itemSummaries) {
          const normName = db.normalize(it.name);
          const group = nameGroups.get(normName) || [];
          group.push(it);
          nameGroups.set(normName, group);
        }

        let multiRoomDuplicateGroup: typeof itemSummaries | null = null;
        for (const [_, group] of nameGroups.entries()) {
          const distinctRooms = new Set(group.map(g => g.roomName));
          if (group.length > 1 && distinctRooms.size > 1) {
            multiRoomDuplicateGroup = group;
            break;
          }
        }

        if (multiRoomDuplicateGroup) {
          const dupName = multiRoomDuplicateGroup[0].name;
          const roomNames = Array.from(new Set(multiRoomDuplicateGroup.map(g => g.roomName)));
          const roomListEn = roomNames.length === 2 ? `${roomNames[0]} and ${roomNames[1]}` : roomNames.join(', ');
          const roomListHi = roomNames.length === 2 ? `${roomNames[0]} aur ${roomNames[1]}` : roomNames.join(', ');
          
          const locDetails = multiRoomDuplicateGroup.map(g => `${g.roomName} (${g.location})`).join(' & ');
          const suggestions = multiRoomDuplicateGroup.map(g => `${g.roomName} ${g.name}`);
          const suggestionTextEn = suggestions.map(s => `'${s}'`).join(' and ');
          const suggestionTextHi = suggestions.map(s => `'${s}'`).join(' aur ');

          const messageEn = `${dupName} is currently placed in both ${roomListEn} [${locDetails}]. Having items with the same name in different rooms can cause confusion. Would you like me to rename them (e.g. ${suggestionTextEn})?`;
          const messageHi = `${dupName} abhi ${roomListHi} dono jagah rakhi hui hai [${locDetails}]. Dono jagah same name hone se confusion ho sakta hai, kya main inka naam kuch aur kar doon (jaise ${suggestionTextHi})?`;

          const renameSuggestions = multiRoomDuplicateGroup.map(g => ({
            id: g.id,
            currentName: g.name,
            suggestedName: `${g.roomName} ${g.name}`,
            room: g.roomName,
            location: g.location
          }));

          return {
            result: {
              success: true,
              found: true,
              hasMultipleSameName: true,
              duplicateItemName: dupName,
              duplicateRooms: roomNames,
              renameSuggestions,
              items: itemSummaries,
              message: messageEn,
              messageHi,
              spokenTextHi: messageHi,
              spokenTextEn: messageEn
            }
          };
        }

        return {
          result: {
            success: true,
            found: true,
            hasMultipleSameName: false,
            items: itemSummaries,
            message: itemSummaries.map(s => s.summary).join('. ')
          }
        };
      }

      case 'move_item_location': {
        const itemName = args?.itemName?.trim();
        const targetRoomName = args?.targetRoomName?.trim();
        const targetHierarchy = args?.targetLocationHierarchy || [];
        const isTemporary = Boolean(args?.isTemporary);

        if (!itemName || !targetRoomName) {
          return { result: { success: false, message: 'Item name and target room are required to move an item.' } };
        }

        const { exact, candidates } = db.findItemByNameOrAlias(itemName, isSecure);
        const itemToMove = exact || candidates[0];

        if (!itemToMove) {
          return {
            result: {
              success: false,
              message: `Item "${itemName}" was not found in the house inventory to move.`
            }
          };
        }

        if (itemToMove.sensitivity === 'SENSITIVE' && !isSecure) {
          return {
            requiresSecurityUnlock: true,
            result: {
              success: false,
              securityRequired: true,
              message: 'This item is in the Secure Area. Please unlock with your PIN first.'
            }
          };
        }

        const updated = await db.moveItem(itemToMove.id, targetRoomName, targetHierarchy, isTemporary, source);
        const newLoc = updated.locationPath.join(' → ');

        return {
          result: {
            success: true,
            item: updated,
            message: `${isTemporary ? 'Temporarily moved' : 'Moved'} ${updated.name} to ${newLoc}.`
          }
        };
      }

      case 'restore_item_to_original': {
        const itemName = args?.itemName?.trim();
        if (!itemName) {
          return { result: { success: false, message: 'Item name is required to restore.' } };
        }

        const { exact, candidates } = db.findItemByNameOrAlias(itemName, isSecure);
        const item = exact || candidates[0];

        if (!item) {
          return { result: { success: false, message: `Item "${itemName}" not found.` } };
        }

        const restored = await db.restoreItemLocation(item.id, source);
        return {
          result: {
            success: true,
            item: restored,
            message: `Restored ${restored.name} back to permanent location: ${restored.locationPath.join(' → ')}.`
          }
        };
      }

      case 'get_room_inventory': {
        const roomName = args?.roomName?.trim();
        if (!roomName) {
          return { result: { success: false, message: 'Room name is required.' } };
        }

        const room = db.findRoom(roomName);
        if (!room) {
          return {
            result: {
              success: true,
              found: false,
              message: `Room "${roomName}" does not exist yet.`
            }
          };
        }

        const allItems = db.searchItems('', isSecure, room.id);
        if (allItems.length === 0) {
          return {
            result: {
              success: true,
              room: room.name,
              itemCount: 0,
              message: `${room.name} currently has no items stored.`
            }
          };
        }

        const names = allItems.map(i => `${i.name} (at ${i.locationPath.slice(1).join(' → ') || 'main area'})`).join(', ');
        return {
          result: {
            success: true,
            room: room.name,
            itemCount: allItems.length,
            items: allItems.map(i => ({ id: i.id, name: i.name, path: i.locationPath })),
            message: `${room.name} has ${allItems.length} item(s): ${names}.`
          }
        };
      }

      case 'delete_items': {
        if (args?.roomName) {
          const room = db.findRoom(args.roomName);
          if (room) {
            const delRes = await db.deleteRoom(room.id, true, source);
            return {
              result: {
                success: true,
                message: `Deleted room ${room.name} and ${delRes.itemsDeleted} associated items.`
              }
            };
          }
        }

        if (args?.itemName) {
          const { exact, candidates } = db.findItemByNameOrAlias(args.itemName, isSecure);
          const item = exact || candidates[0];
          if (item) {
            await db.deleteItem(item.id, source);
            return {
              result: {
                success: true,
                message: `Deleted ${item.name} from the house inventory.`
              }
            };
          }
        }

        return { result: { success: false, message: 'Target item or room to delete was not found.' } };
      }

      case 'check_item_count': {
        const query = args?.query?.trim();
        const roomFilter = args?.roomName ? db.findRoom(args.roomName)?.id : undefined;
        const items = db.searchItems(query || '', isSecure, roomFilter);
        const totalQty = items.reduce((acc, curr) => acc + (curr.quantity || 1), 0);

        return {
          result: {
            success: true,
            count: totalQty,
            itemCount: items.length,
            message: `Found a total count of ${totalQty} for "${query}" across the house.`
          }
        };
      }

      case 'get_item_history': {
        const itemName = args?.itemName?.trim();
        const { exact, candidates } = db.findItemByNameOrAlias(itemName || '', isSecure);
        const item = exact || candidates[0];

        if (!item) {
          return { result: { success: false, message: `Item "${itemName}" not found.` } };
        }

        const history = db.getItemHistory(item.id, 20, isSecure);
        const historyDetails = history.map(h => `${h.changeType} on ${new Date(h.timestamp).toLocaleTimeString()}: ${h.details}`).slice(0, 5);

        return {
          result: {
            success: true,
            itemName: item.name,
            historyCount: history.length,
            recentSteps: historyDetails,
            message: `History for ${item.name}: ${historyDetails.join(' | ') || 'No movement logs yet.'}`
          }
        };
      }

      case 'rename_entity': {
        const { entityType, oldName, newName, roomName, itemId } = args;
        if (!oldName || !newName) {
          return { result: { success: false, message: 'Both current and new name are required.' } };
        }

        if (entityType === 'ROOM') {
          const room = db.findRoom(oldName);
          if (!room) return { result: { success: false, message: `Room "${oldName}" not found.` } };
          const updated = await db.renameRoom(room.id, newName, source);
          return { result: { success: true, message: `Renamed room "${oldName}" to "${updated?.name}".` } };
        } else {
          let itemToRename: Item | null = null;
          if (itemId) {
            itemToRename = db.getDatabase().items.find(i => i.id === itemId) || null;
          } else if (roomName) {
            const targetRoom = db.findRoom(roomName);
            const { candidates, allExact } = db.findItemByNameOrAlias(oldName, isSecure, targetRoom?.id);
            itemToRename = (allExact && allExact[0]) || candidates[0] || null;
          } else {
            const { exact, candidates, allExact } = db.findItemByNameOrAlias(oldName, isSecure);
            itemToRename = exact || (allExact && allExact[0]) || candidates[0] || null;
          }

          if (!itemToRename) return { result: { success: false, message: `Item "${oldName}" not found.` } };
          const updated = await db.renameItem(itemToRename.id, newName, source);
          const locStr = updated?.item?.locationPath?.join(' → ') || 'Home';
          return { 
            result: { 
              success: true, 
              item: updated?.item,
              message: `Renamed item "${oldName}" in ${locStr} to "${updated?.item?.name}".` 
            } 
          };
        }
      }

      default:
        return { result: { success: false, message: `Unknown tool "${toolName}".` } };
    }
  } catch (err: any) {
    console.error(`Error executing tool ${toolName}:`, err);
    return {
      result: {
        success: false,
        error: err.message,
        message: `Failed to execute ${toolName}: ${err.message}`
      }
    };
  }
}

// ==========================================
// PROMPT & CONTEXT GENERATION
// ==========================================

function buildSystemContext(isSecure = false, language: 'en' | 'hi' | 'hinglish' = 'en'): string {
  const database = db.getDatabase();
  const rooms = database.rooms.map(r => r.name);
  const items = database.items.filter(i => isSecure || i.sensitivity !== 'SENSITIVE');
  const sampleItems = items.slice(0, 30).map(i => `${i.name} in ${i.locationPath.join(' > ') || 'Unplaced'}${i.isTemporary ? ' [TEMPORARY]' : ''}`);

  return `You are "SMART HOME MEMORY AI", an intelligent home organization assistant.
Your job is to manage the physical home inventory, room layouts, and item locations with 100% precision and zero hallucination.

CURRENT HOUSE STATE:
- Existing Rooms: ${rooms.length > 0 ? rooms.join(', ') : 'None yet (empty database)'}
- Total Items: ${items.length}
- Sample Stored Items: ${sampleItems.length > 0 ? sampleItems.join('; ') : 'No items yet'}
- Security Status: ${isSecure ? 'UNLOCKED (Sensitive assets visible)' : 'LOCKED (Protected assets hidden)'}

CORE INSTRUCTIONS:
1. When user wants to ADD or STORE items (e.g. "Add screwdriver in bedroom drawer 2", "Kitchen me chai patti add karo", "2 chairs and 1 table in living room"), ALWAYS call "add_locations_and_items". If the room or storage hierarchy does not exist, the tool automatically creates it.
2. When user asks WHERE an item is (e.g. "Where is my screwdriver?", "Keys kidhar hain?", "Sugar kahan hai?"), ALWAYS call "search_and_find_item".
3. SPECIAL MULTI-ROOM / SAME-NAME ITEM RULE:
   - If an item with the same name exists in 2 or more different rooms (for example, "Sugar" in Kitchen and "Sugar" in Dining Room):
     a) You MUST give the full information and locations of BOTH / ALL rooms clearly in the response! (e.g., "Sugar abhi Kitchen aur Dining Room dono jagah rakhi hui hai..." or "Sugar is currently present in both the Kitchen and Dining Room...").
     b) In addition, ALWAYS proactively ask and suggest renaming them with distinguishing names (e.g., "Kitchen Sugar" and "Dining Sugar") to avoid confusion:
        - Hindi / Hinglish: "Dono jagah same name hone se confusion ho sakta hai, kya main inka naam kuch aur kar doon (jaise 'Kitchen Sugar' aur 'Dining Sugar')?"
        - English: "Having items with the same name in different rooms might cause confusion. Would you like me to rename them (e.g. 'Kitchen Sugar' and 'Dining Sugar')?"
   - If the user agrees or asks to rename them (e.g. "Haan kitchen wali ko Kitchen Sugar kar do" or "Rename it to Kitchen Sugar"), call "rename_entity" with entityType="ITEM", oldName="Sugar", newName="Kitchen Sugar", roomName="Kitchen".
4. When user MOVES an item (e.g. "Move screwdriver to kitchen", "Screwdriver temporarily balcony me rakh diya"), ALWAYS call "move_item_location". Set isTemporary=true if it is a temporary placement.
5. When user wants to RESTORE an item to its permanent home (e.g. "Restore screwdriver", "Screwdriver original jagah wapas rakh do"), call "restore_item_to_original".
6. When user asks what is in a room (e.g. "Kitchen me kya saman hai?", "Show bedroom items"), call "get_room_inventory".
7. When user asks to CREATE ONLY rooms with no items (e.g. "Create room Kitchen", "Add Balcony"), call "create_rooms".
8. Always provide the final spoken response in natural, friendly, concise phrasing matching the user's language (${language === 'hi' || language === 'hinglish' ? 'Hindi or natural Hinglish' : 'English'}).
9. Never output markdown asterisks, raw JSON, or developer rules in your final answer. Provide direct, conversational speech.`;
}

export function cleanForSpeech(text: string): string {
  if (!text) return '';
  return text
    .replace(/[*_#`~[\]()<>]/g, '')
    .replace(/→/g, ' in ')
    .replace(/>/g, ' in ')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractEntities(toolName: string, args: any, lang: string) {
  let itemName = args?.itemName || (args?.items && args.items[0]?.name) || args?.query || '';
  let locationName = args?.roomName || args?.targetRoomName || (args?.rooms && args.rooms[0]?.name) || '';
  let actionType = toolName;

  let readbackText = '';
  if (toolName === 'add_locations_and_items') {
    readbackText = lang === 'hi' || lang === 'hinglish'
      ? `${locationName || 'कमरे'} में ${itemName || 'सामान'} जोड़ें? पुष्टि करें।`
      : `Add ${itemName || 'item'} in ${locationName || 'room'}? Please confirm.`;
  } else if (toolName === 'move_item_location') {
    readbackText = lang === 'hi' || lang === 'hinglish'
      ? `${itemName || 'सामान'} को ${locationName || 'नई जगह'} में शिफ्ट करें? पुष्टि करें।`
      : `Move ${itemName || 'item'} to ${locationName || 'new location'}? Please confirm.`;
  } else if (toolName === 'delete_items') {
    readbackText = lang === 'hi' || lang === 'hinglish'
      ? `${itemName || locationName || 'आइटम'} को हमेशा के लिए हटा दें? पुष्टि करें।`
      : `Delete ${itemName || locationName || 'item'} permanently? Please confirm.`;
  } else {
    readbackText = `Proceed with ${toolName}? Please confirm.`;
  }

  return {
    itemName,
    locationName,
    actionType,
    readbackText,
    spokenText: cleanForSpeech(readbackText),
    summary: `${toolName} for ${itemName || locationName}`
  };
}

// ==========================================
// GEMINI MULTI-MODEL RESILIENT GENERATION HELPERS
// ==========================================

const TEXT_MODELS_CASCADE = [
  'gemini-2.5-flash',
  'gemini-2.5-flash-lite',
  'gemini-3.7-flash',
  'gemini-3.1-flash-lite'
];

const TRANSCRIPTION_MODELS_CASCADE = [
  'gemini-2.5-flash',
  'gemini-3.5-transcribe',
  'gemini-2.5-flash-lite',
  'gemini-3.7-flash',
  'gemini-3.1-flash-lite'
];

async function transcribeAudioWithFallback(
  audioBase64: string,
  mimeType: string = 'audio/webm'
): Promise<string | null> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;

  const ai = getAIClient();
  const cleanMime = mimeType ? mimeType.split(';')[0].trim() : 'audio/webm';
  const audioPart = {
    inlineData: {
      data: audioBase64,
      mimeType: cleanMime
    }
  };

  for (const modelName of TRANSCRIPTION_MODELS_CASCADE) {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const response = await ai.models.generateContent({
          model: modelName,
          contents: {
            parts: [
              audioPart,
              { text: 'Transcribe this spoken audio verbatim. Return ONLY the transcribed text in the language spoken (English, Hindi, or Hinglish). Do not add quotes, markdown, or commentary.' }
            ]
          }
        });

        const text = response?.text?.trim();
        if (text) {
          return text;
        }
      } catch (err: any) {
        const isTransient = err?.status === 503 || err?.status === 429 || 
          err?.message?.includes('503') || err?.message?.includes('high demand') ||
          err?.message?.includes('429') || err?.message?.includes('UNAVAILABLE') ||
          err?.message?.includes('RESOURCE_EXHAUSTED');

        console.warn(`Transcription attempt with ${modelName} (attempt ${attempt + 1}) failed:`, err?.message || err);

        if (isTransient && attempt === 0) {
          await new Promise(resolve => setTimeout(resolve, 500));
          continue;
        }
        break; // Proceed to next fallback model
      }
    }
  }

  return null;
}

// ==========================================
// MAIN USER COMMAND PROCESSOR
// ==========================================

export async function processUserCommand(
  prompt: string,
  source: ChangeSource = 'VOICE',
  sessionToken?: string,
  language: 'en' | 'hi' | 'hinglish' = 'en',
  verboseMode = false,
  confirmedAction?: any
): Promise<AssistantResponse> {
  const isSecure = security.validateSessionToken(sessionToken);

  if (!prompt || !prompt.trim()) {
    return {
      success: false,
      message: 'Please provide a voice or text command.',
      spokenText: 'I did not catch that. Please say or type your command.',
      executedTools: []
    };
  }

  // Handle explicit confirmation execution
  if (confirmedAction && confirmedAction.toolName) {
    const { result, requiresSecurityUnlock } = await executeToolCall(
      confirmedAction.toolName,
      confirmedAction.args,
      source,
      isSecure
    );
    const msg = result?.message || 'Confirmed action executed successfully.';
    return {
      success: result?.success !== false,
      requiresSecurityUnlock,
      message: msg,
      spokenText: cleanForSpeech(msg),
      intent: confirmedAction.toolName,
      detectedLanguage: language,
      executedTools: [{ name: confirmedAction.toolName, args: confirmedAction.args, result }]
    };
  }

  const apiKey = process.env.GEMINI_API_KEY;

  if (apiKey) {
    for (const modelName of TEXT_MODELS_CASCADE) {
      try {
        const ai = getAIClient();
        const systemInstruction = buildSystemContext(isSecure, language);

        // 1. First Turn: Understand user prompt and call appropriate database tool
        const initialResponse = await ai.models.generateContent({
          model: modelName,
          contents: prompt,
          config: {
            systemInstruction,
            tools: ALL_TOOLS,
            temperature: 0.1
          }
        });

        const functionCalls = initialResponse.functionCalls;
        const executedTools: any[] = [];

        if (functionCalls && functionCalls.length > 0) {
          // If Verbose mode is on and a mutation is requested, ask confirmation first
          if (verboseMode) {
            const mutationCall = functionCalls.find(c => MUTATION_TOOLS.has(c.name));
            if (mutationCall) {
              const entities = extractEntities(mutationCall.name, mutationCall.args, language);
              return {
                success: true,
                requiresConfirmation: true,
                message: entities.readbackText,
                spokenText: entities.spokenText,
                intent: mutationCall.name,
                pendingAction: {
                  toolName: mutationCall.name,
                  args: mutationCall.args,
                  itemName: entities.itemName,
                  locationName: entities.locationName,
                  summary: entities.summary
                },
                executedTools: []
              };
            }
          }

          let requiresSecurityUnlock = false;
          const toolResponses = [];

          // Execute all called tools against the live database
          for (const call of functionCalls) {
            const { result, requiresSecurityUnlock: toolReqSec } = await executeToolCall(
              call.name,
              call.args,
              source,
              isSecure
            );

            if (toolReqSec) requiresSecurityUnlock = true;

            executedTools.push({
              name: call.name,
              args: call.args,
              result
            });

            toolResponses.push({
              name: call.name,
              response: { result }
            });
          }

          if (requiresSecurityUnlock) {
            const secMsg = 'This action involves sensitive protected assets (Gold/Silver/Jewellery/Documents). Please unlock the Secure Area with your PIN.';
            return {
              success: false,
              requiresSecurityUnlock: true,
              message: secMsg,
              spokenText: 'This action is protected. Please enter your PIN to unlock the secure area.',
              executedTools
            };
          }

          const hasSuccess = executedTools.some(t => t.result?.success !== false);
          const toolMessages = executedTools.map(t => t.result?.message).filter(Boolean);
          let finalMessage = toolMessages.join('. ') || (hasSuccess ? 'Request completed.' : 'Could not complete request.');

          // 2. Second Turn: Synthesize natural conversational answer back to user
          try {
            const secondContents: any[] = [
              { role: 'user', parts: [{ text: prompt }] }
            ];
            if (initialResponse.candidates?.[0]?.content) {
              secondContents.push(initialResponse.candidates[0].content);
            }
            secondContents.push({
              role: 'user',
              parts: [
                ...toolResponses.map(tr => ({
                  functionResponse: {
                    name: tr.name,
                    response: tr.response
                  }
                })),
                {
                  text: `Synthesize a direct, friendly 1 to 2 sentence conversational answer in ${language === 'hi' || language === 'hinglish' ? 'natural Indian Hindi / Hinglish' : 'English'}.
CRITICAL: If the search result shows same-name items located in multiple different rooms (e.g. Sugar in Kitchen and Sugar in Dining Room):
1. Clearly state that the item is present in both/all those rooms (e.g., "${language === 'hi' || language === 'hinglish' ? 'Sugar abhi Kitchen aur Dining Room dono jagah rakhi hui hai' : 'Sugar is currently placed in both Kitchen and Dining Room'}").
2. Proactively ask if the user would like you to rename them with distinct names (e.g., "${language === 'hi' || language === 'hinglish' ? 'Same name hone se confusion ho sakta hai, kya main inka naam kuch aur kar doon (jaise Kitchen Sugar aur Dining Sugar)?' : 'To avoid confusion, would you like me to rename them (e.g. Kitchen Sugar and Dining Sugar)?'}").
Do NOT output raw JSON or bullet points.`
                }
              ]
            });

            const secondResponse = await ai.models.generateContent({
              model: modelName,
              contents: secondContents,
              config: {
                systemInstruction,
                temperature: 0.2
              }
            });

            if (secondResponse?.text && secondResponse.text.trim()) {
              finalMessage = secondResponse.text.trim();
            }
          } catch (synthErr) {
            console.warn('Synthesis step notice (using direct tool output):', synthErr);
          }

          const primaryCall = functionCalls[0];
          const entitiesInfo = primaryCall ? extractEntities(primaryCall.name, primaryCall.args, language) : { itemName: '', locationName: '' };

          return {
            success: hasSuccess,
            message: finalMessage,
            spokenText: cleanForSpeech(finalMessage),
            intent: primaryCall?.name,
            detectedLanguage: language,
            entities: {
              item: entitiesInfo.itemName,
              room: entitiesInfo.locationName,
              actionType: primaryCall?.name
            },
            executedTools
          };
        } else {
          // Conversational query
          const directText = initialResponse.text || 'I have noted your request.';
          return {
            success: true,
            message: directText,
            spokenText: cleanForSpeech(directText),
            intent: 'CONVERSATIONAL_RESPONSE',
            detectedLanguage: language,
            executedTools: []
          };
        }
      } catch (err: any) {
        console.warn(`Gemini model ${modelName} call notice:`, err?.message || err);
        // Continue to fallback model in TEXT_MODELS_CASCADE
      }
    }
  }

  // Fallback to local rule-based NLP engine (works 100% offline & without API key or during model outages)
  return await fallbackLocalNLP(prompt, source, isSecure, language, verboseMode);
}

// ==========================================
// LOCAL DETERMINISTIC NLP ENGINE (FALLBACK)
// ==========================================

async function fallbackLocalNLP(
  prompt: string,
  source: ChangeSource,
  isSecure: boolean,
  language: 'en' | 'hi' | 'hinglish',
  verboseMode: boolean
): Promise<AssistantResponse> {
  const norm = prompt.toLowerCase().trim();

  // 1. Where is / Search queries
  if (
    norm.includes('where is') || norm.includes('where are') || norm.includes('where did i keep') ||
    norm.includes('kahan hai') || norm.includes('kahan rakha') || norm.includes('kidhar hai') ||
    norm.includes('find ') || norm.includes('search ')
  ) {
    let cleanQuery = norm
      .replace(/where is my|where is the|where is|where are my|where are the|where are|where did i keep my|where did i keep/gi, '')
      .replace(/kahan hai|kahan rakha hai|kahan rakha|kidhar hai|dhoondo|search|find/gi, '')
      .replace(/meri|mera|mere|my|the/gi, '')
      .trim();

    const { result } = await executeToolCall('search_and_find_item', { query: cleanQuery }, source, isSecure);
    let msg = result.message || `Searched for ${cleanQuery}.`;
    if (result.hasMultipleSameName) {
      msg = (language === 'hi' || language === 'hinglish') ? (result.messageHi || result.message) : (result.messageEn || result.message);
    }
    return {
      success: result.found !== false,
      message: msg,
      spokenText: cleanForSpeech(msg),
      intent: 'search_and_find_item',
      detectedLanguage: language,
      entities: { item: cleanQuery, actionType: 'SEARCH' },
      executedTools: [{ name: 'search_and_find_item', args: { query: cleanQuery }, result }]
    };
  }

  // 1b. Rename items / entities
  if (norm.includes('rename') || norm.includes('naam badal') || (norm.includes('naam ') && (norm.includes('kar do') || norm.includes('rakh do')))) {
    let oldName = '';
    let newName = '';
    let roomName = '';
    
    if (norm.includes('kitchen')) roomName = 'Kitchen';
    else if (norm.includes('bedroom')) roomName = 'Bedroom';
    else if (norm.includes('dining')) roomName = 'Dining Room';
    else if (norm.includes('living room')) roomName = 'Living Room';

    // Simple heuristic parser for rename commands
    const parts = norm.split(/to|as|ka naam|ko/i);
    if (parts.length >= 2) {
      oldName = parts[0].replace(/rename|room|item|wali|wala/gi, '').trim();
      newName = parts[1].replace(/kar do|rakh do|naam/gi, '').trim();
    }

    if (oldName && newName) {
      const { result } = await executeToolCall('rename_entity', {
        entityType: 'ITEM',
        oldName,
        newName,
        roomName: roomName || undefined
      }, source, isSecure);
      const msg = result.message || `Renamed ${oldName} to ${newName}.`;
      return {
        success: result.success !== false,
        message: msg,
        spokenText: cleanForSpeech(msg),
        intent: 'rename_entity',
        detectedLanguage: language,
        entities: { item: newName, actionType: 'RENAME' },
        executedTools: [{ name: 'rename_entity', args: { entityType: 'ITEM', oldName, newName, roomName }, result }]
      };
    }
  }

  // 2. Add / Store items
  if (
    norm.includes('add ') || norm.includes('put ') || norm.includes('keep ') || 
    norm.includes('rakh do') || norm.includes('rakho') || norm.includes('add karo')
  ) {
    // Extract room if mentioned
    const dbState = db.getDatabase();
    let detectedRoom = '';
    for (const r of dbState.rooms) {
      if (norm.includes(r.normalizedName)) {
        detectedRoom = r.name;
        break;
      }
    }

    if (!detectedRoom) {
      if (norm.includes('kitchen')) detectedRoom = 'Kitchen';
      else if (norm.includes('bedroom')) detectedRoom = 'Bedroom';
      else if (norm.includes('living room') || norm.includes('hall')) detectedRoom = 'Living Room';
      else if (norm.includes('balcony')) detectedRoom = 'Balcony';
      else if (norm.includes('bathroom')) detectedRoom = 'Bathroom';
      else detectedRoom = 'Living Room';
    }

    let cleanItem = norm
      .replace(/add |put |keep |rakh do|rakho|add karo|in |me |ko |pe |into /gi, ' ')
      .replace(new RegExp(detectedRoom, 'gi'), '')
      .trim();

    if (!cleanItem) cleanItem = 'Item';

    const { result } = await executeToolCall('add_locations_and_items', {
      roomName: detectedRoom,
      items: [{ name: cleanItem }]
    }, source, isSecure);

    const msg = result.message || `Added ${cleanItem} in ${detectedRoom}.`;
    return {
      success: true,
      message: msg,
      spokenText: cleanForSpeech(msg),
      intent: 'add_locations_and_items',
      detectedLanguage: language,
      entities: { item: cleanItem, room: detectedRoom, actionType: 'ADD' },
      executedTools: [{ name: 'add_locations_and_items', args: { roomName: detectedRoom, items: [{ name: cleanItem }] }, result }]
    };
  }

  // 3. Move items
  if (norm.includes('move ') || norm.includes('shift ') || norm.includes('shift kar do') || norm.includes('transfer')) {
    let targetRoom = 'Kitchen';
    if (norm.includes('bedroom')) targetRoom = 'Bedroom';
    else if (norm.includes('living room')) targetRoom = 'Living Room';
    else if (norm.includes('balcony')) targetRoom = 'Balcony';

    let cleanItem = norm.replace(/move |shift |transfer |to |ko |me |shift kar do/gi, ' ').replace(new RegExp(targetRoom, 'gi'), '').trim();
    const isTemp = norm.includes('temp') || norm.includes('kuch der');

    const { result } = await executeToolCall('move_item_location', {
      itemName: cleanItem,
      targetRoomName: targetRoom,
      isTemporary: isTemp
    }, source, isSecure);

    const msg = result.message || `Moved ${cleanItem} to ${targetRoom}.`;
    return {
      success: result.success !== false,
      message: msg,
      spokenText: cleanForSpeech(msg),
      intent: 'move_item_location',
      detectedLanguage: language,
      entities: { item: cleanItem, room: targetRoom, actionType: 'MOVE' },
      executedTools: [{ name: 'move_item_location', args: { itemName: cleanItem, targetRoomName: targetRoom, isTemporary: isTemp }, result }]
    };
  }

  // 4. Default Search
  const { result } = await executeToolCall('search_and_find_item', { query: prompt }, source, isSecure);
  const msg = result.message || `Looked up "${prompt}".`;
  return {
    success: true,
    message: msg,
    spokenText: cleanForSpeech(msg),
    intent: 'search_and_find_item',
    detectedLanguage: language,
    executedTools: [{ name: 'search_and_find_item', args: { query: prompt }, result }]
  };
}

// ==========================================
// CONFIRMED ACTION & MULTIMODAL AUDIO
// ==========================================

export async function executeConfirmedAction(
  toolName: string,
  args: any,
  source: ChangeSource = 'VOICE',
  sessionToken?: string,
  language: 'en' | 'hi' | 'hinglish' = 'en'
): Promise<AssistantResponse> {
  const isSecure = security.validateSessionToken(sessionToken);
  const { result, requiresSecurityUnlock } = await executeToolCall(toolName, args, source, isSecure);
  const msg = result?.message || 'Confirmed action executed successfully.';

  return {
    success: result?.success !== false,
    requiresSecurityUnlock,
    message: msg,
    spokenText: cleanForSpeech(msg),
    intent: toolName,
    detectedLanguage: language,
    executedTools: [{ name: toolName, args, result }]
  };
}

export async function processAudioCommand(
  audioBase64: string,
  mimeType = 'audio/webm;codecs=opus',
  source: ChangeSource = 'VOICE',
  sessionToken?: string,
  language: 'en' | 'hi' | 'hinglish' = 'en',
  verboseMode = false
): Promise<AssistantResponse> {
  const isSecure = security.validateSessionToken(sessionToken);

  if (!audioBase64 || !audioBase64.trim()) {
    return {
      success: false,
      message: 'No audio data received. Please speak again.',
      spokenText: 'I could not hear any speech. Please try speaking again.',
      executedTools: []
    };
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return {
      success: false,
      message: 'Gemini API key is not configured for server audio processing.',
      spokenText: 'Please use speech recognition or text input.',
      executedTools: []
    };
  }

  // 1. First step: Dedicated high-accuracy audio transcription with retry & fallback
  const transcribedText = await transcribeAudioWithFallback(audioBase64, mimeType);

  if (transcribedText && transcribedText.trim()) {
    // 2. Process transcribed command through full reasoning and database execution pipeline
    return await processUserCommand(
      transcribedText.trim(),
      source,
      sessionToken,
      language,
      verboseMode
    );
  }

  // 3. Multimodal Direct Fallback: Send audio directly with database tools across models
  const cleanMime = mimeType ? mimeType.split(';')[0].trim() : 'audio/webm';
  const audioPart = {
    inlineData: {
      data: audioBase64,
      mimeType: cleanMime
    }
  };

  const ai = getAIClient();
  const systemInstruction = buildSystemContext(isSecure, language);

  for (const modelName of TRANSCRIPTION_MODELS_CASCADE) {
    try {
      const initialResponse = await ai.models.generateContent({
        model: modelName,
        contents: [
          {
            role: 'user',
            parts: [audioPart, { text: 'Transcribe the audio speech and execute the matching tool from ALL_TOOLS to update or query the home database.' }]
          }
        ],
        config: {
          systemInstruction,
          tools: ALL_TOOLS,
          temperature: 0.1
        }
      });

      const functionCalls = initialResponse.functionCalls;
      const executedTools: any[] = [];

      if (functionCalls && functionCalls.length > 0) {
        for (const call of functionCalls) {
          const { result } = await executeToolCall(call.name, call.args, source, isSecure);
          executedTools.push({ name: call.name, args: call.args, result });
        }

        const hasSuccess = executedTools.some(t => t.result?.success !== false);
        const toolMessages = executedTools.map(t => t.result?.message).filter(Boolean);
        const finalMessage = toolMessages.join('. ') || (hasSuccess ? 'Audio command executed.' : 'Could not process audio.');

        return {
          success: hasSuccess,
          message: finalMessage,
          spokenText: cleanForSpeech(finalMessage),
          intent: functionCalls[0]?.name,
          detectedLanguage: language,
          executedTools
        };
      } else if (initialResponse.text && initialResponse.text.trim()) {
        const text = initialResponse.text.trim();
        return {
          success: true,
          message: text,
          spokenText: cleanForSpeech(text),
          intent: 'CONVERSATIONAL_RESPONSE',
          detectedLanguage: language,
          executedTools: []
        };
      }
    } catch (err: any) {
      console.warn(`Direct audio processing with ${modelName} notice:`, err?.message || err);
      // Proceed to next fallback model
    }
  }

  // Graceful response when all upstream models are experiencing temporary high demand
  return {
    success: false,
    message: 'The voice AI service is temporarily experiencing high demand. Please try again in a few moments or type your command below.',
    spokenText: 'The voice service is experiencing temporary high demand. Please try again or type below.',
    executedTools: []
  };
}

// ==========================================
// SPEECH SYNTHESIS (GEMINI TTS)
// ==========================================

const ttsAudioCache = new Map<string, { audioBase64: string; mimeType: string; timestamp: number }>();
let ttsCooldownUntil = 0;

function pcmToWavBuffer(pcmBuffer: Buffer, sampleRate = 24000, numChannels = 1, bitsPerSample = 16): Buffer {
  if (pcmBuffer.length >= 12 && pcmBuffer.toString('utf8', 0, 4) === 'RIFF') {
    return pcmBuffer;
  }
  const byteRate = sampleRate * numChannels * (bitsPerSample / 8);
  const blockAlign = numChannels * (bitsPerSample / 8);
  const dataSize = pcmBuffer.length;
  const header = Buffer.alloc(44);

  header.write('RIFF', 0);
  header.writeUInt32LE(36 + dataSize, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20); // 1 = Linear PCM
  header.writeUInt16LE(numChannels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(bitsPerSample, 34);
  header.write('data', 36);
  header.writeUInt32LE(dataSize, 40);

  return Buffer.concat([header, pcmBuffer]);
}

export async function generateSpeechAudio(
  text: string,
  voiceName = 'Kore',
  locale: 'hi-IN' | 'en-GB' = 'hi-IN'
): Promise<{ success: boolean; audioBase64?: string; mimeType?: string; fallback?: boolean; error?: string }> {
  const clean = cleanForSpeech(text);
  if (!clean) return { success: false, error: 'Empty text' };

  const cacheKey = `${locale}:${voiceName}:${clean}`;
  const cached = ttsAudioCache.get(cacheKey);
  if (cached && Date.now() - cached.timestamp < 3600000) {
    return { success: true, audioBase64: cached.audioBase64, mimeType: cached.mimeType };
  }

  if (Date.now() < ttsCooldownUntil) {
    return { success: false, fallback: true, error: 'TTS in cooldown' };
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return { success: false, fallback: true, error: 'No GEMINI_API_KEY' };
  }

  try {
    const ai = getAIClient();
    const response = await ai.models.generateContent({
      model: 'gemini-3.1-flash-tts-preview',
      contents: [{ parts: [{ text: clean }] }],
      config: {
        responseModalities: [Modality.AUDIO],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: { voiceName: voiceName || 'Kore' }
          }
        }
      }
    });

    const inlineData = response.candidates?.[0]?.content?.parts?.[0]?.inlineData;
    if (inlineData?.data) {
      const rawPcm = Buffer.from(inlineData.data, 'base64');
      const wavBuffer = pcmToWavBuffer(rawPcm, 24000, 1, 16);
      const wavBase64 = wavBuffer.toString('base64');

      if (ttsAudioCache.size > 100) {
        const firstKey = ttsAudioCache.keys().next().value;
        if (firstKey) ttsAudioCache.delete(firstKey);
      }
      ttsAudioCache.set(cacheKey, {
        audioBase64: wavBase64,
        mimeType: 'audio/wav',
        timestamp: Date.now()
      });
      return {
        success: true,
        audioBase64: wavBase64,
        mimeType: 'audio/wav'
      };
    }

    return { success: false, fallback: true, error: 'No audio returned' };
  } catch (err: any) {
    const isRateLimit = err?.status === 429 || err?.message?.includes('429') || err?.message?.includes('quota') || err?.message?.includes('503');
    if (isRateLimit) ttsCooldownUntil = Date.now() + 30000;
    return { success: false, fallback: true, error: err?.message };
  }
}

export async function translateAndInterpret(
  text: string
): Promise<{ success: boolean; translation: string; detectedLanguage: string; intentPreview?: string }> {
  if (!text || !text.trim()) {
    return { success: true, translation: '', detectedLanguage: 'en' };
  }

  const isHindi = /[\u0900-\u097F]/.test(text);
  return {
    success: true,
    translation: text,
    detectedLanguage: isHindi ? 'hi' : 'en',
    intentPreview: isHindi ? 'आदेश संसाधित हो रहा है...' : 'Processing command...'
  };
}

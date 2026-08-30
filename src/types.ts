/**
 * Smart Home Memory - Shared Data Types & Interfaces
 */

export type SensitivityLevel = 'NORMAL' | 'SENSITIVE';

export type ChangeSource = 'VOICE' | 'TEXT' | 'MANUAL' | 'SYSTEM';

export type LanguageMode = 'en' | 'hi' | 'hinglish';

export type ItemStatus = 
  | 'AT_HOME' 
  | 'CHANGED_LOCATION' 
  | 'UNPLACED' 
  | 'TEMPORARY' 
  | 'UNKNOWN';

export type ItemPriority = 'LOW' | 'NORMAL' | 'HIGH';

export type ChangeType = 
  | 'CREATED' 
  | 'MOVED' 
  | 'TEMPORARY_MOVE' 
  | 'RESTORED' 
  | 'SET_PERMANENT_LOCATION'
  | 'MARKED_UNPLACED'
  | 'DELETED' 
  | 'UPDATED' 
  | 'RENAMED';

export interface Room {
  id: string;
  name: string;
  normalizedName: string;
  description?: string;
  icon?: string;
  color?: string;
  createdAt: string;
  updatedAt: string;
}

export interface LocationNode {
  id: string;
  roomId: string;
  parentId?: string | null; // null if top-level within room (e.g. Almira in Bedroom)
  name: string;
  normalizedName: string;
  type?: 'storage' | 'almira' | 'shelf' | 'drawer' | 'box' | 'container' | 'cabinet' | 'wardrobe' | 'other';
  path: string[]; // e.g. ["Bedroom", "Left Almira", "Drawer 2"]
  createdAt: string;
  updatedAt: string;
}

export interface Item {
  id: string;
  name: string;
  normalizedName: string;
  aliases: string[];
  description?: string;
  roomId: string;
  locationNodeIds: string[]; // List of parent location node IDs
  locationPath: string[]; // e.g. ["Bedroom", "Left Almira", "Drawer 2"] (Current Location)
  
  // Permanent Home System
  status?: ItemStatus; // AT_HOME, CHANGED_LOCATION, UNPLACED, TEMPORARY, UNKNOWN
  isTemporary: boolean;
  permanentRoomId?: string;
  permanentLocationNodeIds?: string[];
  permanentLocationPath?: string[]; // e.g. ["Bedroom", "Left Almira", "Drawer 2"]
  currentLocationPath?: string[]; // Synced with locationPath
  
  // Historical & Placement tracking
  previousRoomId?: string;
  previousLocationPath?: string[];
  lastPlacedAt?: string;
  lastMovedAt?: string;
  priority?: ItemPriority;

  sensitivity: SensitivityLevel;
  tags?: string[];
  quantity?: number;
  metadata?: Record<string, any>;
  createdAt: string;
  updatedAt: string;
  createdBy?: string;
}

export interface HistoryRecord {
  id: string;
  itemId: string;
  itemName: string;
  changeType: ChangeType;
  oldLocationPath?: string[];
  newLocationPath?: string[];
  timestamp: string;
  source: ChangeSource;
  details?: string;
  userId?: string;
  reversible?: boolean;
  isSensitive?: boolean;
}

export interface QRCodeRecord {
  id: string;
  roomId: string;
  roomName: string;
  token: string;
  createdAt: string;
  revokedAt?: string | null;
  isRevoked: boolean;
  accessCount: number;
}

export interface SecurityConfig {
  isConfigured: boolean;
  pinHash?: string;
  salt?: string;
  lockTimeoutMinutes: number;
  updatedAt?: string;
}

export interface HomeDatabaseSchema {
  version: number;
  homeName: string;
  rooms: Room[];
  locations: LocationNode[];
  items: Item[];
  history: HistoryRecord[];
  qrCodes: QRCodeRecord[];
  securityConfig: SecurityConfig;
  createdAt: string;
  updatedAt: string;
}

export interface HomeSummary {
  roomCount: number;
  locationCount: number;
  itemCount: number;
  atHomeCount: number;
  changedLocationCount: number;
  temporaryItemCount: number;
  unplacedItemCount: number;
  organizationScore: number; // 0 - 100 percentage
  needsAttentionCount: number;
  sensitiveItemCount: number;
  recentActivityCount: number;
  qrCodeCount: number;
}

export type VoiceState = 
  | 'IDLE' 
  | 'REQUESTING_PERMISSION'
  | 'CONNECTING' 
  | 'READY'
  | 'LISTENING' 
  | 'PROCESSING_INPUT'
  | 'TRANSCRIBING' 
  | 'UNDERSTANDING'
  | 'THINKING' 
  | 'TOOL_EXECUTION'
  | 'EXECUTING' 
  | 'GENERATING_RESPONSE'
  | 'SPEAKING' 
  | 'PAUSED' 
  | 'ERROR' 
  | 'RECONNECTING'
  | 'DISCONNECTED';

export interface DiagnosticsInfo {
  micPermission: 'granted' | 'denied' | 'prompt' | 'unsupported';
  deviceAvailable: boolean;
  audioContextReady: boolean;
  speechRecognitionSupported: boolean;
  speechSynthesisSupported: boolean;
  volumeLevel: number;
  online: boolean;
  serverConnected: boolean;
  lastError?: string;
}

export interface PendingActionPayload {
  toolName: string;
  args: any;
  itemName?: string;
  locationName?: string;
  summary?: string;
}

export type CommandProcessStage = 'IDLE' | 'LISTENING' | 'INTERPRETING' | 'PROCESSING' | 'RESULT' | 'ERROR';

export interface ExtractedEntitiesInfo {
  item?: string;
  room?: string;
  targetRoom?: string;
  locationPath?: string[];
  actionType?: string;
}

export interface CommandProcessState {
  stage: CommandProcessStage;
  query: string;
  language: 'en' | 'hi' | 'hinglish';
  detectedIntent?: string;
  entities?: ExtractedEntitiesInfo;
  stageMessage?: string;
  response?: AssistantResponse | null;
  startedAt?: number;
  completedAt?: number;
}

export interface AssistantResponse {
  success: boolean;
  message: string;
  spokenText?: string;
  intent?: string;
  detectedLanguage?: 'en' | 'hi' | 'hinglish';
  entities?: Record<string, any>;
  targetItem?: Item | null;
  targetRoom?: Room | null;
  executedTools?: Array<{
    name: string;
    args: any;
    result: any;
  }>;
  requiresSecurityUnlock?: boolean;
  requiresConfirmation?: boolean;
  pendingAction?: PendingActionPayload;
  disambiguationOptions?: string[];
  error?: string;
}

export interface CommandLogEntry {
  id: string;
  query: string;
  response: AssistantResponse;
  timestamp: string;
  source: 'VOICE' | 'TEXT';
}

export interface FloorPlanRoomShape {
  id: string;
  roomId: string;
  x: number;
  y: number;
  width: number;
  height: number;
  color?: string;
  customLabel?: string;
}

export type ThemeMode = 'light' | 'dark' | 'system';

export type ActiveTab = 
  | 'home' 
  | 'moved'
  | 'at_home'
  | 'rooms' 
  | 'floorplan'
  | 'search' 
  | 'temporary' 
  | 'analytics'
  | 'history' 
  | 'secure' 
  | 'qr' 
  | 'settings';

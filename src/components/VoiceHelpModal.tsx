/**
 * Smart Home Memory - Voice Assistant Commands & Reference Help Modal
 * Displays comprehensive categorized reference of natural voice & text commands
 * in English, Hindi (हिन्दी), and Hinglish with one-click 'Try Now' and 'Copy' actions.
 */

import React, { useState, useMemo } from 'react';
import { 
  X, 
  Search, 
  Mic, 
  Copy, 
  Check, 
  Sparkles, 
  Volume2, 
  Home, 
  PackagePlus, 
  ArrowRightLeft, 
  HelpCircle, 
  Trash2, 
  Layers, 
  Clock, 
  CheckCircle2, 
  Compass, 
  CornerDownRight, 
  MessageSquareQuote,
  Flame,
  Lightbulb,
  Radio,
  SlidersHorizontal,
  ChevronRight
} from 'lucide-react';
import { useHome } from '../context/HomeContext';
import { voiceEngine } from '../services/voice';

export interface CommandExample {
  id: string;
  category: 'rooms' | 'add' | 'search' | 'move' | 'status' | 'manage';
  categoryLabel: string;
  english: string;
  hindi: string;
  hinglish: string;
  intent: string;
  explanation: string;
  isPopular?: boolean;
}

export const VOICE_COMMAND_EXAMPLES: CommandExample[] = [
  // 1. ROOMS & STRUCTURE
  {
    id: 'cmd-room-1',
    category: 'rooms',
    categoryLabel: 'Rooms & Storage',
    english: 'Create a room called Kitchen.',
    hindi: 'किचन नाम से एक नया कमरा बनाओ।',
    hinglish: 'Kitchen naam ka ek room bana do.',
    intent: 'CREATE_ROOM',
    explanation: 'Creates a new room. If it already exists, avoids duplicates.',
    isPopular: true
  },
  {
    id: 'cmd-room-2',
    category: 'rooms',
    categoryLabel: 'Rooms & Storage',
    english: 'Add Master Bedroom and Guest Room.',
    hindi: 'मास्टर बेडरूम और गेस्ट रूम जोड़ो।',
    hinglish: 'Master Bedroom aur Guest Room add kar do.',
    intent: 'CREATE_ROOM (Bulk)',
    explanation: 'Creates multiple rooms in one single spoken sentence.'
  },
  {
    id: 'cmd-room-3',
    category: 'rooms',
    categoryLabel: 'Rooms & Storage',
    english: 'In Bedroom, create Left Almira with 3 Drawers.',
    hindi: 'बेडरूम में लेफ्ट अलमारी और उसमें ३ दराज बनाओ।',
    hinglish: 'Bedroom me Left Almira aur uske 3 drawers bana do.',
    intent: 'CREATE_HIERARCHY',
    explanation: 'Builds deep nested locations (Room → Almira → Drawer 1, 2, 3).'
  },

  // 2. ADDING ITEMS
  {
    id: 'cmd-add-1',
    category: 'add',
    categoryLabel: 'Add Items',
    english: 'Put screwdriver in bedroom drawer 2.',
    hindi: 'स्क्रूड्राइवर को बेडरूम के दूसरे दराज में रख दो।',
    hinglish: 'Bedroom ke second drawer me screwdriver add karo.',
    intent: 'CREATE_ITEM',
    explanation: 'Saves item with exact hierarchical path and timestamps.',
    isPopular: true
  },
  {
    id: 'cmd-add-2',
    category: 'add',
    categoryLabel: 'Add Items',
    english: 'Add 2 tables and 4 chairs to Living Room.',
    hindi: 'लिविंग रूम में २ टेबल और ४ कुर्सियाँ जोड़ो।',
    hinglish: 'Living room me do table aur char chair rakh do.',
    intent: 'CREATE_ITEM (Quantity)',
    explanation: 'Extracts exact quantities and assigns them to the target room.',
    isPopular: true
  },
  {
    id: 'cmd-add-3',
    category: 'add',
    categoryLabel: 'Add Items',
    english: 'Kitchen has 3 boxes: Box 1 with tea, Box 2 with spices, Box 3 with sugar.',
    hindi: 'किचन में ३ डिब्बे हैं: डिब्बे १ में चाय, डिब्बे २ में मसाले, डिब्बे ३ में चीनी।',
    hinglish: 'Kitchen me 3 boxes hain: Box 1 me chai, Box 2 me masala aur Box 3 me sugar.',
    intent: 'BULK_CREATE_HIERARCHY',
    explanation: 'Parses complex multi-box compound inventory instructions.'
  },
  {
    id: 'cmd-add-4',
    category: 'add',
    categoryLabel: 'Add Items',
    english: 'Add Black Fast Charger to study table.',
    hindi: 'स्टडी टेबल पर काला फ़ास्ट चार्जर रखो।',
    hinglish: 'Study table pe black fast charger add kar do.',
    intent: 'CREATE_ITEM (With Aliases)',
    explanation: 'Captures attributes, colors, and descriptions for precise search.'
  },

  // 3. SEARCHING & LOCATING
  {
    id: 'cmd-search-1',
    category: 'search',
    categoryLabel: 'Find & Locate',
    english: 'Where is my screwdriver?',
    hindi: 'मेरा स्क्रूड्राइवर कहाँ रखा है?',
    hinglish: 'Screwdriver kidhar hai?',
    intent: 'SEARCH_ITEM',
    explanation: 'Fuzzy phonetic lookup finds items even with mispronunciations.',
    isPopular: true
  },
  {
    id: 'cmd-search-2',
    category: 'search',
    categoryLabel: 'Find & Locate',
    english: 'Where did I keep the car keys?',
    hindi: 'गाड़ी की चाबी कहाँ रखी है?',
    hinglish: 'Car ki chabi kahan rakhi hai?',
    intent: 'SEARCH_ITEM',
    explanation: 'Resolves synonyms (keys, chabi, chaabi, keychain).'
  },
  {
    id: 'cmd-search-3',
    category: 'search',
    categoryLabel: 'Find & Locate',
    english: 'What items are currently in Master Bedroom?',
    hindi: 'मास्टर बेडरूम में क्या-क्या रखा है?',
    hinglish: 'Master bedroom me kya kya saman hai?',
    intent: 'ROOM_INVENTORY_QUERY',
    explanation: 'Lists all stored items, sub-locations, and temporary placements.'
  },
  {
    id: 'cmd-search-4',
    category: 'search',
    categoryLabel: 'Find & Locate',
    english: 'Where are my emergency tools?',
    hindi: 'मेरे टूल्स और औज़ार कहाँ हैं?',
    hinglish: 'Mere tools kahan hain?',
    intent: 'CATEGORY_SEARCH',
    explanation: 'Searches across aliases, tags, and category keywords.'
  },

  // 4. MOVING & TEMPORARY RELOCATIONS
  {
    id: 'cmd-move-1',
    category: 'move',
    categoryLabel: 'Move & Temporary',
    english: 'Move screwdriver to kitchen cabinet.',
    hindi: 'स्क्रूड्राइवर को किचन की कैबिनेट में शिफ्ट कर दो।',
    hinglish: 'Screwdriver ko kitchen ke cabinet me move kar do.',
    intent: 'MOVE_ITEM',
    explanation: 'Updates permanent location and records immutable history log.',
    isPopular: true
  },
  {
    id: 'cmd-move-2',
    category: 'move',
    categoryLabel: 'Move & Temporary',
    english: 'Screwdriver is temporarily kept in living room table.',
    hindi: 'स्क्रूड्राइवर अस्थायी रूप से लिविंग रूम की टेबल पर रखा है।',
    hinglish: 'Screwdriver temporarily living room table pe rakha hai.',
    intent: 'TEMPORARY_MOVE',
    explanation: 'Marks item as temporarily relocated without losing home origin.'
  },
  {
    id: 'cmd-move-3',
    category: 'move',
    categoryLabel: 'Move & Temporary',
    english: 'Restore screwdriver back to its original location.',
    hindi: 'स्क्रूड्राइवर को उसकी पुरानी जगह वापस रख दो।',
    hinglish: 'Screwdriver ko wapas original jagah shift kar do.',
    intent: 'RESTORE_PERMANENT_LOCATION',
    explanation: 'Clears temporary status and returns item to permanent spot.'
  },

  // 5. STATUS, QUANTITY & HISTORY
  {
    id: 'cmd-status-1',
    category: 'status',
    categoryLabel: 'Status & History',
    english: 'How many chairs do I have in the house?',
    hindi: 'घर में कुल कितनी कुर्सियाँ हैं?',
    hinglish: 'Ghar me total kitni chairs hain?',
    intent: 'QUANTITY_QUERY',
    explanation: 'Aggregates item count across all rooms and storage spots.'
  },
  {
    id: 'cmd-status-2',
    category: 'status',
    categoryLabel: 'Status & History',
    english: 'Show me the recent location history of screwdriver.',
    hindi: 'स्क्रूड्राइवर का पुराना इतिहास दिखाओ।',
    hinglish: 'Screwdriver ki location history batao.',
    intent: 'GET_ITEM_HISTORY',
    explanation: 'Retrieves step-by-step audit trail of every movement.'
  },
  {
    id: 'cmd-status-3',
    category: 'status',
    categoryLabel: 'Status & History',
    english: 'What items are temporarily placed away from their rooms?',
    hindi: 'कौन-कौन सा सामान अभी अस्थायी जगह पर है?',
    hinglish: 'Kaunsa saman temporarily shifted hai?',
    intent: 'LIST_TEMPORARY_ITEMS',
    explanation: 'Lists all items currently marked as temporary.'
  },

  // 6. MANAGING & DELETING
  {
    id: 'cmd-manage-1',
    category: 'manage',
    categoryLabel: 'Manage & Delete',
    english: 'Rename Wooden Box to Tool Box.',
    hindi: 'लकड़ी के डिब्बे का नाम बदलकर टूल बॉक्स कर दो।',
    hinglish: 'Wooden box ka naam badal ke Tool box kar do.',
    intent: 'RENAME_LOCATION',
    explanation: 'Renames room, location, or item with safe validation.'
  },
  {
    id: 'cmd-manage-2',
    category: 'manage',
    categoryLabel: 'Manage & Delete',
    english: 'Delete the old broken chair in balcony.',
    hindi: 'बालकनी की पुरानी टूटी कुर्सी हटा दो।',
    hinglish: 'Balcony wali purani chair delete kar do.',
    intent: 'DELETE_ITEM',
    explanation: 'Safely removes unambiguous items. Asks confirmation if ambiguous.'
  }
];

export const VoiceHelpModal: React.FC = () => {
  const { 
    isVoiceHelpOpen, 
    setIsVoiceHelpOpen, 
    setIsVoiceModalOpen, 
    executeCommand,
    language,
    triggerHaptic,
    showAlert
  } = useHome();

  const [activeCategory, setActiveCategory] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [preferredLang, setPreferredLang] = useState<'english' | 'hindi' | 'hinglish'>(() => {
    return language === 'hi' ? 'hindi' : 'english';
  });

  const categories = [
    { id: 'all', label: 'All Commands', count: VOICE_COMMAND_EXAMPLES.length, icon: Sparkles },
    { id: 'rooms', label: 'Rooms & Storage', count: VOICE_COMMAND_EXAMPLES.filter(c => c.category === 'rooms').length, icon: Home },
    { id: 'add', label: 'Add Items', count: VOICE_COMMAND_EXAMPLES.filter(c => c.category === 'add').length, icon: PackagePlus },
    { id: 'search', label: 'Find & Locate', count: VOICE_COMMAND_EXAMPLES.filter(c => c.category === 'search').length, icon: Search },
    { id: 'move', label: 'Move & Temporary', count: VOICE_COMMAND_EXAMPLES.filter(c => c.category === 'move').length, icon: ArrowRightLeft },
    { id: 'status', label: 'Status & History', count: VOICE_COMMAND_EXAMPLES.filter(c => c.category === 'status').length, icon: Clock },
    { id: 'manage', label: 'Manage & Delete', count: VOICE_COMMAND_EXAMPLES.filter(c => c.category === 'manage').length, icon: SlidersHorizontal },
  ];

  const filteredCommands = useMemo(() => {
    return VOICE_COMMAND_EXAMPLES.filter(cmd => {
      const matchesCat = activeCategory === 'all' || cmd.category === activeCategory;
      if (!matchesCat) return false;

      if (!searchQuery.trim()) return true;
      const q = searchQuery.toLowerCase();
      return (
        cmd.english.toLowerCase().includes(q) ||
        cmd.hindi.toLowerCase().includes(q) ||
        cmd.hinglish.toLowerCase().includes(q) ||
        cmd.intent.toLowerCase().includes(q) ||
        cmd.explanation.toLowerCase().includes(q) ||
        cmd.categoryLabel.toLowerCase().includes(q)
      );
    });
  }, [activeCategory, searchQuery]);

  if (!isVoiceHelpOpen) return null;

  const handleCopy = async (text: string, id: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      triggerHaptic('tap');
      showAlert('success', 'Command copied to clipboard!');
      setTimeout(() => setCopiedId(null), 2500);
    } catch {
      showAlert('error', 'Failed to copy command');
    }
  };

  const handleTryCommand = (cmdText: string) => {
    triggerHaptic('tap');
    setIsVoiceHelpOpen(false);
    setIsVoiceModalOpen(true);
    executeCommand(cmdText, 'VOICE');
  };

  const handleSpeakDemo = (text: string) => {
    triggerHaptic('tap');
    voiceEngine.speak(text, true);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-black/60 backdrop-blur-xs animate-in fade-in duration-200">
      <div 
        role="dialog"
        aria-modal="true"
        aria-labelledby="voice-help-title"
        className="bg-white dark:bg-[#1B1E24] rounded-3xl border border-stone-200 dark:border-[#2D3544] max-w-4xl w-full max-h-[90vh] flex flex-col shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200 transition-colors"
      >
        {/* Modal Header */}
        <div className="p-4 sm:p-6 bg-gradient-to-r from-stone-50 via-emerald-50/40 to-stone-50 dark:from-[#20252E] dark:via-[#1B2820] dark:to-[#20252E] border-b border-stone-200 dark:border-[#2D3544] flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-[#2D5A43] dark:bg-[#388E5E] text-white flex items-center justify-center shadow-md shrink-0">
              <Mic className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 id="voice-help-title" className="text-xl sm:text-2xl font-black text-[#22211E] dark:text-[#F7F8F9] tracking-tight">
                  Voice Commands Reference
                </h2>
                <span className="hidden sm:inline-flex items-center gap-1 text-[11px] font-extrabold uppercase px-2.5 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-900/60 text-[#2D5A43] dark:text-emerald-300 border border-emerald-200 dark:border-emerald-700">
                  <Sparkles className="w-3 h-3" /> AI Assistant
                </span>
              </div>
              <p className="text-xs sm:text-sm text-[#737168] dark:text-[#A0A7B5] mt-0.5">
                Speak naturally in <strong>English</strong>, <strong>हिन्दी (Hindi)</strong>, or <strong>Hinglish</strong>. No exact keywords needed.
              </p>
            </div>
          </div>

          <button
            onClick={() => {
              triggerHaptic('tap');
              setIsVoiceHelpOpen(false);
            }}
            className="w-10 h-10 flex items-center justify-center text-stone-400 hover:text-stone-800 dark:hover:text-stone-200 hover:bg-stone-200/60 dark:hover:bg-[#2D3544] rounded-2xl transition-all cursor-pointer"
            title="Close Guide"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Top Controls: Search Bar & Language View Toggle */}
        <div className="p-4 sm:p-5 bg-white dark:bg-[#1B1E24] border-b border-stone-100 dark:border-[#2D3544] space-y-3">
          
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
            {/* Search Input */}
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search commands (e.g. screwdriver, kitchen, delete, अलमारी)..."
                className="w-full pl-10 pr-4 py-2.5 bg-stone-50 dark:bg-[#20252E] border border-stone-200 dark:border-[#323A48] rounded-2xl text-xs sm:text-sm text-[#22211E] dark:text-[#F7F8F9] placeholder:text-stone-400 dark:placeholder:text-stone-500 outline-none focus:border-[#2D5A43] dark:focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/10 transition-all"
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery('')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-stone-400 hover:text-stone-700"
                >
                  Clear
                </button>
              )}
            </div>

            {/* Language Showcase Pill Selector */}
            <div className="flex items-center gap-1 bg-stone-100 dark:bg-[#20252E] p-1 rounded-2xl border border-stone-200 dark:border-[#323A48] self-start sm:self-auto shrink-0">
              <span className="text-[10px] font-bold text-stone-500 uppercase px-2 hidden sm:inline">Highlight:</span>
              <button
                type="button"
                onClick={() => {
                  triggerHaptic('tap');
                  setPreferredLang('english');
                }}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                  preferredLang === 'english'
                    ? 'bg-white dark:bg-[#2D3544] text-[#22211E] dark:text-white shadow-xs'
                    : 'text-stone-500 dark:text-stone-400 hover:text-stone-800'
                }`}
              >
                English
              </button>
              <button
                type="button"
                onClick={() => {
                  triggerHaptic('tap');
                  setPreferredLang('hindi');
                }}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                  preferredLang === 'hindi'
                    ? 'bg-white dark:bg-[#2D3544] text-[#22211E] dark:text-white shadow-xs'
                    : 'text-stone-500 dark:text-stone-400 hover:text-stone-800'
                }`}
              >
                हिन्दी (Hindi)
              </button>
              <button
                type="button"
                onClick={() => {
                  triggerHaptic('tap');
                  setPreferredLang('hinglish');
                }}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                  preferredLang === 'hinglish'
                    ? 'bg-white dark:bg-[#2D3544] text-[#22211E] dark:text-white shadow-xs'
                    : 'text-stone-500 dark:text-stone-400 hover:text-stone-800'
                }`}
              >
                Hinglish
              </button>
            </div>
          </div>

          {/* Horizontal Scrollable Category Chips */}
          <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar pt-1">
            {categories.map((cat) => {
              const Icon = cat.icon;
              const isActive = activeCategory === cat.id;
              return (
                <button
                  key={cat.id}
                  onClick={() => {
                    triggerHaptic('tap');
                    setActiveCategory(cat.id);
                  }}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 shrink-0 transition-all cursor-pointer border ${
                    isActive
                      ? 'bg-[#2D5A43] dark:bg-[#388E5E] text-white border-[#2D5A43] shadow-xs'
                      : 'bg-stone-50 dark:bg-[#20252E] text-stone-600 dark:text-stone-300 border-stone-200 dark:border-[#323A48] hover:bg-stone-100 dark:hover:bg-[#282F3B]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{cat.label}</span>
                  <span className={`text-[10px] px-1.5 py-0.2 rounded-full ${
                    isActive ? 'bg-white/20 text-white' : 'bg-stone-200 dark:bg-stone-700 text-stone-700 dark:text-stone-200'
                  }`}>
                    {cat.count}
                  </span>
                </button>
              );
            })}
          </div>

        </div>

        {/* Scrollable Command Cards List */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
          
          {/* Smart AI Pro Tips Banner */}
          <div className="p-4 rounded-2xl bg-amber-50/80 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 flex items-start gap-3 text-xs text-amber-950 dark:text-amber-200">
            <Lightbulb className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="font-extrabold text-sm text-amber-950 dark:text-amber-100">
                Natural Speaking Philosophy
              </p>
              <p className="leading-relaxed text-amber-900/90 dark:text-amber-300">
                You don't need to memorize rigid syntax. Speak naturally: <span className="font-bold underline">"Kitchen me chai patti add karo"</span>, <span className="font-bold underline">"Screwdriver kidhar hai?"</span>, or <span className="font-bold underline">"Ye wala bedroom me shift kar do"</span>. The AI will create missing rooms automatically, manage sub-locations, and remember conversation context.
              </p>
            </div>
          </div>

          {/* Filtered Commands Grid */}
          {filteredCommands.length === 0 ? (
            <div className="text-center py-12 space-y-3">
              <div className="w-12 h-12 rounded-2xl bg-stone-100 dark:bg-stone-800 text-stone-400 flex items-center justify-center mx-auto">
                <Search className="w-6 h-6" />
              </div>
              <h3 className="text-base font-bold text-stone-700 dark:text-stone-300">No matching voice commands found</h3>
              <p className="text-xs text-stone-500">Try searching for generic terms like "add", "move", "room", or "screwdriver".</p>
              <button
                onClick={() => {
                  setSearchQuery('');
                  setActiveCategory('all');
                }}
                className="text-xs font-bold text-[#2D5A43] dark:text-emerald-400 hover:underline cursor-pointer"
              >
                Reset Filters
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredCommands.map((cmd) => {
                const primaryPhrase = preferredLang === 'hindi' 
                  ? cmd.hindi 
                  : preferredLang === 'hinglish' 
                  ? cmd.hinglish 
                  : cmd.english;

                const isCopied = copiedId === cmd.id;

                return (
                  <div
                    key={cmd.id}
                    className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#20252E] border border-stone-200 dark:border-[#2D3544] hover:border-emerald-300 dark:hover:border-emerald-600/60 shadow-2xs hover:shadow-sm transition-all flex flex-col justify-between space-y-3 group"
                  >
                    <div className="space-y-2.5">
                      
                      {/* Card Category & Intent Badge */}
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-black uppercase tracking-wider text-emerald-800 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/60 px-2 py-0.5 rounded-md border border-emerald-200 dark:border-emerald-800">
                          {cmd.categoryLabel}
                        </span>

                        <span className="text-[10px] font-mono font-bold text-stone-400 dark:text-stone-500">
                          {cmd.intent}
                        </span>
                      </div>

                      {/* Primary Spoken Example */}
                      <div className="space-y-1">
                        <div className="flex items-start gap-2">
                          <MessageSquareQuote className="w-4 h-4 text-[#2D5A43] dark:text-emerald-400 shrink-0 mt-1" />
                          <p className="text-sm sm:text-base font-extrabold text-[#22211E] dark:text-white leading-snug">
                            "{primaryPhrase}"
                          </p>
                        </div>

                        {/* Alternate multilingual samples */}
                        <div className="pl-6 space-y-0.5 text-xs text-stone-500 dark:text-stone-400">
                          {preferredLang !== 'english' && (
                            <p className="text-[11px]"><strong className="text-stone-700 dark:text-stone-300">EN:</strong> "{cmd.english}"</p>
                          )}
                          {preferredLang !== 'hindi' && (
                            <p className="text-[11px]"><strong className="text-stone-700 dark:text-stone-300">HI:</strong> "{cmd.hindi}"</p>
                          )}
                          {preferredLang !== 'hinglish' && (
                            <p className="text-[11px]"><strong className="text-stone-700 dark:text-stone-300">HINGLISH:</strong> "{cmd.hinglish}"</p>
                          )}
                        </div>
                      </div>

                      {/* AI Action Explanation */}
                      <p className="text-xs text-stone-600 dark:text-stone-300 bg-stone-50 dark:bg-[#1A1E26] p-2.5 rounded-xl border border-stone-100 dark:border-[#2D3544] leading-relaxed">
                        <span className="font-bold text-stone-700 dark:text-stone-200">AI Action:</span> {cmd.explanation}
                      </p>

                    </div>

                    {/* Action Bar: Try Command & Copy */}
                    <div className="pt-2 border-t border-stone-100 dark:border-[#2D3544] flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => handleSpeakDemo(primaryPhrase)}
                        className="p-2 text-stone-500 hover:text-emerald-700 dark:hover:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer"
                        title="Listen to pronunciation"
                      >
                        <Volume2 className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline text-[11px]">Listen</span>
                      </button>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleCopy(primaryPhrase, cmd.id)}
                          className="px-3 py-1.5 bg-stone-100 dark:bg-[#2A313E] hover:bg-stone-200 dark:hover:bg-[#343D4D] text-stone-700 dark:text-stone-200 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer"
                          title="Copy command text"
                        >
                          {isCopied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                          <span>{isCopied ? 'Copied!' : 'Copy'}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleTryCommand(primaryPhrase)}
                          className="px-3.5 py-1.5 bg-[#2D5A43] hover:bg-[#234634] dark:bg-[#388E5E] dark:hover:bg-[#2E774E] text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-xs transition-all cursor-pointer active:scale-95"
                          title="Open assistant and run this command"
                        >
                          <Mic className="w-3.5 h-3.5" />
                          <span>Try Command</span>
                        </button>
                      </div>
                    </div>

                  </div>
                );
              })}
            </div>
          )}

          {/* Multi-turn Context Conversations Highlight */}
          <div className="mt-6 p-5 rounded-2xl bg-emerald-50/70 dark:bg-[#1B2820] border border-emerald-200 dark:border-emerald-800 space-y-3">
            <div className="flex items-center gap-2 text-[#2D5A43] dark:text-emerald-300 font-extrabold text-sm">
              <CornerDownRight className="w-4 h-4" />
              <span>Conversational Memory Examples (Multi-turn Context)</span>
            </div>
            
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="p-3 bg-white dark:bg-[#20252E] rounded-xl border border-emerald-100 dark:border-[#2D3544] space-y-1.5">
                <p className="font-bold text-stone-800 dark:text-stone-200">1. Contextual Addition</p>
                <p className="text-stone-600 dark:text-stone-400"><strong>You:</strong> "Create a room called Kitchen."</p>
                <p className="text-[#2D5A43] dark:text-emerald-400"><strong>AI:</strong> "Kitchen room bana diya. Isme kya add karna hai?"</p>
                <p className="text-stone-600 dark:text-stone-400"><strong>You:</strong> "Ek fridge aur do tables."</p>
                <p className="text-emerald-800 dark:text-emerald-300 text-[11px] font-semibold">✓ Automatically adds fridge & 2 tables to the Kitchen.</p>
              </div>

              <div className="p-3 bg-white dark:bg-[#20252E] rounded-xl border border-emerald-100 dark:border-[#2D3544] space-y-1.5">
                <p className="font-bold text-stone-800 dark:text-stone-200">2. Ambiguity Clarification</p>
                <p className="text-stone-600 dark:text-stone-400"><strong>You:</strong> "Where is my charger?"</p>
                <p className="text-[#2D5A43] dark:text-emerald-400"><strong>AI:</strong> "I found 2 chargers: Black Fast Charger (Bedroom) and White USB Charger (Office). Which one?"</p>
                <p className="text-stone-600 dark:text-stone-400"><strong>You:</strong> "The black one."</p>
                <p className="text-emerald-800 dark:text-emerald-300 text-[11px] font-semibold">✓ Pins down exact item without guessing.</p>
              </div>
            </div>
          </div>

        </div>

        {/* Modal Footer */}
        <div className="p-4 sm:p-5 bg-stone-50 dark:bg-[#20252E] border-t border-stone-200 dark:border-[#2D3544] flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs text-stone-500 dark:text-stone-400">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span>Accessible anytime from <strong>Voice Assistant</strong> or <strong>Settings</strong>.</span>
          </div>

          <div className="flex items-center gap-2.5 w-full sm:w-auto justify-end">
            <button
              onClick={() => {
                triggerHaptic('tap');
                setIsVoiceHelpOpen(false);
              }}
              className="px-4 py-2.5 rounded-xl border border-stone-200 dark:border-[#323A48] bg-white dark:bg-[#2A313E] text-stone-700 dark:text-stone-200 text-xs font-bold hover:bg-stone-100 dark:hover:bg-[#343D4D] transition-all cursor-pointer"
            >
              Close
            </button>

            <button
              onClick={() => {
                triggerHaptic('tap');
                setIsVoiceHelpOpen(false);
                setIsVoiceModalOpen(true);
              }}
              className="px-5 py-2.5 rounded-xl bg-[#2D5A43] hover:bg-[#234634] dark:bg-[#388E5E] dark:hover:bg-[#2E774E] text-white text-xs font-black shadow-md flex items-center justify-center gap-2 transition-all cursor-pointer active:scale-95"
            >
              <Mic className="w-4 h-4" />
              <span>Open Voice Assistant</span>
            </button>
          </div>
        </div>

      </div>
    </div>
  );
};

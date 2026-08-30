import React from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Mic,
  BrainCircuit,
  Cpu,
  CheckCircle2,
  AlertCircle,
  Sparkles,
  MapPin,
  Package,
  Layers,
  Volume2,
  FolderPlus,
  Search,
  MoveRight,
  Trash2,
  CornerDownRight,
  ArrowRight,
  Activity,
  Zap,
  Globe
} from 'lucide-react';
import { CommandProcessState, CommandProcessStage } from '../types';

interface VoiceProcessPipelineProps {
  processState: CommandProcessState | null;
  currentSpeechTranscript?: string;
  isListening?: boolean;
  onConfirmPending?: () => void;
  onCancelPending?: () => void;
  onRetry?: () => void;
  compact?: boolean;
}

const STAGES: Array<{
  id: CommandProcessStage;
  labelEn: string;
  labelHi: string;
  subEn: string;
  subHi: string;
  icon: React.ComponentType<{ className?: string }>;
  color: string;
}> = [
  {
    id: 'LISTENING',
    labelEn: 'Listening',
    labelHi: 'सुनना',
    subEn: 'Audio Stream',
    subHi: 'ऑडियो इनपुट',
    icon: Mic,
    color: 'emerald'
  },
  {
    id: 'INTERPRETING',
    labelEn: 'Interpreting',
    labelHi: 'समझना',
    subEn: 'Intent & Entity Extraction',
    subHi: 'अर्थ व पहचान',
    icon: BrainCircuit,
    color: 'indigo'
  },
  {
    id: 'PROCESSING',
    labelEn: 'Processing',
    labelHi: 'प्रक्रिया',
    subEn: 'Executing Database Action',
    subHi: 'कार्रवाई व सत्यापन',
    icon: Cpu,
    color: 'amber'
  },
  {
    id: 'RESULT',
    labelEn: 'Result',
    labelHi: 'परिणाम',
    subEn: 'Outcome & Speech Output',
    subHi: 'उत्तर व ध्वनि',
    icon: CheckCircle2,
    color: 'emerald'
  }
];

function getStageIndex(stage?: CommandProcessStage): number {
  switch (stage) {
    case 'LISTENING': return 0;
    case 'INTERPRETING': return 1;
    case 'PROCESSING': return 2;
    case 'RESULT': return 3;
    case 'ERROR': return 3;
    default: return -1;
  }
}

export const VoiceProcessPipeline: React.FC<VoiceProcessPipelineProps> = ({
  processState,
  currentSpeechTranscript,
  isListening = false,
  onConfirmPending,
  onCancelPending,
  onRetry,
  compact = false
}) => {
  if (!processState && !isListening) {
    return null;
  }

  // Prioritize processState if an active command is being interpreted/processed/resulted
  const activeStage: CommandProcessStage = (processState && processState.stage && processState.stage !== 'IDLE')
    ? processState.stage
    : (isListening ? 'LISTENING' : (processState?.stage || 'IDLE'));

  const currentIndex = getStageIndex(activeStage);
  const isHindi = processState?.language === 'hi' || processState?.language === 'hinglish';
  const entities = processState?.entities;
  const isError = activeStage === 'ERROR';

  return (
    <div
      id="voice-process-pipeline"
      className="w-full rounded-2xl border border-stone-200/80 dark:border-stone-800/80 bg-white/95 dark:bg-stone-900/95 shadow-lg backdrop-blur-md overflow-hidden transition-all duration-300"
    >
      {/* Top Header: Visual Pipeline Milestones */}
      <div className="p-4 sm:p-5 border-b border-stone-100 dark:border-stone-800/70 bg-stone-50/50 dark:bg-stone-950/40">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <span className="relative flex h-2.5 w-2.5">
              <span
                className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${
                  isError
                    ? 'bg-rose-400'
                    : activeStage === 'RESULT'
                    ? 'bg-emerald-400'
                    : 'bg-emerald-500'
                }`}
              />
              <span
                className={`relative inline-flex rounded-full h-2.5 w-2.5 ${
                  isError
                    ? 'bg-rose-500'
                    : activeStage === 'RESULT'
                    ? 'bg-emerald-500'
                    : 'bg-emerald-600'
                }`}
              />
            </span>
            <span className="text-xs font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400">
              {isHindi ? 'लाइव कमांड प्रोसेस' : 'Live Command Lifecycle'}
            </span>
          </div>

          {/* Active Stage Pill */}
          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium ${
              isError
                ? 'bg-rose-100 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-900'
                : activeStage === 'RESULT'
                ? 'bg-emerald-100 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-900'
                : activeStage === 'PROCESSING'
                ? 'bg-amber-100 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-900'
                : activeStage === 'INTERPRETING'
                ? 'bg-indigo-100 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-900'
                : 'bg-emerald-100 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-900'
            }`}
          >
            {activeStage === 'LISTENING' && <Activity className="w-3.5 h-3.5 animate-pulse" />}
            {activeStage === 'INTERPRETING' && <BrainCircuit className="w-3.5 h-3.5 animate-spin" />}
            {activeStage === 'PROCESSING' && <Cpu className="w-3.5 h-3.5 animate-bounce" />}
            {activeStage === 'RESULT' && <CheckCircle2 className="w-3.5 h-3.5" />}
            {activeStage === 'ERROR' && <AlertCircle className="w-3.5 h-3.5" />}
            <span>
              {isHindi
                ? activeStage === 'LISTENING'
                  ? 'सुन रहा है...'
                  : activeStage === 'INTERPRETING'
                  ? 'समझ रहा है...'
                  : activeStage === 'PROCESSING'
                  ? 'प्रक्रिया जारी...'
                  : activeStage === 'RESULT'
                  ? 'पूर्ण परिणाम'
                  : 'त्रुटि'
                : activeStage === 'LISTENING'
                ? 'Listening...'
                : activeStage === 'INTERPRETING'
                ? 'Interpreting...'
                : activeStage === 'PROCESSING'
                ? 'Processing...'
                : activeStage === 'RESULT'
                ? 'Completed'
                : 'Error'}
            </span>
          </span>
        </div>

        {/* 4-Step Progress Connector */}
        <div className="grid grid-cols-4 gap-2 relative">
          {STAGES.map((st, idx) => {
            const isCompleted = currentIndex > idx || (activeStage === 'RESULT' && idx === 3);
            const isCurrent = currentIndex === idx && activeStage !== 'IDLE';
            const isPending = currentIndex < idx;
            const Icon = st.icon;

            return (
              <div key={st.id} className="flex flex-col items-center text-center relative group">
                {/* Step Connector Line */}
                {idx < STAGES.length - 1 && (
                  <div
                    className={`absolute top-4 left-1/2 w-full h-[2px] -z-0 transition-colors duration-500 ${
                      currentIndex > idx
                        ? 'bg-emerald-500'
                        : 'bg-stone-200 dark:bg-stone-800'
                    }`}
                  />
                )}

                {/* Step Circle */}
                <div
                  className={`relative z-10 flex items-center justify-center w-8 h-8 rounded-full text-xs font-bold transition-all duration-300 ${
                    isError && isCurrent
                      ? 'bg-rose-500 text-white shadow-md shadow-rose-500/20'
                      : isCompleted
                      ? 'bg-emerald-600 text-white shadow-md shadow-emerald-600/20'
                      : isCurrent
                      ? 'bg-indigo-600 text-white ring-4 ring-indigo-100 dark:ring-indigo-950/60 shadow-lg scale-110'
                      : 'bg-stone-100 dark:bg-stone-800 text-stone-400 dark:text-stone-500 border border-stone-200 dark:border-stone-700'
                  }`}
                >
                  {isCompleted ? (
                    <CheckCircle2 className="w-4 h-4" />
                  ) : (
                    <Icon className={`w-4 h-4 ${isCurrent ? 'animate-pulse' : ''}`} />
                  )}
                </div>

                {/* Step Label */}
                <div className="mt-2 flex flex-col items-center">
                  <span
                    className={`text-xs font-medium leading-tight ${
                      isCurrent
                        ? 'text-stone-900 dark:text-stone-100 font-semibold'
                        : isCompleted
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-stone-400 dark:text-stone-500'
                    }`}
                  >
                    {isHindi ? st.labelHi : st.labelEn}
                  </span>
                  <span className="text-[10px] text-stone-400 dark:text-stone-500 hidden sm:inline-block">
                    {isHindi ? st.subHi : st.subEn}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Main Body: Stage-Specific Contextual Feedback */}
      <div className="p-4 sm:p-5 space-y-4">
        {/* STAGE 1: LISTENING FEEDBACK */}
        {activeStage === 'LISTENING' && (
          <motion.div
            initial={{ opacity: 0, y: 5 }}
            animate={{ opacity: 1, y: 0 }}
            className="space-y-3"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                <Mic className="w-4 h-4 animate-bounce" />
                <span>{isHindi ? 'माइक्रोफ़ोन सक्रिय है...' : 'Microphone is active...'}</span>
              </div>

              {/* Simulated Equalizer wave */}
              <div className="flex items-center gap-1 h-4">
                <span className="w-1 bg-emerald-500 rounded-full h-2 animate-[pulse_0.4s_infinite]" />
                <span className="w-1 bg-emerald-500 rounded-full h-4 animate-[pulse_0.6s_infinite]" />
                <span className="w-1 bg-emerald-500 rounded-full h-3 animate-[pulse_0.5s_infinite]" />
                <span className="w-1 bg-emerald-500 rounded-full h-4 animate-[pulse_0.3s_infinite]" />
                <span className="w-1 bg-emerald-500 rounded-full h-1 animate-[pulse_0.7s_infinite]" />
              </div>
            </div>

            {/* Live Spoken Query Transcript */}
            <div className="p-3.5 rounded-xl bg-emerald-50/60 dark:bg-emerald-950/20 border border-emerald-200/60 dark:border-emerald-900/40 text-stone-800 dark:text-stone-100 text-sm font-medium">
              {currentSpeechTranscript || processState?.query ? (
                <span className="tracking-wide">
                  "{currentSpeechTranscript || processState?.query}"
                </span>
              ) : (
                <span className="text-stone-400 dark:text-stone-500 italic">
                  {isHindi
                    ? 'उदा. "Kitchen me chai patti add karo" या "Create new room Balcony"...'
                    : 'Speak now (e.g., "Add screwdriver in bedroom" or "Create new room Garage")...'}
                </span>
              )}
            </div>
          </motion.div>
        )}

        {/* STAGE 2: INTERPRETING (Understanding Intent + Entity Extraction) */}
        {activeStage === 'INTERPRETING' && (
          <motion.div
            initial={{ opacity: 0, y: 5 }}
            animate={{ opacity: 1, y: 0 }}
            className="space-y-3"
          >
            <div className="flex items-center gap-2 text-xs font-semibold text-indigo-600 dark:text-indigo-400">
              <BrainCircuit className="w-4 h-4 animate-spin text-indigo-500" />
              <span>
                {isHindi
                  ? 'शब्दों का अर्थ, कमरे और वस्तु की पहचान की जा रही है...'
                  : 'Interpreting voice intent & household entities...'}
              </span>
            </div>

            {/* Captured Command Box */}
            <div className="p-3.5 rounded-xl bg-stone-50 dark:bg-stone-800/60 border border-stone-200 dark:border-stone-700/60">
              <p className="text-xs text-stone-500 dark:text-stone-400 mb-1">
                {isHindi ? 'पहचाना गया इनपुट:' : 'Captured Voice Input:'}
              </p>
              <p className="text-sm font-medium text-stone-900 dark:text-stone-100">
                "{processState?.query || currentSpeechTranscript}"
              </p>
            </div>

            {/* Entity Extraction Badges Preview */}
            <div className="flex flex-wrap gap-2 pt-1">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800/60">
                <Sparkles className="w-3.5 h-3.5" />
                <span>Natural Language Parsing</span>
              </span>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium bg-stone-100 dark:bg-stone-800 text-stone-700 dark:text-stone-300 border border-stone-200 dark:border-stone-700">
                <Globe className="w-3.5 h-3.5" />
                <span>{isHindi ? 'भाषा: हिन्दी / Hinglish' : 'Language: English'}</span>
              </span>
            </div>
          </motion.div>
        )}

        {/* STAGE 3: PROCESSING (Database Action Execution) */}
        {activeStage === 'PROCESSING' && (
          <motion.div
            initial={{ opacity: 0, y: 5 }}
            animate={{ opacity: 1, y: 0 }}
            className="space-y-3"
          >
            <div className="flex items-center gap-2 text-xs font-semibold text-amber-600 dark:text-amber-400">
              <Cpu className="w-4 h-4 animate-bounce text-amber-500" />
              <span>
                {isHindi
                  ? 'डेटाबेस में बदलाव, रूम चेक और स्थान सत्यापन जारी है...'
                  : 'Executing database mutations & verifying household locations...'}
              </span>
            </div>

            {/* Extracted Entities Grid */}
            <div className="p-3.5 rounded-xl bg-amber-50/60 dark:bg-amber-950/20 border border-amber-200/70 dark:border-amber-900/40 space-y-2">
              <p className="text-xs font-medium text-amber-800 dark:text-amber-300">
                {isHindi ? 'सत्यापित विवरण (Entities):' : 'Identified Household Entities:'}
              </p>
              
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                {entities?.item && (
                  <div className="flex items-center gap-1.5 text-stone-800 dark:text-stone-200 bg-white/70 dark:bg-stone-900/50 p-2 rounded-lg border border-amber-100 dark:border-amber-900/30">
                    <Package className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                    <span className="font-semibold">{isHindi ? 'वस्तु:' : 'Item:'}</span>
                    <span className="truncate">{entities.item}</span>
                  </div>
                )}

                {entities?.room && (
                  <div className="flex items-center gap-1.5 text-stone-800 dark:text-stone-200 bg-white/70 dark:bg-stone-900/50 p-2 rounded-lg border border-amber-100 dark:border-amber-900/30">
                    <MapPin className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                    <span className="font-semibold">{isHindi ? 'कमरा:' : 'Room:'}</span>
                    <span className="truncate">{entities.room}</span>
                  </div>
                )}
              </div>
            </div>
          </motion.div>
        )}

        {/* STAGE 4: RESULT (Outcome & Speech Synthesis Output) */}
        {activeStage === 'RESULT' && (
          <motion.div
            initial={{ opacity: 0, y: 5 }}
            animate={{ opacity: 1, y: 0 }}
            className="space-y-3"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                <span>{isHindi ? 'सफलतापूर्वक परिणाम प्राप्त हुआ' : 'Action Completed Successfully'}</span>
              </div>
              <span className="text-[10px] text-stone-400">
                {processState?.completedAt ? new Date(processState.completedAt).toLocaleTimeString() : ''}
              </span>
            </div>

            {/* Answer Box */}
            <div className="p-4 rounded-xl bg-emerald-50/80 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/60 text-stone-900 dark:text-stone-50 space-y-2">
              <p className="text-sm font-medium leading-relaxed">
                {processState?.response?.message || processState?.stageMessage}
              </p>

              {/* Entity Badges Summary */}
              {entities && (entities.item || entities.room) && (
                <div className="flex flex-wrap gap-1.5 pt-2 border-t border-emerald-200/60 dark:border-emerald-900/40">
                  {entities.item && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium bg-emerald-100/80 dark:bg-emerald-900/50 text-emerald-800 dark:text-emerald-200">
                      <Package className="w-3 h-3" />
                      <span>{entities.item}</span>
                    </span>
                  )}
                  {entities.room && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium bg-emerald-100/80 dark:bg-emerald-900/50 text-emerald-800 dark:text-emerald-200">
                      <MapPin className="w-3 h-3" />
                      <span>{entities.room}</span>
                    </span>
                  )}
                  {entities.actionType && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium bg-stone-100 dark:bg-stone-800 text-stone-600 dark:text-stone-300">
                      <Zap className="w-3 h-3" />
                      <span>{entities.actionType}</span>
                    </span>
                  )}
                </div>
              )}
            </div>

            {/* Verbose Readback Confirmation Action Banner if Required */}
            {processState?.response?.requiresConfirmation && (
              <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 space-y-3">
                <div className="flex items-center gap-2 text-xs font-semibold text-amber-800 dark:text-amber-200">
                  <AlertCircle className="w-4 h-4 text-amber-600" />
                  <span>{isHindi ? 'कृपया पुष्टि करें:' : 'Please Confirm Action:'}</span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    id="btn-confirm-action"
                    onClick={onConfirmPending}
                    className="flex-1 py-2 px-3 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white transition-colors flex items-center justify-center gap-1.5 shadow-sm"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>{isHindi ? 'हाँ, करो (Yes, Proceed)' : 'Confirm'}</span>
                  </button>
                  <button
                    id="btn-cancel-action"
                    onClick={onCancelPending}
                    className="py-2 px-3 rounded-lg text-xs font-semibold bg-stone-200 hover:bg-stone-300 dark:bg-stone-800 dark:hover:bg-stone-700 text-stone-700 dark:text-stone-300 transition-colors"
                  >
                    {isHindi ? 'रद्द करें' : 'Cancel'}
                  </button>
                </div>
              </div>
            )}
          </motion.div>
        )}

        {/* STAGE ERROR */}
        {activeStage === 'ERROR' && (
          <motion.div
            initial={{ opacity: 0, y: 5 }}
            animate={{ opacity: 1, y: 0 }}
            className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/50 space-y-2"
          >
            <div className="flex items-center gap-2 text-xs font-semibold text-rose-700 dark:text-rose-300">
              <AlertCircle className="w-4 h-4 text-rose-500" />
              <span>{isHindi ? 'प्रक्रिया में समस्या आई' : 'Processing Encountered an Issue'}</span>
            </div>
            <p className="text-xs text-rose-800 dark:text-rose-200">
              {processState?.response?.error || processState?.stageMessage || 'Unknown error occurred'}
            </p>
            {onRetry && (
              <button
                onClick={onRetry}
                className="mt-2 text-xs font-medium text-rose-700 dark:text-rose-300 underline hover:no-underline"
              >
                {isHindi ? 'फिर से कोशिश करें' : 'Try Again'}
              </button>
            )}
          </motion.div>
        )}
      </div>
    </div>
  );
};

/**
 * Smart Home Memory - Command Bar
 * Rapid text & voice command interface for natural home inventory commands.
 */

import React, { useState } from 'react';
import { Send, Mic, Sparkles, Loader2, CornerDownLeft } from 'lucide-react';
import { useHome } from '../context/HomeContext';

export const CommandBar: React.FC = () => {
  const { executeCommand, setIsVoiceModalOpen } = useHome();
  const [inputText, setInputText] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const query = inputText.trim();
    if (!query || isSubmitting) return;

    setIsSubmitting(true);
    try {
      await executeCommand(query, 'TEXT');
      setInputText('');
    } catch (err) {
      console.error('Command submission error:', err);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleChipClick = (text: string) => {
    setInputText(text);
  };

  return (
    <div className="w-full max-w-4xl mx-auto space-y-3">
      {/* Main Input Form */}
      <form 
        onSubmit={handleSubmit}
        className="relative flex items-center bg-white rounded-2xl border-2 border-[#E8E6DF] focus-within:border-[#2D5A43] focus-within:ring-4 focus-within:ring-[#2D5A43]/10 shadow-sm transition-all overflow-hidden"
      >
        <div className="pl-4 text-[#8F8D83] shrink-0">
          <Sparkles className="w-5 h-5 text-[#2D5A43]" />
        </div>

        <input
          id="home-command-text-input"
          type="text"
          value={inputText}
          onChange={(e) => setInputText(e.target.value)}
          placeholder="Tell me what to remember or ask where anything is (English, Hindi, Hinglish)..."
          disabled={isSubmitting}
          className="w-full py-4 pl-3 pr-28 text-sm sm:text-base font-semibold text-black placeholder:text-stone-400 bg-white outline-none"
        />

        {/* Action Buttons inside Input */}
        <div className="absolute right-2 flex items-center gap-1.5">
          {/* Quick Voice Launcher */}
          <button
            type="button"
            id="command-bar-mic-btn"
            onClick={() => setIsVoiceModalOpen(true)}
            className="p-2 rounded-xl bg-emerald-50 text-[#2D5A43] hover:bg-emerald-100 active:scale-95 transition-all"
            title="Open Voice Assistant"
          >
            <Mic className="w-5 h-5" />
          </button>

          {/* Submit Text Button */}
          <button
            type="submit"
            id="command-bar-send-btn"
            disabled={!inputText.trim() || isSubmitting}
            className={`p-2.5 rounded-xl text-white font-medium flex items-center justify-center transition-all ${
              inputText.trim() && !isSubmitting
                ? 'bg-[#2D5A43] hover:bg-[#234634] active:scale-95 shadow-xs'
                : 'bg-stone-200 text-stone-400 cursor-not-allowed'
            }`}
          >
            {isSubmitting ? (
              <Loader2 className="w-5 h-5 animate-spin" />
            ) : (
              <Send className="w-5 h-5" />
            )}
          </button>
        </div>
      </form>

      {/* Suggestion Chips */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar py-1">
        <span className="text-xs font-semibold text-[#8F8D83] shrink-0">Try:</span>
        {[
          'Where is my screwdriver?',
          'Kitchen me kya kya hai?',
          'Screwdriver temporary living room me rakha hai',
          'Isko original jagah wapas kar do',
          'Mere saare chargers kaha hain?',
          'Bedroom ka QR code bana do',
        ].map((chip, idx) => (
          <button
            key={idx}
            type="button"
            onClick={() => handleChipClick(chip)}
            className="px-3 py-1 bg-white hover:bg-stone-50 border border-[#E8E6DF] rounded-full text-xs font-medium text-[#54524B] whitespace-nowrap transition-all hover:border-[#2D5A43]/40"
          >
            {chip}
          </button>
        ))}
      </div>
    </div>
  );
};

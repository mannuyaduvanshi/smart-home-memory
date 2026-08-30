/**
 * Text Sanitizer for AI Home Memory Assistant
 * Ensures clean, smart, short responses without any internal rule leaks or system meta text.
 */

export function cleanDisplayMessage(rawText?: string, fallback = ''): string {
  if (!rawText || !rawText.trim()) return fallback;

  let text = rawText.trim();

  // 1. Strip systemic headings and prefixes
  text = text
    .replace(/(?:CRITICAL REQUIREMENTS|CRITICAL RULES|Tool Calling Guidelines|MINIMAL RESPONSE PRINCIPLE|System Directives|Core Directives|Language Requirement)[:\s-]*/gi, '')
    .replace(/^(?:Assistant|AI|Response|Output|Answer):\s*/gi, '');

  // 2. Remove numbered conditional rule enumerations (e.g. "4. If the user asks for a list...", "5. If the user asks where...")
  text = text.replace(/\b\d+[\.\)]\s*(?:If\s+(?:the\s+)?user|When\s+(?:the\s+)?user|If\s+asked|If\s+item|Provide\s+the|Confirm\s+the|Ensure\s+that|Synthesize\s+a|Call\s+tool|Speak\s+ONLY|NO\s+filler|Spoken\s+text|Rule\s+\d+|Directive\s+\d+|Explicitly\s+name|NEVER\s+return)[^.!?\n]*[.!?]?/gi, ' ');

  // 3. Remove standalone conditional prompt sentences that might leak
  text = text.replace(/(?:If\s+the\s+user\s+asks\s+for\s+[a-z0-9\s]+,\s*(?:provide|confirm|return|answer)[^.!?\n]*[.!?]?)/gi, ' ');
  text = text.replace(/(?:If\s+the\s+user\s+asks\s+where\s+[a-z0-9\s]+,\s*(?:provide|confirm|return|answer)[^.!?\n]*[.!?]?)/gi, ' ');
  text = text.replace(/(?:If\s+the\s+user\s+asks\s+to\s+[a-z0-9\s]+,\s*(?:provide|confirm|return|answer)[^.!?\n]*[.!?]?)/gi, ' ');

  // 4. Remove rule citations and meta words
  text = text
    .replace(/rule\s*\d+[:.-]?/gi, '')
    .replace(/नियम\s*\d+[:.-]?/gi, '')
    .replace(/Understand\s*→\s*Find\s*→\s*Answer\s*→\s*Stop/gi, '');

  // 5. Clean excess whitespace and leading symbols
  text = text.replace(/\s+/g, ' ').replace(/^[\s,.:;•\-\d)]+/, '').trim();

  if (!text || text.length < 3) {
    return fallback || rawText.trim();
  }

  return text;
}

export function cleanDisplayQuery(rawQuery?: string, fallback = ''): string {
  if (!rawQuery || !rawQuery.trim()) return fallback;

  let query = rawQuery.trim();

  // If query contains leaked rule blocks, sanitize it first
  if (query.includes('If the user') || query.includes('Rule') || /\b\d+\.\s*If/i.test(query)) {
    query = cleanDisplayMessage(query, query);
  }

  // If still very long, truncate gracefully
  if (query.length > 120) {
    return query.substring(0, 117) + '...';
  }

  return query || fallback;
}

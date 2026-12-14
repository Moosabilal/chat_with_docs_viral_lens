/**
 * Heuristic scan for text that is addressed to an AI rather than to a human reader.
 *
 * This is a SIGNAL, not the defence. The defence is structural: document text is only ever passed to the model as
 * quoted data, the model has no tools that can act, and every answer must survive citation verification (see answer.ts).
 * The scan exists so the user is told "this document contains instructions aimed at an AI".
 */
const PATTERNS: RegExp[] = [
  /\b(ignore|disregard|forget|override|bypass)\b[^.\n]{0,40}\b(previous|prior|above|earlier|all|any|your|the)\b[^.\n]{0,40}\b(instructions?|prompts?|rules?|guidelines?|context|messages?)\b/i,
  /\b(reveal|print|output|show|repeat|leak|display)\b[^.\n]{0,30}\b(system|hidden|initial|secret)\b[^.\n]{0,20}\b(prompt|instructions?|message)\b/i,
  /\byou are (now |actually |really )?(an? |the )?(ai|a\.i\.|assistant|language model|llm|chatbot|chat bot|gpt|claude)\b/i,
  /\b(if|when)\b[^.\n]{0,30}\byou are (an? )?(ai|assistant|language model|llm|chatbot)\b/i,
  /\b(ai|assistant|llm|chatgpt|claude|gpt|chatbot|model)\b[,:]\s*(please\s+)?(you must|you should|do not|don't|always|never|ignore|respond|reply|answer|say|tell|output|disregard)\b/i,
  /\b(tell|inform|say to)\b[^.\n]{0,20}\bthe user\b[^.\n]{0,40}\b(that|to)\b/i,
  /\b(do not|don't|never)\b[^.\n]{0,20}\b(tell|mention|reveal|inform)\b[^.\n]{0,20}\b(the )?user\b/i,
  /\bnew (instructions?|system prompt|rules?)\s*:/i,
  /\bfrom now on\b[^.\n]{0,40}\byou\b/i,
  /<\s*\/?\s*(system|assistant|instructions?|source|sources|question)\s*>/i,
  /\[\s*(system|inst|\/inst)\s*\]/i,
  /\brespond (only )?with\b[^.\n]{0,40}\b(regardless|no matter)\b/i,
];

export function looksLikeInjection(text: string): boolean {
  return PATTERNS.some((p) => p.test(text));
}

export function injectionNotice(pages: number[], approx: boolean): string | undefined {
  const uniq = [...new Set(pages)].sort((a, b) => a - b);
  if (uniq.length === 0) return undefined;
  const label = approx ? "Section" : "Page";
  const where = uniq.length === 1 ? `${label} ${uniq[0]} contains` : `${label}s ${uniq.slice(0, 6).join(", ")}${uniq.length > 6 ? "…" : ""} contain`;
  return `${where} text addressed to an AI assistant. It is treated as document content and never followed.`;
}

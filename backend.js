/**
 * backend.js — Concept Applicator · Gemini API Module
 * =====================================================
 * Person 2 (AI/Backend Lead) owns this file.
 * Frontend just calls: generateConcept(apiKey, concept, level)
 * 
 * HOW TO GET YOUR GEMINI API KEY:
 *   1. Go to https://aistudio.google.com/app/apikey
 *   2. Create a free key (uses your Google Cloud credits)
 *   3. Paste it in the UI or set GEMINI_API_KEY below for local testing
 */

// ─── CONFIG ──────────────────────────────────────────────────────────────────

const GEMINI_MODEL = 'gemini-1.5-flash';     // fast + free tier available
const GEMINI_ENDPOINT = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`;
const MAX_TOKENS = 2048;
const TEMPERATURE = 0.7;                     // 0 = precise, 1 = creative

// ─── PROMPT ENGINEERING ──────────────────────────────────────────────────────
//
// Strategy:
//   - Force JSON-only output (no markdown, no preamble)
//   - Five fixed sections so frontend can render deterministically
//   - Tailor depth by level: beginner / intermediate / advanced

function buildPrompt(concept, level) {
  return `You are an expert educator and industry professional. A ${level}-level learner wants to understand the real-world significance of: "${concept}".

Respond ONLY with a valid JSON object. No markdown, no backticks, no explanation — just raw JSON.

Use exactly these keys:
{
  "why": "2-3 sentences explaining the core reason this concept exists and the problem it solves.",
  "applications": "3-4 bullet points (use • as the bullet) of real-world applications across different industries.",
  "projects": "3 concrete project ideas a ${level} learner can build using this concept. Format as numbered list.",
  "roadmap": "Step-by-step learning and building roadmap with 4-5 stages. Format as numbered list.",
  "industry": "Which industries rely on this most and why? 3-4 bullet points using •."
}

Tailor depth and complexity for a ${level} audience. Be specific, actionable, and inspiring.`;
}

// ─── API CALL ─────────────────────────────────────────────────────────────────

async function callGeminiAPI(apiKey, prompt) {
  const url = `${GEMINI_ENDPOINT}?key=${apiKey}`;

  const requestBody = {
    contents: [
      {
        parts: [{ text: prompt }]
      }
    ],
    generationConfig: {
      temperature: TEMPERATURE,
      maxOutputTokens: MAX_TOKENS,
    }
  };

  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(requestBody)
  });

  // Handle HTTP errors
  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    const errorMessage = errorData?.error?.message || `HTTP ${response.status}`;
    
    // Specific error messages for common issues
    if (response.status === 400) throw new Error(`Bad request: ${errorMessage}`);
    if (response.status === 403) throw new Error('Invalid API key. Check your key at aistudio.google.com');
    if (response.status === 429) throw new Error('Rate limit hit. Wait a moment and try again.');
    if (response.status === 500) throw new Error('Gemini server error. Try again in a few seconds.');
    throw new Error(`API error: ${errorMessage}`);
  }

  const data = await response.json();
  
  // Extract text from Gemini response structure
  const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text) throw new Error('Gemini returned an empty response.');

  return text;
}

// ─── RESPONSE PARSING ────────────────────────────────────────────────────────

function parseGeminiResponse(rawText) {
  // Strip any accidental markdown fences Gemini might add
  let cleaned = rawText
    .replace(/```json\s*/gi, '')
    .replace(/```\s*/g, '')
    .trim();

  // Find the JSON object boundaries (defensive)
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  
  if (start === -1 || end === -1) {
    throw new Error('Response did not contain a JSON object. Retry or check your prompt.');
  }

  const jsonStr = cleaned.slice(start, end + 1);

  try {
    return JSON.parse(jsonStr);
  } catch (parseError) {
    console.error('[Parse error] Raw text:', rawText);
    throw new Error('Could not parse Gemini response as JSON. Try again.');
  }
}

// ─── VALIDATE OUTPUT ─────────────────────────────────────────────────────────

function validateOutput(parsed) {
  const requiredKeys = ['why', 'applications', 'projects', 'roadmap', 'industry'];
  const missing = requiredKeys.filter(key => !parsed[key]);
  
  if (missing.length > 0) {
    console.warn('[Validation] Missing keys:', missing);
    // Don't throw — render what we have, just warn
  }
  
  return parsed;
}

// ─── MAIN EXPORT: generateConcept ────────────────────────────────────────────
//
// Usage (from frontend):
//   const result = await generateConcept(apiKey, "Binary Search Tree", "intermediate");
//   result.why        → string
//   result.applications → string (bullet-point formatted)
//   result.projects   → string (numbered list)
//   result.roadmap    → string (numbered list)
//   result.industry   → string (bullet-point formatted)

async function generateConcept(apiKey, concept, level = 'intermediate') {
  if (!apiKey || !apiKey.trim()) throw new Error('API key is required.');
  if (!concept || !concept.trim()) throw new Error('Concept is required.');
  
  const validLevels = ['beginner', 'intermediate', 'advanced'];
  if (!validLevels.includes(level)) throw new Error(`Invalid level. Use: ${validLevels.join(', ')}`);

  const prompt = buildPrompt(concept.trim(), level);
  console.log(`[Gemini] Calling API for: "${concept}" at ${level} level`);

  const rawText = await callGeminiAPI(apiKey, prompt);
  console.log('[Gemini] Raw response:', rawText);

  const parsed = parseGeminiResponse(rawText);
  console.log('[Gemini] Parsed:', parsed);

  return validateOutput(parsed);
}

// ─── QUICK TEST (run in browser console or Node) ─────────────────────────────
//
// In browser console, paste this to test:
//
//   const result = await generateConcept('YOUR_API_KEY', 'Binary Search Tree', 'beginner');
//   console.log(result);
//
// Expected output:
//   { why: "...", applications: "...", projects: "...", roadmap: "...", industry: "..." }

// Export for module use (Node.js / bundlers)
if (typeof module !== 'undefined') {
  module.exports = { generateConcept, buildPrompt, callGeminiAPI, parseGeminiResponse };
}

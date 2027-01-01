// Panggilan ke layanan AI. Berjalan di proses utama supaya kunci API tidak pernah sampai ke halaman.
import Anthropic from '@anthropic-ai/sdk';

export const PROVIDERS = {
  gemini: { name: 'Google Gemini', coords: 'norm', model: 'gemini-3.8-flash', models: ['gemini-3.8-flash', 'gemini-3.5-flash-lite', 'gemini-3.6-flash', 'gemini-4-argon'], keyUrl: 'https://aistudio.google.com/apikey' },
  claude: { name: 'Claude', coords: 'px', model: 'claude-opus-5-6', models: ['claude-opus-5-6', 'claude-sonnet-5-6', 'claude-haiku-5-5'], keyUrl: 'https://platform.claude.com/settings/keys' },
};
const GEMINI = 'https://generativelanguage.googleapis.com/v1beta';

export class AIError extends Error {
  constructor(code, message) { super(message); this.code = code; }
}
const T = {
  bad_key: (n) => `Kunci API ${n} ditolak. Periksa lagi di Pengaturan.`,
  rate_limited: (n) => `Batas pemakaian atau saldo ${n} habis. Tunggu sebentar, ganti model, atau periksa akunmu.`,
  bad_model: (n) => `Model yang dipilih tidak tersedia di akun ${n} kamu. Pilih model lain di Pengaturan.`,
  refused: (n) => `${n} menolak memproses halaman ini.`,
  upstream_error: (n) => `${n} sedang bermasalah. Coba lagi sebentar lagi.`,
  network: (n) => `Tidak bisa terhubung ke ${n}. Periksa koneksi internet.`,
  invalid_json: () => 'Jawaban AI tidak lengkap. Coba lagi.',
};
const fail = (code, name, detail) => new AIError(code, T[code](name) + (detail ? ` (${detail})` : ''));

/** Mengambil satu nilai JSON dari jawaban, juga bila dibungkus kalimat atau pagar kode. */
export function parseJSON(text) {
  const tries = [text, /```(?:json)?\s*([\s\S]*?)```/.exec(text)?.[1]];
  const a = text.search(/[[{]/), z = Math.max(text.lastIndexOf(']'), text.lastIndexOf('}'));
  if (a >= 0 && z > a) tries.push(text.slice(a, z + 1));
  for (const t of tries) if (t) try { return JSON.parse(t); } catch { /* coba bentuk berikutnya */ }
  throw fail('invalid_json');
}

async function gemini(path, key, body, signal) {
  const name = PROVIDERS.gemini.name;
  let res, data;
  try {
    res = await fetch(`${GEMINI}/${path}`, { method: body ? 'POST' : 'GET', headers: { 'x-goog-api-key': key, 'Content-Type': 'application/json' }, body: body && JSON.stringify(body), signal });
    data = await res.json().catch(() => ({}));
  } catch (e) {
    if (signal?.aborted) throw new AIError('cancelled', 'Dibatalkan.');
    throw fail('network', name);
  }
  if (res.ok) return data;
  const reason = data.error?.details?.find((d) => d.reason)?.reason, msg = String(data.error?.message || '').slice(0, 160);
  if (reason === 'API_KEY_INVALID' || res.status === 401 || res.status === 403) throw fail('bad_key', name);
  if (res.status === 429) throw fail('rate_limited', name);
  if (res.status === 404) throw fail('bad_model', name);
  throw fail('upstream_error', name, `${res.status} ${msg}`);
}
async function askGemini({ key, model, prompt, images, signal }) {
  const parts = [...images.map((b) => ({ inline_data: { mime_type: 'image/jpeg', data: Buffer.from(b).toString('base64') } })), { text: prompt }];
  const r = await gemini(`models/${encodeURIComponent(model)}:generateContent`, key, { contents: [{ role: 'user', parts }], generationConfig: { responseMimeType: 'application/json' } }, signal);
  const text = (r.candidates?.[0]?.content?.parts || []).filter((p) => !p.thought && p.text).map((p) => p.text).join('');
  if (!text) throw fail(r.promptFeedback?.blockReason || r.candidates?.[0]?.finishReason !== 'MAX_TOKENS' ? 'refused' : 'invalid_json', PROVIDERS.gemini.name);
  return text;
}

async function claudeCall(fn, signal) {
  const name = PROVIDERS.claude.name;
  try { return await fn(); } catch (e) {
    if (signal?.aborted || e instanceof Anthropic.APIUserAbortError) throw new AIError('cancelled', 'Dibatalkan.');
    if (e instanceof Anthropic.AuthenticationError || e instanceof Anthropic.PermissionDeniedError) throw fail('bad_key', name);
    if (e instanceof Anthropic.RateLimitError) throw fail('rate_limited', name);
    if (e instanceof Anthropic.NotFoundError) throw fail('bad_model', name);
    if (e instanceof Anthropic.APIConnectionError) throw fail('network', name);
    if (e instanceof Anthropic.APIError) throw fail('upstream_error', name, `${e.status ?? ''} ${String(e.error?.error?.message || '').slice(0, 160)}`.trim());
    throw e;
  }
}
async function askClaude({ key, model, prompt, images, signal }) {
  const client = new Anthropic({ apiKey: key });
  const content = [...images.map((b) => ({ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: Buffer.from(b).toString('base64') } })), { type: 'text', text: prompt }];
  // Bila model utama menolak karena kebijakan, API mencoba model cadangan sendiri. Haiku tidak punya cadangan.
  const spare = /haiku/.test(model) ? {} : { betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' };
  const r = await claudeCall(() => client.beta.messages.stream({ model, max_tokens: 64000, output_config: { effort: 'medium' }, ...spare, messages: [{ role: 'user', content }] }, { signal }).finalMessage(), signal);
  if (r.stop_reason === 'refusal') throw fail('refused', PROVIDERS.claude.name);
  return r.content.filter((b) => b.type === 'text').map((b) => b.text).join('');
}

export async function ask(o) {
  return parseJSON(await (o.provider === 'claude' ? askClaude(o) : askGemini(o)));
}

/** Memeriksa kunci dan mengembalikan model yang bisa dipakai akun itu. */
export async function listModels(provider, key) {
  if (provider === 'claude') {
    const page = await claudeCall(() => new Anthropic({ apiKey: key }).models.list({ limit: 100 }));
    return page.data.map((m) => m.id);
  }
  const r = await gemini('models?pageSize=1000', key);
  return (r.models || []).filter((m) => m.supportedGenerationMethods?.includes('generateContent')).map((m) => m.name.replace('models/', '')).filter((n) => /^gemini-/.test(n) && !/tts|image|live|audio|embedding|robotics|transcribe|omni|computer/.test(n));
}

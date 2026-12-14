const TRANSLATION_CACHE = new Map();
const MAX_CACHE_ENTRIES = 600;
const REQUEST_TIMEOUT_MS = 6000;

function setCache(key, value) {
  if (TRANSLATION_CACHE.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = TRANSLATION_CACHE.keys().next().value;
    if (oldestKey !== undefined) {
      TRANSLATION_CACHE.delete(oldestKey);
    }
  }
  TRANSLATION_CACHE.set(key, value);
}

async function fetchWithTimeout(url, options = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function translateViaDeepL(text, targetLang) {
  const apiKey = String(process.env.DEEPL_API_KEY || '').trim();
  if (!apiKey) return null;

  const isFreeKey = apiKey.endsWith(':fx');
  const endpoint = isFreeKey
    ? 'https://api-free.deepl.com/v2/translate'
    : 'https://api.deepl.com/v2/translate';

  const targetCode = targetLang === 'en' ? 'EN-US' : 'ES';

  const response = await fetchWithTimeout(endpoint, {
    method: 'POST',
    headers: {
      Authorization: `DeepL-Auth-Key ${apiKey}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      text: [text],
      source_lang: 'PT',
      target_lang: targetCode
    })
  });

  if (!response.ok) return null;
  const data = await response.json();
  const translated = data?.translations?.[0]?.text;
  return typeof translated === 'string' && translated.trim() ? translated.trim() : null;
}

async function translateViaLibreTranslate(text, targetLang) {
  const baseUrl = String(process.env.LIBRETRANSLATE_URL || '').trim().replace(/\/+$/, '');
  if (!baseUrl) return null;

  const payload = {
    q: text,
    source: 'pt',
    target: targetLang,
    format: 'text'
  };
  if (process.env.LIBRETRANSLATE_API_KEY) {
    payload.api_key = process.env.LIBRETRANSLATE_API_KEY;
  }

  const response = await fetchWithTimeout(`${baseUrl}/translate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });

  if (!response.ok) return null;
  const data = await response.json();
  const translated = data?.translatedText;
  return typeof translated === 'string' && translated.trim() ? translated.trim() : null;
}

async function translateViaGoogleGtx(text, targetLang) {
  const params = new URLSearchParams({
    client: 'gtx',
    sl: 'pt',
    tl: targetLang,
    dt: 't',
    q: text
  });

  const response = await fetchWithTimeout(
    `https://translate.googleapis.com/translate_a/single?${params.toString()}`,
    {
      method: 'GET',
      headers: { Accept: 'application/json' }
    }
  );

  if (!response.ok) return null;
  const data = await response.json();
  if (!Array.isArray(data?.[0])) return null;

  const joined = data[0]
    .map((segment) => (Array.isArray(segment) && typeof segment[0] === 'string' ? segment[0] : ''))
    .join('')
    .trim();

  return joined || null;
}

async function translateViaMyMemory(text, targetLang) {
  const params = new URLSearchParams({
    q: text.slice(0, 500),
    langpair: `pt|${targetLang}`
  });

  const response = await fetchWithTimeout(
    `https://api.mymemory.translated.net/get?${params.toString()}`,
    {
      method: 'GET',
      headers: { Accept: 'application/json' }
    }
  );

  if (!response.ok) return null;
  const data = await response.json();
  const translated = data?.responseData?.translatedText;
  if (typeof translated !== 'string' || !translated.trim()) return null;
  if (translated.toUpperCase().includes('MYMEMORY WARNING')) return null;
  return translated.trim();
}

async function translateSingleTarget(text, targetLang) {
  const clean = String(text || '').trim();
  if (!clean) return { text: '', fallback: false };

  const cacheKey = `${targetLang}:${clean}`;
  if (TRANSLATION_CACHE.has(cacheKey)) {
    return { text: TRANSLATION_CACHE.get(cacheKey), fallback: false };
  }

  const providers = [
    translateViaDeepL,
    translateViaLibreTranslate,
    translateViaGoogleGtx,
    translateViaMyMemory
  ];

  for (const provider of providers) {
    try {
      const result = await provider(clean, targetLang);
      if (result) {
        setCache(cacheKey, result);
        return { text: result, fallback: false };
      }
    } catch {
      continue;
    }
  }

  return { text: clean, fallback: true };
}

export async function translateFromPortuguese(rawText) {
  const pt = String(rawText || '').trim().slice(0, 5000);
  if (!pt) {
    return { pt: '', en: '', es: '', partialFallback: false };
  }

  const [enResult, esResult] = await Promise.all([
    translateSingleTarget(pt, 'en'),
    translateSingleTarget(pt, 'es')
  ]);

  return {
    pt,
    en: enResult.text,
    es: esResult.text,
    partialFallback: enResult.fallback || esResult.fallback
  };
}

export async function translateBatchFromPortuguese(entriesMap = {}) {
  const keys = Object.keys(entriesMap).slice(0, 50);
  const translated = {};
  let anyFallback = false;

  for (const key of keys) {
    const result = await translateFromPortuguese(entriesMap[key]);
    translated[key] = {
      pt: result.pt,
      en: result.en,
      es: result.es
    };
    if (result.partialFallback) anyFallback = true;
  }

  return {
    translations: translated,
    partialFallback: anyFallback
  };
}
const YOUTUBE_ID_REGEX = /^[a-zA-Z0-9_-]{11}$/;
const CACHE_TTL_MS = 10 * 60 * 1000;
const MAX_CACHE_ENTRIES = 500;

const metadataCache = new Map();

export function extractYoutubeId(rawInput) {
  const input = String(rawInput || '').trim();
  if (!input) return null;

  if (YOUTUBE_ID_REGEX.test(input)) {
    return input;
  }

  let parsedUrl;
  try {
    const withProtocol = /^https?:\/\//i.test(input) ? input : `https://${input}`;
    parsedUrl = new URL(withProtocol);
  } catch {
    return null;
  }

  const host = parsedUrl.hostname.replace(/^www\./i, '').toLowerCase();
  const pathParts = parsedUrl.pathname.split('/').filter(Boolean);

  if (host === 'youtu.be' && pathParts[0] && YOUTUBE_ID_REGEX.test(pathParts[0])) {
    return pathParts[0];
  }

  if (
    host === 'youtube.com' ||
    host === 'm.youtube.com' ||
    host === 'music.youtube.com' ||
    host === 'youtube-nocookie.com'
  ) {
    const vParam = parsedUrl.searchParams.get('v');
    if (vParam && YOUTUBE_ID_REGEX.test(vParam)) {
      return vParam;
    }

    if (
      (pathParts[0] === 'shorts' || pathParts[0] === 'embed' || pathParts[0] === 'live') &&
      pathParts[1] &&
      YOUTUBE_ID_REGEX.test(pathParts[1])
    ) {
      return pathParts[1];
    }
  }

  return null;
}

export function parseIso8601Duration(isoDuration) {
  const match = String(isoDuration || '').match(/^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/);
  if (!match) return 0;
  const hours = Number(match[1] || 0);
  const minutes = Number(match[2] || 0);
  const seconds = Number(match[3] || 0);
  return hours * 3600 + minutes * 60 + seconds;
}

function cleanVideoTitleDecorations(rawTitle) {
  return String(rawTitle || '')
    .replace(/\s*[\(\[]\s*(official\s*(music\s*)?video|official\s*audio|clipe\s*oficial|vídeo\s*oficial|video\s*oficial|lyric\s*video|áudio\s*oficial|audio\s*oficial|visualizer|hd|4k|remastered)\s*[\)\]]/gi, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

function cleanChannelArtist(channelTitle) {
  return String(channelTitle || '')
    .replace(/\s*-\s*Topic$/i, '')
    .replace(/VEVO$/i, '')
    .trim();
}

function splitArtistAndTitle(rawTitle, channelTitle) {
  const cleaned = cleanVideoTitleDecorations(rawTitle);
  const separators = [' - ', ' – ', ' — ', ' | '];

  for (const sep of separators) {
    const idx = cleaned.indexOf(sep);
    if (idx > 0 && idx < cleaned.length - sep.length) {
      const artist = cleaned.slice(0, idx).trim();
      const title = cleaned.slice(idx + sep.length).trim();
      if (artist && title) {
        return { artist: artist.slice(0, 255), title: title.slice(0, 255) };
      }
    }
  }

  return {
    artist: (cleanChannelArtist(channelTitle) || 'Artista Desconhecido').slice(0, 255),
    title: (cleaned || rawTitle || 'Sem título').slice(0, 255)
  };
}

function pickBestThumbnail(thumbnails) {
  if (!thumbnails || typeof thumbnails !== 'object') return null;
  return (
    thumbnails.maxres?.url ||
    thumbnails.standard?.url ||
    thumbnails.high?.url ||
    thumbnails.medium?.url ||
    thumbnails.default?.url ||
    null
  );
}

function setCache(youtubeId, data) {
  if (metadataCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = metadataCache.keys().next().value;
    if (oldestKey) metadataCache.delete(oldestKey);
  }
  metadataCache.set(youtubeId, {
    expiresAt: Date.now() + CACHE_TTL_MS,
    data
  });
}

export async function fetchYoutubeMetadata(rawUrlOrId) {
  const youtubeId = extractYoutubeId(rawUrlOrId);
  if (!youtubeId) {
    throw { status: 400, message: 'URL ou ID do YouTube inválido.' };
  }

  const cached = metadataCache.get(youtubeId);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.data;
  }

  const apiKey = String(process.env.YOUTUBE_API_KEY || '').trim();
  if (!apiKey) {
    throw {
      status: 503,
      message: 'YOUTUBE_API_KEY não configurada no servidor. Verifique o .env.prod.'
    };
  }

  const endpoint = new URL('https://www.googleapis.com/youtube/v3/videos');
  endpoint.searchParams.set('part', 'snippet,contentDetails,status');
  endpoint.searchParams.set('id', youtubeId);
  endpoint.searchParams.set('key', apiKey);

  let response;
  try {
    response = await fetch(endpoint.toString(), {
      method: 'GET',
      signal: AbortSignal.timeout(6000)
    });
  } catch (err) {
    throw {
      status: 504,
      message: 'Tempo esgotado ao consultar a API do YouTube. Tente novamente.'
    };
  }

  if (!response.ok) {
    let reason = '';
    try {
      const errBody = await response.json();
      reason = errBody?.error?.message || '';
    } catch {
      reason = '';
    }
    throw {
      status: response.status === 403 ? 502 : 500,
      message: reason
        ? `Falha na YouTube Data API: ${reason}`
        : 'Não foi possível consultar os metadados no YouTube.'
    };
  }

  const payload = await response.json();
  const item = Array.isArray(payload?.items) ? payload.items[0] : null;

  if (!item) {
    throw {
      status: 404,
      message: 'Vídeo não encontrado ou privado no YouTube.'
    };
  }

  const snippet = item.snippet || {};
  const contentDetails = item.contentDetails || {};
  const status = item.status || {};

  const durationSec = parseIso8601Duration(contentDetails.duration);
  if (durationSec <= 0) {
    throw {
      status: 400,
      message: 'Transmissões ao vivo ou vídeos sem duração definida não podem entrar no acervo.'
    };
  }

  const { artist, title } = splitArtistAndTitle(snippet.title, snippet.channelTitle);
  const warnings = [];

  if (contentDetails.contentRating?.ytRating === 'ytAgeRestricted') {
    warnings.push('Vídeo com restrição de idade (+18): será aprovado automaticamente no player Electron logado.');
  }
  if (status.privacyStatus === 'unlisted') {
    warnings.push('Vídeo não listado no YouTube.');
  }
  if (status.embeddable === false) {
    warnings.push('Incorporação desativada pelo canal (reprodução garantida apenas via app Electron).');
  }

  const metadata = {
    youtubeId,
    youtubeUrl: `https://www.youtube.com/watch?v=${youtubeId}`,
    rawTitle: snippet.title || '',
    channelTitle: snippet.channelTitle || '',
    title,
    artist,
    thumbnailUrl: pickBestThumbnail(snippet.thumbnails),
    durationSec,
    warnings
  };

  setCache(youtubeId, metadata);
  return metadata;
}

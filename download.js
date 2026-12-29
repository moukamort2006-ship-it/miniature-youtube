/**
 * Fonction serveur Vercel : télécharge uniquement des miniatures officielles YouTube
 * depuis https://img.youtube.com/vi/<ID>/<qualite>.jpg
 *
 * Aucun paramètre d'URL libre n'est accepté afin d'empêcher tout abus (SSRF / proxy ouvert).
 */

const VIDEO_ID_REGEX = /^[A-Za-z0-9_-]{11}$/;

const ALLOWED_QUALITIES = Object.freeze({
  maxresdefault: { file: 'maxresdefault.jpg', suffix: '1280x720' },
  sddefault: { file: 'sddefault.jpg', suffix: '640x480' },
  hqdefault: { file: 'hqdefault.jpg', suffix: '480x360' },
  mqdefault: { file: 'mqdefault.jpg', suffix: '320x180' },
});

const ALLOWED_IMAGE_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/webp',
  'image/png',
]);

const MAX_BYTES = 5 * 1024 * 1024; // 5 Mo
const FETCH_TIMEOUT_MS = 10000;

function pickQueryValue(value) {
  if (Array.isArray(value)) return value[0];
  return typeof value === 'string' ? value : '';
}

function sendJson(res, status, payload) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(payload));
}

function extFromContentType(contentType) {
  if (contentType === 'image/webp') return 'webp';
  if (contentType === 'image/png') return 'png';
  return 'jpg';
}

async function handler(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return sendJson(res, 405, {
      error: 'Méthode non autorisée. Utilisez GET.',
    });
  }

  const query = req.query || {};
  const id = pickQueryValue(query.id).trim();
  const qualityKey = pickQueryValue(query.quality).trim().toLowerCase();

  if (!VIDEO_ID_REGEX.test(id)) {
    return sendJson(res, 400, {
      error: 'Identifiant de vidéo YouTube invalide.',
    });
  }

  const quality = ALLOWED_QUALITIES[qualityKey];
  if (!quality) {
    return sendJson(res, 400, {
      error: 'Qualité non autorisée. Qualités acceptées : maxresdefault, sddefault, hqdefault, mqdefault.',
    });
  }

  const targetUrl = new URL(`https://img.youtube.com/vi/${id}/${quality.file}`);
  if (targetUrl.origin !== 'https://img.youtube.com') {
    return sendJson(res, 400, {
      error: 'Origine non autorisée.',
    });
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

  let upstream;
  try {
    upstream = await fetch(targetUrl.toString(), {
      method: 'GET',
      redirect: 'error',
      signal: controller.signal,
      headers: {
        'Accept': 'image/jpeg,image/webp,image/png;q=0.8,*/*;q=0.1',
      },
    });
  } catch (err) {
    clearTimeout(timer);
    if (err && err.name === 'AbortError') {
      return sendJson(res, 504, {
        error: 'Le serveur de YouTube a mis trop de temps à répondre.',
      });
    }
    return sendJson(res, 502, {
      error: 'Impossible de contacter le serveur d’images YouTube.',
    });
  }

  clearTimeout(timer);

  if (!upstream.ok) {
    return sendJson(res, upstream.status === 404 ? 404 : 502, {
      error: upstream.status === 404
        ? 'Cette qualité de miniature n’est pas disponible pour cette vidéo.'
        : 'Erreur lors de la récupération de l’image depuis YouTube.',
    });
  }

  const rawContentType = (upstream.headers.get('content-type') || '')
    .split(';')[0]
    .trim()
    .toLowerCase();

  if (!ALLOWED_IMAGE_TYPES.has(rawContentType)) {
    return sendJson(res, 502, {
      error: 'Le fichier renvoyé n’est pas une image valide.',
    });
  }

  const contentLength = Number(upstream.headers.get('content-length') || 0);
  if (contentLength > MAX_BYTES) {
    return sendJson(res, 502, {
      error: 'L’image dépasse la taille maximale autorisée.',
    });
  }

  let buffer;
  try {
    const arrayBuffer = await upstream.arrayBuffer();
    buffer = Buffer.from(arrayBuffer);
  } catch (err) {
    return sendJson(res, 502, {
      error: 'Impossible de lire le contenu de l’image.',
    });
  }

  if (buffer.length === 0 || buffer.length > MAX_BYTES) {
    return sendJson(res, 502, {
      error: 'Image vide ou trop volumineuse.',
    });
  }

  const ext = extFromContentType(rawContentType);
  const safeFilename = `miniature-youtube-${id}-${quality.suffix}.${ext}`;

  res.statusCode = 200;
  res.setHeader('Content-Type', rawContentType);
  res.setHeader('Content-Length', String(buffer.length));
  res.setHeader('Content-Disposition', `attachment; filename="${safeFilename}"`);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'public, max-age=86400, s-maxage=86400');
  res.end(buffer);
}

module.exports = handler;
module.exports.ALLOWED_QUALITIES = ALLOWED_QUALITIES;

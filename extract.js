/**
 * Extraction fiable de l'identifiant d'une vidéo YouTube
 * et construction des URLs de miniatures officielles.
 *
 * Compatible navigateur (window.YouTubeThumb) et Node.js (module.exports).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.YouTubeThumb = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const VIDEO_ID_REGEX = /^[A-Za-z0-9_-]{11}$/;

  const ALLOWED_YOUTUBE_HOSTS = new Set([
    'youtube.com',
    'm.youtube.com',
    'music.youtube.com',
    'youtube-nocookie.com',
  ]);

  const QUALITIES = [
    {
      key: 'maxresdefault',
      file: 'maxresdefault.jpg',
      label: 'HD maximale',
      resolution: '1280 × 720',
      width: 1280,
      height: 720,
      tag: 'HD',
    },
    {
      key: 'sddefault',
      file: 'sddefault.jpg',
      label: 'Standard',
      resolution: '640 × 480',
      width: 640,
      height: 480,
      tag: 'SD',
    },
    {
      key: 'hqdefault',
      file: 'hqdefault.jpg',
      label: 'Haute qualité',
      resolution: '480 × 360',
      width: 480,
      height: 360,
      tag: 'HQ',
    },
    {
      key: 'mqdefault',
      file: 'mqdefault.jpg',
      label: 'Moyenne',
      resolution: '320 × 180',
      width: 320,
      height: 180,
      tag: 'MQ',
    },
  ];

  const QUALITY_MAP = Object.create(null);
  QUALITIES.forEach(function (q) {
    QUALITY_MAP[q.key] = q;
  });

  function isValidVideoId(id) {
    return typeof id === 'string' && VIDEO_ID_REGEX.test(id);
  }

  /**
   * Extrait l'identifiant vidéo (11 caractères) depuis un lien YouTube.
   * Formats acceptés :
   * - youtube.com/watch?v=ID (avec ou sans paramètres, www., m., music.)
   * - youtu.be/ID
   * - youtube.com/shorts/ID
   * - youtube.com/live/ID
   * - youtube.com/embed/ID (ainsi que youtube-nocookie.com/embed/ID)
   *
   * @param {string} rawInput
   * @returns {{ ok: true, id: string } | { ok: false, reason: string, message: string }}
   */
  function extractYouTubeId(rawInput) {
    if (typeof rawInput !== 'string' || rawInput.trim().length === 0) {
      return {
        ok: false,
        reason: 'empty',
        message: 'Veuillez coller un lien de vidéo YouTube dans le champ ci-dessus.',
      };
    }

    var trimmed = rawInput.trim();

    // Refuse les schémas dangereux ou non web (javascript:, ftp:, etc.)
    var hasScheme = /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed);
    var candidateUrl = hasScheme ? trimmed : 'https://' + trimmed;

    var parsed;
    try {
      parsed = new URL(candidateUrl);
    } catch (e) {
      return {
        ok: false,
        reason: 'invalid_url',
        message: 'Ce lien ne semble pas valide. Vérifiez qu’il commence par https://www.youtube.com/ ou https://youtu.be/.',
      };
    }

    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return {
        ok: false,
        reason: 'invalid_protocol',
        message: 'Seuls les liens web YouTube (http:// ou https://) sont acceptés.',
      };
    }

    // Refuse les identifiants intégrés dans l'URL (ex: https://youtube.com@evil.com/...)
    if (parsed.username || parsed.password) {
      return {
        ok: false,
        reason: 'invalid_host',
        message: 'Ce lien n’est pas un lien YouTube valide.',
      };
    }

    var host = parsed.hostname.toLowerCase().replace(/^www\./, '');
    var segments = parsed.pathname.split('/').filter(Boolean);
    var videoId = null;

    if (host === 'youtu.be') {
      if (segments.length === 1) {
        videoId = segments[0];
      }
    } else if (ALLOWED_YOUTUBE_HOSTS.has(host)) {
      if (host === 'youtube-nocookie.com') {
        if (segments.length === 2 && segments[0] === 'embed') {
          videoId = segments[1];
        }
      } else if (segments.length === 1 && segments[0] === 'watch') {
        videoId = parsed.searchParams.get('v');
      } else if (
        segments.length === 2 &&
        (segments[0] === 'shorts' || segments[0] === 'live' || segments[0] === 'embed')
      ) {
        videoId = segments[1];
      }
    } else {
      return {
        ok: false,
        reason: 'not_youtube',
        message: 'Ce lien ne provient pas de YouTube. Utilisez un lien youtube.com ou youtu.be.',
      };
    }

    if (!videoId) {
      return {
        ok: false,
        reason: 'missing_id',
        message: 'Impossible de trouver l’identifiant de la vidéo. Formats acceptés : watch?v=, youtu.be/, /shorts/, /live/ et /embed/.',
      };
    }

    if (!isValidVideoId(videoId)) {
      return {
        ok: false,
        reason: 'invalid_id',
        message: 'L’identifiant de vidéo contenu dans ce lien est invalide (11 caractères attendus).',
      };
    }

    return { ok: true, id: videoId };
  }

  /**
   * Construit l'URL officielle img.youtube.com pour un ID et une qualité donnés.
   */
  function buildThumbnailUrl(videoId, qualityKey) {
    if (!isValidVideoId(videoId) || !QUALITY_MAP[qualityKey]) {
      return null;
    }
    return 'https://img.youtube.com/vi/' + videoId + '/' + QUALITY_MAP[qualityKey].file;
  }

  /**
   * Retourne la liste des miniatures candidates pour une vidéo.
   */
  function getThumbnailCandidates(videoId) {
    if (!isValidVideoId(videoId)) return [];
    return QUALITIES.map(function (q) {
      return {
        key: q.key,
        file: q.file,
        label: q.label,
        resolution: q.resolution,
        expectedWidth: q.width,
        expectedHeight: q.height,
        tag: q.tag,
        url: 'https://img.youtube.com/vi/' + videoId + '/' + q.file,
      };
    });
  }

  return {
    QUALITIES: QUALITIES,
    QUALITY_MAP: QUALITY_MAP,
    isValidVideoId: isValidVideoId,
    extractYouTubeId: extractYouTubeId,
    buildThumbnailUrl: buildThumbnailUrl,
    getThumbnailCandidates: getThumbnailCandidates,
  };
}));

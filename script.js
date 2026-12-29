(function () {
  'use strict';

  var yt = window.YouTubeThumb;
  if (!yt) return;

  // Éléments du DOM
  var form = document.getElementById('thumbnail-form');
  var urlInput = document.getElementById('url-input');
  var clearBtn = document.getElementById('clear-btn');
  var pasteBtn = document.getElementById('paste-btn');
  var submitBtn = document.getElementById('submit-btn');
  var formFeedback = document.getElementById('form-feedback');

  var loadingSection = document.getElementById('loading-section');
  var resultSection = document.getElementById('result-section');
  var mainPreviewImg = document.getElementById('main-preview-img');
  var selectedQualityBadge = document.getElementById('selected-quality-badge');
  var selectedResBadge = document.getElementById('selected-res-badge');
  var resultTitle = document.getElementById('result-title');
  var videoIdText = document.getElementById('video-id-text');
  var mainDownloadBtn = document.getElementById('main-download-btn');
  var qualityNotice = document.getElementById('quality-notice');
  var downloadFeedback = document.getElementById('download-feedback');
  var qualitiesGrid = document.getElementById('qualities-grid');
  var yearEl = document.getElementById('year');

  if (yearEl) {
    yearEl.textContent = String(new Date().getFullYear());
  }

  // État courant
  var activeRequestId = 0;
  var currentVideoId = null;
  var currentResults = [];
  var selectedKey = null;

  var IMAGE_PROBE_TIMEOUT_MS = 10000;

  function showFormError(message) {
    formFeedback.textContent = message;
    formFeedback.hidden = false;
  }

  function clearFormError() {
    formFeedback.textContent = '';
    formFeedback.hidden = true;
  }

  function showDownloadNotice(message, fallbackUrl) {
    downloadFeedback.textContent = '';
    var textNode = document.createTextNode(message);
    downloadFeedback.appendChild(textNode);

    if (fallbackUrl) {
      var link = document.createElement('a');
      link.href = fallbackUrl;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.className = 'feedback-link';
      link.textContent = 'Ouvrir l’image dans un nouvel onglet';
      downloadFeedback.appendChild(link);
    }

    downloadFeedback.hidden = false;
  }

  function clearDownloadNotice() {
    downloadFeedback.textContent = '';
    downloadFeedback.hidden = true;
  }

  function setSearching(isSearching) {
    submitBtn.disabled = isSearching;
    submitBtn.classList.toggle('is-loading', isSearching);
    var label = submitBtn.querySelector('.btn-label');
    if (label) {
      label.textContent = isSearching ? 'Recherche…' : 'Obtenir la miniature';
    }
    loadingSection.hidden = !isSearching;
    if (isSearching) {
      resultSection.hidden = true;
    }
  }

  function updateClearButton() {
    var hasValue = urlInput.value.trim().length > 0;
    clearBtn.hidden = !hasValue;
  }

  function getApiDownloadUrl(videoId, qualityKey) {
    return (
      '/api/download?id=' +
      encodeURIComponent(videoId) +
      '&quality=' +
      encodeURIComponent(qualityKey)
    );
  }

  function getFilename(item) {
    return (
      'miniature-youtube-' +
      currentVideoId +
      '-' +
      item.actualWidth +
      'x' +
      item.actualHeight +
      '.jpg'
    );
  }

  /**
   * Teste réellement si une image YouTube existe et n'est pas
   * l'image grise par défaut de 120×90.
   */
  function probeThumbnail(candidate) {
    return new Promise(function (resolve) {
      var img = new Image();
      var settled = false;

      var timer = setTimeout(function () {
        if (settled) return;
        settled = true;
        img.onload = null;
        img.onerror = null;
        resolve(Object.assign({}, candidate, {
          available: false,
          reason: 'timeout',
          actualWidth: 0,
          actualHeight: 0,
        }));
      }, IMAGE_PROBE_TIMEOUT_MS);

      img.onload = function () {
        if (settled) return;
        settled = true;
        clearTimeout(timer);

        var w = img.naturalWidth;
        var h = img.naturalHeight;
        // YouTube renvoie une image grise 120×90 quand la taille demandée n'existe pas
        var isGreyPlaceholder = w <= 120 && h <= 90;

        if (w === 0 || h === 0 || isGreyPlaceholder) {
          resolve(Object.assign({}, candidate, {
            available: false,
            reason: isGreyPlaceholder ? 'placeholder' : 'empty',
            actualWidth: w,
            actualHeight: h,
          }));
        } else {
          resolve(Object.assign({}, candidate, {
            available: true,
            reason: 'ok',
            actualWidth: w,
            actualHeight: h,
          }));
        }
      };

      img.onerror = function () {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve(Object.assign({}, candidate, {
          available: false,
          reason: 'error',
          actualWidth: 0,
          actualHeight: 0,
        }));
      };

      img.referrerPolicy = 'no-referrer';
      img.src = candidate.url;
    });
  }

  function updateMainPreview(item) {
    if (!item || !item.available) return;
    selectedKey = item.key;

    mainPreviewImg.src = item.url;
    mainPreviewImg.alt =
      'Miniature YouTube ' +
      currentVideoId +
      ' en ' +
      item.actualWidth +
      '×' +
      item.actualHeight;

    selectedQualityBadge.textContent = item.label;
    selectedResBadge.textContent = item.actualWidth + ' × ' + item.actualHeight;
    resultTitle.textContent = 'Miniature prête (' + item.actualWidth + ' × ' + item.actualHeight + ')';
    videoIdText.textContent = currentVideoId;

    mainDownloadBtn.href = getApiDownloadUrl(currentVideoId, item.key);
    mainDownloadBtn.setAttribute('download', getFilename(item));
    mainDownloadBtn.dataset.quality = item.key;

    clearDownloadNotice();
    highlightSelectedCard();
  }

  function highlightSelectedCard() {
    var cards = qualitiesGrid.querySelectorAll('.quality-card');
    cards.forEach(function (card) {
      card.classList.toggle('is-selected', card.dataset.key === selectedKey);
    });
  }

  /**
   * Lance le téléchargement via la fonction serveur Vercel /api/download.
   * Affiche un message clair en cas d'erreur ou d'aperçu local sans serveur.
   */
  async function triggerDownload(item, buttonEl) {
    if (!item || !item.available || !currentVideoId) return;

    clearDownloadNotice();

    var apiUrl = getApiDownloadUrl(currentVideoId, item.key);
    var filename = getFilename(item);
    var labelEl = buttonEl ? buttonEl.querySelector('.btn-label') : null;
    var originalText = labelEl ? labelEl.textContent : 'Télécharger';

    // Sur file://, la fonction serveur Vercel ne peut pas répondre
    if (window.location.protocol === 'file:') {
      showDownloadNotice(
        'Le téléchargement direct utilise la fonction serveur Vercel (/api/download), inactive lors d’une ouverture locale directe du fichier HTML. Une fois le site en ligne sur Vercel, ce bouton enregistrera l’image automatiquement.',
        item.url
      );
      return;
    }

    if (buttonEl) {
      buttonEl.classList.add('is-loading');
      buttonEl.classList.remove('is-success');
      buttonEl.setAttribute('aria-disabled', 'true');
      if (labelEl) labelEl.textContent = 'Préparation…';
    }

    try {
      var response = await fetch(apiUrl, { method: 'GET' });
      var contentType = (response.headers.get('content-type') || '').toLowerCase();

      if (!response.ok) {
        if (contentType.indexOf('application/json') !== -1) {
          var errData = await response.json().catch(function () { return {}; });
          throw new Error(errData.error || 'Impossible de télécharger cette image.');
        }
        throw new Error(
          'La fonction serveur /api/download n’est pas active sur cet aperçu local. Déployez le site sur Vercel pour activer le téléchargement direct.'
        );
      }

      if (contentType.indexOf('image/') !== 0) {
        throw new Error(
          'La fonction serveur /api/download n’a pas renvoyé une image valide. Vérifiez que le site est bien déployé sur Vercel.'
        );
      }

      var blob = await response.blob();
      if (!blob || blob.size === 0) {
        throw new Error('L’image téléchargée est vide.');
      }

      var objectUrl = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = objectUrl;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(function () {
        URL.revokeObjectURL(objectUrl);
      }, 2500);

      if (buttonEl) {
        buttonEl.classList.remove('is-loading');
        buttonEl.classList.add('is-success');
        if (labelEl) labelEl.textContent = 'Téléchargé ✓';
        setTimeout(function () {
          buttonEl.classList.remove('is-success');
          if (labelEl) labelEl.textContent = originalText;
        }, 2200);
      }
    } catch (err) {
      if (buttonEl) {
        buttonEl.classList.remove('is-loading');
        if (labelEl) labelEl.textContent = originalText;
      }
      var msg = err && err.message ? err.message : 'Erreur lors du téléchargement.';
      showDownloadNotice(msg, item.url);
    } finally {
      if (buttonEl) {
        buttonEl.removeAttribute('aria-disabled');
      }
    }
  }

  function renderQualityCards(results) {
    qualitiesGrid.innerHTML = '';

    results.forEach(function (item) {
      var card = document.createElement('article');
      card.className = 'quality-card ' + (item.available ? 'is-available' : 'is-unavailable');
      card.dataset.key = item.key;

      var thumbWrap = document.createElement('div');
      thumbWrap.className = 'quality-thumb-wrap' + (item.available ? '' : ' is-empty');

      if (item.available) {
        var thumbImg = document.createElement('img');
        thumbImg.src = item.url;
        thumbImg.alt = item.label + ' (' + item.actualWidth + '×' + item.actualHeight + ')';
        thumbImg.loading = 'lazy';
        thumbImg.referrerPolicy = 'no-referrer';
        thumbWrap.appendChild(thumbImg);

        var tag = document.createElement('span');
        tag.className = 'quality-tag';
        tag.textContent = item.tag;
        thumbWrap.appendChild(tag);
      } else {
        var emptyLabel = document.createElement('span');
        emptyLabel.textContent = 'Non disponible';
        thumbWrap.appendChild(emptyLabel);
      }

      var info = document.createElement('div');
      info.className = 'quality-info';

      var top = document.createElement('div');
      top.className = 'quality-top';

      var textBox = document.createElement('div');
      var nameEl = document.createElement('h3');
      nameEl.className = 'quality-name';
      nameEl.textContent = item.label;

      var resEl = document.createElement('p');
      resEl.className = 'quality-res';
      resEl.textContent = item.available
        ? item.actualWidth + ' × ' + item.actualHeight
        : item.resolution;

      textBox.appendChild(nameEl);
      textBox.appendChild(resEl);

      var statusBadge = document.createElement('span');
      statusBadge.className = 'badge ' + (item.available ? 'badge-green' : 'badge-muted');
      statusBadge.textContent = item.available ? 'Dispo' : 'Absente';

      top.appendChild(textBox);
      top.appendChild(statusBadge);

      var actions = document.createElement('div');
      actions.className = 'quality-actions';

      var dlBtn = document.createElement('a');
      dlBtn.className = 'btn btn-sm ' + (item.available ? 'btn-secondary' : 'btn-secondary is-disabled');
      if (item.available) {
        dlBtn.href = getApiDownloadUrl(currentVideoId, item.key);
        dlBtn.setAttribute('download', getFilename(item));
      } else {
        dlBtn.setAttribute('aria-disabled', 'true');
        dlBtn.tabIndex = -1;
      }

      var spinner = document.createElement('span');
      spinner.className = 'btn-spinner';
      spinner.setAttribute('aria-hidden', 'true');

      var btnLabel = document.createElement('span');
      btnLabel.className = 'btn-label';
      btnLabel.textContent = item.available ? 'Télécharger' : 'Indisponible';

      dlBtn.appendChild(spinner);
      dlBtn.appendChild(btnLabel);

      if (item.available) {
        dlBtn.addEventListener('click', function (e) {
          e.preventDefault();
          e.stopPropagation();
          updateMainPreview(item);
          triggerDownload(item, dlBtn);
        });

        card.addEventListener('click', function () {
          updateMainPreview(item);
          resultSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
        });
      }

      actions.appendChild(dlBtn);
      info.appendChild(top);
      info.appendChild(actions);

      card.appendChild(thumbWrap);
      card.appendChild(info);
      qualitiesGrid.appendChild(card);
    });

    highlightSelectedCard();
  }

  async function handleSubmit(event) {
    event.preventDefault();
    clearFormError();
    clearDownloadNotice();

    var extraction = yt.extractYouTubeId(urlInput.value);
    if (!extraction.ok) {
      resultSection.hidden = true;
      loadingSection.hidden = true;
      showFormError(extraction.message);
      urlInput.focus();
      return;
    }

    var requestId = ++activeRequestId;
    var videoId = extraction.id;
    currentVideoId = videoId;

    setSearching(true);

    var candidates = yt.getThumbnailCandidates(videoId);
    var results = await Promise.all(candidates.map(probeThumbnail));

    // Ignore si l'utilisateur a lancé une autre recherche entre-temps
    if (requestId !== activeRequestId) return;

    setSearching(false);
    currentResults = results;

    var bestAvailable = results.find(function (r) {
      return r.available;
    });

    if (!bestAvailable) {
      resultSection.hidden = true;
      showFormError(
        'Aucune miniature trouvée pour cette vidéo. Vérifiez que le lien correspond bien à une vidéo YouTube publique et existante.'
      );
      return;
    }

    // Message d'info si la HD maximale (1280×720) n'existe pas
    var hdResult = results[0];
    if (hdResult && !hdResult.available) {
      qualityNotice.textContent =
        'La qualité HD maximale (1280 × 720) n’est pas disponible pour cette vidéo. La meilleure qualité réelle trouvée (' +
        bestAvailable.actualWidth +
        ' × ' +
        bestAvailable.actualHeight +
        ') est affichée ci-dessus.';
      qualityNotice.hidden = false;
    } else {
      qualityNotice.textContent = '';
      qualityNotice.hidden = true;
    }

    renderQualityCards(results);
    updateMainPreview(bestAvailable);
    resultSection.hidden = false;

    resultSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  // Événements UI
  form.addEventListener('submit', handleSubmit);

  mainDownloadBtn.addEventListener('click', function (e) {
    e.preventDefault();
    var selectedItem = currentResults.find(function (r) {
      return r.key === selectedKey;
    });
    triggerDownload(selectedItem, mainDownloadBtn);
  });

  urlInput.addEventListener('input', function () {
    updateClearButton();
    if (!formFeedback.hidden) {
      clearFormError();
    }
  });

  clearBtn.addEventListener('click', function () {
    urlInput.value = '';
    updateClearButton();
    clearFormError();
    urlInput.focus();
  });

  pasteBtn.addEventListener('click', async function () {
    clearFormError();
    if (!navigator.clipboard || !navigator.clipboard.readText) {
      urlInput.focus();
      showFormError('Appuyez longuement (ou Ctrl+V) dans le champ pour coller votre lien.');
      return;
    }
    try {
      var text = await navigator.clipboard.readText();
      if (text) {
        urlInput.value = text.trim();
        updateClearButton();
        urlInput.focus();
      } else {
        showFormError('Votre presse-papiers est vide.');
      }
    } catch (err) {
      urlInput.focus();
      showFormError('Autorisez l’accès au presse-papiers ou collez le lien directement dans le champ.');
    }
  });

  updateClearButton();
})();

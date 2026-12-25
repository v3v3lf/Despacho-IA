/**
 * Content Script - Despacho Automatico BO v2
 * Executa em todos os frames, mas cada step so roda no frame correto.
 */

if (window.__sispInjected) {
  console.log('[BO Extension] Content script ja injetado neste frame.');
} else {
  window.__sispInjected = true;

// ---- AUTO-DETECÇÃO CONTÍNUA DO BO E RELATO INDIVIDUAL (MutationObserver) ----
// Monitora continuamente mudanças na SPA Angular do SISP (com debounce de 600ms).
// Ao detectar novo BO ou novo Relato Individual, atualiza o cache e notifica o popup.
(function observeRelatoChanges() {
  var lastFingerprint = '';
  var lastBoNumber = '';
  var debounceTimer = null;

  function buildFingerprint(boNum, text) {
    var norm = (text || '').replace(/\s+/g, ' ').trim();
    return (boNum || '') + '|' + norm.length + '|' + norm.slice(0, 120) + '|' + norm.slice(-80);
  }

  function extractBoNumberLocal(text) {
    if (window.DespachosCatalog && typeof window.DespachosCatalog.extractBoNumberFromText === 'function') {
      return window.DespachosCatalog.extractBoNumberFromText(text);
    }
    var m = (text || '').match(/(?:boletim\s+de\s+ocorr[êe]ncia|b\.?o\.?|registro)[:\s#º°nN]*([0-9]{4,6}[\.\/][0-9]{4}[\.\/][0-9]{4,8}|[0-9]{1,8}[\/\-][0-9]{4}(?:-(?:BO|BOCOP|TC|[A-Z]+))?)/i);
    return (m && m[1]) ? m[1].trim() : '';
  }

  function scanFrameForBo() {
    try {
      if (!document.body) return;
      var bodyText = document.body.innerText || document.body.textContent || '';
      if (!bodyText || bodyText.length < 150) return;
      if (isPortalShellText(bodyText)) return;
      var hasTargetMarker = /relato\s+individual|hist[óo]rico\s+(?:da\s+ocorr[êe]ncia|dos\s+fatos)|fatos?\s+comunicados?/i.test(bodyText);
      if (!hasTargetMarker) return;
      if (!/relato\s+individual/i.test(bodyText) && bodyText.length < 250) return;

      var boNumber = extractBoNumberLocal(bodyText);
      var fp = buildFingerprint(boNumber, bodyText);
      if (fp === lastFingerprint) return;

      var isDifferentBo = !!(lastFingerprint && (boNumber !== lastBoNumber || fp !== lastFingerprint));
      lastFingerprint = fp;
      lastBoNumber = boNumber;

      var mdText = '';
      try {
        if (typeof MarkItDownEngine !== 'undefined') {
          var engine = new MarkItDownEngine();
          var rawMd = engine.convert(document.body);
          if (typeof MarkItDownCleaner !== 'undefined') {
            mdText = MarkItDownCleaner.sanitize(rawMd, { boNumber: boNumber || '', fato: '' });
          } else {
            mdText = rawMd;
          }
        }
      } catch (errMd) {
        console.error('[BO Extension] Erro ao converter via MarkItDown:', errMd);
      }

      var hasDecidir = (window.DespachosCatalog && typeof window.DespachosCatalog.hasDecidirPosteriormenteNoBO === 'function')
        ? window.DespachosCatalog.hasDecidirPosteriormenteNoBO(bodyText)
        : false;

      chrome.storage.local.set({
        _sispRelatoText: bodyText,
        _sispRelatoMarkdown: mdText,
        _sispBoNumber: boNumber || '',
        _sispRelatoTimestamp: Date.now()
      });

      if (isDifferentBo || boNumber) {
        notify('BO_CHANGED', {
          boNumber: boNumber || '',
          hasRelato: true,
          hasDecidirPosteriormente: hasDecidir
        });
      }
      console.log('[BO Extension] Relato Individual DETECTADO (' + bodyText.length + ' chars, BO: ' + (boNumber || 'N/D') + ', MD: ' + mdText.length + ' chars).');
    } catch (e) {}
  }

  function scheduleScan() {
    if (debounceTimer) clearTimeout(debounceTimer);
    debounceTimer = setTimeout(scanFrameForBo, 600);
  }

  function startObserver() {
    if (!document.body) {
      setTimeout(startObserver, 250);
      return;
    }
    scanFrameForBo();
    setTimeout(scanFrameForBo, 1200);
    setTimeout(scanFrameForBo, 3000);
    var observer = new MutationObserver(scheduleScan);
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      characterData: true
    });
  }

  startObserver();
})();

// ============================
// IDENTIFICACAO DO FRAME
// ============================
// Frame principal: ng-version="16.1.4", tem ngx-overlay, NAO tem boin-arvore-registro
// Frame do formulario: ng-version="9.0.4", tem boin-arvore-registro, arvore-despacho, etc.
// Frame da lista de BOs: tem tabela com linhas EE + numeros de BO

function isMainFrame() {
  return window.self === window.top;
}

function isFormFrame() {
  // Angular elements or specific structure
  if (document.querySelector('boin-arvore-registro')) return true;
  if (document.querySelector('.arvore-registro')) return true;
  if (document.querySelector('mat-expansion-panel')) return true;

  var text = '';
  try { text = document.body ? (document.body.innerText || '') : ''; } catch (e) { return false; }

  // More relaxed keywords for form (supports both modern Angular and Legacy portal)
  var hasMarkers = (
    text.includes('Encaminhamento Interno') ||
    text.includes('Outros Despachos') ||
    text.includes('Histórico do BO') ||
    text.includes('Historico do BO') ||
    text.includes('Esclarecimento / Despacho') ||
    text.includes('Relato Individual') ||
    (text.includes('Salvar') && (text.includes('BO') || text.includes('Despacho') || text.includes('Ocorrência') || text.includes('Ocorrencia')))
  );

  return hasMarkers && text.length > 50;
}

function isListFrame() {
  // Relaxed table detection
  var hasTable = document.querySelector('table, tbody, .table, mat-table, [role="table"]');
  if (!hasTable) return false;

  var text = '';
  try { text = (document.body ? (document.body.innerText || '') : '').toLowerCase(); } catch (e) { return false; }

  // Pattern for BO number (e.g. 123/2023 or 1234/2024 or 12345/2024)
  var hasBoPattern = /\d+\/\d{4}/.test(text);

  // High confidence markers for list
  var hasListMarkers = (
    text.includes('pendentes') ||
    text.includes('recebidos') ||
    text.includes('aguardando') ||
    text.includes('registros desta unidade') ||
    text.includes('recebidos de outras unidades') ||
    text.includes('administração de despachos') ||
    text.includes('administracao de despachos') ||
    text.includes('boletins de ocorrencia') ||
    text.includes('boletins de ocorrência') ||
    (text.includes('bo') && hasBoPattern)
  );

  return hasListMarkers;
}

function frameType() {
  if (isFormFrame()) return 'FORM';
  if (isListFrame()) return 'LIST';
  if (isMainFrame()) return 'MAIN';
  return 'OTHER';
}

// ============================
// DESPACHOS (fonte única: src/despachos_catalog.js)
// ============================
var _catalog = (typeof window !== 'undefined' && window.DespachosCatalog) ? window.DespachosCatalog : null;
var DESPACHOS = _catalog ? _catalog.getDespachosMap() : {};
var DETECTION_KEYWORDS = _catalog ? _catalog.DETECTION_KEYWORDS : {};
var DETECTION_PRIORITY = _catalog ? _catalog.DETECTION_PRIORITY : [];

// ============================
// UTILS
// ============================
function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

function notify(type, payload) {
  var evId = Date.now() + '_' + Math.random().toString(36).slice(2, 8);
  chrome.runtime.sendMessage(Object.assign({ type: type, _evId: evId }, payload || {})).catch(function () { });
}

function log(msg, level) {
  level = level || 'info';
  console.log('[BO:' + frameType() + '] ' + msg);
  notify('LOG', { msg: msg, level: level });
}

function findByText(selector, text) {
  var t = (text || '').toLowerCase();
  return Array.from(document.querySelectorAll(selector))
    .find(function (el) {
      var content = (el.textContent || '').trim().toLowerCase();
      var val = (el.value || '').trim().toLowerCase();
      // Verifica texto interno ou atributo value (comum em inputs do SISP)
      return content.includes(t) || val.includes(t);
    });
}

function fastClick(el) {
  if (!el) return false;
  el.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
  el.click();
  return true;
}

function isVisibleElement(el) {
  if (!el) return false;
  var r = el.getBoundingClientRect ? el.getBoundingClientRect() : { width: 0, height: 0 };
  var st = window.getComputedStyle ? window.getComputedStyle(el) : null;
  // Se r.width/height são 0, o elemento não está renderizado ou está display:none
  return (!st || (st.display !== 'none' && st.visibility !== 'hidden')) && (r.width > 0 || r.height > 0);
}

// Cache para texto do BO (evita múltiplas chamadas a innerText)
var cachedBoText = null;
var cachedBoTextTime = 0;

function getBoTextLower() {
  var now = Date.now();
  // Cache válido por 200ms (suficiente para múltiplas chamadas em sequência)
  if (cachedBoText && (now - cachedBoTextTime) < 200) {
    return cachedBoText;
  }
  cachedBoText = document.body.innerText ? document.body.innerText.toLowerCase() : '';
  cachedBoTextTime = now;
  return cachedBoText;
}

function analyzeBO() {
  var text = getBoTextLower();
  if (!text) return null;

  for (var i = 0; i < DETECTION_PRIORITY.length; i++) {
    var tipo = DETECTION_PRIORITY[i];
    var kws = DETECTION_KEYWORDS[tipo] || [];
    for (var j = 0; j < kws.length; j++) {
      if (kws[j] && text.includes(kws[j].toLowerCase())) {
        return tipo;
      }
    }
  }
  return null;
}

function hasDecidirPosteriormenteNoBO(texto) {
  if (_catalog && typeof _catalog.hasDecidirPosteriormenteNoBO === 'function') {
    return _catalog.hasDecidirPosteriormenteNoBO(texto);
  }
  if (!texto || typeof texto !== 'string') return false;
  var norm = texto.normalize('NFC').replace(/\s+/g, ' ');
  var idxOutras = norm.search(/outras\s+informa[cç][oõ]es\s*:?/i);
  if (idxOutras === -1) return false;
  var trecho = norm.slice(idxOutras);
  return /deseja\s+decidir\s+posteriormente\s+sobre\s+o\s+direito\s+de\s+representa[cç][aã]o\s+ou\s+queixa[\s\S]{0,350}?autor\s+do\s+fato\.?/i.test(trecho);
}

function extractBoNumber(texto) {
  if (_catalog && typeof _catalog.extractBoNumberFromText === 'function') {
    return _catalog.extractBoNumberFromText(texto);
  }
  return '';
}

function isOverlayLoading() {
  try {
    var loader = document.querySelector('.ngx-overlay');
    if (loader) {
      var st = window.getComputedStyle ? window.getComputedStyle(loader) : null;
      var visible = loader.style.opacity !== '0' && loader.style.display !== 'none' &&
        (!st || (st.display !== 'none' && st.visibility !== 'hidden' && st.opacity !== '0'));
      if (visible && (loader.offsetParent !== null || (loader.getBoundingClientRect && loader.getBoundingClientRect().height > 0))) {
        return true;
      }
    }
    var txt = (document.body ? (document.body.innerText || '') : '').trim();
    if (txt.length < 450 && /\baguarde\.{2,}/i.test(txt) && !/relato\s+individual|fatos?\s+comunicados?/i.test(txt)) {
      return true;
    }
  } catch (e) {}
  return false;
}

function isPortalShellText(text) {
  if (typeof MarkItDownCleaner !== 'undefined' && typeof MarkItDownCleaner.isPortalShellOnly === 'function') {
    return MarkItDownCleaner.isPortalShellOnly(text);
  }
  var t = (text || '').toLowerCase();
  if (!t.trim()) return true;
  var hasBoMarkers = /relato\s+individual|fatos?\s+comunicados?|hist[óo]rico\s+(?:da\s+ocorr[êe]ncia|dos\s+fatos)|encaminhamento\s+interno/i.test(t);
  if (hasBoMarkers) return false;
  return /sess[aã]o\s+do\s+sisp|sess[aã]o\s+oauth|usu[aá]rios\s+on-?line|ciasc|\/portal\//i.test(t);
}

async function waitForOverlayGone(timeout) {
  timeout = timeout || 3500;
  var elapsed = 0;
  while (elapsed < timeout) {
    var loader = document.querySelector('.ngx-overlay');
    var gone = !loader || loader.style.opacity === '0' || loader.style.display === 'none' || !loader.offsetParent;
    if (gone && elapsed >= 300) return true;
    await sleep(150);
    elapsed += 150;
  }
  return true;
}

// ============================
// DEBUG
// ============================
function debugDOM() {
  var iframes = Array.from(document.querySelectorAll('iframe'));
  var iframeSrcs = iframes
    .slice(0, 3)
    .map(function (f) { return (f.getAttribute('src') || f.src || '(sem src)').substring(0, 80); })
    .join(', ');
  var info = 'DOM[' + frameType() + ']: ' +
    'tables=' + document.querySelectorAll('table').length +
    ' tbody-rows=' + document.querySelectorAll('tbody tr').length +
    ' buttons=' + document.querySelectorAll('button').length +
    ' contenteditable=' + document.querySelectorAll('[contenteditable]').length +
    ' textarea=' + document.querySelectorAll('textarea').length +
    ' iframes=' + iframes.length +
    (iframeSrcs ? ' [' + iframeSrcs + ']' : '');
  console.log('[BO DEBUG]', info);
  console.log('[BO DEBUG HTML]', document.body.innerHTML.substring(0, 600));
  notify('LOG', { msg: info, level: 'info' });
}

// ============================
// WAIT FOR ELEMENT / ANGULAR
// ============================
async function waitUntilOverlayClears(timeout, initialGraceMs) {
  timeout = timeout || 6000;
  initialGraceMs = initialGraceMs || 0;
  if (initialGraceMs > 0) await sleep(initialGraceMs);
  var elapsed = 0;
  while (elapsed < timeout) {
    if (!isOverlayLoading()) return true;
    await sleep(150);
    elapsed += 150;
  }
  return !isOverlayLoading();
}

async function waitForAngular(selector, timeout) {
  timeout = timeout || 12000;
  // Só retorna imediatamente se o seletor existe E nenhum overlay/loading está ativo
  if (!isOverlayLoading() && document.querySelector(selector)) return true;

  var elapsed = 0;
  while (elapsed < timeout) {
    if (!isOverlayLoading() && document.querySelector(selector)) return true;
    await sleep(200);
    elapsed += 200;
  }
  return !!document.querySelector(selector);
}

// ============================
// STEP 1 - Lista de BOs (roda no frame com a tabela)
// ============================
function isBoRow(tr) {
  var cells = tr.querySelectorAll('td');
  if (cells.length < 2) return false;
  var cell1 = cells.length > 1 ? cells[1].textContent.trim() : '';
  if (/\d{4,}\/\d{4}-(BO|BOCOP)/i.test(cell1)) return true;
  var cell0 = cells[0].textContent.trim();
  if (cell0 === 'EE' && cells.length >= 4) return true;
  var full = tr.textContent;
  if (/\d{2}\/\d{2}\/\d{4}\s+\d{2}:\d{2}/.test(full) && /\d{4,}\/\d{4}/.test(full)) return true;
  return false;
}

function isElementActiveTab(el) {
  if (!el) return false;
  var candidates = [el];
  var ancestor = el.closest && el.closest('button, a, label, mat-tab-label, .mat-tab-label, li');
  if (ancestor && ancestor !== el) candidates.push(ancestor);

  for (var i = 0; i < candidates.length; i++) {
    var c = candidates[i];
    if (!c) continue;
    if (c.getAttribute) {
      if (c.getAttribute('aria-selected') === 'true' || c.getAttribute('aria-pressed') === 'true') {
        return true;
      }
      var forId = c.getAttribute('for');
      if (forId) {
        var linked = document.getElementById(forId);
        if (linked && linked.checked) return true;
      }
    }
    var cls = c.classList;
    if (cls && (cls.contains('active') || cls.contains('selected') || cls.contains('mat-tab-label-active'))) {
      return true;
    }
    if (c.querySelector && c.querySelector('input[type="radio"]:checked, input[type="checkbox"]:checked')) {
      return true;
    }
  }
  return false;
}

function findBestBoRowTarget() {
  var tbodies = Array.from(document.querySelectorAll('table tbody, tbody'));
  // Prioriza tbodies visíveis
  tbodies.sort(function (a, b) {
    return (isVisibleElement(b) ? 1 : 0) - (isVisibleElement(a) ? 1 : 0);
  });

  // 1. Linha de BO validada em tbody (preferindo visível)
  for (var ti = 0; ti < tbodies.length; ti++) {
    var tb = tbodies[ti];
    var rows = Array.from(tb.querySelectorAll('tr'));
    rows.sort(function (a, b) {
      return (isVisibleElement(b) ? 1 : 0) - (isVisibleElement(a) ? 1 : 0);
    });
    for (var r = 0; r < rows.length; r++) {
      if (isBoRow(rows[r])) {
        var cells = rows[r].querySelectorAll('td');
        return {
          row: rows[r],
          target: cells[2] || cells[1] || cells[0] || rows[r],
          validated: true
        };
      }
    }
  }

  // 2. Primeira linha visível não-vazia em tbody visível
  for (var t2 = 0; t2 < tbodies.length; t2++) {
    if (!isVisibleElement(tbodies[t2])) continue;
    var visRows = Array.from(tbodies[t2].querySelectorAll('tr')).filter(isVisibleElement);
    for (var vr = 0; vr < visRows.length; vr++) {
      var vc = visRows[vr].querySelectorAll('td');
      if (vc.length > 0 && (visRows[vr].textContent || '').trim().length > 0) {
        return {
          row: visRows[vr],
          target: vc[2] || vc[1] || vc[0],
          validated: false
        };
      }
    }
  }

  // 3. Fallback: primeira linha não-vazia em qualquer tbody
  for (var t3 = 0; t3 < tbodies.length; t3++) {
    var anyRows = Array.from(tbodies[t3].querySelectorAll('tr'));
    for (var ar = 0; ar < anyRows.length; ar++) {
      var ac = anyRows[ar].querySelectorAll('td');
      if (ac.length > 0 && (anyRows[ar].textContent || '').trim().length > 0) {
        return {
          row: anyRows[ar],
          target: ac[2] || ac[1] || ac[0],
          validated: false
        };
      }
    }
  }

  // 4. Fallback: td com numero de BO
  var tds = document.querySelectorAll('td');
  for (var t = 0; t < tds.length; t++) {
    if (/\d{4,}\/\d{4}-(BO|BOCOP)/i.test((tds[t].textContent || '').trim())) {
      var pRow = tds[t].closest('tr') || tds[t];
      var pCells = pRow.querySelectorAll ? pRow.querySelectorAll('td') : [];
      return {
        row: pRow,
        target: pCells[2] || pCells[1] || tds[t],
        validated: true,
        fromTdFallback: true
      };
    }
  }

  return null;
}

function isActionableButton(el) {
  if (!el || !isVisibleElement(el)) return false;
  if (el.disabled) return false;
  if (el.getAttribute && el.getAttribute('aria-disabled') === 'true') return false;
  if (el.classList && el.classList.contains('disabled')) return false;
  return true;
}

function findVisibleResumoButton() {
  var candidates = Array.from(document.querySelectorAll('button, a'));
  return candidates.find(function (el) {
    if (!isActionableButton(el)) return false;
    var txt = (el.textContent || el.value || '').trim().toLowerCase();
    var title = (el.getAttribute && el.getAttribute('title') || '').trim().toLowerCase();
    var aria = (el.getAttribute && el.getAttribute('aria-label') || '').trim().toLowerCase();
    return txt.includes('resumo') || title.includes('resumo') || aria.includes('resumo');
  }) || null;
}

async function step1_clickFirstBO() {
  if (window.isRunningStep1) {
    log('Passo 1 já em execução neste frame — ignorando duplicata.', 'info');
    return;
  }
  window.isRunningStep1 = true;

  try {
    log('Iniciando Passo 1 no frame ' + frameType() + '...', 'info');

    // Wait up to 4 seconds for this frame to look like a list
    var isList = false;
    for (var i = 0; i < 20; i++) {
      if (isListFrame()) { isList = true; break; }
      await sleep(200);
    }

    if (!isList) {
      if (document.body && document.body.innerText.length < 100) {
        log('Frame vazio ou não carregado. Ignorando clique.', 'warning');
      }
      return;
    }

    log('Frame lista confirmado. Aguardando BOs aparecerem...', 'info');

    await waitUntilOverlayClears(6000);
    await waitForAngular('table tbody tr, tbody tr, [class*="pendente"]', 12000);

    // Localiza botão/aba "Pendentes" (prioriza exato e visível)
    var allEls = Array.from(document.querySelectorAll('button, a, label, span, mat-tab-label, .mat-tab-label-content'));
    var pendentesBtn = null;

    log('Buscando botão "Pendentes" entre ' + allEls.length + ' elementos...', 'info');

    for (var p1 = 0; p1 < allEls.length; p1++) {
      var txt = (allEls[p1].textContent || '').trim().toLowerCase();
      if ((txt === 'pendentes' || txt === 'pendente') && isVisibleElement(allEls[p1])) {
        pendentesBtn = allEls[p1];
        log('Botão "Pendentes" visível encontrado.', 'info');
        break;
      }
    }

    if (!pendentesBtn) {
      for (var p2 = 0; p2 < allEls.length; p2++) {
        var txt2 = (allEls[p2].textContent || '').toLowerCase();
        if (txt2.includes('pendente') && isVisibleElement(allEls[p2])) {
          pendentesBtn = allEls[p2];
          log('Botão contendo "pendente" visível encontrado.', 'info');
          break;
        }
      }
    }

    if (!pendentesBtn) {
      log('Nenhum botão "Pendentes" visível. Tentando fallback no DOM...', 'warning');
      for (var p3 = 0; p3 < allEls.length; p3++) {
        var txt3 = (allEls[p3].textContent || '').trim().toLowerCase();
        if (txt3 === 'pendentes' || txt3 === 'pendente') {
          pendentesBtn = allEls[p3];
          log('Botão "Pendentes" encontrado via fallback (pode não estar visível).', 'warning');
          break;
        }
      }
    }

    if (pendentesBtn) {
      var clickEl = (pendentesBtn.closest && pendentesBtn.closest('button, a, label, mat-tab-label, .mat-tab-label')) || pendentesBtn;
      var alreadyHasBoRow = !!findBestBoRowTarget();
      var alreadyActive = isElementActiveTab(clickEl) || isElementActiveTab(pendentesBtn);

      if (alreadyActive && alreadyHasBoRow) {
        log('Aba "Pendentes" já ativa com BOs visíveis.', 'info');
      } else {
        log('Clicando em "Pendentes"...', 'info');
        fastClick(clickEl);
        await waitUntilOverlayClears(10000, 200);

        // Aguarda até 4s para linhas de BO estabilizarem sem overlay
        var waitElapsed = 0;
        while (waitElapsed < 4000) {
          if (!isOverlayLoading() && findBestBoRowTarget()) break;
          await sleep(200);
          waitElapsed += 200;
        }
      }
    } else {
      log('Botão "Pendentes" não localizado. Verifique se a aba de Despachos está aberta.', 'warning');
    }

    await waitUntilOverlayClears(5000);

    var hit = findBestBoRowTarget();
    if (hit && hit.target) {
      try { hit.target.scrollIntoView({ block: 'nearest' }); } catch (e) {}

      var prevUrl = window.location.href;
      var prevWasForm = isFormFrame();
      var prevRowCls = hit.row && hit.row.className ? hit.row.className : '';

      fastClick(hit.target);
      await sleep(250);
      if (isOverlayLoading()) {
        await waitUntilOverlayClears(6000);
      }

      var rowRemoved = !hit.row || !document.body || !document.body.contains(hit.row);
      var rowClassChanged = !!(hit.row && (hit.row.className || '') !== prevRowCls);
      var transitioned = (!prevWasForm && isFormFrame()) ||
        !!findVisibleResumoButton() ||
        window.location.href !== prevUrl ||
        rowRemoved ||
        rowClassChanged;

      if (!transitioned && hit.row) {
        var rowCells = hit.row.querySelectorAll ? hit.row.querySelectorAll('td') : [];
        var secondaryTarget = (hit.row.querySelector && hit.row.querySelector('a, button')) || rowCells[1] || hit.row;
        log('Primeiro clique pode ter apenas focado a tabela — tentando alvo secundário na linha...', 'info');
        fastClick(secondaryTarget);
        await sleep(250);
        await waitUntilOverlayClears(5000);
      }

      var rowPreview = hit.row ? (hit.row.textContent || '').trim().substring(0, 80) : '';
      if (hit.fromTdFallback) {
        log('Clicou via td com numero BO', 'success');
      } else if (hit.validated) {
        log('Linha de BO identificada e clicada: "' + rowPreview + '"', 'success');
      } else {
        log('Clicou primeira linha do tbody (sem validacao): "' + rowPreview + '"', 'warning');
      }
      notify('STEP_DONE', { step: 1 });
      return;
    }

    debugDOM();
    notify('STEP_ERROR', { step: 1, msg: 'Tabela nao renderizada. tr=' + document.querySelectorAll('tr').length });
  } finally {
    window.isRunningStep1 = false;
  }
}

// ============================
// STEP 2 - Abrir BO (frame da lista): clicar em "Resumo" (sup. direito)
// ============================
async function step2_openBO() {
  if (window.isRunningStep2) {
    log('Passo 2 já em execução neste frame — ignorando duplicata.', 'info');
    return;
  }
  window.isRunningStep2 = true;

  try {
    // Aguarda até 3s para o frame assumir perfil de lista ou formulário
    var ready = false;
    for (var f = 0; f < 15; f++) {
      if (isListFrame() || isFormFrame()) { ready = true; break; }
      await sleep(200);
    }
    if (!ready) return;

    // Se o Relato Individual já estiver visível e sem loading, não precisa clicar em "Resumo"
    var bodyTxt = '';
    try { bodyTxt = document.body ? (document.body.innerText || '') : ''; } catch (e) {}
    if (!isOverlayLoading() && bodyTxt && !isPortalShellText(bodyTxt) && /relato\s+individual/i.test(bodyTxt)) {
      log('Resumo/Relato já aberto neste frame ✓', 'success');
      notify('STEP_DONE', { step: 2 });
      return;
    }

    log('Passo 2: Tentando abrir resumo do BO...', 'info');

    for (var w = 0; w < 25; w++) {
      if (isOverlayLoading()) {
        await sleep(200);
        continue;
      }

      // Estratégia 1 (todas as iterações): botão/link visível e habilitado com texto/title/aria-label "Resumo"
      var resumoBtn = findVisibleResumoButton();
      if (resumoBtn) {
        fastClick(resumoBtn);
        log('Botao "Resumo" clicado ✓', 'success');
        await sleep(300);
        await waitUntilOverlayClears(3500);
        notify('STEP_DONE', { step: 2 });
        return;
      }

      // Estratégia 2 (apenas após ~600ms dando prioridade à Estratégia 1): ícone explícito de lista
      if (w >= 3) {
        var iconBtns = Array.from(document.querySelectorAll('button, a')).filter(function (el) {
          if (!isActionableButton(el)) return false;
          var hasIconClass = !!el.querySelector('.fa-list, .fa-th-list, .fa-bars, .fa-align-justify, .fa-navicon');
          if (hasIconClass) return true;
          var matIcon = el.querySelector('mat-icon');
          if (matIcon) {
            var iconName = (matIcon.textContent || '').trim().toLowerCase();
            if (iconName === 'list' || iconName === 'format_list_bulleted' || iconName === 'description' || iconName === 'summarize') {
              return true;
            }
          }
          return false;
        });
        if (iconBtns.length > 0) {
          fastClick(iconBtns[0]);
          log('Botao Resumo (icone lista) clicado ✓', 'success');
          await sleep(300);
          await waitUntilOverlayClears(3500);
          notify('STEP_DONE', { step: 2 });
          return;
        }
      }

      // Estratégia 3 (apenas após 3s e somente no frame FORM): botão visível no canto superior direito
      if (w >= 15 && isFormFrame()) {
        var topRightBtns = Array.from(document.querySelectorAll('button, a')).filter(function (el) {
          if (!isActionableButton(el)) return false;
          var r = el.getBoundingClientRect();
          return r.width > 0 && r.right > (window.innerWidth * 0.6) && r.top < (window.innerHeight * 0.3);
        });
        if (topRightBtns.length > 0) {
          log('Tentando botao sup. direito: cls="' + (topRightBtns[0].className || '').substring(0, 40) +
            '" txt="' + (topRightBtns[0].textContent || '').trim().substring(0, 20) + '"', 'info');
          fastClick(topRightBtns[0]);
          await sleep(300);
          await waitUntilOverlayClears(3500);
          notify('STEP_DONE', { step: 2 });
          return;
        }
      }

      await sleep(200);
    }

    notify('STEP_ERROR', {
      step: 2, msg: 'Botao "Resumo" nao encontrado após 5 segundos.'
    });
  } finally {
    window.isRunningStep2 = false;
  }
}

// ============================
// STEP 3 - Analisar BO (frame do formulario)
// ============================
function cleanBoText(text) {
  return (text || '')
    .normalize('NFC')
    .replace(/\r/g, '\n')
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .replace(/[\t\u00A0 ]+/g, ' ')
    .replace(/\n[\t\u00A0 ]+/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}


function getFormTextCandidates(root) {
  root = root || document;
  var selectors = 'textarea, [contenteditable="true"], input:not([type="hidden"]):not([type="button"]):not([type="submit"]):not([type="checkbox"]):not([type="radio"])';
  var seen = {};
  return Array.from(root.querySelectorAll(selectors))
    .filter(isVisibleElement)
    .map(function (el) { return cleanBoText(el.value || el.innerText || el.textContent || el.getAttribute('aria-label') || ''); })
    .filter(function (value) {
      if (value.length < 20 || seen[value]) return false;
      seen[value] = true;
      return true;
    })
    .sort(function (a, b) { return b.length - a.length; });
}

function collectDeepText(root, depth) {
  depth = depth || 0;
  if (!root || depth > 8) return '';

  var parts = [];
  try {
    if (root.nodeType === Node.ELEMENT_NODE) {
      var el = root;
      var tag = (el.tagName || '').toLowerCase();
      if (tag === 'script' || tag === 'style' || tag === 'noscript') return '';
      if (tag === 'textarea' || tag === 'input') parts.push(el.value || '');
      if (el.getAttribute) {
        parts.push(el.getAttribute('aria-label') || '');
        parts.push(el.getAttribute('title') || '');
      }
      if (el.shadowRoot) parts.push(collectDeepText(el.shadowRoot, depth + 1));
    }

    if (root.childNodes && root.childNodes.length) {
      root.childNodes.forEach(function (child) {
        if (child.nodeType === Node.TEXT_NODE) parts.push(child.textContent || '');
        else parts.push(collectDeepText(child, depth + 1));
      });
    }
  } catch (e) { }

  return cleanBoText(parts.join('\n'));
}

function cutAfterRelato(text) {
  var stopRegex = /\n\s*(?:RELATO\s+INDIVIDUAL|RELATOS?\s+INDIVIDUAIS?|ENVOLVIDOS?|V[ÍI]TIMAS?|COMUNICANTE|DECLARANTE|AUTORES?|SUSPEITOS?|TESTEMUNHAS?|OBJETOS?|ANEXOS?|PROCEDIMENTOS?|PROVID[ÊE]NCIAS?|ENCAMINHAMENTO|OUTROS DESPACHOS|ESCLARECIMENTO\s*\/\s*DESPACHO|DADOS DO BO|CLASSIFICA[ÇC][ÃA]O|NATUREZA|UNIDADE|HIST[ÓO]RICO\s+DE\s+ALTERA[ÇC][ÕO]ES)\b/i;
  var stop = stopRegex.exec(text || '');
  if (stop && stop.index > 80) return text.slice(0, stop.index);
  return text;
}

function extractTextAfterStandaloneRelato(text) {
  var lines = cleanBoText(text).split('\n').map(function (line) { return line.trim(); });
  var labels = /^(?:relato|narrativa|hist[óo]rico|descri[çc][ãa]o(?: dos? fatos)?|texto do relato|conte[úu]do do relato)\s*:?$/i;
  var inline = /^(?:relato|narrativa|hist[óo]rico|descri[çc][ãa]o(?: dos? fatos)?|texto do relato|conte[úu]do do relato)\s*[:\-–—]\s*(.+)$/i;

  for (var i = 0; i < lines.length; i++) {
    var m = inline.exec(lines[i]);
    if (m && m[1] && m[1].length > 30) {
      return cutAfterRelato(cleanBoText([m[1]].concat(lines.slice(i + 1)).join('\n')));
    }
    if (labels.test(lines[i])) {
      return cutAfterRelato(cleanBoText(lines.slice(i + 1).join('\n')));
    }
  }
  return '';
}

function looksLikeNarrative(text) {
  var t = cleanBoText(text);
  if (t.length < 60) return false;
  var words = t.split(/\s+/).length;
  var lower = t.toLowerCase();
  var narrativeWords = /(relata|informa|declara|alega|comunica|foi|estava|teve|sofreu|recebeu|percebeu|constatou|ameaç|agred|ofend|injuri|xing|subtra|furt|roub|golpe|engan|danific|invadi|persegui|ocorreu|autor|suspeit|vítim|vitim)/i.test(lower);
  var metadataOnly = /^(dados do relato|data|hora|unidade|munic[íi]pio|nome|cpf|rg|telefone|endere[çc]o|email|e-mail|tipo do relato|comunicante|declarante|v[íi]tima)[:\s\n\d\/.,-]+$/i.test(t);
  return !metadataOnly && (narrativeWords || (words > 35 && /[.!?]/.test(t)));
}

function findRelatoIndividualSectionText() {
  var elements = Array.from(document.querySelectorAll('body *'))
    .filter(isVisibleElement)
    .filter(function (el) {
      var own = cleanBoText(el.innerText || el.textContent || '');
      return /relato\s+individual/i.test(own);
    })
    .sort(function (a, b) {
      return (cleanBoText(a.innerText || '').length || 0) - (cleanBoText(b.innerText || '').length || 0);
    });

  for (var i = 0; i < elements.length; i++) {
    var el = elements[i];
    var node = el;
    for (var depth = 0; node && depth < 6; depth++, node = node.parentElement) {
      var parts = [node.innerText || ''].concat(getFormTextCandidates(node));
      var txt = cleanBoText(parts.join('\n'));
      if (/relato\s+individual/i.test(txt) && txt.length > 120) return txt;
    }
  }
  return '';
}

function buildSearchIndex(text) {
  var original = cleanBoText(text);
  var folded = '';
  var map = [];

  for (var i = 0; i < original.length; i++) {
    var normalized = original[i].normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    if (!normalized) continue;
    for (var j = 0; j < normalized.length; j++) {
      folded += normalized[j];
      map.push(i);
    }
  }

  return { original: original, folded: folded, map: map };
}

function extractRelatoIndividualText(text) {
  var indexed = buildSearchIndex(text);
  if (!indexed.folded) return '';

  var bases = [{ pos: 0, weight: 0 }];
  var envolvidosRegex = /envolvidos?\s*[:\-–—*]?\s*/g;
  var envolvidosMatch;
  while ((envolvidosMatch = envolvidosRegex.exec(indexed.folded)) !== null) {
    bases.push({ pos: envolvidosMatch.index + envolvidosMatch[0].length, weight: 100000 });
  }

  var relatoRegex = /(?:relato\s+individual|hist[oó]rico(?:\s+da\s+ocorr[eê]ncia)?)\s*[:\-–—*]?\s*/g;
  var outrasInfoRegex = /outras\s+informacoes\s*[:\-–—*]?/;
  var sectionEndRegex = /\n\s*(?:dados\s+do\s+relato|relato\s+individual|envolvidos?|objetos?|anexos?|procedimentos?|providencias?|encaminhamento|outros\s+despachos|esclarecimento\s*\/\s*despacho|historico\s+de\s+alteracoes|dados\s+do\s+bo|classificacao|natureza|unidade)\s*[:\-–—*]?/;
  var bestCandidate = '';
  var bestScore = -1;

  for (var b = 0; b < bases.length; b++) {
    var base = bases[b];
    var search = indexed.folded.slice(base.pos);
    relatoRegex.lastIndex = 0;
    var match;

    while ((match = relatoRegex.exec(search)) !== null) {
      var foldedStart = base.pos + match.index + match[0].length;
      var afterStart = indexed.folded.slice(foldedStart);
      var end = outrasInfoRegex.exec(afterStart) || sectionEndRegex.exec(afterStart);

      var originalStart = indexed.map[foldedStart] == null ? indexed.original.length : indexed.map[foldedStart];
      var originalEnd;
      if (end) {
        originalEnd = indexed.map[foldedStart + end.index] == null ? indexed.original.length : indexed.map[foldedStart + end.index];
      } else {
        originalEnd = Math.min(indexed.original.length, originalStart + 6000);
      }

      var candidate = cleanBoText(indexed.original.slice(originalStart, originalEnd));
      if (candidate.length < 20) continue;

      var score = base.weight + candidate.length;
      if (score > bestScore) {
        bestScore = score;
        bestCandidate = candidate;
      }
    }
  }

  return bestCandidate;
}

function compactBoText(text) {
  var seen = {};
  var lines = cleanBoText(text).split('\n');
  var out = [];

  for (var i = 0; i < lines.length; i++) {
    var line = cleanBoText(lines[i]);
    if (!line) continue;
    var key = line.toLowerCase();
    if (seen[key]) continue;
    seen[key] = true;
    out.push(line);
  }

  return cleanBoText(out.join('\n'));
}

function extractRelatoBO(silent) {
  var visibleText = cleanBoText(document.body.innerText || '');
  var deepText = cleanBoText(collectDeepText(document.body));
  var formCandidates = getFormTextCandidates(document);
  var sources = [visibleText, deepText].concat(formCandidates);
  var fullText = compactBoText(sources.join('\n'));
  if (fullText) sources.push(fullText);

  var bestCandidate = '';
  for (var i = 0; i < sources.length; i++) {
    var candidate = extractRelatoIndividualText(sources[i]);
    if (candidate.length > bestCandidate.length) bestCandidate = candidate;
  }

  if (bestCandidate) {
    log('Relato Individual extraído do campo ENVOLVIDOS (' + bestCandidate.length + ' chars)', 'info');
    return bestCandidate.slice(0, 12000);
  }

  if (!silent) log('Não foi possível localizar o texto após "Relato Individual" no campo ENVOLVIDOS.', 'warning');
  return '';
}

function step3_analyze() {
  var tipo = analyzeBO();
  var bodyText = document.body.innerText || document.body.textContent || '';
  var fatos = (bodyText.match(/FATOS COMUNICADOS[:\s]+([^\n]+)/i) || [])[1] || '';
  if (!fatos) fatos = (bodyText.match(/Fatos? Comunicados?[:\s]+([^\n]+)/i) || [])[1] || 'Verificar BO';
  
  // Coleta o texto mais completo possível de TODAS as fontes
  var allTexts = [bodyText];
  
  try { allTexts.push(collectDeepText(document.body)); } catch(e) {}
  
  // Também busca dentro de iframes acessíveis
  try {
      var iframes = document.querySelectorAll('iframe');
      for (var f = 0; f < iframes.length; f++) {
          try {
              var iframeDoc = iframes[f].contentDocument || iframes[f].contentWindow.document;
              if (iframeDoc && iframeDoc.body) {
                  var iText = iframeDoc.body.innerText || iframeDoc.body.textContent || '';
                  if (iText.length > 50) allTexts.push(iText);
                  try { allTexts.push(collectDeepText(iframeDoc.body)); } catch(e) {}
              }
          } catch(e) {}
      }
  } catch(e) {}

  // Junta tudo e remove duplicatas de linhas
  var combined = allTexts.join('\n');

  // Nunca deixar a casca do portal (cabeçalho/menu/sessão/Aguarde...) responder como se fosse um BO
  if (isPortalShellText(combined)) return null;

  var hasRelato = /relato\s+individual|hist[óo]rico\s+(?:dos\s+fatos|da\s+ocorr[êe]ncia)|narrativa\s+dos\s+fatos|descri[çc][ãa]o\s+dos\s+fatos/i.test(combined);
  var hasBoContent = hasRelato || /fatos?\s+comunicados?|dados\s+gerais\s+do\s+registro|envolvidos\s+no\s+fato/i.test(combined);
  var loading = isOverlayLoading();

  if (!isFormFrame() && !hasBoContent) return null;

  var hasDecidirPosteriormente = hasDecidirPosteriormenteNoBO(combined);
  var boNumber = extractBoNumber(combined);
  var textToSend = cleanBoText(combined);

  log('Texto do BO coletado (' + textToSend.length + ' chars, relato=' + hasRelato + ', loading=' + loading + (boNumber ? ', BO: ' + boNumber : '') + ')', 'info');
  return {
    ok: true,
    tipo: tipo,
    despacho: tipo ? DESPACHOS[tipo] : null,
    fatos: fatos.trim(),
    boNumber: boNumber,
    hasRelato: hasRelato,
    hasBoContent: hasBoContent,
    isLoading: loading,
    relato: textToSend.slice(0, 30000),
    hasDecidirPosteriormente: hasDecidirPosteriormente,
    frameType: frameType()
  };
}

// ============================
// STEP 4 - Inserir despacho (frame do formulario)
// ============================
async function step4_insertDespacho(despacho, options) {
  if (!isFormFrame()) {
    log('Frame tipo=' + frameType() + ' — ignorando step4 (nao e FORM)', 'info');
    return;
  }

  options = options || {};
  var fluxo = options.fluxo === 'externo' ? 'externo' : 'interno';
  var unitCode = fluxo === 'externo' ? String(options.unitCode || '').replace(/\D/g, '').trim() : '';

  if (window.isInsertingDespacho) {
    log('Já existe uma inserção de despacho em andamento. Ignorando múltiplos cliques.', 'warning');
    return;
  }
  window.isInsertingDespacho = true;

  try {
    log('Passo 4: Inserindo despacho (' + fluxo + (unitCode ? ', unidade ' + unitCode : '') + ')...', 'info');
    await sleep(350);

    // PASSO 0: Fechar modais de relatorio abertos
    await fecharModaisRelatorio();
    await sleep(250);

    // PASSO 0.5: Garantir que o painel correto esteja aberto
    if (fluxo === 'externo') {
      await tentarAbrirPainelEncaminhamentoExterno();
    } else {
      await tentarAbrirPainelEncaminhamento();
    }
    await sleep(350);

    var editorEl = encontrarEditorDespacho();
    var hasSelectUnitBtn = fluxo === 'externo' && !!encontrarBotaoSelecionarUnidade();

    if (!editorEl && !hasSelectUnitBtn) {
      // PASSO 1: Encontrar o botao "+ Incluir" da secao correta
      var btnIncluir = (fluxo === 'externo')
        ? encontrarBotaoIncluirExterno()
        : encontrarBotaoIncluirEncaminhamento();
      if (!btnIncluir) {
        var secaoNome = fluxo === 'externo' ? 'Encaminhamento Externo' : 'Encaminhamento Interno';
        log('Botao "+ Incluir" do ' + secaoNome + ' nao encontrado', 'error');
        var diagHtml = (function () {
          var idx = document.body.innerHTML.indexOf('Encaminhamento');
          if (idx < 0) return '(Encaminhamento nao encontrado no HTML)';
          return document.body.innerHTML.substring(Math.max(0, idx - 50), idx + 800).replace(/<[^>]*>/g, ' ');
        })();
        log('DIAG-HTML (texto): ' + diagHtml.substring(0, 500), 'error');

        notify('STEP_ERROR', { step: 4, msg: 'Botao "+ Incluir" nao encontrado. Verifique se o painel "' + secaoNome + '" esta aberto.' });
        return;
      }

      log('Botao "+ Incluir" encontrado: cls="' + (btnIncluir.className || '').substring(0, 40) +
        '" txt="' + btnIncluir.textContent.trim().substring(0, 30) + '"', 'info');

      // PASSO 2: Clicar no botao e aguardar o formulario aparecer
      btnIncluir.scrollIntoView({ block: 'center', behavior: 'auto' });
      await sleep(150);
      btnIncluir.dispatchEvent(new MouseEvent('mouseenter', { bubbles: true, cancelable: true, view: window }));
      btnIncluir.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, view: window, button: 0 }));
      btnIncluir.click();

      log('"+ Incluir" clicado — aguardando formulário...', 'info');

      // Aguardar textarea ou botão de unidade destinatária (ate 8s)
      for (var w = 0; w < 40; w++) {
        await sleep(200);
        editorEl = encontrarEditorDespacho();
        if (editorEl || (fluxo === 'externo' && encontrarBotaoSelecionarUnidade())) {
          log('Formulário localizado (' + ((w + 1) * 200) + 'ms)', 'success');
          break;
        }
      }
    } else {
      log('Formulário de despacho já estava aberto.', 'info');
    }

    // PASSO 2.5 (Fluxo externo com unidade pré-cadastrada): selecionar unidade destinatária antes de inserir texto
    if (fluxo === 'externo' && unitCode) {
      var unitRes = await selecionarUnidadeDestinatariaExterna(unitCode);
      if (!unitRes.ok) {
        log('Falha ao selecionar unidade ' + unitCode + ': ' + unitRes.msg, 'error');
        notify('STEP_ERROR', { step: 4, msg: unitRes.msg });
        return;
      }
      await sleep(250);
      editorEl = encontrarEditorDespacho();
    }

    if (!editorEl) {
      log('Textarea nao apareceu. DIAG-DOM: ' + (function () {
        var ta = Array.from(document.querySelectorAll('textarea, [contenteditable="true"]'));
        return ta.length + ' editores: ' + ta.slice(0, 3).map(function (e) {
          return e.tagName + ' cls="' + (e.className || '').substring(0, 30) + '"';
        }).join(', ');
      })(), 'error');
      notify('STEP_ERROR', { step: 4, msg: 'Textarea "Esclarecimento / Despacho" nao apareceu apos clicar em + Incluir' });
      return;
    }

    // PASSO 3: Inserir o texto do despacho
    var ok = await insertInEditor(editorEl, despacho);
    if (ok) {
      log('Despacho inserido com sucesso (' + fluxo + (unitCode ? ', unidade ' + unitCode : '') + ') ✓', 'success');
      notify('STEP_DONE', { step: 4, fluxo: fluxo, unitSelected: !!unitCode, unitCode: unitCode });
    } else {
      log('Falha ao inserir no editor', 'error');
      notify('STEP_ERROR', { step: 4, msg: 'Falha ao inserir texto no editor' });
    }
  } finally {
    window.isInsertingDespacho = false;
  }
}

function encontrarBotaoSelecionarUnidade() {
  var selectors = 'button, a.btn, a, input[type="button"], input[type="submit"], [role="button"]';
  return Array.from(document.querySelectorAll(selectors)).find(function (el) {
    if (!isVisibleElement(el)) return false;
    var t = normalizarTextoControle(el);
    return t.includes('selecionar unidade destinat') || (t.includes('unidade destinat') && t.includes('selecionar'));
  }) || null;
}

function encontrarModalConsultarUnidades() {
  var modais = Array.from(document.querySelectorAll(
    '.modal.in, .modal.show, .modal[style*="display: block"], [role="dialog"], .modal-dialog, .modal-content'
  )).filter(isVisibleElement);

  for (var i = 0; i < modais.length; i++) {
    var m = modais[i];
    var txt = (m.textContent || '').toLowerCase();
    if (txt.includes('consultar unidades') || (txt.includes('filtros') && txt.includes('consultar'))) {
      return m;
    }
  }
  return null;
}

function preencherInputNativo(inputEl, value) {
  if (!inputEl) return;
  inputEl.focus();
  var setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value');
  if (setter && setter.set) {
    setter.set.call(inputEl, value);
  } else {
    inputEl.value = value;
  }
  inputEl.dispatchEvent(new InputEvent('input', { bubbles: true, cancelable: true, data: value }));
  inputEl.dispatchEvent(new Event('change', { bubbles: true }));
  inputEl.dispatchEvent(new KeyboardEvent('keyup', { bubbles: true }));
  inputEl.dispatchEvent(new Event('blur', { bubbles: true }));
}

async function selecionarUnidadeDestinatariaExterna(unitCode) {
  var targetCode = String(unitCode || '').replace(/\D/g, '').trim();
  if (!targetCode) {
    return { ok: false, msg: 'Código da unidade destinatária inválido.' };
  }

  // Etapa A: Clicar em "Selecionar unidade destinatária"
  log('Selecionando unidade destinatária (código ' + targetCode + ')...', 'info');
  var btnSelect = null;
  for (var aw = 0; aw < 27; aw++) {
    btnSelect = encontrarBotaoSelecionarUnidade();
    if (btnSelect) break;
    await sleep(150);
  }
  if (!btnSelect) {
    return { ok: false, msg: 'Botão "Selecionar unidade destinatária" não encontrado no SISP.' };
  }
  try { btnSelect.scrollIntoView({ block: 'center', behavior: 'auto' }); } catch (e) {}
  await sleep(120);
  fastClick(btnSelect);

  // Etapa B: Aguardar modal "Consultar Unidades" abrir
  var modal = null;
  for (var bw = 0; bw < 30; bw++) {
    modal = encontrarModalConsultarUnidades();
    if (modal) break;
    await sleep(150);
  }
  if (!modal) {
    return { ok: false, msg: 'Modal "Consultar Unidades" não abriu após clicar em Selecionar unidade.' };
  }

  // Etapa C: Preencher campo "Código" e clicar em "Consultar"
  var inputCodigo = modal.querySelector(
    'input[placeholder*="Código" i], input[placeholder*="Codigo" i], input[name*="codigo" i], input[id*="codigo" i], input[type="number"]'
  );
  if (!inputCodigo) {
    var allInputs = Array.from(modal.querySelectorAll('input:not([type="hidden"]):not([type="checkbox"]):not([type="radio"])')).filter(isVisibleElement);
    inputCodigo = allInputs[0] || null;
  }
  if (!inputCodigo) {
    return { ok: false, msg: 'Campo "Código" não localizado no modal Consultar Unidades.' };
  }

  preencherInputNativo(inputCodigo, targetCode);
  log('Código ' + targetCode + ' preenchido no filtro.', 'info');
  await sleep(150);

  var btnConsultar = Array.from(modal.querySelectorAll('button, a.btn, input[type="button"], input[type="submit"]')).find(function (el) {
    return isVisibleElement(el) && normalizarTextoControle(el).includes('consultar');
  });
  if (!btnConsultar) {
    return { ok: false, msg: 'Botão "Consultar" não localizado no modal Consultar Unidades.' };
  }
  fastClick(btnConsultar);
  log('Botão "Consultar" clicado — aguardando resultado...', 'info');

  // Etapa D: Aguardar linha EXATA do código na tabela e clicar no botão azul "+"
  var matchedRow = null;
  for (var dw = 0; dw < 40; dw++) {
    await sleep(150);
    var activeModal = encontrarModalConsultarUnidades() || modal;
    var rows = Array.from(activeModal.querySelectorAll('table tbody tr'));
    if (rows.length === 0) rows = Array.from(activeModal.querySelectorAll('table tr'));
    matchedRow = rows.find(function (tr) {
      var cells = tr.querySelectorAll('td');
      if (cells.length === 0) return false;
      var codeCell = (cells[0].textContent || '').replace(/\D/g, '').trim();
      return codeCell === targetCode;
    }) || null;
    if (matchedRow) break;
  }

  if (!matchedRow) {
    return { ok: false, msg: 'Unidade com código exato ' + targetCode + ' não encontrada na consulta.' };
  }

  var rowBtns = Array.from(matchedRow.querySelectorAll('button, a.btn, a')).filter(isVisibleElement);
  var addBtn = rowBtns.find(function (b) {
    var html = (b.innerHTML || '').toLowerCase();
    var txt = (b.textContent || '').trim();
    return html.includes('fa-plus') || html.includes('plus') || txt === '+';
  }) || rowBtns.find(function (b) {
    var cls = (b.className || '').toString().toLowerCase();
    return cls.includes('btn-primary') || cls.includes('btn-info') || cls.includes('btn-success');
  }) || rowBtns[rowBtns.length - 1] || null;

  if (!addBtn) {
    return { ok: false, msg: 'Botão azul "+" não encontrado na linha da unidade ' + targetCode + '.' };
  }

  fastClick(addBtn);
  log('Botão "+" clicado para unidade ' + targetCode + ' ✓', 'success');

  // Etapa E: Garantir fechamento do modal e confirmar seleção
  await sleep(450);
  var stillOpen = encontrarModalConsultarUnidades();
  if (stillOpen) {
    await fecharModalSelecionarUsuario(stillOpen);
  }

  for (var ew = 0; ew < 14; ew++) {
    var bodyTxt = (document.body ? (document.body.innerText || '') : '').toLowerCase();
    if (!bodyTxt.includes('nenhuma unidade destinat') || bodyTxt.includes(targetCode)) break;
    await sleep(150);
  }

  log('Unidade destinatária ' + targetCode + ' selecionada ✓', 'success');
  return { ok: true, unitCode: targetCode };
}

function encontrarBotaoIncluirExterno() {
  var labelEl = encontrarLabelExterno();
  if (!labelEl) return null;
  log('Label externo encontrado: "' + labelEl.textContent.trim() + '"', 'info');
  var container = labelEl;
  for (var up = 0; up < 6; up++) {
    if (!container.parentElement) break;
    container = container.parentElement;
    var cText = (container.textContent || '').toLowerCase();
    // Evita subir demais e pegar "+ Incluir" de "Encaminhamento Interno" ou "Envio para conhecimento"
    if (cText.includes('encaminhamento interno') || cText.includes('envio para conhecimento')) {
      break;
    }
    var btnIncluir = Array.from(container.querySelectorAll('button, a.btn, a')).find(function (b) {
      var r = b.getBoundingClientRect();
      if (r.width === 0) return false;
      var t = (b.textContent || '').trim().toLowerCase();
      return (t.includes('incluir') || t.includes('novo')) && !t.includes('destinat');
    });
    if (btnIncluir) return btnIncluir;
  }
  return null;
}

async function tentarAbrirPainelEncaminhamentoExterno() {
  var candidatos = Array.from(document.querySelectorAll(
    'mat-expansion-panel-header, [role="button"], button, .panel-heading, .card-header, [data-toggle="collapse"], .accordion-button'
  ));
  for (var i = 0; i < candidatos.length; i++) {
    var el = candidatos[i];
    var t = (el.textContent || '').trim().toLowerCase();
    if (!t.includes('encaminhamento externo')) continue;
    var panel = el.closest('mat-expansion-panel') || el.closest('.panel') || el.closest('.card') || el.parentElement;
    var isExpanded = el.getAttribute('aria-expanded') === 'true' ||
      (panel && panel.classList.contains('mat-expanded')) ||
      (panel && panel.classList.contains('in')) ||
      (panel && panel.classList.contains('show'));
    if (!isExpanded) {
      log('Abrindo painel "Encaminhamento externo"...', 'info');
      el.scrollIntoView({ block: 'center', behavior: 'auto' });
      await sleep(150);
      el.click();
      await sleep(450);
    }
    return true;
  }
  return false;
}

// Encontra o botao azul "+ Incluir" logo apos o label "Encaminhamento Interno / Outros Despachos"
// O botao e azul (btn-primary ou btn-success) e fica na mesma linha/secao do label
function encontrarBotaoIncluirEncaminhamento() {
  // Textos possiveis do botao
  var textosBotao = ['+ Incluir', '+Incluir', 'Incluir', '+ incluir', 'incluir'];

  // Estrategia 1: buscar pelo label e subir para o container, procurar botao azul dentro
  var labelEl = encontrarLabelInterno();
  if (labelEl) {
    log('Label interno encontrado: "' + labelEl.textContent.trim() + '"', 'info');
    var container = labelEl;
    for (var up = 0; up < 8; up++) {
      if (!container.parentElement) break;
      container = container.parentElement;
      // Procurar botao azul (btn-primary, btn-success, btn-info) dentro do container
      var btnsAzuis = Array.from(container.querySelectorAll(
        'button.btn-primary, button.btn-success, button.btn-info, a.btn-primary, a.btn-success'
      )).filter(function (b) {
        var r = b.getBoundingClientRect();
        return r.width > 0;
      });
      if (btnsAzuis.length > 0 && btnsAzuis.length <= 5) {
        log('Botao azul encontrado no container (subiu ' + (up + 1) + ' niveis): "' +
          btnsAzuis[0].textContent.trim().substring(0, 30) + '"', 'info');
        return btnsAzuis[0];
      }
      // Procurar qualquer botao com texto incluir no container
      var btnIncluirTexto = Array.from(container.querySelectorAll('button, a')).find(function (b) {
        var r = b.getBoundingClientRect();
        if (r.width === 0) return false;
        var t = b.textContent.trim().toLowerCase();
        return t.includes('incluir') && !t.includes('destinat');
      });
      if (btnIncluirTexto) return btnIncluirTexto;
    }
  }

  // Estrategia 2: buscar globalmente por botao com texto "+ Incluir" visivel
  var todosbtns = Array.from(document.querySelectorAll('button, a.btn'));
  for (var i = 0; i < todosbtns.length; i++) {
    var b = todosbtns[i];
    var r = b.getBoundingClientRect();
    if (r.width === 0) continue;
    var t = b.textContent.trim();
    for (var j = 0; j < textosBotao.length; j++) {
      if (t === textosBotao[j] || t.toLowerCase() === textosBotao[j].toLowerCase()) {
        log('Botao Incluir encontrado por texto: "' + t + '"', 'info');
        return b;
      }
    }
  }

  return null;
}

// Encontra o textarea/editor do formulario "Esclarecimento / Despacho"
// Apos clicar em "+ Incluir", o SISP abre este formulario
function encontrarEditorDespacho() {
  // Procurar textarea visivel
  var textareas = Array.from(document.querySelectorAll('textarea')).filter(function (el) {
    var r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0 && !el.disabled;
  });
  if (textareas.length > 0) {
    log('encontrarEditorDespacho: encontrado textarea visivel', 'info');
    return textareas[0];
  }

  // Procurar contenteditable visivel
  var editaveis = Array.from(document.querySelectorAll('[contenteditable="true"]')).filter(function (el) {
    var r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  });
  if (editaveis.length > 0) return editaveis[0];

  // Procurar dentro de modais/dialogs
  var modais = document.querySelectorAll('.modal.in, .modal[style*="block"], [role="dialog"]');
  for (var i = 0; i < modais.length; i++) {
    var m = modais[i];
    var r = m.getBoundingClientRect();
    if (r.width > 0) {
      var edInModal = findEditorIn(m);
      if (edInModal) return edInModal;
    }
  }

  return null;
}


// Aguarda ate timeout por: (1) editor visivel, ou (2) modal Bootstrap abrir
// Retorna { editor, modal } — um dos dois pode ser null
async function waitForModalOrEditor(timeout) {
  var elapsed = 0;
  var intervalo = 200;
  while (elapsed < timeout) {
    await sleep(intervalo);
    elapsed += intervalo;

    // Verificar editor padrao
    var ed = findEditor();
    if (ed) return { editor: ed, modal: null };

    // Verificar modal Bootstrap visivel
    var modais = Array.from(document.querySelectorAll(
      '.modal.in, .modal[style*="display: block"], .modal[aria-hidden="false"], [role="dialog"]'
    )).filter(function (m) {
      var r = m.getBoundingClientRect();
      return r.width > 0 && r.height > 0;
    });

    if (modais.length > 0) {
      var modal = modais[0];
      // Procurar editor dentro do modal
      var edInModal = findEditorIn(modal);
      if (edInModal) return { editor: edInModal, modal: modal };
      // Modal abriu mas editor ainda nao carregou — aguardar mais um pouco
      if (elapsed > 1000) return { editor: null, modal: modal };
    }
  }
  return { editor: null, modal: null };
}

// Igual ao findEditor mas busca dentro de um container especifico
function findEditorIn(container) {
  var candidates = [];
  container.querySelectorAll('[contenteditable="true"]').forEach(function (el) {
    var r = el.getBoundingClientRect();
    if (r.width > 0 && r.height > 0) candidates.push(el);
  });
  container.querySelectorAll('textarea').forEach(function (el) {
    var r = el.getBoundingClientRect();
    if (r.width > 0 && r.height > 0 && !el.disabled) candidates.push(el);
  });
  container.querySelectorAll('[role="textbox"]').forEach(function (el) {
    var r = el.getBoundingClientRect();
    if (r.width > 0 && r.height > 0) candidates.push(el);
  });
  container.querySelectorAll('.note-editable, .note-editor').forEach(function (el) {
    var r = el.getBoundingClientRect();
    if (r.width > 0 && r.height > 0) candidates.push(el);
  });
  container.querySelectorAll('input[type="text"]:not([readonly]):not([disabled])').forEach(function (el) {
    var r = el.getBoundingClientRect();
    if (r.width > 0 && r.height > 0) candidates.push(el);
  });
  return candidates.length > 0 ? candidates[0] : null;
}

// Fecha modais de relatorio abertos (aparecem como botoes "Fechar relatorio" no SISP)
// Esses modais bloqueiam o acesso ao formulario de despacho
async function fecharModaisRelatorio() {
  var fechados = 0;

  // Estrategia 1: botoes com texto "Fechar relatorio" (exato ou parcial)
  var allBtns = Array.from(document.querySelectorAll('button'));
  for (var i = 0; i < allBtns.length; i++) {
    var b = allBtns[i];
    var txt = b.textContent.trim();
    if (txt === 'Fechar relatorio' || txt === 'Fechar Relatório' || txt.toLowerCase().includes('fechar relat')) {
      var r = b.getBoundingClientRect();
      if (r.width > 0) {
        log('Fechando modal relatorio: "' + txt + '"', 'info');
        b.click();
        fechados++;
        await sleep(200);
      }
    }
  }

  // Estrategia 2: botoes .close dentro de modal/.panel/div visivel
  if (fechados === 0) {
    var closeBtns = Array.from(document.querySelectorAll('button.close, [data-dismiss="modal"], .modal .close'));
    for (var j = 0; j < closeBtns.length; j++) {
      var r2 = closeBtns[j].getBoundingClientRect();
      if (r2.width > 0) {
        log('Fechando modal via .close button', 'info');
        closeBtns[j].click();
        fechados++;
        await sleep(150);
      }
    }
  }

  if (fechados > 0) {
    log('Modais fechados: ' + fechados + '. Aguardando...', 'info');
    await sleep(600);
  } else {
    log('Nenhum modal de relatorio encontrado para fechar.', 'info');
  }
}

// Tenta abrir/expandir o painel "Encaminhamento Interno / Outros Despachos"
// Suporta: accordion Angular Material (mat-expansion-panel), collapse Bootstrap, div clicavel
async function tentarAbrirPainelEncaminhamento() {

  var textoAlvo = ['Encaminhamento Interno / Outros Despachos', 'Outros Despachos', 'Encaminhamento Interno'];

  // Busca por mat-expansion-panel-header, button accordion, ou div com o texto
  var candidatos = Array.from(document.querySelectorAll(
    'mat-expansion-panel-header, [role="button"], button, .panel-heading, .card-header, [data-toggle="collapse"], .accordion-button'
  ));

  for (var i = 0; i < candidatos.length; i++) {
    var el = candidatos[i];
    var t = el.textContent.trim();
    var matched = textoAlvo.some(function (txt) {
      return t.includes(txt) && !t.includes('Externo') && !t.includes('externo');
    });
    if (!matched) continue;

    // Verifica se esta colapsado
    var panel = el.closest('mat-expansion-panel') || el.closest('.panel') || el.closest('.card') || el.parentElement;
    var isExpanded = el.getAttribute('aria-expanded') === 'true' ||
      (panel && panel.classList.contains('mat-expanded')) ||
      (panel && panel.classList.contains('in')) || // Bootstrap collapse
      (panel && panel.classList.contains('show'));

    if (!isExpanded) {
      log('Abrindo painel "' + t.substring(0, 50) + '"...', 'info');
      el.scrollIntoView({ block: 'center', behavior: 'auto' });
      await sleep(200);
      el.click();
      await sleep(600);
      return true;
    } else {
      log('Painel "' + t.substring(0, 50) + '" ja esta expandido.', 'info');
      return true;
    }
  }

  // Fallback: busca qualquer elemento clicavel com o texto
  var allEls = Array.from(document.querySelectorAll('*'));
  for (var j = 0; j < allEls.length; j++) {
    var el2 = allEls[j];
    if (el2.children.length > 4) continue;
    var t2 = el2.textContent.trim();
    if (t2.length > 80) continue;
    var matched2 = textoAlvo.some(function (txt) {
      return t2 === txt || t2.startsWith(txt);
    });
    if (!matched2) continue;
    var tag = el2.tagName.toLowerCase();
    if (tag === 'button' || tag === 'a' || el2.getAttribute('role') === 'button' || el2.onclick) {
      log('Fallback: clicando em "' + t2.substring(0, 50) + '" (' + tag + ') para abrir secao', 'info');
      el2.scrollIntoView({ block: 'center', behavior: 'auto' });
      await sleep(200);
      el2.click();
      await sleep(600);
      return true;
    }
  }

  return false;
}

// Encontra qualquer elemento editor visivel na pagina
// Suporta: contenteditable, textarea, input text, quill, tinymce, Summernote, Angular material
function findEditor() {
  var candidates = [];

  // contenteditable=true (inclui quill .ql-editor, ng-contenteditable, etc)
  document.querySelectorAll('[contenteditable="true"]').forEach(function (el) {
    var r = el.getBoundingClientRect();
    if (r.width > 0 && r.height > 0) candidates.push({ el: el, type: 'contenteditable' });
  });

  // textarea visivel
  document.querySelectorAll('textarea').forEach(function (el) {
    var r = el.getBoundingClientRect();
    if (r.width > 0 && r.height > 0 && !el.disabled) candidates.push({ el: el, type: 'textarea' });
  });

  // [role="textbox"] — usado por varios editores ricos
  document.querySelectorAll('[role="textbox"]').forEach(function (el) {
    var r = el.getBoundingClientRect();
    if (r.width > 0 && r.height > 0) candidates.push({ el: el, type: 'role-textbox' });
  });

  // Summernote / Bootstrap editor
  document.querySelectorAll('.note-editable, .note-editor').forEach(function (el) {
    var r = el.getBoundingClientRect();
    if (r.width > 0 && r.height > 0) candidates.push({ el: el, type: 'summernote' });
  });

  // input[type=text] visivel e nao readonly
  document.querySelectorAll('input[type="text"]:not([readonly]):not([disabled])').forEach(function (el) {
    var r = el.getBoundingClientRect();
    if (r.width > 0 && r.height > 0) candidates.push({ el: el, type: 'input-text' });
  });

  if (candidates.length === 0) return null;
  log('findEditor: ' + candidates.length + ' candidatos: ' +
    candidates.map(function (c) { return c.type + '.' + (c.el.className || '').substring(0, 30); }).join(', '), 'info');
  return candidates[0].el;
}

// Insere texto num elemento editor detectado
async function insertInEditor(el, text) {
  try {
    if (!el) return false;
    if (!text) {
      log('insertInEditor: texto vazio, ignorando', 'warning');
      return false;
    }
    log('insertInEditor: inserindo ' + text.length + ' caracteres', 'info');
    
    el.focus();
    var tag = el.tagName.toLowerCase();
    var isContentEditable = el.isContentEditable || el.getAttribute('contenteditable') === 'true';
    var role = el.getAttribute('role') || '';

    if (isContentEditable || role === 'textbox') {
      // Editor rico (contenteditable / quill / Angular)
      document.execCommand('selectAll', false, null);
      document.execCommand('delete', false, null);

      // Tentar usar insertHTML primeiro pois converte \n perfeitamente mantendo o texto inteiro num só evento
      var htmlText = text.replace(/\n/g, '<br>');
      var successHtml = document.execCommand('insertHTML', false, htmlText);

      if (!successHtml) {
        // Fallback: usar text/plain na área de transferência (simula um Paste ctrl+v real, muito mais robusto)
        var dt = new DataTransfer();
        dt.setData('text/plain', text);
        var pasteEvent = new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true });
        el.dispatchEvent(pasteEvent);

        // Se ainda estiver vazio, tentar o insertText bruto do texto inteiro
        if (!el.textContent.trim()) {
          document.execCommand('insertText', false, text);
        }
      }

      el.dispatchEvent(new InputEvent('input', { bubbles: true, cancelable: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
      el.dispatchEvent(new Event('blur', { bubbles: true }));
      log('insertInEditor: texto inserido via execCommand/paste em ' + tag + ' (successHtml=' + successHtml + ')', 'info');
      return true;
    }

    if (tag === 'textarea' || tag === 'input') {
      // Input nativo — usa setter nativo para compatibilidade Angular/React
      var proto = tag === 'textarea' ? window.HTMLTextAreaElement.prototype : window.HTMLInputElement.prototype;
      var setter = Object.getOwnPropertyDescriptor(proto, 'value');
      if (setter && setter.set) {
        setter.set.call(el, text);
      } else {
        el.value = text;
      }
      el.dispatchEvent(new InputEvent('input', { bubbles: true, cancelable: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
      el.dispatchEvent(new Event('blur', { bubbles: true }));
      log('insertInEditor: texto inserido via nativeSetter em ' + tag, 'info');
      return true;
    }

    return false;
  } catch (e) {
    log('insertInEditor ERRO: ' + e.message, 'error');
    return false;
  }
}

// Encontra botoes da secao "Encaminhamento Interno / Outros Despachos"
// Estrategia 1: sobe no DOM a partir do label para encontrar o container que contem botoes
// Estrategia 2: TreeWalker DOM-order (botoes APOS o label)
// Estrategia 3: busca bidirecional nos vizinhos do label
function findBotoesSectionInterno() {
  // ---- Encontrar o label da secao ----
  var internoEl = encontrarLabelInterno();
  if (!internoEl) {
    log('Label "Encaminhamento Interno" NAO encontrado', 'warning');
    var texts = Array.from(document.querySelectorAll('h3,h4,h5,strong,label,span,.panel-title,th,td'))
      .filter(function (e) { return e.children.length === 0 && e.textContent.trim().length > 2 && e.textContent.trim().length < 80; })
      .map(function (e) { return '"' + e.textContent.trim() + '"'; }).slice(0, 20);
    log('Titulos visiveis: ' + texts.join(', '), 'info');
    return [];
  }
  log('Label secao INTERNO: <' + internoEl.tagName + '> "' + internoEl.textContent.trim().substring(0, 60) + '"', 'info');

  // ---- Estrategia 1: subir no DOM ate encontrar container com botoes (max 12 botoes = container especifico) ----
  var container = internoEl;
  var melhorContainer = null;
  var melhorBtns = null;
  for (var up = 0; up < 10; up++) {
    if (!container.parentElement) break;
    container = container.parentElement;
    var btnsInside = Array.from(container.querySelectorAll('button')).filter(function (b) {
      var r = b.getBoundingClientRect();
      return r.width > 0 || b.offsetParent !== null;
    });
    if (btnsInside.length > 0 && btnsInside.length <= 12) {
      log('Container encontrado (subiu ' + (up + 1) + ' niveis): <' + container.tagName +
        '> class="' + (container.className || '').substring(0, 40) + '" btns=' + btnsInside.length, 'info');
      btnsInside.slice(0, 5).forEach(function (b, i) {
        log('Btn container[' + i + ']: class="' + (b.className || '').substring(0, 40) +
          '" title="' + (b.title || b.getAttribute('aria-label') || '') +
          '" text="' + b.textContent.trim().substring(0, 20) + '"', 'info');
      });
      return btnsInside;
    }
    // Guardar o melhor container visto ate agora (antes de ficar grande demais)
    if (btnsInside.length > 0 && !melhorBtns) {
      melhorContainer = container;
      melhorBtns = btnsInside;
    }
  }

  // ---- Estrategia 2: TreeWalker DOM-order (botoes DEPOIS do label) ----
  var externoEl = encontrarLabelExterno();
  var btnsAfter = [];
  var walker = document.createTreeWalker(document.body, NodeFilter.SHOW_ELEMENT, null, false);
  var passedInterno = false;
  while (walker.nextNode()) {
    var node = walker.currentNode;
    if (node === internoEl || internoEl.contains(node)) { passedInterno = true; continue; }
    if (passedInterno && externoEl && (node === externoEl || externoEl.contains(node))) break;
    if (passedInterno && node.tagName === 'BUTTON') {
      var rect2 = node.getBoundingClientRect();
      if (rect2.width > 0 || node.offsetParent !== null) btnsAfter.push(node);
    }
  }
  log('Estrategia 2 - botoes apos label: ' + btnsAfter.length, 'info');
  if (btnsAfter.length > 0) return btnsAfter;

  // ---- Estrategia 3: busca bidirecional nos 15 vizinhos do label ----
  var btnsBidi = [];
  var parent3 = internoEl.parentElement || document.body;
  var allSiblings = Array.from(parent3.querySelectorAll('button'));
  if (allSiblings.length === 0 && parent3.parentElement) {
    allSiblings = Array.from(parent3.parentElement.querySelectorAll('button'));
  }
  allSiblings.forEach(function (b) {
    var r3 = b.getBoundingClientRect();
    if (r3.width > 0 || b.offsetParent !== null) btnsBidi.push(b);
  });
  log('Estrategia 3 - botoes vizinhos: ' + btnsBidi.length, 'info');
  return btnsBidi;
}

// Encontra o label da secao "Encaminhamento Interno / Outros Despachos"
// Rejeita elementos de resumo (terminam com ':' ou ': N')
function encontrarLabelInterno() {
  var allEls = document.querySelectorAll('*');
  for (var i = 0; i < allEls.length; i++) {
    var el = allEls[i];
    if (el.children.length > 8) continue;
    var t = el.textContent.trim();
    // Rejeitar resumos com contagem: ": 0", ": 1", ou apenas ":"
    if (/:\s*\d*\s*$/.test(t)) continue;
    if (
      t === 'Encaminhamento Interno / Outros Despachos' ||
      t === 'Outros Despachos' ||
      t === 'Encaminhamento Interno' ||
      (t.includes('Encaminhamento') && t.includes('Interno') && !t.includes('externo') && !t.includes('Externo') && t.length < 60)
    ) {
      return el;
    }
  }
  return null;
}

// Encontra o label da secao "Encaminhamento externo"
function encontrarLabelExterno() {
  var allEls = document.querySelectorAll('*');
  for (var i = 0; i < allEls.length; i++) {
    var el = allEls[i];
    if (el.children.length > 8) continue;
    var t = el.textContent.trim();
    if (/:\s*\d*\s*$/.test(t)) continue;
    if (
      t === 'Encaminhamento externo' || t === 'Encaminhamento Externo' ||
      (t.includes('Encaminhamento') && (t.includes('externo') || t.includes('Externo')) && t.length < 60)
    ) {
      return el;
    }
  }
  return null;
}

function findIncluirBtnInterno(isDestinatario) {
  var btns = findBotoesSectionInterno();
  if (btns.length === 0) return null;

  if (isDestinatario) {
    // Para destinatario: procura botao com texto/title "destinat"
    var dest = btns.find(function (b) {
      var t = (b.textContent || '').trim().toLowerCase();
      var cls = (b.className || '').toLowerCase();
      var title = (b.title || '').toLowerCase();
      return t.includes('destinat') || cls.includes('destinat') || title.includes('destinat');
    });
    return dest || null;
  }

  // Para despacho: retorna o primeiro botao visivelmente clicavel
  return btns[0] || null;
}

async function insertText(text) {
  // Tenta em contenteditable primeiro (editores ricos como Quill, Angular contenteditable)
  var editors = document.querySelectorAll('[contenteditable="true"]');
  for (var i = 0; i < editors.length; i++) {
    var ed = editors[i];
    var r = ed.getBoundingClientRect();
    if (r.width === 0 && r.height === 0) continue;
    // Verifica se e um editor de texto real (nao um campo de autocomplete)
    ed.focus();
    // Limpa o conteudo
    document.execCommand('selectAll', false, null);
    document.execCommand('delete', false, null);
    // Insere o texto linha por linha
    var lines = text.split('\n');
    for (var j = 0; j < lines.length; j++) {
      document.execCommand('insertText', false, lines[j]);
      if (j < lines.length - 1) document.execCommand('insertParagraph');
    }
    // Dispara eventos para o Angular detectar a mudanca
    ed.dispatchEvent(new InputEvent('input', { bubbles: true, cancelable: true }));
    ed.dispatchEvent(new Event('change', { bubbles: true }));
    ed.dispatchEvent(new Event('blur', { bubbles: true }));
    log('Texto inserido em contenteditable ✓', 'info');
    return true;
  }
  // Tenta em textarea (Angular usa nativeElement.value + dispatchEvent)
  var tas = document.querySelectorAll('textarea');
  for (var k = 0; k < tas.length; k++) {
    var r2 = tas[k].getBoundingClientRect();
    if (r2.width === 0 && r2.height === 0) continue;
    tas[k].focus();
    // Usa o setter nativo do React/Angular para garantir deteccao da mudanca
    var nativeInputValueSetter = Object.getOwnPropertyDescriptor(
      window.HTMLTextAreaElement.prototype, 'value'
    ).set;
    if (nativeInputValueSetter) {
      nativeInputValueSetter.call(tas[k], text);
    } else {
      tas[k].value = text;
    }
    tas[k].dispatchEvent(new InputEvent('input', { bubbles: true, cancelable: true }));
    tas[k].dispatchEvent(new Event('change', { bubbles: true }));
    tas[k].dispatchEvent(new Event('blur', { bubbles: true }));
    log('Texto inserido em textarea ✓ (nativeInputValueSetter)', 'info');
    return true;
  }
  // Tenta em inputs do tipo text visiveis (caso o SISP use input)
  var inputs = document.querySelectorAll('input[type="text"], input:not([type])');
  for (var ii = 0; ii < inputs.length; ii++) {
    var ri = inputs[ii].getBoundingClientRect();
    if (ri.width === 0 && ri.height === 0) continue;
    if (inputs[ii].readOnly || inputs[ii].disabled) continue;
    inputs[ii].focus();
    var nativeSetter = Object.getOwnPropertyDescriptor(
      window.HTMLInputElement.prototype, 'value'
    ).set;
    if (nativeSetter) {
      nativeSetter.call(inputs[ii], text);
    } else {
      inputs[ii].value = text;
    }
    inputs[ii].dispatchEvent(new InputEvent('input', { bubbles: true, cancelable: true }));
    inputs[ii].dispatchEvent(new Event('change', { bubbles: true }));
    inputs[ii].dispatchEvent(new Event('blur', { bubbles: true }));
    log('Texto inserido em input text ✓', 'info');
    return true;
  }
  // iframe interno
  var iframes = document.querySelectorAll('iframe');
  for (var fi = 0; fi < iframes.length; fi++) {
    try {
      var iDoc = iframes[fi].contentDocument || iframes[fi].contentWindow.document;
      var iEd = iDoc.querySelector('[contenteditable="true"]') || iDoc.body;
      if (iEd) {
        iEd.focus();
        iDoc.execCommand('selectAll');
        iDoc.execCommand('insertText', false, text);
        iEd.dispatchEvent(new InputEvent('input', { bubbles: true }));
        log('Texto inserido em iframe interno ✓', 'info');
        return true;
      }
    } catch (e) { }
  }
  return false;
}

// ============================
// STEP 5 - Incluir destinatario
// ============================
async function step5_incluirDestinatario(policial) {
  if (!isFormFrame()) {
    log('Frame nao e o formulario, ignorando step5', 'info');
    return;
  }

  if (window.isInsertingDestinatario) {
    log('Já existe uma inserção de destinatário em andamento. Ignorando múltiplos cliques.', 'warning');
    return;
  }
  window.isInsertingDestinatario = true;

  try {
    log('Passo 5: Incluindo destinatario...', 'info');

    // Tentar evitar colocar duplicata lendo a tela ativamente
    if (policial) {
      var allTdsAndSpans = document.querySelectorAll('td, span');
      var jaExiste = Array.from(allTdsAndSpans).some(function (el) {
        var textoEl = el.textContent.trim().toUpperCase();
        return textoEl.includes(policial.toUpperCase()) && el.children.length === 0;
      });
      if (jaExiste) {
        log('Destinatário "' + policial + '" possivelmente já está na lista. Ignorando...', 'warning');
        notify('STEP_DONE', { step: 5 });
        return;
      }
    }

    // Buscar botao azul "+ incluir destinatario" perto da secao "Destinatarios"
    var btn = encontrarBotaoIncluirDestinatario();

    if (!btn) {
      log('Botao "+ incluir destinatario" nao encontrado', 'error');
      notify('STEP_ERROR', { step: 5, msg: 'Botao "+ incluir destinatario" nao encontrado' });
      return;
    }

    log('Botao destinatario: cls="' + (btn.className || '').substring(0, 40) + '" txt="' + btn.textContent.trim().substring(0, 30) + '"', 'info');
    fastClick(btn);
    log('Clicou "+ incluir destinatario" ✓', 'success');

    // Aguardar modal de seleção de usuário abrir reativamente (até 4s)
    for (var mw = 0; mw < 27; mw++) {
      await sleep(150);
      var hasModalTable = Array.from(document.querySelectorAll('.modal.in, .modal.show, .modal[style*="display: block"], [role="dialog"]'))
        .some(function (m) {
          var r = m.getBoundingClientRect();
          return r.width > 0 && r.height > 0 && m.querySelector('table tbody tr, table tr');
        });
      if (hasModalTable) break;
    }

    if (policial) {
      var sel = await selectPersonInModal(policial);
      if (sel) {
        log('Destinatario "' + policial + '" selecionado ✓', 'success');
        notify('STEP_DONE', { step: 5 });
      } else {
        log('Destinatario nao encontrado no modal — selecione manualmente', 'warning');
        notify('STEP_ERROR', { step: 5, msg: 'Destinatario nao localizado. Insira manualmente.' });
      }
    } else {
      notify('STEP_DONE', { step: 5 });
    }
  } finally {
    window.isInsertingDestinatario = false;
  }
}

// Encontra o botao azul "+ incluir destinatario" perto da secao "Destinatarios"
function encontrarBotaoIncluirDestinatario() {
  // Estrategia 1: botao com texto que inclui "destinat"
  var todosbtns = Array.from(document.querySelectorAll('button, a.btn, a'));
  for (var i = 0; i < todosbtns.length; i++) {
    var b = todosbtns[i];
    var r = b.getBoundingClientRect();
    if (r.width === 0) continue;
    var t = (b.textContent || '').trim().toLowerCase();
    if (t.includes('destinat') && (t.includes('incluir') || t.includes('+') || t.includes('add'))) {
      return b;
    }
  }

  // Estrategia 2: encontrar label "Destinatarios" e subir para pegar botao azul no container
  var allEls = document.querySelectorAll('*');
  var destinLabel = null;
  for (var j = 0; j < allEls.length; j++) {
    var el = allEls[j];
    if (el.children.length > 6) continue;
    var t2 = el.textContent.trim();
    if (t2 === 'Destinatarios' || t2 === 'Destinatário' || t2 === 'Destinatários') {
      destinLabel = el;
      break;
    }
  }
  if (destinLabel) {
    var container = destinLabel;
    for (var up = 0; up < 6; up++) {
      if (!container.parentElement) break;
      container = container.parentElement;
      var azuis = Array.from(container.querySelectorAll(
        'button.btn-primary, button.btn-success, button.btn-info, a.btn-primary'
      )).filter(function (b) { return b.getBoundingClientRect().width > 0; });
      if (azuis.length > 0 && azuis.length <= 3) return azuis[0];
    }
  }

  return null;
}

async function selectPersonInModal(name) {
  // Primeiro, localizar o container do modal/diálogo "Selecionar usuário da Unidade Responsável"
  var modalContainer = null;

  // Estratégia 1: Encontrar pelo título "Selecionar usuário" dentro de modais/diálogos
  var modais = Array.from(document.querySelectorAll(
    '.modal.in, .modal.show, .modal[style*="display: block"], [role="dialog"], .modal-dialog, .modal-content'
  )).filter(function (m) {
    var r = m.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  });

  for (var mi = 0; mi < modais.length; mi++) {
    var textoModal = modais[mi].textContent || '';
    if (textoModal.includes('Selecionar usu') || textoModal.includes('Unidade Respons') || textoModal.includes('Usuários da unidade') || textoModal.includes('Usuarios da unidade')) {
      modalContainer = modais[mi];
      break;
    }
  }

  // Estratégia 2: Qualquer container visível com tabela de usuários
  if (!modalContainer) {
    var allContainers = Array.from(document.querySelectorAll('.modal, [role="dialog"], .panel, .card'));
    for (var ci = 0; ci < allContainers.length; ci++) {
      var c = allContainers[ci];
      var r = c.getBoundingClientRect();
      if (r.width > 0 && r.height > 0 && c.querySelector('table tbody tr')) {
        modalContainer = c;
        break;
      }
    }
  }

  // Fallback: usar o document inteiro
  if (!modalContainer) {
    log('Container do modal não encontrado, buscando no documento inteiro', 'warning');
    modalContainer = document;
  } else {
    log('Modal encontrado: <' + modalContainer.tagName + '> class="' + (modalContainer.className || '').substring(0, 50) + '"', 'info');
  }

  // Buscar em até 10 páginas
  for (var page = 0; page < 10; page++) {
    // Buscar linhas da tabela DENTRO do container do modal
    var rows = modalContainer.querySelectorAll('table tbody tr');
    if (rows.length === 0) {
      rows = modalContainer.querySelectorAll('table tr');
    }
    log('Página ' + (page + 1) + ': encontradas ' + rows.length + ' linhas na tabela', 'info');

    for (var i = 0; i < rows.length; i++) {
      if (rows[i].textContent.toUpperCase().includes(name.toUpperCase())) {
        log('Destinatário "' + name + '" encontrado na página ' + (page + 1) + '!', 'success');
        var addBtn = rows[i].querySelector('button,a');
        if (addBtn) { fastClick(addBtn); }
        else { fastClick(rows[i]); }

        // Aguardar breve para o clique ser processado
        await sleep(500);

        // Fechar o modal clicando no botão "X" (canto superior direito)
        await fecharModalSelecionarUsuario(modalContainer);

        return true;
      }
    }

    // Se não encontrou nesta página, tentar ir para a próxima
    var nextPageNumber = (page + 2).toString(); // Se tá na pág 1 (loop=0), procura '2'
    var next = null;

    // Buscar controles de paginação DENTRO do modal
    // Estratégia 1: links de paginação com o número da próxima página
    var paginationLinks = Array.from(modalContainer.querySelectorAll('.pagination a, .pagination button, .pagination li a, ul.pagination a, nav a'));
    for (var pi = 0; pi < paginationLinks.length; pi++) {
      var linkText = paginationLinks[pi].textContent.trim();
      if (linkText === nextPageNumber) {
        next = paginationLinks[pi];
        break;
      }
    }

    // Estratégia 2: botão ">" ou ">>" dentro do modal
    if (!next) {
      for (var pi2 = 0; pi2 < paginationLinks.length; pi2++) {
        var lt = paginationLinks[pi2].textContent.trim();
        if (lt === '>' || lt === '›' || lt === '»' || lt === '>>') {
          // Verificar se não está desabilitado
          var parentLi = paginationLinks[pi2].closest('li');
          if (parentLi && (parentLi.classList.contains('disabled') || parentLi.classList.contains('active'))) continue;
          next = paginationLinks[pi2];
          break;
        }
      }
    }

    // Estratégia 3: buscar qualquer link/botão com o número da página dentro do modal
    if (!next) {
      var allLinks = Array.from(modalContainer.querySelectorAll('a, button, span'));
      for (var al = 0; al < allLinks.length; al++) {
        var txt = allLinks[al].textContent.trim();
        if (txt === nextPageNumber) {
          var rect = allLinks[al].getBoundingClientRect();
          if (rect.width > 0 && rect.height > 0) {
            next = allLinks[al];
            break;
          }
        }
      }
    }

    // Estratégia 4: botão Next/aria-label dentro do modal
    if (!next) {
      next = modalContainer.querySelector('.pagination .next a, [aria-label="Next"], .page-link[aria-label="Next"]');
    }

    if (!next) {
      log('Nenhuma página posterior detectada no modal para continuar buscando (página ' + (page + 1) + ')', 'info');
      break;
    }

    var firstRowBefore = '';
    var rowsBefore = modalContainer.querySelectorAll('table tbody tr');
    if (rowsBefore.length > 0) firstRowBefore = rowsBefore[0].textContent.trim();

    fastClick(next);
    log('Navegando para a página ' + nextPageNumber + ' para buscar o destinatário...', 'info');

    // Aguardar mudança real na primeira linha da tabela (até 3s)
    for (var pw = 0; pw < 20; pw++) {
      await sleep(150);
      var rowsAfter = modalContainer.querySelectorAll('table tbody tr');
      if (rowsAfter.length > 0 && rowsAfter[0].textContent.trim() !== firstRowBefore) {
        break;
      }
    }
  }
  return false;
}

// Fecha o modal "Selecionar usuário da Unidade Responsável" clicando no botão "X"
async function fecharModalSelecionarUsuario(modalContainer) {
  try {
    // Estratégia 1: buscar botão close (X) dentro do header do modal
    var closeBtn = null;

    if (modalContainer && modalContainer !== document) {
      // Buscar botão X dentro do modal
      closeBtn = modalContainer.querySelector('button.close, .btn-close, [aria-label="Close"], [data-dismiss="modal"]');

      // Estratégia 2: buscar botão com "×" ou "X" no header do modal
      if (!closeBtn) {
        var headerBtns = Array.from(modalContainer.querySelectorAll('.modal-header button, .panel-heading button, button'));
        for (var i = 0; i < headerBtns.length; i++) {
          var txt = headerBtns[i].textContent.trim();
          if (txt === '×' || txt === 'X' || txt === 'x' || txt === '✕' || txt === '✖') {
            closeBtn = headerBtns[i];
            break;
          }
        }
      }

      // Estratégia 3: buscar qualquer elemento clicável com aria-label="Fechar" ou "Close"
      if (!closeBtn) {
        closeBtn = modalContainer.querySelector('[aria-label="Fechar"], [title="Fechar"], [title="Close"]');
      }
    }

    // Estratégia 4 (fallback global): buscar em modais visíveis no documento inteiro
    if (!closeBtn) {
      var visibleModals = Array.from(document.querySelectorAll('.modal.in, .modal.show, .modal[style*="display: block"], [role="dialog"]'))
        .filter(function (m) { var r = m.getBoundingClientRect(); return r.width > 0 && r.height > 0; });
      for (var j = 0; j < visibleModals.length; j++) {
        closeBtn = visibleModals[j].querySelector('button.close, .btn-close, [aria-label="Close"], [data-dismiss="modal"]');
        if (closeBtn) break;
        var btns = Array.from(visibleModals[j].querySelectorAll('button'));
        for (var k = 0; k < btns.length; k++) {
          var t = btns[k].textContent.trim();
          if (t === '×' || t === 'X' || t === 'x' || t === '✕' || t === '✖') {
            closeBtn = btns[k];
            break;
          }
        }
        if (closeBtn) break;
      }
    }

    if (closeBtn) {
      await sleep(300);
      fastClick(closeBtn);
      log('Modal "Selecionar usuário" fechado com botão X ✓', 'success');
      await sleep(400);
    } else {
      log('Botão X para fechar o modal não encontrado — feche manualmente', 'warning');
    }
  } catch (e) {
    log('Erro ao fechar modal: ' + e.message, 'error');
  }
}

function normalizarTextoControle(el) {
  if (!el) return '';
  var raw = (el.textContent || '') + ' ' + (el.value || '') + ' ' + (el.getAttribute && el.getAttribute('title') || '') + ' ' + (el.getAttribute && el.getAttribute('aria-label') || '');
  return raw.replace(/\s+/g, ' ').trim().toLowerCase();
}

function isHeaderPainel(el) {
  if (!el) return false;
  var tag = (el.tagName || '').toLowerCase();
  if (tag === 'mat-expansion-panel-header') return true;
  var cls = (el.className || '').toString().toLowerCase();
  return cls.includes('panel-heading') || cls.includes('card-header') || cls.includes('accordion-button');
}

function encontrarBotaoEncaminharExternamente() {
  var selectors = 'button, a, input[type="button"], input[type="submit"], [role="button"]';
  var todos = Array.from(document.querySelectorAll(selectors)).filter(function (el) {
    return isVisibleElement(el) && !isHeaderPainel(el);
  });

  // Estratégia 1: correspondência exata/direta por "encaminhar externamente"
  var exato = todos.find(function (el) {
    var t = normalizarTextoControle(el);
    return t.includes('encaminhar externamente');
  });
  if (exato) return exato;

  // Estratégia 2: contém "encaminhar" e ("extern" ou não é seletor de unidade/destinatário/interno)
  var porEncaminhar = todos.find(function (el) {
    var t = normalizarTextoControle(el);
    var isForbidden = t.includes('escolher') || t.includes('unidade') || t.includes('destinat') || t.includes('selecionar') || t.includes('interno') || t.includes('cancelar');
    return t.includes('encaminhar') && (t.includes('extern') || !isForbidden);
  });
  if (porEncaminhar) return porEncaminhar;

  // Estratégia 3: dentro do container de "Encaminhamento externo"
  var labelExt = encontrarLabelExterno();
  if (labelExt) {
    var container = labelExt;
    for (var up = 0; up < 8; up++) {
      if (!container.parentElement) break;
      container = container.parentElement;
      var btnNaSecao = Array.from(container.querySelectorAll('button, a.btn, input[type="submit"], input[type="button"]')).find(function (el) {
        if (!isVisibleElement(el) || isHeaderPainel(el)) return false;
        var t = normalizarTextoControle(el);
        var isAction = t.includes('encaminhar') || t.includes('enviar') || t.includes('salvar');
        var isForbidden = t.includes('incluir') || t.includes('escolher') || t.includes('unidade') || t.includes('destinat') || t.includes('cancelar') || t.includes('fechar');
        return isAction && !isForbidden;
      });
      if (btnNaSecao) return btnNaSecao;
    }
  }

  return null;
}

async function confirmarPopoverEncaminhamentoExterno(timeoutMs) {
  timeoutMs = timeoutMs || 3000;
  var elapsed = 0;
  var interval = 150;

  function isSimConfirmText(el) {
    var txt = ((el.textContent || el.value || '')).replace(/[✓✔☑]/g, '').replace(/\s+/g, ' ').trim().toLowerCase();
    return txt === 'sim' || txt === 'confirmar' || (txt.includes('sim') && txt.length <= 10);
  }

  while (elapsed < timeoutMs) {
    // Estratégia 1: popover / modal de confirmação visível
    var containers = Array.from(document.querySelectorAll(
      '.popover, mwl-confirmation-popover-window, .popover-content, .popover-body, .modal.in, .modal.show, [role="dialog"], [role="tooltip"], .swal2-container'
    )).filter(isVisibleElement);

    // Complementa com qualquer container visível contendo o texto da confirmação do SISP
    if (containers.length === 0) {
      containers = Array.from(document.querySelectorAll('div, section')).filter(function (el) {
        if (!isVisibleElement(el) || el.children.length > 8) return false;
        var t = (el.textContent || '').toLowerCase();
        return (t.includes('transfere a responsabilidade') || t.includes('deseja continuar')) && t.length < 400;
      });
    }

    for (var i = 0; i < containers.length; i++) {
      var c = containers[i];
      var btns = Array.from(c.querySelectorAll('button, a.btn')).filter(isVisibleElement);
      var confirmBtn = btns.find(function (b) {
        var cls = (b.className || '').toString().toLowerCase();
        return isSimConfirmText(b) && (cls.includes('btn-danger') || cls.includes('btn-primary') || cls.includes('btn-success'));
      }) || btns.find(isSimConfirmText);

      if (confirmBtn) {
        fastClick(confirmBtn);
        log('Confirmação "Sim" do encaminhamento externo clicada ✓', 'success');
        await waitForOverlayGone(4000);
        return true;
      }
    }

    // Estratégia 2 (fallback seguro): botão vermelho btn-danger com texto "Sim" (ignora checkbox/label)
    var dangerSim = Array.from(document.querySelectorAll('button.btn-danger')).find(function (b) {
      return isVisibleElement(b) && isSimConfirmText(b);
    });
    if (dangerSim) {
      fastClick(dangerSim);
      log('Confirmação "Sim" (btn-danger) do encaminhamento externo clicada ✓', 'success');
      await waitForOverlayGone(4000);
      return true;
    }

    await sleep(interval);
    elapsed += interval;
  }

  log('Popover de confirmação "Sim" não apareceu em ' + timeoutMs + 'ms.', 'warning');
  return false;
}

// ============================
// STEP 6 - Salvar (frame do formulario)
// ============================
async function step6_salvar(options) {
  if (!isFormFrame()) return;

  options = options || {};
  var fluxo = options.fluxo === 'externo' ? 'externo' : 'interno';

  if (window.isSavingDespacho) {
    log('Já existe um salvamento em andamento. Ignorando múltiplos cliques.', 'warning');
    return;
  }
  window.isSavingDespacho = true;

  try {
    log('Salvando despacho (fluxo ' + fluxo + ')...', 'info');
    var btn = null;

    if (fluxo === 'externo') {
      btn = encontrarBotaoEncaminharExternamente();
    } else {
      // Fluxo interno: NUNCA clicar em "encaminhar externamente"
      var salvadores = ['Salvar Alterações', 'Salvar', 'Gravar'];
      var candidates = Array.from(document.querySelectorAll('button, a, input[type="button"], input[type="submit"]'));
      for (var i = 0; i < salvadores.length; i++) {
        var targetTxt = salvadores[i].toLowerCase();
        var found = candidates.find(function (el) {
          if (!isVisibleElement(el)) return false;
          var t = (el.textContent || el.value || '').trim().toLowerCase();
          var isForbidden = t.includes('externamente') || t.includes('externo') || t.includes('escolher') || t.includes('unidade') || t.includes('destinat') || t.includes('incluir') || t.includes('pdf');
          return t.includes(targetTxt) && !isForbidden;
        });
        if (found) {
          btn = found;
          break;
        }
      }

      // Fallback seguro: botão verde/azul visível sem rótulos proibidos
      if (!btn) {
        btn = Array.from(document.querySelectorAll('button.btn-success, button.btn-primary, input.btn-success, input.btn-primary'))
          .find(function (b) {
            if (!isVisibleElement(b)) return false;
            var t = (b.textContent || b.value || '').toLowerCase();
            var isForbidden = t.includes('externamente') || t.includes('externo') || t.includes('escolher') || t.includes('unidade') || t.includes('destinat') || t.includes('selecionar') || t.includes('incluir') || t.includes('pdf') || t.includes('voltar');
            return !isForbidden;
          }) || null;
      }
    }

    if (btn) {
      var btnLabel = (btn.textContent || btn.value || 'sem texto').replace(/\s+/g, ' ').trim();
      var isBtnDisabled = !!btn.disabled || btn.getAttribute('aria-disabled') === 'true' || (btn.className || '').toString().toLowerCase().includes('disabled');
      if (fluxo === 'externo' && isBtnDisabled) {
        log('Botao "Encaminhar externamente" está desabilitado no SISP.', 'warning');
        notify('STEP_ERROR', { step: 6, msg: 'Botao "Encaminhar externamente" esta desabilitado no SISP — selecione a Delegacia de destino primeiro.' });
        return;
      }
      log('Botao identificado (' + fluxo + '): ' + btnLabel, 'info');
      try { btn.scrollIntoView({ block: 'center', behavior: 'auto' }); } catch (e) {}
      await sleep(120);
      fastClick(btn);
      if (fluxo === 'externo') {
        await confirmarPopoverEncaminhamentoExterno(3000);
      } else {
        await waitForOverlayGone(3500);
      }
      log('Botao clicado (' + fluxo + '): ' + btnLabel + ' ✓', 'success');
      notify('STEP_DONE', { step: 6, fluxo: fluxo });
    } else {
      var visBtns = Array.from(document.querySelectorAll('button, a.btn, input[type="button"], input[type="submit"]'))
        .filter(isVisibleElement)
        .map(function (el) { return (el.textContent || el.value || '').replace(/\s+/g, ' ').trim(); })
        .filter(Boolean)
        .slice(0, 15)
        .join(' | ');
      log('Botao (' + fluxo + ') nao encontrado em ' + frameType() + '. Botoes visiveis: ' + visBtns, 'warning');
      notify('STEP_ERROR', { step: 6, msg: 'Botao ' + (fluxo === 'externo' ? '"Encaminhar externamente"' : 'Salvar') + ' nao encontrado' });
    }
  } finally {
    window.isSavingDespacho = false;
  }
}

// ============================
// STEP 7 - Marcar como resolvido
// ============================
async function step7_resolver() {
  var inForm = isFormFrame();

  function findResolverButton(allowFallback) {
    var selectors = 'button, a.btn, a, input[type="button"], input[type="submit"], [role="button"]';
    var candidates = Array.from(document.querySelectorAll(selectors)).filter(isVisibleElement);

    var primaryTexts = ['marcar como resolvido', 'marcar resolvido'];
    for (var i = 0; i < primaryTexts.length; i++) {
      var found = candidates.find(function (el) {
        var t = normalizarTextoControle(el);
        var forbidden = t.includes('histórico') || t.includes('historico') || t.includes('resolução') || t.includes('resolucao');
        return t.includes(primaryTexts[i]) && !forbidden;
      });
      if (found) return found;
    }

    if (allowFallback) {
      var fallbackTexts = ['resolvido', 'encerrar', 'concluir'];
      for (var j = 0; j < fallbackTexts.length; j++) {
        var foundFb = candidates.find(function (el) {
          var t = normalizarTextoControle(el);
          var forbidden = t.includes('histórico') || t.includes('historico') || t.includes('resolução') || t.includes('resolucao');
          return t.includes(fallbackTexts[j]) && !forbidden;
        });
        if (foundFb) return foundFb;
      }
    }

    return null;
  }

  // Frames que não são FORM só agem se o botão "Marcar como resolvido" existir literalmente neles;
  // caso contrário retornam silenciosamente para nunca emitir STEP_ERROR falso (ex.: frame MAIN).
  if (!inForm) {
    var quickBtn = findResolverButton(false);
    if (!quickBtn) return;
  }

  if (window.isResolvingBO) {
    log('Já existe uma resolução em andamento. Ignorando múltiplos cliques.', 'warning');
    return;
  }
  window.isResolvingBO = true;

  try {
    log('Marcando como resolvido...', 'info');
    if (isOverlayLoading()) {
      await waitForOverlayGone(2500);
    }

    // Polling reativo por até 4.5s (150ms) aguardando o botão reaparecer após salvar
    var btn = null;
    var elapsed = 0;
    var maxWait = 4500;
    while (elapsed < maxWait) {
      btn = findResolverButton(elapsed >= 2000);
      if (btn) break;
      await sleep(150);
      elapsed += 150;
    }

    if (!btn) {
      if (inForm) {
        var visBtns = Array.from(document.querySelectorAll('button, a.btn, input[type="button"], input[type="submit"]'))
          .filter(isVisibleElement)
          .map(function (el) { return (el.textContent || el.value || '').replace(/\s+/g, ' ').trim(); })
          .filter(Boolean)
          .slice(0, 15)
          .join(' | ');
        log('Botao "Marcar como resolvido" nao encontrado em FORM. Botoes visiveis: ' + visBtns, 'warning');
        notify('STEP_ERROR', { step: 7, msg: 'Botao de resolucao nao encontrado' });
      }
      return;
    }

    var btnLabel = (btn.textContent || btn.value || 'Marcar como resolvido').replace(/\s+/g, ' ').trim();
    try { btn.scrollIntoView({ block: 'center', behavior: 'auto' }); } catch (e) {}
    await sleep(100);
    fastClick(btn);

    // Aguardar eventual modal ou popover de confirmação ("Sim" / "Confirmar" / "OK") por até 1.5s
    for (var cw = 0; cw < 10; cw++) {
      await sleep(150);
      var confirmContainer = Array.from(document.querySelectorAll(
        '.modal.in, .modal.show, .modal[style*="display: block"], [role="dialog"], .popover, mwl-confirmation-popover-window, [role="tooltip"], .swal2-container'
      )).find(isVisibleElement);
      if (confirmContainer) {
        var confirmBtn = Array.from(confirmContainer.querySelectorAll('button, a.btn')).find(function (b) {
          if (!isVisibleElement(b)) return false;
          var t = ((b.textContent || b.value || '')).replace(/[✓✔☑]/g, '').replace(/\s+/g, ' ').trim().toLowerCase();
          return t === 'sim' || t === 'confirmar' || t === 'ok' || t.includes('sim,');
        });
        if (confirmBtn) {
          fastClick(confirmBtn);
          log('Confirmação da resolução clicada ✓', 'info');
          break;
        }
      }
    }

    await waitForOverlayGone(3000);
    log('Marcado como resolvido (' + btnLabel + ') ✓', 'success');
    notify('STEP_DONE', { step: 7 });
  } finally {
    window.isResolvingBO = false;
  }
}

// ============================
// MESSAGE LISTENER
// ============================
chrome.runtime.onMessage.addListener(function (msg, sender, sendResponse) {
  // Direct acknowledgment log to the popup
  if (msg.type && (msg.type.startsWith('STEP') || msg.type.startsWith('DEBUG'))) {
    log('Frame ' + frameType() + ' recebeu: ' + msg.type);
  }

  if (msg.type === 'PING') {
    sendResponse({ ok: true, frameType: frameType() });
    return true;
  }

  if (msg.type === 'GET_BO_MARKDOWN') {
    try {
      var bodyEl = document.body;
      var rawText = bodyEl ? (bodyEl.innerText || bodyEl.textContent || '') : '';
      var mdResult = '';
      if (typeof MarkItDownEngine !== 'undefined') {
        var engine = new MarkItDownEngine();
        var rawMd = engine.convert(bodyEl);
        if (typeof MarkItDownCleaner !== 'undefined') {
          mdResult = MarkItDownCleaner.sanitize(rawMd, { boNumber: msg.boNumber || '', fato: msg.fato || '' });
        } else {
          mdResult = rawMd;
        }
      } else {
        mdResult = rawText;
      }
      sendResponse({
        ok: true,
        frameType: frameType(),
        markdown: mdResult,
        rawText: rawText
      });
    } catch(errMd) {
      sendResponse({ ok: false, error: errMd.message || String(errMd), frameType: frameType() });
    }
    return true;
  }

  if (msg.type === 'DEBUG_DOM') {
    debugDOM();
    sendResponse({
      ok: true, frameType: frameType(),
      info: 'frame=' + frameType() + ' buttons=' + document.querySelectorAll('button').length +
        ' tr=' + document.querySelectorAll('tr').length +
        ' contenteditable=' + document.querySelectorAll('[contenteditable]').length
    });
    return true;
  }

  if (msg.type === 'DEBUG_FORM') {
    // Inspeciona o frame FORM em detalhe para diagnostico
    var ftype = frameType();
    log('[DEBUG_FORM] frameType=' + ftype, 'info');
    // Textos visiveis
    var labels = Array.from(document.querySelectorAll('h1,h2,h3,h4,h5,label,span,p,strong,td,th,mat-card-title,mat-panel-title'))
      .filter(function (e) { return e.children.length === 0 && e.textContent.trim().length > 2 && e.textContent.trim().length < 100; })
      .slice(0, 20)
      .map(function (e) { return e.textContent.trim(); });
    log('[DEBUG_FORM] Textos: ' + labels.join(' | '), 'info');
    // Todos os botoes com detalhes
    var allBtns2 = Array.from(document.querySelectorAll('button'));
    log('[DEBUG_FORM] Total botoes: ' + allBtns2.length, 'info');
    allBtns2.slice(0, 8).forEach(function (b, i) {
      var rect = b.getBoundingClientRect();
      log('[DEBUG_FORM] btn[' + i + '] class="' + (b.className || '') + '" title="' + (b.title || '') +
        '" text="' + b.textContent.trim().substring(0, 30) + '" visible=' + (rect.width > 0) +
        ' html=' + b.outerHTML.substring(0, 150), 'info');
    });
    // Inputs e editores
    var editors2 = document.querySelectorAll('[contenteditable="true"], textarea, input[type="text"]');
    log('[DEBUG_FORM] Editores/inputs: ' + editors2.length, 'info');
    Array.from(editors2).slice(0, 4).forEach(function (e, i) {
      var rect = e.getBoundingClientRect();
      log('[DEBUG_FORM] editor[' + i + '] tag=' + e.tagName + ' class="' + (e.className || '') +
        '" visible=' + (rect.width > 0), 'info');
    });
    sendResponse({ ok: true, frameType: ftype });
    return true;
  }

  if (msg.type === 'STEP1_CLICK_BO') {
    step1_clickFirstBO();
    sendResponse({ ok: true, frameType: frameType() });
    return true;
  }

  if (msg.type === 'STEP2_OPEN_BO') {
    step2_openBO();
    sendResponse({ ok: true, frameType: frameType() });
    return true;
  }

  if (msg.type === 'STEP3_ANALYZE') {
    var result = step3_analyze();
    if (result) {
      sendResponse(result);
    } else {
      sendResponse({ skip: true, frameType: frameType() });
    }
    return true;
  }

  if (msg.type === 'STEP4_INSERT_DESPACHO') {
    step4_insertDespacho(msg.despacho, { fluxo: msg.fluxo || 'interno', unitCode: msg.unitCode || '' });
    sendResponse({ ok: true, frameType: frameType() });
    return true;
  }

  if (msg.type === 'STEP5_INCLUIR_DESTINATARIO') {
    step5_incluirDestinatario(msg.policial);
    sendResponse({ ok: true, frameType: frameType() });
    return true;
  }

  if (msg.type === 'STEP6_SALVAR') {
    step6_salvar({ fluxo: msg.fluxo || 'interno' });
    sendResponse({ ok: true, frameType: frameType() });
    return true;
  }

  if (msg.type === 'STEP7_RESOLVER') {
    step7_resolver();
    sendResponse({ ok: true, frameType: frameType() });
    return true;
  }
});

console.log('[BO Extension] Frame carregado: ' + frameType() + ' | url: ' + window.location.href.substring(0, 80));

} // Fim do bloco de protecao contra multiplas injecoes

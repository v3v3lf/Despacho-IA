/**
 * Popup JS - Despacho Automático BO v3.0
 * Fluxo unificado com análise IA, sugestões ranqueadas, automação configurável e backup.
 */

// ---- CATÁLOGO UNIFICADO (fonte única: src/despachos_catalog.js) ----
const _despachosCatalog = (typeof DespachosCatalog !== 'undefined') ? DespachosCatalog : null;
const DESPACHOS = _despachosCatalog ? _despachosCatalog.getDespachosMap() : {};
const TIPO_LABELS = _despachosCatalog ? _despachosCatalog.getTipoLabelsMap() : {};
const FATO_OPTIONS = _despachosCatalog ? _despachosCatalog.getFatoOptions() : [];
const CUSTOM_RULES_MAX = 30;
const EXTERNAL_UNITS_MAX = 10;

const DEFAULT_AUTOMATION_PREFS = {
  autoAnalyze: true,
  autoDestinatario: true,
  autoSalvar: true,
  autoResolver: false,
  autoNext: false,
  autoDetectBo: true
};

const DEFAULT_GEMINI_MODEL = 'gemini-1.5-flash-002';

const STEP_FRAME_TYPE = {
  'STEP1_CLICK_BO': 'LIST',
  'STEP2_OPEN_BO': 'LIST',
  'STEP3_ANALYZE': 'FORM',
  'STEP4_INSERT_DESPACHO': 'FORM',
  'STEP5_INCLUIR_DESTINATARIO': 'FORM',
  'STEP6_SALVAR': 'FORM',
  'STEP7_RESOLVER': 'FORM',
  'DEBUG_FORM': 'FORM',
  'DEBUG_DOM': 'ANY'
};

let rules = [];
let customRules = [];
let externalUnits = [];
let selectedExternalUnitCode = '';
let suggestedExternalUnitCode = '';
let logs = [];
let automationPrefs = Object.assign({}, DEFAULT_AUTOMATION_PREFS);
let currentTipo = null;
let currentDespacho = null;
let currentDespachoOriginal = null;
let currentProfile = null;
let currentPolicial = null;
let currentResumoIA = null;
let currentRelatoText = '';
let currentFatos = '';
let currentBoNumber = '';
let currentSuggestions = [];
let currentAlertas = [];
let isAutoMode = false;
let isStartingFlow = false;
let isAnalyzing = false;
let isAdapting = false;
let isPipelineRunning = false;
let pipelineAbortRequested = false;
let sessionProcessedCount = 0;
let currentFlowRunId = 0;
let activeAnalysisRunId = 0;
let step1DoneRunId = -1;
let step2DoneRunId = -1;
let injectedTabId = null;
const injectedFramesByTab = new Map();
let detectedBoPending = null;
const pendingStepWaiters = new Map();

// Estado Multiprovedor de IA
let activeProvider = 'gemini';
let providerKeys = {};
let providerModels = {};
let enableWebSearch = false;

// Estado MarkItDown
let currentMarkdownDoc = '';
let currentRawDoc = '';
let currentTokenStats = null;
let currentActiveMdTab = 'rendered';
let markItDownInitialized = false;
let themeSwitcherInitialized = false;
const processedEventIds = new Set();

// ---- SISTEMA DE TEMAS (PADRÃO: PCSC Claro) ----
const THEME_STORAGE_KEY = 'sisp_despacho_theme';
const DEFAULT_THEME = 'pcsc-light';
const VALID_THEMES = ['pcsc-light', 'pcsc-dark', 'light', 'dark'];
const THEME_LABELS = {
  'pcsc-light': 'PCSC Claro',
  'pcsc-dark': 'PCSC Escuro',
  'light': 'Cinza Claro',
  'dark': 'Escuro'
};
const THEME_ICONS = {
  'pcsc-light': '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2.5L4.5 5.5v5.8c0 4.9 3.2 9.2 7.5 10.7 4.3-1.5 7.5-5.8 7.5-10.7V5.5L12 2.5z"/></svg>',
  'pcsc-dark': '<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" fill-opacity="0.22" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2.5L4.5 5.5v5.8c0 4.9 3.2 9.2 7.5 10.7 4.3-1.5 7.5-5.8 7.5-10.7V5.5L12 2.5z"/></svg>',
  'light': '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2.2M12 19.8V22M4.93 4.93l1.56 1.56M17.51 17.51l1.56 1.56M2 12h2.2M19.8 12H22M4.93 19.07l1.56-1.56M17.51 6.49l1.56-1.56"/></svg>',
  'dark': '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M20.5 14.5A8.5 8.5 0 0 1 9.5 3.5a8.5 8.5 0 1 0 11 11z"/></svg>'
};

function applyTheme(theme, persist = false) {
  const safeTheme = VALID_THEMES.includes(theme) ? theme : DEFAULT_THEME;
  document.documentElement.setAttribute('data-theme', safeTheme);
  if (document.body) {
    document.body.setAttribute('data-theme', safeTheme);
  }

  const iconEl = document.getElementById('themeToggleIcon');
  if (iconEl) {
    iconEl.innerHTML = THEME_ICONS[safeTheme];
  }

  const toggleBtn = document.getElementById('btnThemeToggle');
  if (toggleBtn) {
    const label = THEME_LABELS[safeTheme] || safeTheme;
    toggleBtn.title = `Tema: ${label}`;
    toggleBtn.setAttribute('aria-label', `Alterar tema visual (atual: ${label})`);
  }

  document.querySelectorAll('.theme-option').forEach(opt => {
    const isActive = opt.dataset.themeValue === safeTheme;
    opt.classList.toggle('active', isActive);
    opt.setAttribute('aria-checked', isActive ? 'true' : 'false');
  });

  if (persist) {
    try {
      localStorage.setItem(THEME_STORAGE_KEY, safeTheme);
    } catch (e) {}
    if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
      chrome.storage.local.set({ theme: safeTheme });
    }
  }
}

function initThemeSwitcher() {
  if (themeSwitcherInitialized) return;
  themeSwitcherInitialized = true;

  const currentAttr = document.documentElement.getAttribute('data-theme');
  const initialTheme = VALID_THEMES.includes(currentAttr) ? currentAttr : DEFAULT_THEME;
  applyTheme(initialTheme, false);

  const switcher = document.getElementById('themeSwitcher');
  const toggleBtn = document.getElementById('btnThemeToggle');
  const popover = document.getElementById('themePopover');

  function closePopover(returnFocus = false) {
    if (!popover || !toggleBtn) return;
    popover.classList.add('hidden');
    toggleBtn.setAttribute('aria-expanded', 'false');
    if (returnFocus) toggleBtn.focus();
  }

  function openPopover() {
    if (!popover || !toggleBtn) return;
    popover.classList.remove('hidden');
    toggleBtn.setAttribute('aria-expanded', 'true');
  }

  if (toggleBtn && popover) {
    toggleBtn.addEventListener('click', e => {
      e.stopPropagation();
      if (popover.classList.contains('hidden')) {
        openPopover();
      } else {
        closePopover(false);
      }
    });
  }

  document.querySelectorAll('.theme-option').forEach(opt => {
    opt.addEventListener('click', () => {
      const selected = opt.dataset.themeValue;
      applyTheme(selected, true);
      closePopover(true);
    });
  });

  document.addEventListener('click', e => {
    if (!popover || popover.classList.contains('hidden')) return;
    if (switcher && !switcher.contains(e.target)) {
      closePopover(false);
    }
  });

  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && popover && !popover.classList.contains('hidden')) {
      closePopover(true);
    }
  });

  if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
    chrome.storage.local.get(['theme'], data => {
      if (data && VALID_THEMES.includes(data.theme)) {
        if (data.theme !== document.documentElement.getAttribute('data-theme')) {
          applyTheme(data.theme, false);
        }
        try {
          localStorage.setItem(THEME_STORAGE_KEY, data.theme);
        } catch (e) {}
      } else {
        chrome.storage.local.set({ theme: initialTheme });
      }
    });

    if (chrome.storage.onChanged) {
      chrome.storage.onChanged.addListener((changes, areaName) => {
        if (areaName === 'local' && changes.theme && VALID_THEMES.includes(changes.theme.newValue)) {
          const next = changes.theme.newValue;
          applyTheme(next, false);
          try {
            localStorage.setItem(THEME_STORAGE_KEY, next);
          } catch (e) {}
        }
      });
    }
  }
}

function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

function escapeHtml(value) {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

/**
 * Atualiza o badge do provedor e modelo ativos no cabeçalho.
 */
function updateActiveAiBadge() {
  const badge = document.getElementById('activeAiBadge');
  if (!badge) return;
  const cfg = (typeof getProviderConfig === 'function') ? getProviderConfig(activeProvider) : null;
  const icon = cfg?.icon || '🤖';
  const name = cfg?.badgeText || cfg?.name || 'IA';
  const currentModel = providerModels[activeProvider] || cfg?.defaultModel || '';
  
  let shortModel = currentModel
    .replace(/^models\//, '')
    .replace(/^openrouter\//, '')
    .replace(/^meta-llama\//, '')
    .replace(/^google\//, '')
    .replace(/^anthropic\//, '');
  if (shortModel.length > 20) shortModel = shortModel.substring(0, 18) + '...';

  const searchIcon = enableWebSearch && cfg?.supportsGrounding ? ' 🌐' : '';
  badge.textContent = `${icon} ${shortModel || name}${searchIcon}`;
  badge.title = `Provedor: ${cfg?.name || activeProvider}\nModelo: ${currentModel}\nBusca na Web: ${enableWebSearch ? 'Ativa' : 'Desativada'}`;
}

/**
 * Sincroniza toda a interface do modal/painel de IA com o provedor e chaves ativos.
 */
function loadAiConfigUI() {
  const providerSelect = document.getElementById('providerSelect');
  const providerLabel = document.getElementById('currentProviderLabel');
  const keyHelpLink = document.getElementById('providerKeyHelpLink');
  const keyInput = document.getElementById('providerApiKeyInput');
  const keyStatusBadge = document.getElementById('keyStatusBadge');
  const modelSelect = document.getElementById('providerModelSelect');
  const toggleSearch = document.getElementById('toggleWebSearch');
  const searchSupportBadge = document.getElementById('webSearchSupportBadge');
  const searchDesc = document.getElementById('webSearchDesc');
  const statusEl = document.getElementById('aiConfigStatus');

  const providerConfig = (typeof getProviderConfig === 'function')
    ? getProviderConfig(activeProvider)
    : { name: 'Google Gemini', icon: '🌐', apiKeyUrl: 'https://aistudio.google.com/apikey', defaultModel: 'gemini-2.5-flash', modelGroups: [] };

  if (providerSelect) {
    providerSelect.value = activeProvider;
  }

  if (providerLabel) {
    providerLabel.textContent = providerConfig.name;
  }

  if (keyHelpLink) {
    keyHelpLink.href = providerConfig.apiKeyUrl;
    keyHelpLink.textContent = `Obter chave no ${providerConfig.name} ↗`;
  }

  const currentKey = providerKeys[activeProvider] || '';
  if (keyInput) {
    keyInput.value = currentKey;
    keyInput.placeholder = providerConfig.keyPlaceholder || 'Cole sua chave de API...';
  }

  if (keyStatusBadge) {
    if (currentKey && currentKey.trim().length > 0) {
      keyStatusBadge.textContent = 'Salva ✓';
      keyStatusBadge.className = 'key-status-badge saved';
    } else {
      keyStatusBadge.textContent = 'Não salva';
      keyStatusBadge.className = 'key-status-badge missing';
    }
  }

  if (modelSelect) {
    modelSelect.innerHTML = '';
    const selectedModel = providerModels[activeProvider] || providerConfig.defaultModel;

    let modelFound = false;
    if (providerConfig.modelGroups && providerConfig.modelGroups.length > 0) {
      providerConfig.modelGroups.forEach(group => {
        const optGroup = document.createElement('optgroup');
        optGroup.label = group.label;
        group.models.forEach(m => {
          const opt = document.createElement('option');
          opt.value = m.id;
          opt.textContent = m.name;
          if (m.id === selectedModel) {
            opt.selected = true;
            modelFound = true;
          }
          optGroup.appendChild(opt);
        });
        modelSelect.appendChild(optGroup);
      });
    }

    if (!modelFound && selectedModel) {
      const customOpt = document.createElement('option');
      customOpt.value = selectedModel;
      customOpt.textContent = `${selectedModel} (Personalizado)`;
      customOpt.selected = true;
      modelSelect.appendChild(customOpt);
    }
  }

  if (toggleSearch) {
    toggleSearch.checked = !!enableWebSearch;
    if (!providerConfig.supportsGrounding) {
      toggleSearch.disabled = true;
      if (searchSupportBadge) {
        searchSupportBadge.textContent = 'Não aplicável';
        searchSupportBadge.className = 'web-search-badge disabled';
      }
      if (searchDesc) {
        searchDesc.textContent = `O provedor ${providerConfig.name} não possui suporte nativo a pesquisa Google em tempo real.`;
      }
    } else {
      toggleSearch.disabled = false;
      if (searchSupportBadge) {
        searchSupportBadge.textContent = 'Suportado';
        searchSupportBadge.className = 'web-search-badge';
      }
      if (searchDesc) {
        searchDesc.textContent = 'Habilita pesquisa no Google em tempo real para enriquecer a fundamentação jurídica.';
      }
    }
  }

  if (statusEl) {
    if (currentKey) {
      statusEl.textContent = `Provedor ativo: ${providerConfig.name} (${providerModels[activeProvider] || providerConfig.defaultModel})`;
      statusEl.className = 'success';
    } else {
      statusEl.textContent = `Informe a chave de API do ${providerConfig.name} para utilizar a análise inteligente.`;
      statusEl.className = 'error';
    }
  }

  updateActiveAiBadge();
}

function formatResumoHtml(text) {
  return escapeHtml(text || '')
    .replace(/\*\*([^*\n]+?)\*\*/g, '<strong>$1</strong>')
    .replace(/\n/g, '<br>');
}

function stripResumoMarkdown(text) {
  return String(text || '').replace(/\*\*([^*\n]+?)\*\*/g, '$1');
}

let _renderCount = 0;
function renderAnalysisBox(fatos, resumo, state, message) {
  _renderCount++;
  const callId = _renderCount;
  const hasResumo = !!resumo;
  const preview = resumo ? resumo.substring(0, 80) + '...' : (message || 'Aguardando...');

  const stateClass = state ? ' ' + state : '';
  const resumoHtml = resumo
    ? `<div class="analysis-resumo analysis-resumo-inline">${formatResumoHtml(resumo)}</div>`
    : `<div class="analysis-resumo analysis-resumo-inline${stateClass}">${formatResumoHtml(message || 'Aguardando geração da análise...')}</div>`;

  document.getElementById('analysisBox').innerHTML = resumoHtml;

  const copyBtn = document.getElementById('btnCopyResumo');
  if (copyBtn) {
    if (resumo) {
      copyBtn.classList.remove('hidden');
      const newCopyBtn = copyBtn.cloneNode(true);
      copyBtn.parentNode.replaceChild(newCopyBtn, copyBtn);
      
      newCopyBtn.addEventListener('click', () => {
        navigator.clipboard.writeText(stripResumoMarkdown(resumo))
          .then(() => {
            const originalHtml = newCopyBtn.innerHTML;
            newCopyBtn.innerHTML = '✓ Copiado!';
            newCopyBtn.classList.add('copied');
            setTimeout(() => {
              newCopyBtn.innerHTML = originalHtml;
              newCopyBtn.classList.remove('copied');
            }, 2000);
          })
          .catch(err => {
            console.error('[Despacho IA] Erro ao copiar texto:', err);
          });
      });
    } else {
      copyBtn.classList.add('hidden');
      copyBtn.classList.remove('copied');
    }
  }
}

/**
 * Atualiza a interface e métricas do visualizador MarkItDown.
 */
function updateMarkItDownUI(markdownText, rawText, metadata = {}) {
  currentMarkdownDoc = (markdownText || '').trim();
  currentRawDoc = (rawText || '').trim();

  const tokenBadge = document.getElementById('mdTokenBadge');
  const renderedView = document.getElementById('mdRenderedView');
  const rawTextarea = document.getElementById('mdRawTextarea');
  const statsContainer = document.getElementById('mdStatsContainer');

  if (typeof MarkItDownCleaner !== 'undefined' && currentRawDoc) {
    currentTokenStats = MarkItDownCleaner.computeTokenStats(currentRawDoc, currentMarkdownDoc);
  } else {
    const mdChars = currentMarkdownDoc.length;
    const rawChars = currentRawDoc.length || mdChars;
    const mdTok = Math.ceil(mdChars / 3.8);
    const rawTok = Math.ceil(rawChars / 3.8);
    currentTokenStats = {
      originalChars: rawChars,
      markdownChars: mdChars,
      originalTokens: rawTok,
      markdownTokens: mdTok,
      savedTokens: Math.max(0, rawTok - mdTok),
      savedPercent: rawChars > 0 ? Math.max(0, Math.round(((rawChars - mdChars) / rawChars) * 100)) : 0
    };
  }

  // Atualiza Badge de Economia
  if (tokenBadge) {
    if (currentTokenStats && currentTokenStats.savedPercent > 0) {
      tokenBadge.textContent = `⚡ Otimizado: -${currentTokenStats.savedPercent}%`;
      tokenBadge.classList.remove('hidden');
    } else if (currentMarkdownDoc) {
      tokenBadge.textContent = `⚡ Estruturado`;
      tokenBadge.classList.remove('hidden');
    } else {
      tokenBadge.classList.add('hidden');
    }
  }

  // Renderiza HTML
  if (renderedView) {
    if (typeof MarkItDownViewer !== 'undefined') {
      renderedView.innerHTML = MarkItDownViewer.renderToHtml(currentMarkdownDoc);
    } else {
      renderedView.textContent = currentMarkdownDoc;
    }
  }

  // Textarea Raw
  if (rawTextarea) {
    rawTextarea.value = currentMarkdownDoc;
  }

  // Grid de Estatísticas
  if (statsContainer && currentTokenStats) {
    statsContainer.innerHTML = `
      <div class="md-stat-card">
        <div class="md-stat-val highlight">${currentTokenStats.markdownTokens.toLocaleString('pt-BR')}</div>
        <div class="md-stat-lbl">Tokens (.md)</div>
      </div>
      <div class="md-stat-card">
        <div class="md-stat-val">${currentTokenStats.originalTokens.toLocaleString('pt-BR')}</div>
        <div class="md-stat-lbl">Tokens (Bruto)</div>
      </div>
      <div class="md-stat-card">
        <div class="md-stat-val highlight">${currentTokenStats.markdownChars.toLocaleString('pt-BR')}</div>
        <div class="md-stat-lbl">Caracteres (.md)</div>
      </div>
      <div class="md-stat-card">
        <div class="md-stat-val highlight">-${currentTokenStats.savedPercent}%</div>
        <div class="md-stat-lbl">Economia Total</div>
      </div>
    `;
  }
}

/**
 * Inicializa os ouvintes de eventos da UI do MarkItDown (abas, drawer e botões).
 */
function initMarkItDownUI() {
  if (markItDownInitialized) return;
  markItDownInitialized = true;

  const btnToggle = document.getElementById('btnToggleMdView');
  const drawer = document.getElementById('mdDrawer');
  const btnClose = document.getElementById('btnCloseMdDrawer');
  const tabRendered = document.getElementById('tabMdRendered');
  const tabRaw = document.getElementById('tabMdRaw');
  const tabStats = document.getElementById('tabMdStats');
  const renderedView = document.getElementById('mdRenderedView');
  const rawView = document.getElementById('mdRawView');
  const statsView = document.getElementById('mdStatsView');
  const btnCopy = document.getElementById('btnCopyMd');
  const btnDownload = document.getElementById('btnDownloadMd');
  const btnSaveEdited = document.getElementById('btnSaveEditedMd');
  const rawTextarea = document.getElementById('mdRawTextarea');

  if (btnToggle && drawer) {
    btnToggle.addEventListener('click', () => {
      drawer.classList.toggle('hidden');
      if (!drawer.classList.contains('hidden') && !currentMarkdownDoc && currentRelatoText) {
        // Converte texto em markdown se ainda não foi convertido
        let md = currentRelatoText;
        if (typeof MarkItDownEngine !== 'undefined') {
          const engine = new MarkItDownEngine();
          md = engine.convert(currentRelatoText);
        }
        if (typeof MarkItDownCleaner !== 'undefined') {
          md = MarkItDownCleaner.sanitize(md, { fato: currentFatos });
        }
        updateMarkItDownUI(md, currentRelatoText);
      }
    });
  }

  if (btnClose && drawer) {
    btnClose.addEventListener('click', () => {
      drawer.classList.add('hidden');
    });
  }

  function setMdTab(tabName) {
    currentActiveMdTab = tabName;
    if (tabRendered) tabRendered.classList.toggle('active', tabName === 'rendered');
    if (tabRaw) tabRaw.classList.toggle('active', tabName === 'raw');
    if (tabStats) tabStats.classList.toggle('active', tabName === 'stats');

    if (renderedView) renderedView.classList.toggle('hidden', tabName !== 'rendered');
    if (rawView) rawView.classList.toggle('hidden', tabName !== 'raw');
    if (statsView) statsView.classList.toggle('hidden', tabName !== 'stats');
  }

  if (tabRendered) tabRendered.addEventListener('click', () => setMdTab('rendered'));
  if (tabRaw) tabRaw.addEventListener('click', () => setMdTab('raw'));
  if (tabStats) tabStats.addEventListener('click', () => setMdTab('stats'));

  if (btnCopy) {
    btnCopy.addEventListener('click', () => {
      const textToCopy = currentMarkdownDoc || (rawTextarea ? rawTextarea.value : '');
      if (!textToCopy) return;
      navigator.clipboard.writeText(textToCopy).then(() => {
        const orig = btnCopy.innerHTML;
        btnCopy.innerHTML = '✓ Copiado!';
        btnCopy.classList.add('copied');
        setTimeout(() => {
          btnCopy.innerHTML = orig;
          btnCopy.classList.remove('copied');
        }, 1800);
      }).catch(err => {
        console.error('[Despacho IA] Erro ao copiar MD:', err);
      });
    });
  }

  if (btnDownload) {
    btnDownload.addEventListener('click', () => {
      const content = currentMarkdownDoc || (rawTextarea ? rawTextarea.value : '');
      if (!content) return;
      const blob = new Blob([content], { type: 'text/markdown;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `BO_${currentTipo || 'documento'}.md`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    });
  }

  if (btnSaveEdited && rawTextarea) {
    btnSaveEdited.addEventListener('click', async () => {
      const editedMd = rawTextarea.value.trim();
      if (!editedMd) return;
      currentMarkdownDoc = editedMd;
      updateMarkItDownUI(currentMarkdownDoc, currentRawDoc);
      setMdTab('rendered');
      addLog('Markdown atualizado manualmente. Reexecutando análise com IA...', 'info');
      try {
        renderAnalysisBox(currentFatos, null, '', '⟳ Reanalisando com Markdown personalizado...');
        const resumoRes = await gerarResumoRelatoIA(currentMarkdownDoc, currentFatos);
        if (resumoRes.ok) {
          currentResumoIA = resumoRes.resumo;
          renderAnalysisBox(currentFatos, currentResumoIA);
          addLog('Resumo IA gerado com sucesso via Markdown personalizado', 'success');
        } else {
          renderAnalysisBox(currentFatos, null, 'error', resumoRes.message);
        }
      } catch (err) {
        renderAnalysisBox(currentFatos, null, 'error', err.message);
      }
    });
  }
}

/**
 * Função principal para gerar o resumo do BO usando o Provedor de IA ativo (fallback legado).
 */
async function gerarResumoRelatoIA(documentoMarkdownOuTexto, fatos) {
  const unified = await gerarAnaliseUnificadaIA(documentoMarkdownOuTexto, fatos, {
    boNumber: currentBoNumber,
    hasDecidirPosteriormente: hasDecidirPosteriormenteNoBO(currentRelatoText || documentoMarkdownOuTexto),
    fallbackTipo: currentTipo
  });
  if (!unified.ok) return unified;
  return { ok: true, resumo: unified.resumo, analise: unified };
}

/**
 * Executa análise unificada (Resumo + Alertas + Top 1-3 Sugestões de Despacho) em 1 única chamada de IA.
 */
async function gerarAnaliseUnificadaIA(documentoMarkdownOuTexto, fatos, context = {}) {
  const currentKey = providerKeys[activeProvider] || '';
  const providerConfig = (typeof getProviderConfig === 'function')
    ? getProviderConfig(activeProvider)
    : { name: 'Google Gemini', defaultModel: 'gemini-2.5-flash', apiKeyUrl: 'https://aistudio.google.com/apikey' };

  if (!currentKey || !currentKey.trim()) {
    return {
      ok: false,
      skipped: true,
      message: `Configure a chave de API do ${providerConfig.name} em ⚙ REGRAS para análise e sugestão inteligente de despachos.`
    };
  }

  const textoDoc = (documentoMarkdownOuTexto || '').trim();
  if (!textoDoc || textoDoc.length < 20) {
    return { ok: false, skipped: true, message: 'Nenhum texto estruturado encontrado na página do BO para análise IA.' };
  }

  const rawModel = providerModels[activeProvider] || providerConfig.defaultModel;
  const currentModel = (typeof normalizeDeprecatedModel === 'function')
    ? normalizeDeprecatedModel(activeProvider, rawModel)
    : rawModel;

  const catalogForAI = _despachosCatalog ? _despachosCatalog.buildCatalogForAI(customRules) : [];
  const validCodesSet = new Set(catalogForAI.map(item => item.codigo));
  const validExtUnits = getValidExternalUnits();
  const validExtCodesSet = new Set(validExtUnits.map(u => u.codigo));

  let builtPrompt;
  if (typeof BoAnalyzer !== 'undefined' && typeof BoAnalyzer.buildUnifiedAnalysisPrompt === 'function') {
    builtPrompt = BoAnalyzer.buildUnifiedAnalysisPrompt({
      markdownDoc: textoDoc,
      fatos: fatos || '',
      catalogForAI,
      externalUnits: validExtUnits,
      hasDecidirPosteriormente: !!context.hasDecidirPosteriormente
    });
  } else {
    builtPrompt = {
      systemInstruction: 'Você é um analista policial. Resuma o BO em um parágrafo único iniciando com "o BO-...".',
      prompt: textoDoc.slice(0, 24000)
    };
  }

  addLog(`Analisando BO (${textoDoc.length} chars) com ${providerConfig.name} (${currentModel})...`, 'info');

  try {
    const result = await callAIProvider({
      provider: activeProvider,
      model: currentModel,
      apiKey: currentKey,
      prompt: builtPrompt.prompt,
      systemInstruction: builtPrompt.systemInstruction,
      enableWebSearch: enableWebSearch && !!providerConfig.supportsGrounding,
      temperature: 0.1,
      maxTokens: 4096,
      onRetry: (attempt, maxAttempts, delay, err) => {
        addLog(`API ${providerConfig.name} instável (${err.message}). Tentativa ${attempt}/${maxAttempts}...`, 'warning');
      }
    });

    const parsed = (typeof BoAnalyzer !== 'undefined' && typeof BoAnalyzer.parseUnifiedAnalysisResponse === 'function')
      ? BoAnalyzer.parseUnifiedAnalysisResponse(result.rawText || result.text, validCodesSet, {
          boNumber: context.boNumber || currentBoNumber || '',
          fatos: fatos || '',
          hasDecidirPosteriormente: !!context.hasDecidirPosteriormente,
          fallbackTipo: context.fallbackTipo || currentTipo || null,
          validExternalCodes: validExtCodesSet
        })
      : {
          parsedJson: false,
          numero_bo: context.boNumber || '',
          fato_principal: fatos || '',
          resumo: result.text,
          alertas: [],
          sugestoes: []
        };

    return Object.assign({ ok: true }, parsed);
  } catch (err) {
    const msg = err.formattedMessage || err.message || 'Erro de comunicação com a IA.';
    throw new Error(msg);
  }
}

async function initApp() {
  console.log('[Despacho IA] Inicializando App...');
  
  // 1. Carrega dados de IA que não dependem de sessão e UI do MarkItDown
  loadAiConfigUI();
  initMarkItDownUI();

  // 2. Resetar estado do fluxo
  currentTipo = null;
  currentDespacho = null;
  currentPolicial = null;
  currentResumoIA = null;
  currentRelatoText = '';
  currentFatos = '';
  isAutoMode = false;

  // 3. Verifica Autenticação primeiro
  let sessao = { autenticado: false };
  try {
    sessao = await Auth.verificarSessao();
  } catch (err) {
    console.error('[Despacho IA] Erro ao verificar sessão:', err);
  }

  if (!sessao.autenticado) {
    console.log('[Despacho IA] Usuário não autenticado.');
    const emailInput = document.getElementById('loginEmail');
    chrome.storage.local.get(['sessao_email'], data => {
      if (emailInput && data.sessao_email) {
        emailInput.value = data.sessao_email;
      }
    });

    document.getElementById('loginScreen').classList.remove('hidden');
    document.getElementById('panelFlow').classList.add('hidden');
    document.getElementById('panelFlow').classList.remove('active');
    document.getElementById('panelConfig').classList.add('hidden');
    document.getElementById('panelConfig').classList.remove('active');
    document.getElementById('btnRegrasToggle').classList.add('hidden');
    document.getElementById('btnRegrasToggle').classList.remove('active');
    document.getElementById('activeAiBadge').classList.add('hidden');
    document.getElementById('btnLogout').classList.add('hidden');
    return; // Para a execução aqui
  }

  // 3. Está logado: exibe interface normal e botão de sair
  document.getElementById('loginScreen').classList.add('hidden');
  document.getElementById('panelFlow').classList.remove('hidden');
  document.getElementById('panelFlow').classList.add('active');
  document.getElementById('panelConfig').classList.remove('hidden');
  document.getElementById('panelConfig').classList.remove('active');
  document.getElementById('btnRegrasToggle').classList.remove('hidden');
  document.getElementById('btnRegrasToggle').classList.remove('active');
  document.getElementById('activeAiBadge').classList.remove('hidden');
  document.getElementById('btnLogout').classList.remove('hidden');

  // 4. Carrega configurações, migra chaves legadas e renderiza regras/logs
  chrome.storage.local.get([
    'rules',
    'customRules',
    'externalUnits',
    'logs',
    'automationPrefs',
    'automationPrefsV31Migrated',
    'googleApiKey',
    'geminiModel',
    'activeProvider',
    'providerKeys',
    'providerModels',
    'enableWebSearch'
  ], data => {
    // Garante que rules, customRules e logs sejam sempre arrays
    rules = Array.isArray(data.rules) ? data.rules : [];
    customRules = Array.isArray(data.customRules) ? data.customRules : [];
    externalUnits = Array.isArray(data.externalUnits) ? data.externalUnits : [];
    logs = Array.isArray(data.logs) ? data.logs : [];
    automationPrefs = Object.assign({}, DEFAULT_AUTOMATION_PREFS, (data.automationPrefs && typeof data.automationPrefs === 'object') ? data.automationPrefs : {});
    if (!data.automationPrefsV31Migrated) {
      automationPrefs.autoAnalyze = true;
      automationPrefs.autoDetectBo = true;
      chrome.storage.local.set({ automationPrefs, automationPrefsV31Migrated: true });
    }

    // Migração e carregamento transparente de Multiprovedores
    activeProvider = data.activeProvider || 'gemini';
    providerKeys = (data.providerKeys && typeof data.providerKeys === 'object') ? data.providerKeys : {};
    providerModels = (data.providerModels && typeof data.providerModels === 'object') ? data.providerModels : {};
    if (typeof data.enableWebSearch === 'boolean') {
      enableWebSearch = data.enableWebSearch;
    }

    // Migração de chaves legadas do Gemini se ainda não existirem no novo formato
    if (data.googleApiKey && !providerKeys.gemini) {
      providerKeys.gemini = data.googleApiKey;
    }
    if (data.geminiModel && !providerModels.gemini) {
      providerModels.gemini = data.geminiModel;
    }

    // Normaliza modelos obsoletos/descontinuados salvos no storage
    if (typeof normalizeDeprecatedModel === 'function') {
      let migratedModels = false;
      Object.keys(providerModels).forEach(pid => {
        const orig = providerModels[pid];
        const normalized = normalizeDeprecatedModel(pid, orig);
        if (normalized !== orig) {
          providerModels[pid] = normalized;
          migratedModels = true;
        }
      });
      if (migratedModels) {
        chrome.storage.local.set({ providerModels });
      }
    }

    try {
      loadAiConfigUI();
      loadAutomationPrefsUI();
      renderRules();
      renderExternalUnits();
      renderCustomRules();
      updateCustomRulesMenu();
      renderLogs();
      updateExecuteButtonLabel();
      checkTab();
    } catch (err) {
      console.error('[Despacho IA] Erro na inicialização da UI:', err);
      addLog('Erro ao carregar interface: ' + err.message, 'error');
    }
  });
}

// Inicia o seletor de temas (única vez) e o app
initThemeSwitcher();
initApp();

function handleContentEvent(type, payload) {
  if (!type || !payload) return;
  if (payload._evId) {
    if (processedEventIds.has(payload._evId)) return;
    processedEventIds.add(payload._evId);
    if (processedEventIds.size > 200) {
      const oldest = processedEventIds.values().next().value;
      processedEventIds.delete(oldest);
    }
  }

  if (type === 'LOG') addLog(payload.msg, payload.level);
  if (type === 'STEP_DONE') {
    resolveStepWaiter(payload.step, { ok: true, payload });
    onStepDone(payload.step);
  }
  if (type === 'STEP_ERROR') {
    if (payload.step === 2 && step2DoneRunId === currentFlowRunId) {
      return;
    }
    resolveStepWaiter(payload.step, { ok: false, msg: payload.msg || 'Erro desconhecido' });
    addLog(`Erro passo ${payload.step}: ${payload.msg}`, 'error');
    setStatus(payload.msg, 'error');
  }
  if (type === 'BO_CHANGED') {
    onBoChangedInSisp(payload);
  }
}

// Listen for events from content script directly (MV3)
chrome.runtime.onMessage.addListener(msg => {
  if (msg && (msg.type === 'LOG' || msg.type === 'STEP_DONE' || msg.type === 'STEP_ERROR' || msg.type === 'BO_CHANGED')) {
    handleContentEvent(msg.type, msg);
  }
});

// Fallback: poll storage for events from content script (deduplicated by _evId)
setInterval(() => {
  chrome.storage.local.get(['lastEvent'], data => {
    if (!data.lastEvent) return;
    const ev = data.lastEvent;
    if (Date.now() - ev.ts > 2000) return;
    chrome.storage.local.remove('lastEvent');
    handleContentEvent(ev.type, ev.payload || {});
  });
}, 400);

// ---- TAB CHECK ----
async function checkTab() {
  const tab = await findTargetTab();
  if (!tab) { setStatus('SISP não encontrado', 'warn'); return; }
  setStatus('SISP detectado ✓', 'success');
  tryAutoAnalyzeOpenBoOnInit(tab);
}

// Se o BO já estiver aberto no SISP ao abrir o painel, gera o resumo automaticamente (silencioso se estiver só na lista)
async function tryAutoAnalyzeOpenBoOnInit(tab) {
  if (!tab || isAnalyzing || isAutoMode || isPipelineRunning || currentResumoIA) return;
  if (!automationPrefs.autoAnalyze || !automationPrefs.autoDetectBo) return;
  const hasAiKey = !!(providerKeys[activeProvider] && providerKeys[activeProvider].trim());
  if (!hasAiKey) return;

  try {
    const doc = await extractBoDocumentFromTab(tab, { skipStep2: true, maxWaitMs: 1200 });
    if (doc && doc.quality && doc.quality.isValid && !isAnalyzing && !isAutoMode && !isPipelineRunning && !currentResumoIA) {
      addLog(`BO já aberto detectado (${doc.boNum || 'SISP'}) — gerando resumo automaticamente...`, 'info');
      await runUnifiedBoAnalysis({ skipStep2: true, maxWaitMs: 2500 });
    }
  } catch (e) {}
}

// Find the SISP tab regardless of window (prioritizes sisp.ciasc.sc.gov.br)
async function findTargetTab() {
  // 1. Prioridade máxima: aba do SISP (sisp.ciasc.sc.gov.br)
  try {
    const sispTabs = await chrome.tabs.query({ url: ['*://sisp.ciasc.sc.gov.br/*'] });
    if (sispTabs && sispTabs.length > 0) {
      const active = sispTabs.find(t => t.active);
      return active || sispTabs[0];
    }
  } catch (e) {
    console.warn('[Popup] Erro na busca de abas sisp.ciasc.sc.gov.br:', e);
  }

  // 2. Segunda prioridade: backend.ssp.sc.gov.br
  try {
    const backendTabs = await chrome.tabs.query({ url: ['*://backend.ssp.sc.gov.br/*'] });
    if (backendTabs && backendTabs.length > 0) {
      const active = backendTabs.find(t => t.active);
      return active || backendTabs[0];
    }
  } catch (e) {
    console.warn('[Popup] Erro na busca de abas backend.ssp.sc.gov.br:', e);
  }

  // 3. Terceira prioridade: demais domínios *.ciasc.sc.gov.br, *.ssp.sc.gov.br, *.sc.gov.br
  try {
    const tabs = await chrome.tabs.query({ url: ['*://*.ciasc.sc.gov.br/*', '*://*.ssp.sc.gov.br/*', '*://*.sc.gov.br/*'] });
    if (tabs && tabs.length > 0) {
      const active = tabs.find(t => t.active);
      return active || tabs[0];
    }
  } catch (e) {
    console.warn('[Popup] Erro na busca de abas do SISP:', e);
  }

  // 4. Busca ampla em todas as abas por URLs que contenham ciasc/ssp/sc.gov.br
  try {
    const allTabs = await chrome.tabs.query({});
    if (allTabs && allTabs.length > 0) {
      const currentWin = await chrome.windows.getCurrent();
      const sispTab = allTabs.find(t => t.url && (t.url.includes('sisp.ciasc.sc.gov.br') || t.url.includes('ciasc.sc.gov.br') || t.url.includes('ssp.sc.gov.br')));
      if (sispTab) return sispTab;

      // Fallback: Qualquer aba ativa em outra janela que não seja popup/extensão
      const nonPopupActive = allTabs.find(t => t.active && t.windowId !== currentWin.id && t.url && !t.url.startsWith('chrome-extension://'));
      if (nonPopupActive) return nonPopupActive;

      // Fallback: Qualquer aba comum
      const anyNonExt = allTabs.find(t => t.url && !t.url.startsWith('chrome-extension://') && !t.url.startsWith('chrome://'));
      if (anyNonExt) return anyNonExt;
    }
  } catch (e) {
    console.warn('[Popup] Erro no fallback de abas:', e);
  }

  return null;
}

// Injeta scripts frame por frame para que um iframe bloqueado nunca impeça os iframes LIST/FORM
async function getTabFramesSafe(tabId) {
  try {
    return await new Promise(resolve => {
      chrome.webNavigation.getAllFrames({ tabId }, result => {
        if (chrome.runtime.lastError) {
          resolve(null);
          return;
        }
        resolve(result || []);
      });
    });
  } catch (e) {
    return null;
  }
}

async function injectScriptsInTabFrames(tabId, options = {}) {
  const files = ['src/despachos_catalog.js', 'src/markitdown_engine.js', 'src/markitdown_cleaner.js', 'content.js'];
  const frames = options.frames || await getTabFramesSafe(tabId);
  const frameIdFilter = Array.isArray(options.frameIds) ? new Set(options.frameIds) : null;

  if (!injectedFramesByTab.has(tabId)) {
    injectedFramesByTab.set(tabId, new Set());
  }
  const trackedSet = injectedFramesByTab.get(tabId);

  if (frames && frames.length > 0) {
    const eligible = frames.filter(f => {
      const u = f.url || '';
      if (u.startsWith('chrome://') || u.startsWith('chrome-extension://')) return false;
      if (frameIdFilter && !frameIdFilter.has(f.frameId)) return false;
      return true;
    });
    let injectedCount = 0;
    await Promise.allSettled(eligible.map(async frame => {
      try {
        await chrome.scripting.executeScript({
          target: { tabId, frameIds: [frame.frameId] },
          files
        });
        trackedSet.add(frame.frameId);
        injectedCount++;
      } catch (e) {
        console.warn(`[Popup] Falha ao injetar no frame ${frame.frameId} (${frame.url || 'sem url'}):`, e.message);
      }
    }));
    injectedTabId = tabId;
    return { injectedCount, totalEligible: eligible.length };
  }

  try {
    await chrome.scripting.executeScript({
      target: { tabId, allFrames: true },
      files
    });
    injectedTabId = tabId;
    return { injectedCount: 1, totalEligible: 1 };
  } catch (e) {
    console.warn('[Popup] Falha ao injetar script (allFrames fallback):', e.message);
    return { injectedCount: 0, totalEligible: 0 };
  }
}

async function ensureTabFramesInjected(tabId, forceAll = false) {
  const frames = await getTabFramesSafe(tabId);
  if (!frames || frames.length === 0) {
    return await injectScriptsInTabFrames(tabId, { frames });
  }

  const eligible = frames.filter(f => {
    const u = f.url || '';
    return !u.startsWith('chrome://') && !u.startsWith('chrome-extension://');
  });

  if (forceAll) {
    injectedFramesByTab.set(tabId, new Set());
    return await injectScriptsInTabFrames(tabId, { frames: eligible });
  }

  const knownSet = injectedFramesByTab.get(tabId);
  const topAlive = (knownSet && knownSet.size > 0) ? await pingTabFast(tabId) : false;

  if (!topAlive || !knownSet) {
    injectedFramesByTab.set(tabId, new Set());
    return await injectScriptsInTabFrames(tabId, { frames: eligible });
  }

  const missingIds = eligible
    .filter(f => !knownSet.has(f.frameId))
    .map(f => f.frameId);

  if (missingIds.length === 0) {
    return { injectedCount: 0, totalEligible: eligible.length };
  }

  return await injectScriptsInTabFrames(tabId, { frames: eligible, frameIds: missingIds });
}

// Executa uma função em cada frame individualmente para que um iframe bloqueado não impeça os demais
async function executeInAllFrames(tabId, func) {
  let frames = null;
  try {
    frames = await new Promise(resolve => {
      chrome.webNavigation.getAllFrames({ tabId }, result => {
        if (chrome.runtime.lastError) {
          resolve(null);
          return;
        }
        resolve(result || []);
      });
    });
  } catch (e) {
    frames = null;
  }

  if (frames && frames.length > 0) {
    const eligible = frames.filter(f => {
      const u = f.url || '';
      return !u.startsWith('chrome://') && !u.startsWith('chrome-extension://');
    });
    const settled = await Promise.allSettled(eligible.map(async frame => {
      const res = await chrome.scripting.executeScript({
        target: { tabId, frameIds: [frame.frameId] },
        func
      });
      return res && res[0] ? res[0] : { frameId: frame.frameId, result: null };
    }));
    return settled
      .filter(item => item.status === 'fulfilled' && item.value)
      .map(item => item.value);
  }

  try {
    return await chrome.scripting.executeScript({
      target: { tabId, allFrames: true },
      func
    });
  } catch (e) {
    console.warn('[Popup] Falha ao executar script (allFrames fallback):', e.message);
    return [];
  }
}

async function pingTabFast(tabId, timeoutMs = 250) {
  return new Promise(resolve => {
    let settled = false;
    const timer = setTimeout(() => {
      if (!settled) { settled = true; resolve(false); }
    }, timeoutMs);
    try {
      chrome.tabs.sendMessage(tabId, { type: 'PING' }, resp => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        if (chrome.runtime.lastError || !resp || !resp.ok) {
          resolve(false);
          return;
        }
        resolve(true);
      });
    } catch (e) {
      if (!settled) { settled = true; clearTimeout(timer); resolve(false); }
    }
  });
}

async function dispatchDirectToAllFrames(tabId, cmd) {
  const frames = await getTabFramesSafe(tabId);
  if (!frames || frames.length === 0) {
    const acked = await new Promise(resolve => {
      try {
        chrome.tabs.sendMessage(tabId, cmd, resp => {
          if (chrome.runtime.lastError || !resp) {
            resolve(null);
            return;
          }
          resolve(resp);
        });
      } catch (e) {
        resolve(null);
      }
    });
    return {
      ok: !!acked,
      sentTo: 1,
      ackedCount: acked ? 1 : 0,
      frameUrls: [],
      frameTypes: acked && acked.frameType ? [acked.frameType] : []
    };
  }

  let ackedCount = 0;
  const frameTypes = [];
  const frameUrls = frames.map(f => f.url || '');

  await Promise.all(frames.map(frame => new Promise(resolve => {
    try {
      chrome.tabs.sendMessage(tabId, cmd, { frameId: frame.frameId }, resp => {
        if (!chrome.runtime.lastError && resp) {
          ackedCount++;
          if (resp.frameType) frameTypes.push(resp.frameType);
        }
        resolve();
      });
    } catch (e) {
      resolve();
    }
  })));

  return {
    ok: ackedCount > 0,
    sentTo: frames.length,
    ackedCount,
    frameUrls,
    frameTypes
  };
}

async function sendToTab(type, extra) {
  const tab = await findTargetTab();
  if (!tab) {
    addLog('Nenhuma aba do SISP detectada!', 'error');
    return null;
  }

  // Garante injeção em todos os frames (inclusive iframes recém-criados pelo SISP)
  const inj = await ensureTabFramesInjected(tab.id, false);
  if (inj && inj.injectedCount > 0) {
    await sleep(120);
  }

  const cmd = Object.assign({ type }, extra);

  // Caso especial: STEP3_ANALYZE precisa pollar frames por resposta
  if (type === 'STEP3_ANALYZE') {
    return await sendToAllFramesForResponse(tab.id, cmd);
  }

  // Envio direto para todos os frames com contagem de ACK e retry automático
  const frameType = STEP_FRAME_TYPE[type] || 'ANY';
  addLog(`Enviando ${type} (${frameType})...`, 'info');

  let response = await dispatchDirectToAllFrames(tab.id, cmd);

  if (!response.ok) {
    addLog(`Sem resposta dos frames para ${type} — reinjetando e tentando novamente...`, 'warning');
    await ensureTabFramesInjected(tab.id, true);
    await sleep(180);
    response = await dispatchDirectToAllFrames(tab.id, cmd);
  }

  if (response && typeof response.sentTo === 'number') {
    if (type === 'DEBUG_DOM') {
      const urls = (response.frameUrls || []).map(u => (u || '(sem url)').slice(0, 80)).join(' | ');
      addLog(`Aba: ${(tab.url || '').slice(0, 80)} — ${response.sentTo} frame(s), ${response.ackedCount} ACK: ${urls}`, 'info');
    } else if (type === 'STEP1_CLICK_BO' && response.sentTo <= 1) {
      addLog(`Apenas ${response.sentTo} frame detectado na aba (${(tab.url || '').slice(0, 70)}). Verifique se a lista de Despachos está aberta.`, 'warning');
    }
  }

  return response;
}

// Poll all frames for STEP3_ANALYZE (needs actual response with 'tipo')
async function sendToAllFramesForResponse(tabId, cmd) {
  return new Promise(function (resolve) {
    chrome.webNavigation.getAllFrames({ tabId: tabId }, function (frames) {
      if (!frames || frames.length === 0) { resolve(null); return; }
      var results = [];
      var pending = frames.length;
      frames.forEach(function (frame) {
        chrome.tabs.sendMessage(tabId, cmd, { frameId: frame.frameId }, function (resp) {
          chrome.runtime.lastError;
          if (resp && !resp.skip && (resp.ok || resp.tipo || resp.fatos || resp.relato)) results.push(resp);
          pending--;
          if (pending === 0) {
            if (results.length === 0) { resolve(null); return; }

            const scoreResult = r => {
              const text = (r.relato || '').toLowerCase();
              let score = Math.min(text.length, 12000) / 100;
              if (r.frameType === 'FORM') score += 500;
              // PRIORIDADE ABSOLUTA para o frame que contém o Relato Individual
              if (/relato\s+individual/i.test(text)) score += 5000;
              if (/fatos?\s+comunicados?/i.test(text)) score += 250;
              if (/data\s+do\s+fato|local\s+do\s+fato/i.test(text)) score += 150;
              return score;
            };
            const withRelato = results
              .filter(r => r.relato && r.relato.trim().length >= 20)
              .sort((a, b) => scoreResult(b) - scoreResult(a))[0];
            const withTipo = results.find(r => r.tipo);
            const base = withRelato || withTipo || results[0];

            resolve(Object.assign({}, base, {
              tipo: base.tipo || (withTipo && withTipo.tipo) || null,
              despacho: base.despacho || (withTipo && withTipo.despacho) || null,
              fatos: base.fatos || (withTipo && withTipo.fatos) || 'Verificar BO',
              hasDecidirPosteriormente: results.some(r => r && r.hasDecidirPosteriormente)
            }));
          }
        });
      });
    });
  });
}

// ---- FLOW CONTROL ----
function show(id) { document.getElementById(id).classList.remove('hidden'); }
function hide(id) { document.getElementById(id).classList.add('hidden'); }
function showSection(id) {
  // Show the section and mark it as active
  const sec = document.getElementById(id);
  if (!sec) return;
  sec.classList.remove('hidden');
  sec.classList.add('active-step');
}

function resetStep5Button() {
  // btnAddDestinatario não existe no HTML v2, mas mantemos o reset de estado visual se necessário em outros botões
}

function hasDecidirPosteriormenteNoBO(texto) {
  if (_despachosCatalog && typeof _despachosCatalog.hasDecidirPosteriormenteNoBO === 'function') {
    return _despachosCatalog.hasDecidirPosteriormenteNoBO(texto);
  }
  if (!texto || typeof texto !== 'string') return false;
  const norm = texto.normalize('NFC').replace(/\s+/g, ' ');
  const idxOutras = norm.search(/outras\s+informa[cç][oõ]es\s*:?/i);
  if (idxOutras === -1) return false;
  const trecho = norm.slice(idxOutras);
  return /deseja\s+decidir\s+posteriormente\s+sobre\s+o\s+direito\s+de\s+representa[cç][aã]o\s+ou\s+queixa[\s\S]{0,350}?autor\s+do\s+fato\.?/i.test(trecho);
}

function updateDecidirPosteriormenteVisibility(detected) {
  const sec = document.getElementById('secDecidirPosteriormente');
  if (!sec) return;
  sec.classList.toggle('hidden', !detected);
}

// ---- AUTOMAÇÃO CONFIGURÁVEL (Opção C) ----
function applyAutomationCoherence(changedKey) {
  if (changedKey === 'autoNext' && automationPrefs.autoNext) {
    automationPrefs.autoResolver = true;
    automationPrefs.autoSalvar = true;
  } else if (changedKey === 'autoResolver' && automationPrefs.autoResolver) {
    automationPrefs.autoSalvar = true;
  } else if (changedKey === 'autoSalvar' && !automationPrefs.autoSalvar) {
    automationPrefs.autoResolver = false;
    automationPrefs.autoNext = false;
  } else if (changedKey === 'autoResolver' && !automationPrefs.autoResolver) {
    automationPrefs.autoNext = false;
  }
}

function updateExternalForwardUI(insertedReady) {
  const row = document.getElementById('externalForwardRow');
  const btn = document.getElementById('btnEncaminharExterno');
  const pill6 = document.getElementById('pillStep6');
  const btnM6 = document.getElementById('btnM6');
  const isExternal = !!(currentProfile && currentProfile.fluxo === 'externo');

  if (row) row.classList.toggle('hidden', !isExternal);
  if (btn) {
    btn.disabled = isPipelineRunning;
    if (typeof insertedReady === 'boolean') {
      btn.classList.toggle('ready', isExternal && insertedReady);
    } else if (!isExternal) {
      btn.classList.remove('ready');
    }
    btn.textContent = automationPrefs.autoResolver
      ? '📤 Encaminhar externamente + Resolver'
      : '📤 Encaminhar externamente';
  }
  if (btnM6) {
    btnM6.textContent = isExternal ? '⑥ Encaminhar' : '⑥ Salvar';
  }
  if (pill6 && !isPipelineRunning) {
    pill6.textContent = isExternal ? '⑥ Encaminhar' : '⑥ Salvar';
  }
}

function saveAutomationPrefs() {
  chrome.storage.local.set({ automationPrefs });
  updateAutomationSummary();
  updateExecuteButtonLabel();
  updateExternalForwardUI();
}

function updateAutomationSummary() {
  const summaryEl = document.getElementById('automationSummary');
  if (!summaryEl) return;
  const parts = [];
  if (automationPrefs.autoAnalyze) parts.push('Analisar');
  if (automationPrefs.autoDestinatario) parts.push('Dest.');
  if (automationPrefs.autoSalvar) parts.push('Salvar');
  if (automationPrefs.autoResolver) parts.push('Resolver');
  if (automationPrefs.autoNext) parts.push('Próximo');
  summaryEl.textContent = parts.length > 0
    ? `⚙ Automação: ${parts.join(' • ')}`
    : '⚙ Automação: Manual';
}

function loadAutomationPrefsUI() {
  const map = {
    chkAutoAnalyze: 'autoAnalyze',
    chkAutoDestinatario: 'autoDestinatario',
    chkAutoSalvar: 'autoSalvar',
    chkAutoResolver: 'autoResolver',
    chkAutoNext: 'autoNext',
    chkAutoDetectBo: 'autoDetectBo'
  };
  Object.keys(map).forEach(id => {
    const el = document.getElementById(id);
    if (!el) return;
    const key = map[id];
    el.checked = !!automationPrefs[key];
    if (!el.dataset.bound) {
      el.dataset.bound = '1';
      el.addEventListener('change', () => {
        automationPrefs[key] = el.checked;
        applyAutomationCoherence(key);
        Object.keys(map).forEach(otherId => {
          const otherEl = document.getElementById(otherId);
          if (otherEl) otherEl.checked = !!automationPrefs[map[otherId]];
        });
        saveAutomationPrefs();
      });
    }
  });
  updateAutomationSummary();
}

function updateBoNumberBadge(boNum) {
  const badge = document.getElementById('boNumberBadge');
  if (!badge) return;
  if (boNum) {
    badge.textContent = `BO ${boNum}`;
    badge.classList.remove('hidden');
  } else {
    badge.textContent = '';
    badge.classList.add('hidden');
  }
}

function updateSessionCounter() {
  const el = document.getElementById('sessionCounter');
  if (!el) return;
  if (sessionProcessedCount > 0) {
    el.textContent = `${sessionProcessedCount} BO${sessionProcessedCount === 1 ? '' : 's'} processado${sessionProcessedCount === 1 ? '' : 's'} nesta sessão`;
    el.classList.remove('hidden');
  } else {
    el.classList.add('hidden');
  }
}

function renderAlerts(alertas) {
  const container = document.getElementById('alertsContainer');
  if (!container) return;
  const list = Array.isArray(alertas) ? alertas : [];
  if (list.length === 0) {
    container.innerHTML = '';
    container.classList.add('hidden');
    return;
  }
  const iconMap = { warning: '⚠', danger: '⛔', info: 'ℹ' };
  container.innerHTML = list.map(a => {
    const tipo = (a.tipo === 'warning' || a.tipo === 'danger') ? a.tipo : 'info';
    return `<span class="alert-chip ${tipo}">${iconMap[tipo]} ${escapeHtml(a.texto)}</span>`;
  }).join('');
  container.classList.remove('hidden');
}

function renderSuggestions(sugestoes) {
  const section = document.getElementById('aiSuggestionsSection');
  const listEl = document.getElementById('aiSuggestionsList');
  if (!section || !listEl) return;

  const list = Array.isArray(sugestoes) ? sugestoes : [];
  if (list.length === 0) {
    listEl.innerHTML = '';
    section.classList.add('hidden');
    return;
  }

  listEl.innerHTML = '';
  list.forEach((s, idx) => {
    const profile = _despachosCatalog
      ? _despachosCatalog.resolveExecutionProfile(s.codigo, rules, customRules)
      : { label: TIPO_LABELS[s.codigo] || s.codigo, fluxo: 'interno', requerDestinatario: false, isCustom: false };

    const badges = [];
    if (profile.isCustom) badges.push('<span class="profile-badge custom">Personalizado</span>');
    if (profile.fluxo === 'externo') badges.push('<span class="profile-badge externo">Externo</span>');
    else if (!profile.requerDestinatario) badges.push('<span class="profile-badge no-dest">Sem dest.</span>');

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'suggestion-card' + (s.codigo === currentTipo ? ' selected' : '');
    btn.dataset.codigo = s.codigo;
    btn.dataset.rank = String(idx + 1);
    btn.innerHTML = `
      <div class="suggestion-card-top">
        <div class="suggestion-card-title-row">
          <span class="suggestion-rank">${idx + 1}º</span>
          <span class="suggestion-card-title">${escapeHtml(profile.label)}</span>
          ${badges.join('')}
        </div>
        <span class="suggestion-card-conf">${s.confianca}%</span>
      </div>
      ${s.motivo ? `<div class="suggestion-card-reason">${escapeHtml(s.motivo)}</div>` : ''}
    `;
    btn.addEventListener('click', () => {
      selectDespacho(s.codigo, { preserveScroll: true });
    });
    listEl.appendChild(btn);
  });

  section.classList.remove('hidden');
}

function getValidExternalUnits() {
  if (!Array.isArray(externalUnits)) return [];
  return externalUnits
    .filter(u => u && typeof u === 'object')
    .map(u => ({
      nome: String(u.nome || '').trim(),
      codigo: String(u.codigo || '').replace(/\D/g, '').trim()
    }))
    .filter(u => u.nome && u.codigo);
}

function findExternalUnitByCode(code) {
  const clean = String(code || '').replace(/\D/g, '').trim();
  if (!clean) return null;
  return getValidExternalUnits().find(u => u.codigo === clean) || null;
}

function saveExternalUnits() {
  chrome.storage.local.set({ externalUnits }, () => {
    console.log('[Despacho IA] Delegacias externas salvas');
  });
  updateExternalUnitsCounter();
  renderExternalUnitsPicker();
  updateExecuteButtonLabel();
}

function updateExternalUnitsCounter() {
  const el = document.getElementById('externalUnitsCounter');
  if (el) el.textContent = `(${externalUnits.length} de ${EXTERNAL_UNITS_MAX} cadastradas)`;
  const btn = document.getElementById('btnAddExternalUnit');
  if (btn) btn.disabled = externalUnits.length >= EXTERNAL_UNITS_MAX;
}

function renderExternalUnits() {
  const c = document.getElementById('externalUnitsContainer');
  if (!c) return;
  updateExternalUnitsCounter();

  if (!Array.isArray(externalUnits) || externalUnits.length === 0) {
    c.innerHTML = '<p class="empty-rules-msg">Nenhuma delegacia externa cadastrada.</p>';
    return;
  }

  c.innerHTML = '';
  externalUnits.forEach((unit, i) => {
    if (!unit) return;
    const div = document.createElement('div');
    div.className = 'ext-unit-item';
    div.innerHTML = `
      <div class="custom-rule-header">
        <span class="slot-badge">#${i + 1}</span>
      </div>
      <button class="rule-remove eu-remove" data-i="${i}" title="Remover delegacia">×</button>
      <div class="ext-unit-row">
        <div class="ext-unit-field">
          <label>Nome curto</label>
          <input type="text" class="eu-name" data-i="${i}" placeholder="Ex: DEAM, 1ª DP" value="${escapeHtml(unit.nome || '')}">
        </div>
        <div class="ext-unit-field">
          <label>Código SISP</label>
          <input type="text" inputmode="numeric" class="eu-code" data-i="${i}" placeholder="Ex: 125" value="${escapeHtml(unit.codigo || '')}">
        </div>
      </div>
    `;
    c.appendChild(div);
  });

  c.querySelectorAll('.eu-name').forEach(inp => {
    inp.addEventListener('input', e => {
      const idx = +e.target.dataset.i;
      if (externalUnits[idx]) {
        externalUnits[idx].nome = e.target.value;
        saveExternalUnits();
      }
    });
  });

  c.querySelectorAll('.eu-code').forEach(inp => {
    inp.addEventListener('input', e => {
      const idx = +e.target.dataset.i;
      const digits = e.target.value.replace(/\D/g, '');
      e.target.value = digits;
      if (externalUnits[idx]) {
        externalUnits[idx].codigo = digits;
        saveExternalUnits();
      }
    });
  });

  c.querySelectorAll('.eu-remove').forEach(btn => {
    btn.addEventListener('click', e => {
      const idx = +e.currentTarget.dataset.i;
      const removed = externalUnits[idx];
      if (removed && removed.codigo && removed.codigo === selectedExternalUnitCode) {
        selectedExternalUnitCode = '';
      }
      externalUnits.splice(idx, 1);
      saveExternalUnits();
      renderExternalUnits();
    });
  });
}

function renderExternalUnitsPicker() {
  const picker = document.getElementById('externalUnitsPicker');
  const grid = document.getElementById('externalUnitsGrid');
  if (!picker || !grid) return;

  const isExternal = !!(currentProfile && currentProfile.fluxo === 'externo');
  if (!isExternal) {
    picker.classList.add('hidden');
    grid.innerHTML = '';
    return;
  }

  picker.classList.remove('hidden');
  grid.innerHTML = '';

  const validUnits = getValidExternalUnits();
  // Se o código selecionado não existe mais na lista, volta para manual
  if (selectedExternalUnitCode && !validUnits.some(u => u.codigo === selectedExternalUnitCode)) {
    selectedExternalUnitCode = '';
  }

  validUnits.forEach(unit => {
    const isSel = selectedExternalUnitCode === unit.codigo;
    const isAi = suggestedExternalUnitCode === unit.codigo;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'ext-unit-chip' + (isSel ? ' selected' : '');
    btn.title = `${unit.nome} (Código SISP ${unit.codigo})`;
    btn.innerHTML = `<span class="ext-unit-chip-label">${escapeHtml(unit.codigo)} • ${escapeHtml(unit.nome)}</span>${isAi ? '<span class="ext-unit-ai-badge">IA</span>' : ''}`;
    btn.addEventListener('click', () => {
      selectedExternalUnitCode = unit.codigo;
      renderExternalUnitsPicker();
      updateExecuteButtonLabel();
      updateExternalForwardUI();
    });
    grid.appendChild(btn);
  });

  // Chip final "Outra (manual)"
  const manualBtn = document.createElement('button');
  manualBtn.type = 'button';
  manualBtn.className = 'ext-unit-chip' + (!selectedExternalUnitCode ? ' selected' : '');
  manualBtn.title = 'Inserir o texto e escolher a Delegacia manualmente no SISP';
  manualBtn.innerHTML = '<span class="ext-unit-chip-label">Outra (manual)</span>';
  manualBtn.addEventListener('click', () => {
    selectedExternalUnitCode = '';
    renderExternalUnitsPicker();
    updateExecuteButtonLabel();
    updateExternalForwardUI();
  });
  grid.appendChild(manualBtn);
}

function updateExecuteButtonLabel() {
  const btn = document.getElementById('btnExecuteFlow');
  if (!btn) return;

  const profile = currentProfile || (_despachosCatalog && currentTipo ? _despachosCatalog.resolveExecutionProfile(currentTipo, rules, customRules) : null);
  if (!profile || !profile.despacho) {
    btn.textContent = '⚡ Inserir despacho';
    btn.disabled = true;
    return;
  }

  btn.disabled = isPipelineRunning;
  if (profile.pausarAntesDeSalvar) {
    const chosenUnit = selectedExternalUnitCode ? findExternalUnitByCode(selectedExternalUnitCode) : null;
    if (chosenUnit) {
      if (!automationPrefs.autoSalvar) {
        btn.textContent = `⚡ ${chosenUnit.nome} (${chosenUnit.codigo}) → Inserir unidade + texto`;
      } else {
        const tail = ['Encaminhar', 'Sim'];
        if (automationPrefs.autoResolver) tail.push('Resolver');
        if (automationPrefs.autoNext) tail.push('Próximo');
        btn.textContent = `⚡ ${chosenUnit.nome} (${chosenUnit.codigo}) → ${tail.join(' + ')}`;
      }
      return;
    }
    btn.textContent = '⚡ Inserir (Externo — escolher DP)';
    return;
  }

  const actions = ['Inserir'];
  if (automationPrefs.autoDestinatario && profile.requerDestinatario && profile.policial) {
    actions.push('Dest.');
  }
  if (automationPrefs.autoSalvar) {
    actions.push('Salvar');
    if (automationPrefs.autoResolver) {
      actions.push('Resolver');
      if (automationPrefs.autoNext) {
        actions.push('Próximo');
      }
    }
  }
  btn.textContent = `⚡ ${actions.join(' + ')}`;
}

function selectDespacho(tipo, opts = {}) {
  if (!tipo) return;
  const profile = _despachosCatalog
    ? _despachosCatalog.resolveExecutionProfile(tipo, rules, customRules)
    : {
        tipo,
        label: TIPO_LABELS[tipo] || tipo,
        despacho: DESPACHOS[tipo] || '',
        fluxo: 'interno',
        requerDestinatario: true,
        pausarAntesDeSalvar: false,
        policial: getPolicial(tipo) || '',
        isCustom: false
      };

  currentTipo = profile.tipo;
  currentProfile = profile;
  currentDespacho = profile.despacho;
  currentDespachoOriginal = profile.despacho;
  currentPolicial = profile.policial;

  showSection('secAnalysis');
  show('despachoSuggestion');

  const tag = document.getElementById('tipoTag');
  if (tag) tag.textContent = profile.label || tipo;

  const profileBadge = document.getElementById('despachoProfileBadge');
  if (profileBadge) {
    if (profile.fluxo === 'externo') {
      profileBadge.textContent = 'Externo';
      profileBadge.className = 'profile-badge externo';
      profileBadge.classList.remove('hidden');
    } else if (!profile.requerDestinatario) {
      profileBadge.textContent = 'Sem destinatário';
      profileBadge.className = 'profile-badge no-dest';
      profileBadge.classList.remove('hidden');
    } else if (profile.isCustom) {
      profileBadge.textContent = 'Personalizado';
      profileBadge.className = 'profile-badge custom';
      profileBadge.classList.remove('hidden');
    } else {
      profileBadge.classList.add('hidden');
    }
  }

  const editor = document.getElementById('despachoEditor');
  if (editor) editor.value = profile.despacho || '';

  const preview = document.getElementById('despachoPreview');
  if (preview) preview.textContent = profile.despacho || '';

  const btnRestore = document.getElementById('btnRestoreDespacho');
  if (btnRestore) btnRestore.classList.add('hidden');

  const destName = document.getElementById('destinatarioName');
  const destHint = document.getElementById('destinatarioHint');
  if (destName) {
    if (profile.fluxo === 'externo') {
      destName.textContent = 'Encaminhamento Externo';
    } else if (!profile.requerDestinatario) {
      destName.textContent = 'Dispensado';
    } else {
      destName.textContent = profile.policial || 'Não configurado em ⚙ REGRAS';
    }
  }
  if (destHint) {
    if (profile.fluxo === 'externo') {
      const chosen = selectedExternalUnitCode ? findExternalUnitByCode(selectedExternalUnitCode) : null;
      if (chosen) {
        destHint.textContent = `Destino selecionado: ${chosen.nome} (Código ${chosen.codigo}) — seleção automática no SISP.`;
        destHint.className = 'destinatario-hint';
      } else {
        destHint.textContent = 'Escolha uma Delegacia abaixo para automatizar tudo, ou use "Outra (manual)" para selecionar no SISP.';
        destHint.className = 'destinatario-hint warning';
      }
      destHint.classList.remove('hidden');
    } else if (!profile.requerDestinatario) {
      destHint.textContent = 'Este tipo de despacho pula automaticamente o passo ⑤ Destinatário.';
      destHint.className = 'destinatario-hint';
      destHint.classList.remove('hidden');
    } else if (!profile.policial) {
      destHint.textContent = 'Configure um policial para este tipo em ⚙ REGRAS para inclusão automática.';
      destHint.className = 'destinatario-hint warning';
      destHint.classList.remove('hidden');
    } else {
      destHint.classList.add('hidden');
    }
  }

  // Atualiza destaque nos cards de sugestão
  document.querySelectorAll('#aiSuggestionsList .suggestion-card').forEach(card => {
    card.classList.toggle('selected', card.dataset.codigo === tipo);
  });

  // Marca 4.1 quando for decidir_posteriormente
  const btn41 = document.getElementById('btnM4_1_decidir');
  if (btn41) btn41.classList.toggle('success', tipo === 'decidir_posteriormente');

  updateExecuteButtonLabel();
  renderExternalUnitsPicker();
  updateExternalForwardUI(false);
}

function setPipePillState(stepNum, state, labelOverride) {
  const pill = document.getElementById('pillStep' + stepNum);
  if (!pill) return;
  pill.className = 'pipe-pill' + (state ? ' ' + state : '');
  if (labelOverride) pill.textContent = labelOverride;
}

function resetPipelineProgress() {
  const box = document.getElementById('pipelineProgress');
  if (box) box.classList.add('hidden');
  setPipePillState(4, '', '④ Inserir');
  setPipePillState(5, '', '⑤ Dest.');
  setPipePillState(6, '', '⑥ Salvar');
  setPipePillState(7, '', '⑦ Resolver');
}

function waitForStepResult(stepNum, timeoutMs = 15000) {
  return new Promise(resolve => {
    if (pendingStepWaiters.has(stepNum)) {
      const prev = pendingStepWaiters.get(stepNum);
      clearTimeout(prev.timer);
      pendingStepWaiters.delete(stepNum);
    }
    const timer = setTimeout(() => {
      pendingStepWaiters.delete(stepNum);
      resolve({ ok: false, timeout: true, msg: `Tempo esgotado no passo ${stepNum}` });
    }, timeoutMs);
    pendingStepWaiters.set(stepNum, { resolve, timer });
  });
}

function resolveStepWaiter(stepNum, result) {
  if (!pendingStepWaiters.has(stepNum)) return;
  const waiter = pendingStepWaiters.get(stepNum);
  clearTimeout(waiter.timer);
  pendingStepWaiters.delete(stepNum);
  waiter.resolve(result);
}

function setResumoCollapsed(collapsed) {
  const body = document.getElementById('resumoCollapsibleBody');
  const btn = document.getElementById('btnToggleResumoCollapse');
  if (body) body.classList.toggle('collapsed', !!collapsed);
  if (btn) {
    btn.setAttribute('aria-expanded', collapsed ? 'false' : 'true');
    btn.textContent = collapsed ? '▾ Expandir' : '▴ Recolher';
  }
}

function onBoChangedInSisp(payload) {
  if (!payload || !payload.hasRelato) return;
  if (isPipelineRunning || isAnalyzing || isStartingFlow || isAutoMode) return;

  const boNum = (payload.boNumber || '').trim();
  const isSameBo = !!(boNum && currentBoNumber && boNum === currentBoNumber);
  if (isSameBo) return;
  if (!boNum && currentResumoIA) return;

  detectedBoPending = boNum || 'SISP';
  const banner = document.getElementById('newBoBanner');
  const bannerText = document.getElementById('newBoBannerText');

  if (automationPrefs.autoDetectBo) {
    addLog(`Novo BO detectado no SISP (${boNum || 'relato aberto'}) — iniciando análise automática...`, 'info');
    resetFlowUI();
    runUnifiedBoAnalysis({ skipStep2: true });
    return;
  }

  if (banner && bannerText) {
    bannerText.textContent = `🔎 Novo BO detectado: ${boNum || 'relato aberto'}`;
    banner.classList.remove('hidden');
  }
}

function updateCaptureQualityUI(quality, boNum) {
  const bar = document.getElementById('captureQualityBar');
  const retryRow = document.getElementById('captureRetryRow');
  if (!bar) return;

  if (!quality) {
    bar.textContent = '';
    bar.className = 'capture-quality-bar hidden';
    if (retryRow) retryRow.classList.add('hidden');
    return;
  }

  if (quality.level === 'complete') {
    const relLabel = quality.relatoCount === 1 ? '1 relato' : `${quality.relatoCount} relatos`;
    const parts = ['✓ Captura completa'];
    if (boNum) parts.push(`BO ${boNum}`);
    parts.push(`${relLabel} (${(quality.relatoChars || quality.bodyChars || 0).toLocaleString('pt-BR')} chars)`);
    bar.textContent = parts.join(' • ');
    bar.className = 'capture-quality-bar complete';
    if (retryRow) retryRow.classList.add('hidden');
  } else if (quality.level === 'partial') {
    const parts = ['⚠ Captura parcial'];
    if (boNum) parts.push(`BO ${boNum}`);
    parts.push('sem Relato Individual explícito');
    bar.textContent = parts.join(' • ');
    bar.className = 'capture-quality-bar partial';
    if (retryRow) retryRow.classList.add('hidden');
  } else {
    bar.textContent = `⛔ Captura bloqueada • ${quality.reason || 'BO ainda não carregado'}`;
    bar.className = 'capture-quality-bar invalid';
    if (retryRow) retryRow.classList.remove('hidden');
  }
}

function clearStoredBoCache() {
  try {
    chrome.storage.local.remove([
      '_sispRelatoText',
      '_sispRelatoMarkdown',
      '_sispBoNumber',
      '_sispRelatoTimestamp'
    ]);
  } catch (e) {}
}

function resetFlowUI() {
  hide('secAnalysis');
  hide('secResumoIA');
  hide('secDone');
  hide('despachoSuggestion');
  hide('aiSuggestionsSection');
  hide('alertsContainer');
  hide('newBoBanner');
  hide('mdDrawer');
  hide('mdTokenBadge');
  hide('btnRestoreDespacho');
  hide('captureRetryRow');
  setResumoCollapsed(false);
  updateCaptureQualityUI(null, '');
  updateBoNumberBadge('');
  updateDecidirPosteriormenteVisibility(false);
  resetPipelineProgress();

  const copyBtn = document.getElementById('btnCopyResumo');
  if (copyBtn) {
    copyBtn.classList.add('hidden');
    copyBtn.classList.remove('copied');
  }

  const analysisBox = document.getElementById('analysisBox');
  if (analysisBox) {
    analysisBox.innerHTML = '<div class="analysis-placeholder">Clique em Iniciar ou Analisar para gerar o resumo com IA.</div>';
  }

  const sel = document.getElementById('selectManualTipo');
  if (sel) sel.value = '';

  const editor = document.getElementById('despachoEditor');
  if (editor) editor.value = '';

  const dest = document.getElementById('destinatarioName');
  if (dest) dest.textContent = '—';

  const destHint = document.getElementById('destinatarioHint');
  if (destHint) destHint.classList.add('hidden');

  const sugList = document.getElementById('aiSuggestionsList');
  if (sugList) sugList.innerHTML = '';

  currentTipo = null;
  currentDespacho = null;
  currentDespachoOriginal = null;
  currentProfile = null;
  currentPolicial = null;
  currentResumoIA = null;
  currentRelatoText = '';
  currentFatos = '';
  currentBoNumber = '';
  currentSuggestions = [];
  currentAlertas = [];
  selectedExternalUnitCode = '';
  suggestedExternalUnitCode = '';
  currentMarkdownDoc = '';
  currentRawDoc = '';
  currentTokenStats = null;
  detectedBoPending = null;

  resetStep5Button();
  renderExternalUnitsPicker();
  updateExecuteButtonLabel();
  updateExternalForwardUI(false);

  for (let i = 1; i <= 7; i++) {
    const btnM = document.getElementById('btnM' + i);
    if (btnM) btnM.classList.remove('success');
  }
  const btn31 = document.getElementById('btnM3_1');
  if (btn31) btn31.classList.remove('success');
  const btn41 = document.getElementById('btnM4_1_decidir');
  if (btn41) btn41.classList.remove('success');
}

function onStepDone(step) {
  // ATUALIZAR COR DO BOTAO MANUAL
  const btnM = document.getElementById('btnM' + step);
  if (btnM) btnM.classList.add('success');

  if (step === 4 && currentTipo === 'decidir_posteriormente') {
    const btn41 = document.getElementById('btnM4_1_decidir');
    if (btn41) btn41.classList.add('success');
  }

  if (step === 1) {
    if (step1DoneRunId === currentFlowRunId) return;
    step1DoneRunId = currentFlowRunId;
    addLog('Aguardando carregamento do BO...', 'info');
    setStatus('Aguardando BO...', 'active');
    if (isAutoMode) {
      const runId = currentFlowRunId;
      setTimeout(() => { triggerStep2(runId); }, 300);
    }
  }
  if (step === 2) {
    if (step2DoneRunId === currentFlowRunId) return;
    step2DoneRunId = currentFlowRunId;
    addLog('BO aberto, aguardando carregamento do relatório...', 'info');
    if (isAutoMode) {
      const runId = currentFlowRunId;
      setTimeout(() => {
        triggerStep3({ runId });
      }, 450);
    }
  }
  if (step === 4) {
    addLog('Despacho inserido com sucesso no SISP ✓', 'success');
    if (!isPipelineRunning) {
      setStatus('Despacho inserido ✓ — adicione destinatário ou salve', 'success');
    }
  }
  if (step === 5) {
    if (!isPipelineRunning) setStatus('Destinatário adicionado ✓', 'success');
  }
  if (step === 6) {
    if (!isPipelineRunning) {
      setStatus('Salvo ✓ — clique em Resolver para finalizar', 'success');
      addLog('Despacho salvo! Clique em "Resolver" para marcar como resolvido.', 'success');
    }
  }
  if (step === 7) {
    show('secDone');
    updateSessionCounter();
    if (!isPipelineRunning) setStatus('Concluído! ✓', 'success');
  }
}

// CONFIG MULTIPROVEDOR IA
const providerSelectEl = document.getElementById('providerSelect');
if (providerSelectEl) {
  providerSelectEl.addEventListener('change', (e) => {
    activeProvider = e.target.value;
    chrome.storage.local.set({ activeProvider });
    loadAiConfigUI();
    const cfg = (typeof getProviderConfig === 'function') ? getProviderConfig(activeProvider) : { name: activeProvider };
    addLog(`Provedor de IA alterado para: ${cfg.name}`, 'info');
  });
}

const btnToggleKeyEye = document.getElementById('btnToggleKeyEye');
if (btnToggleKeyEye) {
  btnToggleKeyEye.addEventListener('click', () => {
    const keyInput = document.getElementById('providerApiKeyInput');
    if (!keyInput) return;
    if (keyInput.type === 'password') {
      keyInput.type = 'text';
      btnToggleKeyEye.textContent = '🔒';
      btnToggleKeyEye.title = 'Ocultar chave';
    } else {
      keyInput.type = 'password';
      btnToggleKeyEye.textContent = '👁️';
      btnToggleKeyEye.title = 'Mostrar chave';
    }
  });
}

const providerModelSelectEl = document.getElementById('providerModelSelect');
if (providerModelSelectEl) {
  providerModelSelectEl.addEventListener('change', (e) => {
    providerModels[activeProvider] = e.target.value;
    chrome.storage.local.set({ providerModels });
    if (activeProvider === 'gemini') {
      chrome.storage.local.set({ geminiModel: e.target.value });
    }
    loadAiConfigUI();
  });
}

const toggleWebSearchEl = document.getElementById('toggleWebSearch');
if (toggleWebSearchEl) {
  toggleWebSearchEl.addEventListener('change', (e) => {
    enableWebSearch = e.target.checked;
    chrome.storage.local.set({ enableWebSearch });
    updateActiveAiBadge();
    addLog(`Busca na Internet (Grounding): ${enableWebSearch ? 'Ativada' : 'Desativada'}`, 'info');
  });
}

const btnSaveAiConfigEl = document.getElementById('btnSaveAiConfig');
if (btnSaveAiConfigEl) {
  btnSaveAiConfigEl.addEventListener('click', () => {
    const keyInput = document.getElementById('providerApiKeyInput');
    const modelSelect = document.getElementById('providerModelSelect');
    const toggleSearch = document.getElementById('toggleWebSearch');

    const keyVal = keyInput ? keyInput.value.trim() : '';
    const modelVal = modelSelect ? modelSelect.value : '';
    const searchVal = toggleSearch ? toggleSearch.checked : false;

    providerKeys[activeProvider] = keyVal;
    if (modelVal) providerModels[activeProvider] = modelVal;
    enableWebSearch = searchVal;

    const dataToSave = {
      activeProvider,
      providerKeys,
      providerModels,
      enableWebSearch
    };

    // Retrocompatibilidade se Gemini ativo
    if (activeProvider === 'gemini') {
      dataToSave.googleApiKey = keyVal;
      dataToSave.geminiModel = modelVal;
    }

    chrome.storage.local.set(dataToSave, () => {
      loadAiConfigUI();
      const cfg = (typeof getProviderConfig === 'function') ? getProviderConfig(activeProvider) : { name: activeProvider };
      if (keyVal) {
        addLog(`Configurações de IA salvas com sucesso para ${cfg.name}!`, 'success');
      } else {
        addLog(`Chave não configurada para ${cfg.name}. Insira sua chave para habilitar a análise.`, 'warning');
      }
    });
  });
}

// DEBUG DOM
document.getElementById('btnDebugDOM').addEventListener('click', async () => {
  addLog('Inspecionando DOM da página (todos frames)...', 'info');
  const res = await sendToTab('DEBUG_DOM');
  if (!res) addLog('Erro ao inspecionar — verifique se está no SISP', 'error');
});

// DEBUG FORM - inspeciona especificamente o frame FORM
if (document.getElementById('btnDebugForm')) {
  document.getElementById('btnDebugForm').addEventListener('click', async () => {
    addLog('Inspecionando frame FORM...', 'info');
    const res = await sendToTab('DEBUG_FORM');
    if (!res) addLog('Frame FORM não encontrado', 'error');
    else addLog('DEBUG_FORM enviado — veja os logs acima', 'success');
  });
}

// STEP 1 - Start (unificado com Próximo BO)
function setStartButtonsBusy(busy) {
  const btnStart = document.getElementById('btnStart');
  if (btnStart) {
    btnStart.disabled = !!busy;
    btnStart.textContent = busy
      ? '⟳ Iniciando BO...'
      : '▶ Iniciar — Abrir e analisar BO';
  }
}

async function startBoFlow(modeLabel = 'Iniciando — clicando no primeiro BO') {
  if (isPipelineRunning || isStartingFlow) return;

  const runId = ++currentFlowRunId;
  activeAnalysisRunId = runId;
  isAnalyzing = false;
  isStartingFlow = true;
  isAutoMode = true;
  step1DoneRunId = -1;
  step2DoneRunId = -1;
  setStartButtonsBusy(true);

  try {
    const tab = await findTargetTab();
    if (runId !== currentFlowRunId) return;
    if (!tab) {
      isAutoMode = false;
      addLog('Acesse o SISP primeiro!', 'error');
      setStatus('Acesse o SISP', 'error');
      return;
    }

    clearStoredBoCache();
    resetFlowUI();
    setStatus('Clicando no BO...', 'active');
    addLog(modeLabel, 'info');

    // Registra o waiter ANTES do envio para evitar race caso STEP_DONE(1) chegue rápido
    const step1Wait = waitForStepResult(1, 16000);
    let sendRes = await sendToTab('STEP1_CLICK_BO');
    if (runId !== currentFlowRunId) return;

    if (!sendRes || !sendRes.ok) {
      await ensureTabFramesInjected(tab.id, true);
      await sleep(180);
      if (runId !== currentFlowRunId) return;
      sendRes = await sendToTab('STEP1_CLICK_BO');
    }

    const step1Res = await step1Wait;
    if (runId !== currentFlowRunId) return;

    if (!step1Res || !step1Res.ok) {
      addLog('Lista de BOs não respondeu — verificando se já há um BO aberto na tela...', 'info');
      await runUnifiedBoAnalysis({
        skipStep2: false,
        forceOpenSummary: true,
        maxWaitMs: 8000,
        runId,
        force: true
      });
    }
  } finally {
    if (runId === currentFlowRunId) {
      isStartingFlow = false;
      setStartButtonsBusy(false);
    }
  }
}

document.getElementById('btnStart').addEventListener('click', async () => {
  console.log('[Popup] Botão Iniciar clicado');
  await startBoFlow('Iniciando — clicando no primeiro BO');
});

// Banner de novo BO detectado
const btnAnalyzeDetectedBoEl = document.getElementById('btnAnalyzeDetectedBo');
if (btnAnalyzeDetectedBoEl) {
  btnAnalyzeDetectedBoEl.addEventListener('click', async () => {
    hide('newBoBanner');
    resetFlowUI();
    await runUnifiedBoAnalysis({ skipStep2: true });
  });
}

// Reanalisar IA
const btnReanalyzeIAEl = document.getElementById('btnReanalyzeIA');
if (btnReanalyzeIAEl) {
  btnReanalyzeIAEl.addEventListener('click', async () => {
    await runUnifiedBoAnalysis({ skipStep2: false, maxWaitMs: 9000 });
  });
}

// Botão de retry quando Quality Gate bloqueia captura vazia/em "Aguarde..."
const btnRetryOpenSummaryEl = document.getElementById('btnRetryOpenSummary');
if (btnRetryOpenSummaryEl) {
  btnRetryOpenSummaryEl.addEventListener('click', async () => {
    await runUnifiedBoAnalysis({ skipStep2: false, maxWaitMs: 10000, forceOpenSummary: true });
  });
}

// STEP 2 - Open BO
async function triggerStep2(runId) {
  if (typeof runId === 'number' && runId !== currentFlowRunId) return;
  setStatus('Abrindo BO...', 'active');
  addLog('Clicando no menu do BO', 'info');
  await sendToTab('STEP2_OPEN_BO');
}

// STEP 3 - Analyze BO (aguarda conteúdo real do BO, nunca para na casca do portal)
let _step3Count = 0;
async function triggerStep3(options = {}) {
  const runId = (typeof options.runId === 'number') ? options.runId : currentFlowRunId;
  if (runId !== currentFlowRunId) return;

  _step3Count++;
  setStatus('Aguardando SISP carregar o BO...', 'active');
  addLog('Aguardando carregamento do BO no SISP...', 'info');
  showSection('secAnalysis');

  try {
    let res = null;
    let lastPartial = null;
    for (let i = 0; i < 40; i++) {
      if (runId !== currentFlowRunId) return;
      res = await sendToTab('STEP3_ANALYZE');
      if (res && res.hasBoContent && !res.isLoading) {
        if (res.hasRelato || i >= 8) break;
        lastPartial = res;
      }
      await sleep(200);
    }
    if (runId !== currentFlowRunId) return;
    if ((!res || !res.hasBoContent) && lastPartial) {
      res = lastPartial;
    }

    const hasAiKey = !!(providerKeys[activeProvider] && providerKeys[activeProvider].trim());

    if (!res || !res.hasBoContent) {
      if (!options.deterministicOnly && automationPrefs.autoAnalyze && hasAiKey) {
        addLog('Aguardando extração direta em todos os frames do BO...', 'info');
        await runUnifiedBoAnalysis({ skipStep2: false, maxWaitMs: 9000, runId, force: true });
        return;
      }
      addLog('Conteúdo do BO ainda não apareceu na tela. Abra o Resumo do BO e tente novamente.', 'warning');
      setStatus('BO ainda não carregado', 'warn');
      return;
    }

    currentFatos = res.fatos || '';
    currentRelatoText = res.relato || '';
    if (res.boNumber) {
      currentBoNumber = res.boNumber;
      updateBoNumberBadge(currentBoNumber);
    }

    const detectarDecidirPost = !!(res.hasDecidirPosteriormente || hasDecidirPosteriormenteNoBO(currentRelatoText));
    updateDecidirPosteriormenteVisibility(detectarDecidirPost);
    if (detectarDecidirPost) {
      addLog('Cientificação "Decidir posteriormente" detectada no BO — botão 4.1 habilitado ✓', 'warning');
    }

    if (res.tipo) {
      selectDespacho(res.tipo);
      addLog(`Tipo preliminar (palavras-chave): ${TIPO_LABELS[res.tipo] || res.tipo}`, 'info');
    } else {
      showSection('secAnalysis');
    }

    onStepDone(3);

    // Se auto-analisar com IA estiver habilitado (e não for chamada manual isolada do botão M3), executa análise unificada
    if (!options.deterministicOnly && automationPrefs.autoAnalyze && hasAiKey) {
      await runUnifiedBoAnalysis({
        skipStep2: false,
        maxWaitMs: 9000,
        deterministicFallbackTipo: res.tipo || null,
        hasDecidirPosteriormente: detectarDecidirPost,
        runId,
        force: true
      });
    } else if (!hasAiKey && !options.deterministicOnly) {
      showSection('secResumoIA');
      const cfg = (typeof getProviderConfig === 'function') ? getProviderConfig(activeProvider) : { name: 'IA' };
      renderAnalysisBox(currentFatos, null, 'warning', `Configure a chave de API do ${cfg.name} em ⚙ REGRAS para análise e sugestão inteligente de despachos.`);
      setStatus('Análise preliminar concluída — configure a IA para sugestões', 'warn');
    } else {
      setStatus('BO analisado — aguardando sua ação', 'success');
    }
  } finally {
    if (runId === currentFlowRunId) {
      isAutoMode = false;
    }
  }
}

// Retorna todas as abas SISP/SSP/SC abertas (prioriza aba ativa e abas mais recentes)
async function findAllSispTabs(primaryTab) {
  const byId = new Map();
  if (primaryTab && typeof primaryTab.id === 'number') {
    byId.set(primaryTab.id, primaryTab);
  }
  try {
    const tabs = await chrome.tabs.query({
      url: ['*://*.ciasc.sc.gov.br/*', '*://*.ssp.sc.gov.br/*', '*://*.sc.gov.br/*']
    });
    if (Array.isArray(tabs)) {
      tabs.forEach(t => {
        if (t && typeof t.id === 'number' && !byId.has(t.id)) {
          byId.set(t.id, t);
        }
      });
    }
  } catch (e) {
    console.warn('[Popup] Erro ao listar abas SISP:', e);
  }
  return Array.from(byId.values()).sort((a, b) => {
    if (primaryTab && a.id === primaryTab.id) return -1;
    if (primaryTab && b.id === primaryTab.id) return 1;
    if (!!a.active !== !!b.active) return a.active ? -1 : 1;
    return (b.id || 0) - (a.id || 0);
  });
}

// Extrai o BO de todos os frames de todas as abas SISP + fallback recente do storage
async function extractBoDocumentFromTab(tab, options = {}) {
  function isShellFrame(f) {
    const text = (f && f.text) || '';
    if (typeof MarkItDownCleaner !== 'undefined' && typeof MarkItDownCleaner.isPortalShellOnly === 'function') {
      return MarkItDownCleaner.isPortalShellOnly(text);
    }
    const lower = text.toLowerCase();
    const hasBo = /relato\s+individual|fatos?\s+comunicados?|hist[óo]rico\s+(?:dos\s+fatos|da\s+ocorr[êe]ncia)|encaminhamento\s+interno/i.test(lower);
    if (hasBo) return false;
    return /sess[aã]o\s+do\s+sisp|sess[aã]o\s+oauth|usu[aá]rios\s+on-?line|ciasc|\/portal\//i.test(lower);
  }

  function scoreFrameContent(f) {
    if (!f || (!f.text && !f.html)) return -10000;
    const text = (f.text || '').toLowerCase();
    if (isShellFrame(f)) return -10000;

    let score = 0;
    if (Array.isArray(f.relatos) && f.relatos.length > 0) score += 12000;
    if (/relato\s+individual/i.test(text)) score += 10000;
    if (/hist[óo]rico\s+(?:dos\s+fatos|da\s+ocorr[êe]ncia)|narrativa\s+dos\s+fatos|descri[çc][ãa]o\s+dos\s+fatos/i.test(text)) score += 3500;
    if (/fatos?\s+comunicados?/i.test(text)) score += 2500;
    if (/partes\s+envolvidas|envolvidos\s+no\s+fato|comunicante|v[íi]tima|autor\b/i.test(text)) score += 1500;
    if (/dados\s+gerais\s+do\s+registro|boletim\s+de\s+ocorr[êe]ncia/i.test(text)) score += 1000;
    if (/encaminhamento\s+interno/i.test(text)) score += 800;
    if (/objetos?|ve[íi]culos?|valores/i.test(text)) score += 600;

    // Penalização pesada se for apenas a tela de listagem de despachos sem relato
    if (/administra[çc][ãa]o\s+de\s+despachos|registros\s+desta\s+unidade|recebidos\s+de\s+outras\s+unidades/i.test(text) && !/relato\s+individual/i.test(text)) {
      score -= 8000;
    }

    return score;
  }

  const scriptExtratorBO = () => {
    if (!document.body) return null;

    // Verifica se este frame ainda está carregando (overlay ou "Aguarde...")
    let isLoading = false;
    try {
      const loader = document.querySelector('.ngx-overlay');
      if (loader) {
        const st = window.getComputedStyle ? window.getComputedStyle(loader) : null;
        const visible = loader.style.opacity !== '0' && loader.style.display !== 'none' &&
          (!st || (st.display !== 'none' && st.visibility !== 'hidden' && st.opacity !== '0'));
        if (visible && (loader.offsetParent !== null || (loader.getBoundingClientRect && loader.getBoundingClientRect().height > 0))) {
          isLoading = true;
        }
      }
      const rawTop = (document.body.innerText || '').trim();
      if (rawTop.length < 450 && /\baguarde\.{2,}/i.test(rawTop) && !/relato\s+individual|fatos?\s+comunicados?/i.test(rawTop)) {
        isLoading = true;
      }
    } catch (e) {}

    // Isola o container real do BO se houver modal de relatório ou árvore do BO aberta
    let rootEl = document.body;
    try {
      const modalCandidates = Array.from(document.querySelectorAll('.modal.in, .modal.show, .modal[style*="display: block"], [role="dialog"], boin-arvore-registro, .arvore-registro'));
      for (const el of modalCandidates) {
        const r = el.getBoundingClientRect ? el.getBoundingClientRect() : { width: 0, height: 0 };
        if (r.width === 0 || r.height === 0) continue;
        const txt = el.innerText || '';
        if (/relato\s+individual|fatos?\s+comunicados?|hist[óo]rico\s+(?:da\s+ocorr[êe]ncia|dos\s+fatos)/i.test(txt) && txt.length > 120) {
          rootEl = el;
          break;
        }
      }
      if (rootEl === document.body) {
        const fecharBtn = Array.from(document.querySelectorAll('button, a')).find(b => /fechar\s+relat/i.test((b.textContent || '').trim()));
        if (fecharBtn) {
          let p = fecharBtn.parentElement;
          for (let up = 0; up < 6 && p && p !== document.body; up++, p = p.parentElement) {
            const pTxt = p.innerText || '';
            if (/relato\s+individual|fatos?\s+comunicados?/i.test(pTxt) && pTxt.length > 120) {
              rootEl = p;
              break;
            }
          }
        }
      }
    } catch (e) {}

    // Sincroniza valores vivos de campos Angular (textarea, input, select) no clone antes de ler innerHTML
    let htmlOut = '';
    try {
      const clone = rootEl.cloneNode(true);
      const origControls = rootEl.querySelectorAll('textarea, input, select');
      const cloneControls = clone.querySelectorAll('textarea, input, select');
      const len = Math.min(origControls.length, cloneControls.length);
      for (let i = 0; i < len; i++) {
        const orig = origControls[i];
        const cl = cloneControls[i];
        const tag = (orig.tagName || '').toLowerCase();
        if (tag === 'textarea') {
          cl.textContent = orig.value || '';
        } else if (tag === 'input') {
          const type = (orig.getAttribute('type') || 'text').toLowerCase();
          if (type !== 'password' && type !== 'hidden' && type !== 'file') {
            cl.setAttribute('value', orig.value || '');
          }
        } else if (tag === 'select') {
          const selOpt = orig.options && orig.selectedIndex >= 0 ? orig.options[orig.selectedIndex] : null;
          if (selOpt) {
            const optClone = cl.options && cl.options[orig.selectedIndex];
            if (optClone) optClone.setAttribute('selected', 'selected');
          }
        }
      }
      htmlOut = clone.innerHTML || '';
    } catch (e) {
      htmlOut = rootEl.innerHTML || '';
    }

    const bodyText = (rootEl.innerText || rootEl.textContent || '').trim();

    // Extrai TODOS os blocos de Relato Individual / Histórico sem cortar por termos no meio da frase
    const relatos = [];
    const seenRelatos = new Set();
    const relatoHeaderRe = /(?:^|\n)[ \t]*(?:relato\s+individual|hist[óo]rico\s+(?:da\s+ocorr[êe]ncia|dos\s+fatos)|narrativa\s+dos\s+fatos|descri[çc][ãa]o\s+dos\s+fatos)\s*:?[ \t]*/gi;
    const sectionStopRe = /\n[ \t]*(?:outras\s+informa[çc][õo]es|outras\s+informacoes|dados\s+do\s+relato|hist[óo]rico\s+de\s+altera[çc][õo]es|envolvidos\s+no\s+fato|objetos|ve[íi]culos|anexos|encaminhamento\s+interno|hist[óo]rico\s+de\s+despachos|relato\s+individual|hist[óo]rico\s+(?:da\s+ocorr[êe]ncia|dos\s+fatos)|narrativa\s+dos\s+fatos|descri[çc][ãa]o\s+dos\s+fatos)[ \t]*:?/i;

    let match;
    while ((match = relatoHeaderRe.exec(bodyText)) !== null) {
      const start = match.index + match[0].length;
      const tail = bodyText.slice(start);
      const stopMatch = sectionStopRe.exec(tail);
      const trecho = (stopMatch ? tail.slice(0, stopMatch.index) : tail.slice(0, 12000)).trim();
      if (trecho.length >= 25) {
        const key = trecho.replace(/\s+/g, ' ').slice(0, 140).toLowerCase();
        if (!seenRelatos.has(key)) {
          seenRelatos.add(key);
          relatos.push(trecho);
        }
      }
    }

    return {
      html: htmlOut,
      text: bodyText,
      relatos,
      isLoading,
      url: window.location.href || '',
      isTopFrame: window.self === window.top
    };
  };

  const maxWaitMs = typeof options.maxWaitMs === 'number' ? options.maxWaitMs : 9000;
  const pollIntervalMs = 350;
  const startTime = Date.now();
  let triedOpenSummary = false;
  let frames = [];
  let tabsChecked = [];
  let usedStorage = false;
  let bestScore = -10000;

  function extractRelatosFromPlainText(txt) {
    const relatos = [];
    const seen = new Set();
    const relatoHeaderRe = /(?:^|\n)[ \t]*(?:relato\s+individual|hist[óo]rico\s+(?:da\s+ocorr[êe]ncia|dos\s+fatos)|narrativa\s+dos\s+fatos|descri[çc][ãa]o\s+dos\s+fatos)\s*:?[ \t]*/gi;
    const sectionStopRe = /\n[ \t]*(?:outras\s+informa[çc][õo]es|outras\s+informacoes|dados\s+do\s+relato|hist[óo]rico\s+de\s+altera[çc][õo]es|envolvidos\s+no\s+fato|objetos|ve[íi]culos|anexos|encaminhamento\s+interno|hist[óo]rico\s+de\s+despachos|relato\s+individual|hist[óo]rico\s+(?:da\s+ocorr[êe]ncia|dos\s+fatos)|narrativa\s+dos\s+fatos|descri[çc][ãa]o\s+dos\s+fatos)[ \t]*:?/i;
    let m;
    while ((m = relatoHeaderRe.exec(txt || '')) !== null) {
      const start = m.index + m[0].length;
      const tail = txt.slice(start);
      const stopMatch = sectionStopRe.exec(tail);
      const trecho = (stopMatch ? tail.slice(0, stopMatch.index) : tail.slice(0, 12000)).trim();
      if (trecho.length >= 25) {
        const key = trecho.replace(/\s+/g, ' ').slice(0, 140).toLowerCase();
        if (!seen.has(key)) {
          seen.add(key);
          relatos.push(trecho);
        }
      }
    }
    return relatos;
  }

  if (options.forceOpenSummary) {
    triedOpenSummary = true;
    addLog('Abrindo Resumo do BO no SISP...', 'info');
    try { await sendToTab('STEP2_OPEN_BO'); } catch (e) {}
    await sleep(500);
  }

  while (true) {
    const collectedFrames = [];
    try {
      tabsChecked = await findAllSispTabs(tab);
      const perTabResults = await Promise.allSettled(tabsChecked.map(async t => {
        const resList = await executeInAllFrames(t.id, scriptExtratorBO);
        return (resList || []).map(item => ({
          tabId: t.id,
          tabUrl: t.url || '',
          result: item && item.result ? item.result : null
        }));
      }));
      perTabResults.forEach(entry => {
        if (entry.status !== 'fulfilled' || !Array.isArray(entry.value)) return;
        entry.value.forEach(item => {
          if (item.result && item.result.text && item.result.text.trim().length > 10) {
            collectedFrames.push(Object.assign({}, item.result, {
              tabId: item.tabId,
              tabUrl: item.tabUrl,
              fromStorage: false
            }));
          }
        });
      });
    } catch (e) {
      console.error('[Despacho IA] Erro ao inspecionar frames multi-aba:', e);
    }

    // Fallback/complemento do cache recente do chrome.storage.local (ex.: content script em aba/frame recém-aberto)
    usedStorage = false;
    try {
      const stored = await new Promise(r => chrome.storage.local.get([
        '_sispRelatoText',
        '_sispRelatoMarkdown',
        '_sispBoNumber',
        '_sispRelatoTimestamp'
      ], r));
      const ts = stored._sispRelatoTimestamp || 0;
      const minTs = options.forceOpenSummary ? (Date.now() - 45000) : (startTime - 15000);
      const sText = (stored._sispRelatoText || '').trim();
      const sHasMarker = /relato\s+individual|hist[óo]rico\s+(?:da\s+ocorr[êe]ncia|dos\s+fatos)|fatos?\s+comunicados?/i.test(sText);
      if (sText && ts >= minTs && sHasMarker && !isShellFrame({ text: sText })) {
        const storageCandidate = {
          html: '',
          text: sText,
          markdownCached: (stored._sispRelatoMarkdown || '').trim(),
          relatos: extractRelatosFromPlainText(sText),
          isLoading: false,
          url: 'storage://_sispRelatoText',
          isTopFrame: false,
          fromStorage: true
        };
        collectedFrames.push(storageCandidate);
        usedStorage = true;
      }
    } catch (e) {}

    frames = collectedFrames;

    bestScore = -10000;
    let bestFrame = null;
    let anyLoading = false;
    frames.forEach(f => {
      if (f.isLoading) anyLoading = true;
      const s = scoreFrameContent(f);
      if (s > bestScore) { bestScore = s; bestFrame = f; }
    });

    const elapsed = Date.now() - startTime;

    // Cenário ideal: Relato Individual presente e frame vencedor pronto
    if (bestScore >= 10000 && bestFrame && !bestFrame.isLoading) {
      break;
    }

    // Se passou 2.5s sem encontrar BO real e ainda não tentou abrir o Resumo nesta execução
    if (!options.skipStep2 && !triedOpenSummary && elapsed >= 2500 && bestScore < 2000) {
      triedOpenSummary = true;
      addLog('Relato do BO não visível. Tentando abrir Resumo do BO...', 'info');
      setStatus('Abrindo Resumo do BO...', 'active');
      try { await sendToTab('STEP2_OPEN_BO'); } catch (e) {}
      await sleep(550);
      continue;
    }

    // BO parcial válido (Fatos + Envolvidos) e nenhum frame carregando após 3.5s
    if (bestScore >= 2000 && !anyLoading && elapsed >= 3500) {
      break;
    }

    if (elapsed >= maxWaitMs) {
      break;
    }

    setStatus('Aguardando SISP carregar o BO...', 'active');
    await sleep(pollIntervalMs);
  }

  // Seleção cirúrgica: descarta 100% casca do portal e frames irrelevantes
  const minThreshold = bestScore >= 5000 ? 1500 : 800;
  const usefulFrames = frames
    .map(f => ({ frame: f, score: scoreFrameContent(f) }))
    .filter(item => item.score >= minThreshold)
    .sort((a, b) => b.score - a.score);

  const allRelatos = [];
  const seenGlobalRelatos = new Set();
  usefulFrames.forEach(item => {
    const arr = Array.isArray(item.frame.relatos) ? item.frame.relatos : [];
    arr.forEach(rel => {
      const key = rel.replace(/\s+/g, ' ').slice(0, 140).toLowerCase();
      if (!seenGlobalRelatos.has(key)) {
        seenGlobalRelatos.add(key);
        allRelatos.push(rel);
      }
    });
  });

  let rawFullText = '';
  let markdownConverted = '';

  if (usefulFrames.length > 0) {
    const engine = (typeof MarkItDownEngine !== 'undefined') ? new MarkItDownEngine() : null;
    rawFullText = usefulFrames.map(item => item.frame.text.trim()).join('\n\n---\n\n');

    const mds = usefulFrames.map(item => {
      const fText = item.frame.text.trim();
      if (item.frame.fromStorage && item.frame.markdownCached) {
        return item.frame.markdownCached;
      }
      if (!engine) return fText;
      const converted = engine.convert(item.frame.html || fText) || '';
      // Proteção contra perda de texto na conversão HTML→Markdown
      if (converted.trim().length < fText.length * 0.45 && fText.length > 100) {
        return fText;
      }
      return converted.trim();
    }).filter(m => m && m.length > 0);
    markdownConverted = mds.join('\n\n---\n\n');
  }

  // Garante TODOS os Relatos Individuais no topo do documento (prioridade jurídica máxima)
  const relatoChars = allRelatos.reduce((acc, r) => acc + r.length, 0);
  if (allRelatos.length > 0) {
    const relatosBlockRaw = allRelatos
      .map((r, i) => `RELATO ${i + 1}:\n${r}`)
      .join('\n\n');
    const relatosBlockMd = `## 4. RELATOS INDIVIDUAIS / DINÂMICA DOS FATOS (PRIORIDADE MÁXIMA)\n\n` +
      allRelatos.map((r, i) => `### Relato ${i + 1}\n> ${r.replace(/\n+/g, '\n> ')}`).join('\n\n');

    rawFullText = `${relatosBlockRaw}\n\n---\n\n${rawFullText}`;
    markdownConverted = `${relatosBlockMd}\n\n---\n\n${markdownConverted}`;
  }

  let boNum = _despachosCatalog
    ? _despachosCatalog.extractBoNumberFromText(rawFullText + '\n' + markdownConverted)
    : '';

  let fatosLocal = currentFatos || '';
  if (!fatosLocal && rawFullText) {
    const matchFato = rawFullText.match(/FATOS?\s+COMUNICADOS?[:\s]+([^\n\r]+)/i);
    if (matchFato && matchFato[1]) fatosLocal = matchFato[1].trim();
  }

  const hasDecidir = hasDecidirPosteriormenteNoBO(rawFullText);

  let markdownFinal = markdownConverted;
  if (typeof MarkItDownCleaner !== 'undefined' && markdownConverted) {
    markdownFinal = MarkItDownCleaner.sanitize(markdownConverted, {
      boNumber: boNum || '',
      fato: fatosLocal || currentTipo || ''
    });
  }

  const quality = (typeof MarkItDownCleaner !== 'undefined' && typeof MarkItDownCleaner.evaluateCaptureQuality === 'function')
    ? MarkItDownCleaner.evaluateCaptureQuality(markdownFinal, rawFullText, {
        boNumber: boNum || '',
        relatoCount: allRelatos.length,
        relatoChars
      })
    : {
        isValid: markdownFinal.trim().length >= 120,
        level: allRelatos.length > 0 ? 'complete' : 'partial',
        reason: 'Avaliação básica de captura.',
        relatoCount: allRelatos.length,
        relatoChars,
        bodyChars: markdownFinal.trim().length
      };

  const debugFrameSummary = frames
    .slice(0, 6)
    .map(f => {
      const host = f.fromStorage ? 'storage' : ((f.url || '').slice(0, 35) || 'frame');
      return `${host}:${(f.text || '').length}c${f.isLoading ? '(load)' : ''}`;
    })
    .join(', ');

  return {
    markdownFinal,
    rawFullText,
    boNum,
    fatos: fatosLocal,
    hasDecidir,
    quality,
    debugTabsCount: tabsChecked.length,
    debugFramesCount: frames.length,
    debugUsefulFramesCount: usefulFrames.length,
    debugUsedStorage: usedStorage,
    debugBestScore: bestScore,
    debugFrameSummary
  };
}

// Análise unificada (Resumo + Alertas + Top 1-3 Sugestões de Despacho)
async function runUnifiedBoAnalysis(options = {}) {
  if (isAnalyzing && !options.force) return;
  const myRunId = (typeof options.runId === 'number') ? options.runId : (++currentFlowRunId);
  activeAnalysisRunId = myRunId;
  isAnalyzing = true;
  hide('newBoBanner');
  hide('captureRetryRow');
  setResumoCollapsed(false);
  updateCaptureQualityUI(null, '');
  showSection('secResumoIA');
  renderAnalysisBox(currentFatos || '', null, '', '⟳ Aguardando SISP e estruturando dados do BO...');
  setStatus('Analisando BO com IA...', 'active');
  addLog('Extraindo e estruturando dados do BO...', 'info');

  try {
    const tab = await findTargetTab();
    if (myRunId !== activeAnalysisRunId) return;
    if (!tab) {
      const err = 'Nenhuma aba do SISP detectada! Abra o SISP para analisar o BO.';
      renderAnalysisBox(currentFatos || '', null, 'error', err);
      addLog(err, 'error');
      setStatus('SISP não encontrado', 'error');
      return;
    }

    await ensureTabFramesInjected(tab.id, false);

    const doc = await extractBoDocumentFromTab(tab, options);
    if (myRunId !== activeAnalysisRunId) return;
    addLog(`Abas SISP: ${doc.debugTabsCount} | Frames: ${doc.debugFramesCount} | Úteis: ${doc.debugUsefulFramesCount} | Storage: ${doc.debugUsedStorage ? 'sim' : 'não'} | Score: ${doc.debugBestScore}`, 'info');
    if (doc.debugFrameSummary && doc.debugUsefulFramesCount === 0) {
      addLog(`Diag frames: ${doc.debugFrameSummary}`, 'warning');
    }

    if (doc.markdownFinal || doc.rawFullText) {
      updateMarkItDownUI(doc.markdownFinal, doc.rawFullText);
    }

    // PORTÃO DE QUALIDADE (Quality Gate): bloqueia envio de casca do portal / tela "Aguarde..." à IA
    if (!doc.quality || !doc.quality.isValid) {
      const reason = (doc.quality && doc.quality.reason) || 'O conteúdo do BO ainda não apareceu na tela do SISP.';
      updateCaptureQualityUI(doc.quality || { level: 'invalid', reason }, doc.boNum);
      renderAnalysisBox(
        currentFatos,
        null,
        'warning',
        `⚠ ${reason}\n\nNenhum token de IA foi gasto. Abra o Resumo do BO no SISP e clique em "📂 Abrir Resumo e Analisar".`
      );
      addLog(`Quality Gate bloqueou análise IA: ${reason}`, 'warning');
      setStatus('BO ainda não carregado — tente novamente', 'warn');
      return;
    }

    currentRawDoc = doc.rawFullText;
    currentRelatoText = doc.rawFullText;
    if (doc.fatos) currentFatos = doc.fatos;
    if (doc.boNum) {
      currentBoNumber = doc.boNum;
      updateBoNumberBadge(currentBoNumber);
    }
    updateCaptureQualityUI(doc.quality, currentBoNumber);

    const hasDecidir = !!(options.hasDecidirPosteriormente || doc.hasDecidir);
    if (hasDecidir) {
      updateDecidirPosteriormenteVisibility(true);
      addLog('Cientificação "Decidir posteriormente" detectada no BO — botão 4.1 habilitado ✓', 'warning');
    }

    const providerCfg = (typeof getProviderConfig === 'function') ? getProviderConfig(activeProvider) : { name: 'IA' };
    addLog(`Solicitando análise e sugestão de despacho ao ${providerCfg.name}...`, 'info');

    const res = await gerarAnaliseUnificadaIA(doc.markdownFinal, currentFatos, {
      boNumber: currentBoNumber,
      hasDecidirPosteriormente: hasDecidir,
      fallbackTipo: options.deterministicFallbackTipo || currentTipo || null
    });
    if (myRunId !== activeAnalysisRunId) return;

    if (!res.ok) {
      renderAnalysisBox(currentFatos, null, res.skipped ? 'warning' : 'error', res.message);
      addLog(res.message, res.skipped ? 'warning' : 'error');
      setStatus(res.skipped ? 'Configure a chave da IA em ⚙ REGRAS' : 'Falha na resposta da IA', 'error');
      return;
    }

    if (res.numero_bo && !currentBoNumber) {
      currentBoNumber = res.numero_bo;
      updateBoNumberBadge(currentBoNumber);
      updateCaptureQualityUI(doc.quality, currentBoNumber);
    }
    if (res.fato_principal && !currentFatos) {
      currentFatos = res.fato_principal;
    }

    currentResumoIA = res.resumo || '';
    currentAlertas = Array.isArray(res.alertas) ? res.alertas : [];
    currentSuggestions = Array.isArray(res.sugestoes) ? res.sugestoes : [];

    // Pré-seleciona delegacia externa sugerida pela IA (se válida e cadastrada)
    if (res.unidade_externa_sugerida && findExternalUnitByCode(res.unidade_externa_sugerida)) {
      suggestedExternalUnitCode = res.unidade_externa_sugerida;
      selectedExternalUnitCode = res.unidade_externa_sugerida;
      const uMeta = findExternalUnitByCode(res.unidade_externa_sugerida);
      addLog(`Delegacia externa sugerida pela IA: ${uMeta.nome} (${uMeta.codigo})`, 'info');
    } else {
      suggestedExternalUnitCode = '';
    }

    renderAnalysisBox(currentFatos, currentResumoIA);
    renderAlerts(currentAlertas);

    showSection('secAnalysis');
    renderSuggestions(currentSuggestions);

    if (currentSuggestions.length > 0) {
      selectDespacho(currentSuggestions[0].codigo);
      const topLabel = currentProfile ? currentProfile.label : currentSuggestions[0].codigo;
      addLog(`Sugestão principal: ${topLabel} (${currentSuggestions[0].confianca}%)`, 'success');
    } else if (options.deterministicFallbackTipo) {
      selectDespacho(options.deterministicFallbackTipo);
    }

    const btn31 = document.getElementById('btnM3_1');
    if (btn31) btn31.classList.add('success');
    setStatus('Análise concluída — revise o despacho e execute', 'success');
  } catch (e) {
    if (myRunId !== activeAnalysisRunId) return;
    const msg = 'Falha ao analisar BO com IA: ' + (e.message || e);
    renderAnalysisBox(currentFatos, null, 'error', msg);
    addLog(msg, 'error');
    setStatus('Erro na chamada da IA', 'error');
  } finally {
    if (myRunId === activeAnalysisRunId) {
      isAnalyzing = false;
      isAutoMode = false;
    }
  }
}

// STEP 3.1 - Mantido como alias para análise unificada
async function triggerStep3_1() {
  await runUnifiedBoAnalysis();
}

// Adaptação opcional do texto do despacho atual ao caso concreto
async function adaptCurrentDespachoWithIA() {
  if (isAdapting || !currentTipo) return;
  const editor = document.getElementById('despachoEditor');
  const btnAdapt = document.getElementById('btnAdaptDespacho');
  const btnRestore = document.getElementById('btnRestoreDespacho');
  if (!editor) return;

  const currentKey = providerKeys[activeProvider] || '';
  const providerCfg = (typeof getProviderConfig === 'function') ? getProviderConfig(activeProvider) : { name: 'IA', defaultModel: 'gemini-2.5-flash' };
  if (!currentKey || !currentKey.trim()) {
    addLog(`Configure a chave de API do ${providerCfg.name} em ⚙ REGRAS para adaptar despachos.`, 'warning');
    return;
  }

  const baseText = (currentDespachoOriginal || editor.value || '').trim();
  if (!baseText) return;

  isAdapting = true;
  const origLabel = btnAdapt ? btnAdapt.textContent : '';
  if (btnAdapt) { btnAdapt.disabled = true; btnAdapt.textContent = '⟳ Adaptando...'; }
  setStatus('Adaptando despacho ao BO...', 'active');

  try {
    const built = (typeof BoAnalyzer !== 'undefined')
      ? BoAnalyzer.buildAdaptDespachoPrompt({
          markdownDoc: currentMarkdownDoc || currentRelatoText || '',
          resumo: currentResumoIA || '',
          despachoBase: baseText,
          labelDespacho: currentProfile ? currentProfile.label : (TIPO_LABELS[currentTipo] || currentTipo)
        })
      : { systemInstruction: '', prompt: baseText };

    const rawModel = providerModels[activeProvider] || providerCfg.defaultModel;
    const model = (typeof normalizeDeprecatedModel === 'function') ? normalizeDeprecatedModel(activeProvider, rawModel) : rawModel;

    const result = await callAIProvider({
      provider: activeProvider,
      model,
      apiKey: currentKey,
      prompt: built.prompt,
      systemInstruction: built.systemInstruction,
      enableWebSearch: false,
      temperature: 0.1,
      maxTokens: 4096
    });

    if (result && result.text) {
      editor.value = result.text.trim();
      currentDespacho = editor.value;
      if (btnRestore) btnRestore.classList.remove('hidden');
      addLog('Despacho adaptado ao caso concreto ✓ (clique em "↺ Padrão" para desfazer)', 'success');
      setStatus('Despacho adaptado — confira antes de inserir', 'success');
    }
  } catch (e) {
    addLog('Erro ao adaptar despacho: ' + (e.message || e), 'error');
    setStatus('Falha ao adaptar despacho', 'error');
  } finally {
    isAdapting = false;
    if (btnAdapt) { btnAdapt.disabled = false; btnAdapt.textContent = origLabel || '✨ Adaptar ao BO'; }
  }
}

// Execução em cadeia confiável (Opção C)
async function executeDespachoPipeline() {
  if (isPipelineRunning) return;
  const editor = document.getElementById('despachoEditor');
  const textoDespacho = editor ? editor.value.trim() : (currentDespacho || '').trim();
  if (!textoDespacho) {
    addLog('Selecione ou digite um despacho antes de executar.', 'warning');
    return;
  }

  const profile = currentProfile || (_despachosCatalog && currentTipo
    ? _despachosCatalog.resolveExecutionProfile(currentTipo, rules, customRules)
    : { fluxo: 'interno', requerDestinatario: false, pausarAntesDeSalvar: false, policial: '' });

  isPipelineRunning = true;
  pipelineAbortRequested = false;
  isAutoMode = false;
  let pausedForExternal = false;

  const btnExec = document.getElementById('btnExecuteFlow');
  const btnStop = document.getElementById('btnStopFlow');
  const progressBox = document.getElementById('pipelineProgress');
  if (btnExec) btnExec.disabled = true;
  if (btnStop) btnStop.classList.remove('hidden');
  if (progressBox) progressBox.classList.remove('hidden');
  setPipePillState(4, '', '④ Inserir');
  setPipePillState(5, '', '⑤ Dest.');
  setPipePillState(6, '', '⑥ Salvar');
  setPipePillState(7, '', '⑦ Resolver');

  const chosenUnitCode = (profile.fluxo === 'externo' && selectedExternalUnitCode) ? selectedExternalUnitCode : '';
  const chosenUnitMeta = chosenUnitCode ? findExternalUnitByCode(chosenUnitCode) : null;

  try {
    // Passo 4: Inserir despacho (e selecionar unidade externa se cadastrada/escolhida)
    setPipePillState(4, 'running', chosenUnitMeta ? `④ ${chosenUnitMeta.codigo}...` : '④ Inserindo...');
    setStatus(chosenUnitMeta ? `Selecionando ${chosenUnitMeta.nome} (${chosenUnitMeta.codigo}) e inserindo texto...` : `Inserindo despacho (${profile.fluxo})...`, 'active');
    const wait4 = waitForStepResult(4, chosenUnitMeta ? 25000 : 15000);
    await sendToTab('STEP4_INSERT_DESPACHO', { despacho: textoDespacho, fluxo: profile.fluxo, unitCode: chosenUnitCode });
    const res4 = await wait4;
    if (!res4.ok) {
      setPipePillState(4, 'error', '④ Erro');
      setStatus(res4.msg || 'Erro ao inserir despacho', 'error');
      return;
    }
    setPipePillState(4, 'done', chosenUnitMeta ? `④ ${chosenUnitMeta.codigo} OK` : '④ Inserido');
    if (pipelineAbortRequested) { setStatus('Execução interrompida', 'warn'); return; }

    // Trava de segurança jurídica para Encaminhamento Externo:
    // Só pausa se NÃO houver delegacia pré-cadastrada selecionada (Outra/manual)
    // OU se "Salvar automaticamente" estiver desmarcado.
    if (profile.pausarAntesDeSalvar && (!chosenUnitMeta || !automationPrefs.autoSalvar)) {
      pausedForExternal = true;
      setPipePillState(5, 'skipped', '⑤ Externo');
      setPipePillState(6, '', '⑥ Encaminhar');
      setPipePillState(7, 'skipped', '⑦ Manual');
      if (chosenUnitMeta) {
        setStatus(`${chosenUnitMeta.nome} (${chosenUnitMeta.codigo}) preenchida — confira e clique em "📤 Encaminhar externamente"`, 'warn');
        addLog(`Unidade ${chosenUnitMeta.nome} (${chosenUnitMeta.codigo}) selecionada e despacho inserido. Aguardando clique em Encaminhar externamente.`, 'info');
      } else {
        setStatus('Texto inserido — selecione a DP no SISP e clique em "📤 Encaminhar externamente"', 'warn');
        addLog('Fluxo externo pausado por segurança: selecione a Delegacia de destino no SISP e clique em "📤 Encaminhar externamente".', 'warning');
      }
      return;
    }

    // Passo 5: Incluir destinatário (se aplicável e configurado)
    if (profile.fluxo === 'externo') {
      setPipePillState(5, 'done', chosenUnitMeta ? `⑤ ${chosenUnitMeta.codigo}` : '⑤ Externo');
    } else if (!profile.requerDestinatario) {
      setPipePillState(5, 'skipped', '⑤ Dispensado');
    } else if (!automationPrefs.autoDestinatario) {
      setPipePillState(5, 'skipped', '⑤ Manual');
    } else if (!profile.policial) {
      setPipePillState(5, 'skipped', '⑤ Sem regra');
      addLog('Nenhum policial configurado em ⚙ REGRAS para este despacho — pulando passo ⑤.', 'warning');
    } else {
      setPipePillState(5, 'running', '⑤ Dest...');
      setStatus(`Incluindo destinatário (${profile.policial})...`, 'active');
      const wait5 = waitForStepResult(5, 18000);
      await sendToTab('STEP5_INCLUIR_DESTINATARIO', { policial: profile.policial });
      const res5 = await wait5;
      if (!res5.ok) {
        setPipePillState(5, 'error', '⑤ Erro');
        setStatus(res5.msg || 'Erro ao incluir destinatário', 'error');
        return;
      }
      setPipePillState(5, 'done', '⑤ Dest. OK');
    }
    if (pipelineAbortRequested) { setStatus('Execução interrompida', 'warn'); return; }

    // Passo 6: Salvar
    if (!automationPrefs.autoSalvar) {
      setPipePillState(6, 'skipped', '⑥ Manual');
      setPipePillState(7, 'skipped', '⑦ Manual');
      setStatus('Pronto! Confira no SISP e clique em ⑥ Salvar.', 'success');
      return;
    }
    setPipePillState(6, 'running', '⑥ Salvando...');
    setStatus('Salvando despacho...', 'active');
    const wait6 = waitForStepResult(6, 15000);
    await sendToTab('STEP6_SALVAR', { fluxo: profile.fluxo });
    const res6 = await wait6;
    if (!res6.ok) {
      setPipePillState(6, 'error', '⑥ Erro');
      setStatus(res6.msg || 'Erro ao salvar despacho', 'error');
      return;
    }
    setPipePillState(6, 'done', '⑥ Salvo');
    if (pipelineAbortRequested) { setStatus('Execução interrompida', 'warn'); return; }

    // Passo 7: Marcar como resolvido
    if (!automationPrefs.autoResolver) {
      setPipePillState(7, 'skipped', '⑦ Manual');
      sessionProcessedCount++;
      show('secDone');
      updateSessionCounter();
      setStatus('Despacho salvo ✓ — clique em ⑦ Resolver ou Próximo BO', 'success');
      return;
    }

    setPipePillState(7, 'running', '⑦ Resolvendo...');
    setStatus('Marcando BO como resolvido...', 'active');
    const wait7 = waitForStepResult(7, 15000);
    await sendToTab('STEP7_RESOLVER');
    const res7 = await wait7;
    if (!res7.ok) {
      setPipePillState(7, 'error', '⑦ Erro');
      setStatus(res7.msg || 'Erro ao marcar como resolvido', 'error');
      return;
    }
    setPipePillState(7, 'done', '⑦ Resolvido');
    sessionProcessedCount++;
    show('secDone');
    updateSessionCounter();
    setStatus('BO concluído com sucesso! ✓', 'success');

    // Auto-abrir próximo BO se habilitado
    if (automationPrefs.autoNext && !pipelineAbortRequested) {
      addLog('Abrindo próximo BO automaticamente...', 'info');
      await sleep(900);
      if (!pipelineAbortRequested) {
        const nextBtn = document.getElementById('btnNext');
        if (nextBtn) nextBtn.click();
      }
    }
  } finally {
    isPipelineRunning = false;
    if (btnStop) btnStop.classList.add('hidden');
    updateExecuteButtonLabel();
    updateExternalForwardUI(pausedForExternal);
  }
}

// Execução dedicada do botão "📤 Encaminhar externamente"
async function executeExternalForwardFlow() {
  if (isPipelineRunning) return;

  isPipelineRunning = true;
  pipelineAbortRequested = false;
  isAutoMode = false;

  const btnExt = document.getElementById('btnEncaminharExterno');
  const btnExec = document.getElementById('btnExecuteFlow');
  const btnStop = document.getElementById('btnStopFlow');
  const progressBox = document.getElementById('pipelineProgress');
  if (btnExt) btnExt.disabled = true;
  if (btnExec) btnExec.disabled = true;
  if (btnStop) btnStop.classList.remove('hidden');
  if (progressBox) progressBox.classList.remove('hidden');

  try {
    setPipePillState(6, 'running', '⑥ Encaminhando...');
    setStatus('Clicando em "Encaminhar externamente" no SISP...', 'active');
    const wait6 = waitForStepResult(6, 15000);
    await sendToTab('STEP6_SALVAR', { fluxo: 'externo' });
    const res6 = await wait6;
    if (!res6.ok) {
      setPipePillState(6, 'error', '⑥ Erro');
      setStatus(res6.msg || 'Botão "Encaminhar externamente" não encontrado', 'error');
      return;
    }
    setPipePillState(6, 'done', '⑥ Encaminhado');
    addLog('BO encaminhado externamente com sucesso! ✓', 'success');

    if (pipelineAbortRequested) {
      setStatus('Execução interrompida', 'warn');
      return;
    }

    if (automationPrefs.autoResolver) {
      setPipePillState(7, 'running', '⑦ Resolvendo...');
      setStatus('Marcando BO como resolvido...', 'active');
      const wait7 = waitForStepResult(7, 15000);
      await sendToTab('STEP7_RESOLVER');
      const res7 = await wait7;
      if (!res7.ok) {
        setPipePillState(7, 'error', '⑦ Erro');
        setStatus(res7.msg || 'Erro ao marcar como resolvido', 'error');
        return;
      }
      setPipePillState(7, 'done', '⑦ Resolvido');
      sessionProcessedCount++;
      show('secDone');
      updateSessionCounter();
      setStatus('Encaminhado externamente e resolvido! ✓', 'success');

      if (automationPrefs.autoNext && !pipelineAbortRequested) {
        addLog('Abrindo próximo BO automaticamente...', 'info');
        await sleep(900);
        if (!pipelineAbortRequested) {
          const nextBtn = document.getElementById('btnNext');
          if (nextBtn) nextBtn.click();
        }
      }
      return;
    }

    sessionProcessedCount++;
    show('secDone');
    updateSessionCounter();
    setStatus('Encaminhado externamente com sucesso! ✓', 'success');
  } finally {
    isPipelineRunning = false;
    if (btnStop) btnStop.classList.add('hidden');
    updateExecuteButtonLabel();
    updateExternalForwardUI(false);
  }
}

function updateDespachoUI(tipo, despacho) {
  const tag = document.getElementById('tipoTag');
  const preview = document.getElementById('despachoPreview');
  tag.textContent = tipo ? (TIPO_LABELS[tipo] || tipo) : '?';
  preview.textContent = despacho || 'Tipo não identificado automaticamente.';
}

function getPolicial(tipo) {
  const rule = rules.find(r => r.fato === tipo && r.policial);
  return rule ? rule.policial.toUpperCase() : null;
}




// Next BO
document.getElementById('btnNext').addEventListener('click', async () => {
  await startBoFlow('Iniciando — clicando no próximo BO');
});

// ---- TABS ----
document.querySelectorAll('.nav-tab').forEach(tab => {
  tab.addEventListener('click', () => {
    document.querySelectorAll('.nav-tab').forEach(t => t.classList.remove('active'));
    document.querySelectorAll('.panel').forEach(p => p.classList.remove('active'));
    tab.classList.add('active');
    document.getElementById(tab.dataset.panel).classList.add('active');
    // Reset REGRAS button state when switching tabs
    document.getElementById('btnRegrasToggle').classList.remove('active');
  });
});

// ---- REGRAS TOGGLE (header button) ----
document.getElementById('btnRegrasToggle').addEventListener('click', () => {
  const btn = document.getElementById('btnRegrasToggle');
  const panelFlow = document.getElementById('panelFlow');
  const panelConfig = document.getElementById('panelConfig');
  const isShowingConfig = panelConfig.classList.contains('active');

  if (isShowingConfig) {
    // Voltar ao fluxo
    panelConfig.classList.remove('active');
    panelFlow.classList.add('active');
    btn.classList.remove('active');
  } else {
    // Mostrar regras
    panelFlow.classList.remove('active');
    panelConfig.classList.add('active');
    btn.classList.add('active');
  }
});

// ---- RULES ----
function saveRules() { 
  chrome.storage.local.set({ rules }, () => {
    console.log('[Despacho IA] Regras salvas com sucesso');
  }); 
}

function renderRules() {
  const c = document.getElementById('rulesContainer');
  if (!c) return;

  if (!Array.isArray(rules) || rules.length === 0) {
    c.innerHTML = '<p class="empty-rules-msg">Nenhuma regra configurada.</p>';
    return;
  }
  
  c.innerHTML = '';
  rules.forEach((rule, i) => {
    if (!rule) return;
    const div = document.createElement('div');
    div.className = 'rule-item';
    div.innerHTML = `
      <button class="rule-remove" data-i="${i}">×</button>
      <label>Tipo de Fato</label>
      <select class="rf" data-i="${i}">
        <option value="">Selecione...</option>
        ${FATO_OPTIONS.map(o => `<option value="${o.value}" ${rule.fato === o.value ? 'selected' : ''}>${o.label}</option>`).join('')}
      </select>
      <label>Nome do Policial</label>
      <input type="text" class="rp" data-i="${i}" placeholder="Nome completo do policial conforme SISP" value="${escapeHtml(rule.policial || '')}">
    `;
    c.appendChild(div);
  });
  
  // Reatribui listeners
  c.querySelectorAll('.rf').forEach(s => s.addEventListener('change', e => { 
    const idx = +e.target.dataset.i;
    if (rules[idx]) {
      rules[idx].fato = e.target.value; 
      saveRules(); 
    }
  }));
  
  c.querySelectorAll('.rp').forEach(s => s.addEventListener('input', e => { 
    const idx = +e.target.dataset.i;
    if (rules[idx]) {
      const val = e.target.value.toUpperCase();
      rules[idx].policial = val; 
      e.target.value = val; 
      saveRules(); 
    }
  }));
  
  c.querySelectorAll('.rule-remove').forEach(b => b.addEventListener('click', e => { 
    const idx = +e.currentTarget.dataset.i;
    rules.splice(idx, 1); 
    saveRules(); 
    renderRules(); 
  }));
}

document.getElementById('btnAddRule').addEventListener('click', () => {
  rules.push({ fato: '', policial: '' });
  saveRules(); renderRules();
  // Ensure config panel is visible
  const panelConfig = document.getElementById('panelConfig');
  if (!panelConfig.classList.contains('active')) {
    document.getElementById('btnRegrasToggle').click();
  }
});

const btnAddExternalUnitEl = document.getElementById('btnAddExternalUnit');
if (btnAddExternalUnitEl) {
  btnAddExternalUnitEl.addEventListener('click', () => {
    if (externalUnits.length >= EXTERNAL_UNITS_MAX) {
      addLog(`Limite máximo de ${EXTERNAL_UNITS_MAX} delegacias externas atingido.`, 'warning');
      return;
    }
    externalUnits.push({ nome: '', codigo: '' });
    saveExternalUnits();
    renderExternalUnits();
    const inputs = document.querySelectorAll('#externalUnitsContainer .eu-name');
    if (inputs.length > 0) inputs[inputs.length - 1].focus();
  });
}

const btnManageExternalUnitsEl = document.getElementById('btnManageExternalUnits');
if (btnManageExternalUnitsEl) {
  btnManageExternalUnitsEl.addEventListener('click', () => {
    const panelConfig = document.getElementById('panelConfig');
    if (panelConfig && !panelConfig.classList.contains('active')) {
      document.getElementById('btnRegrasToggle').click();
    }
    setTimeout(() => {
      const sec = document.getElementById('secExternalUnits');
      if (sec) sec.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);
  });
}

// ---- DESPACHOS PERSONALIZADOS (ATÉ 30) ----
function parseCustomRule(rawText, whenToUse) {
  if (_despachosCatalog && typeof _despachosCatalog.parseCustomRule === 'function') {
    return _despachosCatalog.parseCustomRule(rawText, whenToUse);
  }
  if (!rawText || typeof rawText !== 'string' || !rawText.trim()) return null;
  const trimmed = rawText.trim();
  const match = trimmed.match(/^\s*\(([^)]+)\)\s*([\s\S]*)$/);
  const extraWhen = typeof whenToUse === 'string' ? whenToUse.trim() : '';
  if (match) {
    const label = match[1].trim();
    const despacho = match[2].trim();
    return { label: label || 'Personalizado', despacho: despacho || label, whenToUse: extraWhen };
  }
  return {
    label: trimmed.length > 25 ? trimmed.slice(0, 25).trim() + '...' : trimmed,
    despacho: trimmed,
    whenToUse: extraWhen
  };
}

function saveCustomRules() {
  chrome.storage.local.set({ customRules }, () => {
    console.log('[Despacho IA] Despachos personalizados salvos com sucesso');
  });
  updateCustomRulesMenu();
  updateCustomRulesCounter();
}

function updateCustomRulesCounter() {
  const counterEl = document.getElementById('customRulesCounter');
  if (counterEl) {
    counterEl.textContent = `(${customRules.length} de ${CUSTOM_RULES_MAX} cadastrados)`;
  }
  const btnAdd = document.getElementById('btnAddCustomRule');
  if (btnAdd) {
    const isMax = customRules.length >= CUSTOM_RULES_MAX;
    btnAdd.disabled = isMax;
    btnAdd.title = isMax ? `Limite máximo de ${CUSTOM_RULES_MAX} despachos atingido` : '+ Adicionar Despacho Personalizado';
  }
}

function renderCustomRules() {
  const c = document.getElementById('customRulesContainer');
  if (!c) return;

  updateCustomRulesCounter();

  if (!Array.isArray(customRules) || customRules.length === 0) {
    c.innerHTML = '<p class="empty-rules-msg">Nenhum despacho personalizado cadastrado.</p>';
    return;
  }

  c.innerHTML = '';
  customRules.forEach((rule, i) => {
    if (!rule) return;
    const div = document.createElement('div');
    div.className = 'custom-rule-item';
    div.innerHTML = `
      <div class="custom-rule-header">
        <span class="slot-badge">#${i + 1}</span>
      </div>
      <button class="rule-remove cr-remove" data-i="${i}" title="Excluir regra">×</button>
      <label>Despacho &amp; Título (Menu Suspenso / IA)</label>
      <textarea class="cr-text" data-i="${i}" placeholder="Ex: (Furto de Celular) Solicito diligências preliminares no local dos fatos e requisição das imagens de segurança.">${escapeHtml(rule.rawText || '')}</textarea>
      <label>Quando a IA deve sugerir (opcional)</label>
      <input type="text" class="cr-when" data-i="${i}" placeholder="Ex: furto de celular com IMEI informado" value="${escapeHtml(rule.whenToUse || '')}">
      <label>Nome do Policial (deixe vazio se dispensar destinatário)</label>
      <input type="text" class="cr-pol" data-i="${i}" placeholder="Nome completo do policial conforme SISP" value="${escapeHtml(rule.policial || '')}">
    `;
    c.appendChild(div);
  });

  // Reatribui listeners
  c.querySelectorAll('.cr-text').forEach(ta => {
    ta.addEventListener('input', e => {
      const idx = +e.target.dataset.i;
      if (customRules[idx]) {
        customRules[idx].rawText = e.target.value;
        saveCustomRules();
      }
    });
  });

  c.querySelectorAll('.cr-when').forEach(inp => {
    inp.addEventListener('input', e => {
      const idx = +e.target.dataset.i;
      if (customRules[idx]) {
        customRules[idx].whenToUse = e.target.value;
        saveCustomRules();
      }
    });
  });

  c.querySelectorAll('.cr-pol').forEach(inp => {
    inp.addEventListener('input', e => {
      const idx = +e.target.dataset.i;
      if (customRules[idx]) {
        const val = e.target.value.toUpperCase();
        customRules[idx].policial = val;
        e.target.value = val;
        saveCustomRules();
      }
    });
  });

  c.querySelectorAll('.cr-remove').forEach(btn => {
    btn.addEventListener('click', e => {
      const idx = +e.currentTarget.dataset.i;
      customRules.splice(idx, 1);
      saveCustomRules();
      renderCustomRules();
    });
  });
}

const btnAddCustomRuleEl = document.getElementById('btnAddCustomRule');
if (btnAddCustomRuleEl) {
  btnAddCustomRuleEl.addEventListener('click', () => {
    if (customRules.length >= CUSTOM_RULES_MAX) {
      addLog(`Limite máximo de ${CUSTOM_RULES_MAX} despachos personalizados atingido.`, 'warning');
      return;
    }
    customRules.push({ rawText: '', whenToUse: '', policial: '' });
    saveCustomRules();
    renderCustomRules();

    const textareas = document.querySelectorAll('#customRulesContainer .cr-text');
    if (textareas.length > 0) {
      textareas[textareas.length - 1].focus();
    }
  });
}

// ---- BACKUP EXPORTAR / IMPORTAR REGRAS (JSON sem chaves de API) ----
const btnExportRulesEl = document.getElementById('btnExportRules');
if (btnExportRulesEl) {
  btnExportRulesEl.addEventListener('click', () => {
    const statusEl = document.getElementById('backupStatus');
    const payload = {
      schemaVersion: '3.1',
      exportedAt: new Date().toISOString(),
      rules: Array.isArray(rules) ? rules : [],
      customRules: Array.isArray(customRules) ? customRules : [],
      externalUnits: getValidExternalUnits(),
      automationPrefs: Object.assign({}, DEFAULT_AUTOMATION_PREFS, automationPrefs)
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `despacho-ia-regras-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    if (statusEl) {
      statusEl.textContent = `Exportado com sucesso (${payload.rules.length} regras, ${payload.customRules.length} personalizados, ${payload.externalUnits.length} DPs). Chaves de API não incluídas.`;
      statusEl.className = 'backup-status success';
    }
    addLog('Backup de regras exportado em JSON (sem chaves de API).', 'success');
  });
}

const btnImportRulesEl = document.getElementById('btnImportRules');
const inputImportRulesEl = document.getElementById('inputImportRules');
if (btnImportRulesEl && inputImportRulesEl) {
  btnImportRulesEl.addEventListener('click', () => {
    inputImportRulesEl.value = '';
    inputImportRulesEl.click();
  });

  inputImportRulesEl.addEventListener('change', e => {
    const statusEl = document.getElementById('backupStatus');
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || ''));
        if (!parsed || typeof parsed !== 'object' || (!Array.isArray(parsed.rules) && !Array.isArray(parsed.customRules) && !Array.isArray(parsed.externalUnits))) {
          throw new Error('Formato JSON inválido. Esperado arquivo exportado pelo Despacho IA.');
        }

        if (Array.isArray(parsed.rules)) {
          rules = parsed.rules
            .filter(r => r && typeof r === 'object')
            .map(r => ({
              fato: String(r.fato || ''),
              policial: String(r.policial || '').toUpperCase()
            }));
        }
        if (Array.isArray(parsed.customRules)) {
          customRules = parsed.customRules
            .filter(r => r && typeof r === 'object')
            .slice(0, CUSTOM_RULES_MAX)
            .map(r => ({
              rawText: String(r.rawText || ''),
              whenToUse: String(r.whenToUse || ''),
              policial: String(r.policial || '').toUpperCase()
            }));
        }
        if (parsed.automationPrefs && typeof parsed.automationPrefs === 'object') {
          automationPrefs = Object.assign({}, DEFAULT_AUTOMATION_PREFS, {
            autoAnalyze: !!parsed.automationPrefs.autoAnalyze,
            autoDestinatario: !!parsed.automationPrefs.autoDestinatario,
            autoSalvar: !!parsed.automationPrefs.autoSalvar,
            autoResolver: !!parsed.automationPrefs.autoResolver,
            autoNext: !!parsed.automationPrefs.autoNext,
            autoDetectBo: !!parsed.automationPrefs.autoDetectBo
          });
          applyAutomationCoherence('autoNext');
          chrome.storage.local.set({ automationPrefs });
          loadAutomationPrefsUI();
        }

        if (Array.isArray(parsed.externalUnits)) {
          externalUnits = parsed.externalUnits
            .filter(u => u && typeof u === 'object')
            .slice(0, EXTERNAL_UNITS_MAX)
            .map(u => ({
              nome: String(u.nome || '').trim(),
              codigo: String(u.codigo || '').replace(/\D/g, '').trim()
            }));
        }
        saveRules();
        saveCustomRules();
        saveExternalUnits();
        renderRules();
        renderCustomRules();
        renderExternalUnits();
        updateExecuteButtonLabel();

        if (statusEl) {
          statusEl.textContent = `Importado: ${rules.length} regras, ${customRules.length} personalizados e ${externalUnits.length} DPs.`;
          statusEl.className = 'backup-status success';
        }
        addLog(`Backup importado (${rules.length} regras, ${customRules.length} personalizados, ${externalUnits.length} DPs).`, 'success');
      } catch (err) {
        if (statusEl) {
          statusEl.textContent = 'Erro ao importar: ' + err.message;
          statusEl.className = 'backup-status error';
        }
        addLog('Erro ao importar backup JSON: ' + err.message, 'error');
      }
    };
    reader.readAsText(file, 'utf-8');
  });
}

function updateCustomRulesMenu() {
  const select = document.getElementById('selectManualTipo');
  if (!select) return;

  let optgroup = document.getElementById('optgroupCustomRules');
  if (!optgroup) {
    optgroup = document.createElement('optgroup');
    optgroup.id = 'optgroupCustomRules';
    optgroup.label = '── MEUS DESPACHOS PERSONALIZADOS ──';
    select.appendChild(optgroup);
  }

  optgroup.innerHTML = '';

  let validCount = 0;
  customRules.forEach((rule, idx) => {
    if (!rule || !rule.rawText || !rule.rawText.trim()) return;
    const parsed = parseCustomRule(rule.rawText);
    if (!parsed) return;

    validCount++;
    const opt = document.createElement('option');
    opt.value = `custom_${idx}`;
    opt.className = 'opt-custom';
    opt.textContent = parsed.label;
    optgroup.appendChild(opt);
  });

  optgroup.classList.toggle('hidden', validCount === 0);
}

// ---- LOG ----
function addLog(msg, level = 'info') {
  const now = new Date();
  const time = now.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  logs.unshift({ time, msg, level });
  if (logs.length > 60) logs.pop();
  chrome.storage.local.set({ logs });
  renderLogs();
}

function renderLogs() {
  const c = document.getElementById('logScroll');
  if (logs.length === 0) { c.innerHTML = '<span class="log-empty">Aguardando ações...</span>'; return; }
  const allowedLevels = new Set(['info', 'success', 'warning', 'error']);
  c.innerHTML = logs.slice(0, 8).map(l => {
    const level = allowedLevels.has(l.level) ? l.level : 'info';
    return `<div class="log-entry"><span class="log-time">${escapeHtml(l.time)}</span><span class="log-msg ${level}">${escapeHtml(l.msg)}</span></div>`;
  }).join('');
}

const btnClearLogsEl = document.getElementById('btnClearLogs');
if (btnClearLogsEl) {
  btnClearLogsEl.addEventListener('click', () => {
    logs = [];
    chrome.storage.local.set({ logs: [] });
    renderLogs();
  });
}

// ---- STATUS ----
function setStatus(text, state = '') {
  document.getElementById('statusText').textContent = text;
  document.getElementById('statusDot').className = 'status-dot ' + (state || '');
}

// ---- CONTROLE MANUAL ----
document.getElementById('btnResetManual').addEventListener('click', (e) => {
  e.stopPropagation(); // Previne fechar/abrir a sanfona
  currentFlowRunId++;
  activeAnalysisRunId = currentFlowRunId;
  isStartingFlow = false;
  isAnalyzing = false;
  isAutoMode = false;
  step1DoneRunId = -1;
  step2DoneRunId = -1;
  setStartButtonsBusy(false);
  resetFlowUI();
  setStatus('Pronto', '');
  addLog('Ciclo manual resetado', 'info');
});

document.getElementById('btnM1').addEventListener('click', async () => { console.log('[Popup] Botão M1 clicado'); isAutoMode = false; await sendToTab('STEP1_CLICK_BO'); });
document.getElementById('btnM2').addEventListener('click', async () => { console.log('[Popup] Botão M2 clicado'); isAutoMode = false; await triggerStep2(); });
document.getElementById('btnM3').addEventListener('click', async () => { console.log('[Popup] Botão M3 clicado'); isAutoMode = false; await triggerStep3({ deterministicOnly: !automationPrefs.autoAnalyze }); });
document.getElementById('btnM3_1').addEventListener('click', async () => { console.log('[Popup] Botão M3.1 clicado'); isAutoMode = false; await runUnifiedBoAnalysis(); });

const btnToggleResumoCollapseEl = document.getElementById('btnToggleResumoCollapse');
if (btnToggleResumoCollapseEl) {
  btnToggleResumoCollapseEl.addEventListener('click', () => {
    const body = document.getElementById('resumoCollapsibleBody');
    const isCollapsed = body ? body.classList.contains('collapsed') : false;
    setResumoCollapsed(!isCollapsed);
  });
}

// Botões da nova UX v3.0: Executar em cadeia, Parar, Adaptar, Restaurar, Editor
const btnExecuteFlowEl = document.getElementById('btnExecuteFlow');
if (btnExecuteFlowEl) {
  btnExecuteFlowEl.addEventListener('click', async () => {
    await executeDespachoPipeline();
  });
}

const btnStopFlowEl = document.getElementById('btnStopFlow');
if (btnStopFlowEl) {
  btnStopFlowEl.addEventListener('click', () => {
    pipelineAbortRequested = true;
    addLog('Interrupção solicitada pelo usuário...', 'warning');
  });
}

const btnEncaminharExternoEl = document.getElementById('btnEncaminharExterno');
if (btnEncaminharExternoEl) {
  btnEncaminharExternoEl.addEventListener('click', async () => {
    await executeExternalForwardFlow();
  });
}

const btnAdaptDespachoEl = document.getElementById('btnAdaptDespacho');
if (btnAdaptDespachoEl) {
  btnAdaptDespachoEl.addEventListener('click', async () => {
    await adaptCurrentDespachoWithIA();
  });
}

const btnRestoreDespachoEl = document.getElementById('btnRestoreDespacho');
if (btnRestoreDespachoEl) {
  btnRestoreDespachoEl.addEventListener('click', () => {
    const editor = document.getElementById('despachoEditor');
    if (editor && currentDespachoOriginal != null) {
      editor.value = currentDespachoOriginal;
      currentDespacho = currentDespachoOriginal;
      btnRestoreDespachoEl.classList.add('hidden');
      addLog('Texto jurídico padrão restaurado.', 'info');
    }
  });
}

const despachoEditorEl = document.getElementById('despachoEditor');
if (despachoEditorEl) {
  despachoEditorEl.addEventListener('input', () => {
    currentDespacho = despachoEditorEl.value;
    const btnRestore = document.getElementById('btnRestoreDespacho');
    if (btnRestore && currentDespachoOriginal != null) {
      btnRestore.classList.toggle('hidden', despachoEditorEl.value === currentDespachoOriginal);
    }
    updateExecuteButtonLabel();
  });
}

// Atalhos de teclado (quando foco não está em campo de edição)
document.addEventListener('keydown', e => {
  const tag = (document.activeElement && document.activeElement.tagName || '').toUpperCase();
  const isEditing = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
  if (isEditing) return;

  const panelFlow = document.getElementById('panelFlow');
  if (!panelFlow || !panelFlow.classList.contains('active') || panelFlow.classList.contains('hidden')) return;

  if (e.key === '1' || e.key === '2' || e.key === '3') {
    const idx = parseInt(e.key, 10) - 1;
    if (currentSuggestions[idx]) {
      e.preventDefault();
      selectDespacho(currentSuggestions[idx].codigo);
    }
  } else if (e.altKey && e.key === 'Enter') {
    e.preventDefault();
    if (!isPipelineRunning) executeDespachoPipeline();
  } else if (e.altKey && (e.key === 'n' || e.key === 'N')) {
    e.preventDefault();
    const secDone = document.getElementById('secDone');
    if (secDone && !secDone.classList.contains('hidden')) {
      document.getElementById('btnNext').click();
    } else {
      document.getElementById('btnStart').click();
    }
  }
});

document.getElementById('btnM4').addEventListener('click', async () => {
  console.log('[Popup] Botão M4 clicado');
  isAutoMode = false;
  const editor = document.getElementById('despachoEditor');
  const tipoSel = document.getElementById('selectManualTipo').value;
  let desp = editor && editor.value.trim() ? editor.value.trim() : currentDespacho;
  let fluxo = currentProfile ? currentProfile.fluxo : 'interno';

  if (tipoSel) {
    selectDespacho(tipoSel);
    desp = currentDespacho;
    fluxo = currentProfile ? currentProfile.fluxo : 'interno';
  }
  if (!desp) { addLog('Selecione o tipo de despacho', 'warning'); return; }

  await sendToTab('STEP4_INSERT_DESPACHO', { despacho: desp, fluxo, rules });
});

// ---- Botão 4.1 Decidir posteriormente ----
const btnM4_1El = document.getElementById('btnM4_1_decidir');
if (btnM4_1El) {
  btnM4_1El.addEventListener('click', async () => {
    console.log('[Popup] Botão M4.1 Decidir posteriormente clicado');
    isAutoMode = false;
    selectDespacho('decidir_posteriormente');
    addLog('Despacho "Decidir posteriormente" selecionado (4.1) — pronto para inserir.', 'info');
    setStatus('Decidir posteriormente selecionado', 'success');
  });
}

document.getElementById('btnM5').addEventListener('click', async () => {
  console.log('[Popup] Botão M5 clicado');
  isAutoMode = false;
  const tipo = document.getElementById('selectManualTipo').value || currentTipo;
  const profile = _despachosCatalog && tipo ? _despachosCatalog.resolveExecutionProfile(tipo, rules, customRules) : null;
  const pol = profile ? profile.policial : currentPolicial;
  await sendToTab('STEP5_INCLUIR_DESTINATARIO', { policial: pol });
});

document.getElementById('btnM6').addEventListener('click', async () => { 
  console.log('[Popup] Botão M6 clicado');
  isAutoMode = false; 
  const fluxo = currentProfile ? currentProfile.fluxo : 'interno';
  setStatus(`Salvando (${fluxo})...`, 'active');
  await sendToTab('STEP6_SALVAR', { fluxo }); 
});
document.getElementById('btnM7').addEventListener('click', async () => { 
  console.log('[Popup] Botão M7 clicado');
  isAutoMode = false; 
  setStatus('Encerrando BO...', 'active');
  await sendToTab('STEP7_RESOLVER'); 
});

// ---- ESCOLHER OUTRO DESPACHO (carrega no editor com perfil e destinatário) ----
document.getElementById('selectManualTipo').addEventListener('change', async (e) => {
  const tipo = e.target.value;
  if (!tipo) return;
  isAutoMode = false;

  selectDespacho(tipo);
  if (!currentDespacho) {
    addLog(`Despacho não encontrado para: ${tipo}`, 'warning');
    setStatus('Despacho não configurado', 'warn');
  } else {
    addLog(`Despacho selecionado: ${currentProfile ? currentProfile.label : tipo}`, 'info');
    setStatus('Despacho carregado — confira e clique em Executar', 'success');
  }
  e.target.value = '';
});

// ---- AUTENTICAÇÃO ----
document.getElementById('btnLogin').addEventListener('click', async () => {
  const email = document.getElementById('loginEmail').value;
  const senha = document.getElementById('loginSenha').value;
  const errorDiv = document.getElementById('loginError');
  const btnText = document.getElementById('btnLoginText');

  if (!email || !senha) {
    errorDiv.textContent = 'Preencha email e senha.';
    errorDiv.classList.remove('hidden');
    return;
  }

  errorDiv.classList.add('hidden');
  btnText.textContent = 'Verificando...';
  document.getElementById('btnLogin').disabled = true;

  const res = await Auth.login(email, senha);

  if (res.ok) {
    // Reload UI state via initApp
    initApp();
  } else {
    errorDiv.textContent = res.erro;
    errorDiv.classList.remove('hidden');
  }

  btnText.textContent = 'Entrar';
  document.getElementById('btnLogin').disabled = false;
});

['loginEmail', 'loginSenha'].forEach(id => {
  const el = document.getElementById(id);
  if (el) {
    el.addEventListener('keydown', e => {
      if (e.key === 'Enter') {
        e.preventDefault();
        document.getElementById('btnLogin').click();
      }
    });
  }
});

document.getElementById('btnLogout').addEventListener('click', async () => {
  await Auth.logout();
  // Limpa campos
  document.getElementById('loginEmail').value = '';
  document.getElementById('loginSenha').value = '';
  document.getElementById('loginError').classList.add('hidden');
  
  // Reseta estado
  isAutoMode = false;
  
  // Chama initApp para esconder tudo e mostrar tela de login
  initApp();
});

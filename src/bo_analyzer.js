/**
 * Módulo de Análise Unificada e Adaptação de Despachos por IA
 * Constrói prompts estruturados (JSON estrito) e realiza parse resiliente.
 */

(function(root, factory) {
  if (typeof define === 'function' && define.amd) {
    define([], factory);
  } else if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.BoAnalyzer = factory();
  }
}(typeof self !== 'undefined' ? self : this, function() {
  'use strict';

  var VALID_ALERT_TYPES = { warning: true, danger: true, info: true };

  function stripThinkingTags(rawText) {
    if (!rawText) return '';
    return String(rawText)
      .replace(/<think>[\s\S]*?<\/think>/gi, '')
      .replace(/\[THINK\][\s\S]*?\[\/THINK\]/gi, '')
      .trim();
  }

  function stripLeadingSummaryLabel(text) {
    if (!text) return '';
    return String(text)
      .replace(/^(?:Resumo(?:\s+do\s+(?:Relato\s+Individual|BO))?|An[aá]lise\s+do\s+BO|S[ií]ntese\s+dos\s+Fatos)\s*:\s*/i, '')
      .trim();
  }

  function extractJsonString(text) {
    var cleaned = stripThinkingTags(text);
    if (!cleaned) return null;

    // Remove cercas de código markdown ```json ... ``` ou ``` ... ```
    var fenceMatch = cleaned.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
    if (fenceMatch && fenceMatch[1]) {
      return fenceMatch[1].trim();
    }

    // Se já parece JSON direto
    if (cleaned.charAt(0) === '{' && cleaned.charAt(cleaned.length - 1) === '}') {
      return cleaned;
    }

    // Fallback: primeiro '{' até último '}'
    var firstBrace = cleaned.indexOf('{');
    var lastBrace = cleaned.lastIndexOf('}');
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      return cleaned.slice(firstBrace, lastBrace + 1).trim();
    }

    return null;
  }

  function unescapeJsonFragment(str) {
    if (typeof str !== 'string') return '';
    return str
      .replace(/\\n/g, '\n')
      .replace(/\\r/g, '\r')
      .replace(/\\t/g, '\t')
      .replace(/\\"/g, '"')
      .replace(/\\\\/g, '\\')
      .trim();
  }

  function recoverStringField(src, fieldName, nextFieldPattern) {
    var re = new RegExp('"' + fieldName + '"\\s*:\\s*"([\\s\\S]*?)"\\s*,\\s*"(?:' + nextFieldPattern + ')"', 'i');
    var m = src.match(re);
    if (m && m[1] != null) return unescapeJsonFragment(m[1]);
    var reEnd = new RegExp('"' + fieldName + '"\\s*:\\s*"([\\s\\S]*?)"\\s*\\}\\s*$', 'i');
    var mEnd = src.match(reEnd);
    if (mEnd && mEnd[1] != null) return unescapeJsonFragment(mEnd[1]);
    return '';
  }

  function extractArrayBlock(src, fieldName) {
    var idx = src.search(new RegExp('"' + fieldName + '"\\s*:\\s*\\[', 'i'));
    if (idx === -1) return null;
    var start = src.indexOf('[', idx);
    if (start === -1) return null;
    var depth = 0;
    for (var i = start; i < src.length; i++) {
      var ch = src[i];
      if (ch === '[') depth++;
      else if (ch === ']') {
        depth--;
        if (depth === 0) return src.slice(start, i + 1);
      }
    }
    return null;
  }

  function recoverArrayItems(arrText, fieldSpecs) {
    if (!arrText) return [];
    try {
      var parsed = JSON.parse(arrText.replace(/,\s*([}\]])/g, '$1'));
      if (Array.isArray(parsed)) return parsed;
    } catch (e) {}

    var items = [];
    var objMatches = arrText.match(/\{[\s\S]*?\}/g) || [];
    for (var i = 0; i < objMatches.length; i++) {
      var block = objMatches[i];
      var obj = {};
      var foundAny = false;
      for (var k = 0; k < fieldSpecs.length; k++) {
        var spec = fieldSpecs[k];
        if (spec.type === 'number') {
          var nm = block.match(new RegExp('"' + spec.name + '"\\s*:\\s*(\\d+(?:\\.\\d+)?)', 'i'));
          if (nm) { obj[spec.name] = Number(nm[1]); foundAny = true; }
        } else {
          var val = recoverStringField(block, spec.name, spec.next || 'tipo|texto|codigo|confianca|motivo');
          if (!val) {
            var sm = block.match(new RegExp('"' + spec.name + '"\\s*:\\s*"([^"]*)"', 'i'));
            if (sm) val = unescapeJsonFragment(sm[1]);
          }
          if (val) { obj[spec.name] = val; foundAny = true; }
        }
      }
      if (foundAny) items.push(obj);
    }
    return items;
  }

  /**
   * Recupera campos estruturados mesmo quando o modelo emite aspas duplas não escapadas dentro de "resumo"
   * (ex.: Em "Outras Informações", a vítima...).
   */
  function recoverFieldsFromBrokenJson(candidate) {
    if (!candidate || typeof candidate !== 'string') return null;
    if (!/"resumo"\s*:/i.test(candidate) && !/"sugestoes"\s*:/i.test(candidate)) return null;

    var numeroBo = recoverStringField(candidate, 'numero_bo', 'fato_principal|resumo|alertas|sugestoes|unidade_externa_sugerida');
    var fatoPrincipal = recoverStringField(candidate, 'fato_principal', 'resumo|alertas|sugestoes|numero_bo|unidade_externa_sugerida');
    var resumo = recoverStringField(candidate, 'resumo', 'alertas|sugestoes|fato_principal|numero_bo|unidade_externa_sugerida');
    var unidadeExternaSugerida = recoverStringField(candidate, 'unidade_externa_sugerida', 'alertas|sugestoes|fato_principal|numero_bo|resumo');

    var alertasBlock = extractArrayBlock(candidate, 'alertas');
    var alertas = recoverArrayItems(alertasBlock, [
      { name: 'tipo', next: 'texto' },
      { name: 'texto', next: 'tipo' }
    ]);

    var sugestoesBlock = extractArrayBlock(candidate, 'sugestoes');
    var sugestoes = recoverArrayItems(sugestoesBlock, [
      { name: 'codigo', next: 'confianca|motivo' },
      { name: 'confianca', type: 'number' },
      { name: 'motivo', next: 'codigo|confianca' }
    ]);

    if (!resumo && sugestoes.length === 0 && alertas.length === 0) return null;

    return {
      numero_bo: numeroBo,
      fato_principal: fatoPrincipal,
      resumo: resumo,
      alertas: alertas,
      sugestoes: sugestoes,
      unidade_externa_sugerida: unidadeExternaSugerida
    };
  }

  function tryParseJson(rawText) {
    var candidate = extractJsonString(rawText);
    if (!candidate) return null;
    try {
      var parsed = JSON.parse(candidate);
      return (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) ? parsed : null;
    } catch (e) {
      // Remove vírgulas sobrando antes de } ou ] e tenta novamente
      try {
        var sanitized = candidate.replace(/,\s*([}\]])/g, '$1');
        var parsed2 = JSON.parse(sanitized);
        return (parsed2 && typeof parsed2 === 'object' && !Array.isArray(parsed2)) ? parsed2 : null;
      } catch (e2) {
        return recoverFieldsFromBrokenJson(candidate);
      }
    }
  }

  function formatCatalogBlock(catalogForAI) {
    if (!Array.isArray(catalogForAI) || catalogForAI.length === 0) {
      return '(Nenhum despacho disponível no catálogo)';
    }
    return catalogForAI.map(function(item) {
      var tagFluxo = item.fluxo === 'externo' ? ' [EXTERNO]' : '';
      var tagDest = item.requerDestinatario ? ' [COM DESTINATÁRIO]' : ' [SEM DESTINATÁRIO]';
      var tagCustom = item.isCustom ? ' [PERSONALIZADO]' : '';
      return '- `' + item.codigo + '` — ' + item.titulo + tagCustom + tagFluxo + tagDest + ': ' + (item.criterio || '');
    }).join('\n');
  }

  /**
   * Constrói o prompt para análise unificada do BO em uma única chamada de IA (saída JSON estrita).
   */
  function buildUnifiedAnalysisPrompt(params) {
    params = params || {};
    var markdownDoc = String(params.markdownDoc || '').trim();
    var fatos = String(params.fatos || '').trim();
    var catalogForAI = Array.isArray(params.catalogForAI) ? params.catalogForAI : [];
    var externalUnits = Array.isArray(params.externalUnits) ? params.externalUnits.filter(function(u) { return u && u.codigo && u.nome; }) : [];
    var hasDecidirPosteriormente = !!params.hasDecidirPosteriormente;

    var catalogBlock = formatCatalogBlock(catalogForAI);
    var externalUnitsBlock = externalUnits.length > 0
      ? externalUnits.map(function(u) { return '- `' + String(u.codigo).replace(/\D/g, '') + '` — ' + u.nome; }).join('\n')
      : '';
    var externalUnitRule = externalUnits.length > 0
      ? '\n8. DELEGACIA EXTERNA SUGERIDA (OPCIONAL): preencha "unidade_externa_sugerida" com o código exato da lista "DELEGACIAS EXTERNAS CADASTRADAS" SOMENTE se a sugestão nº 1 for `dp_om_atribuicao` ou `estelionato_atribuicao` e houver indício claro no BO compatível com uma dessas delegacias; caso contrário, deixe "".'
      : '';
    var decidirNote = hasDecidirPosteriormente
      ? '\nATENÇÃO OBRIGATÓRIA: O sistema detectou literalmente em "Outras Informações" que a vítima deseja DECIDIR POSTERIORMENTE sobre o direito de representação/queixa (prazo decadencial de 6 meses). Inclua obrigatoriamente `decidir_posteriormente` como sugestão nº 1 (salvo impedimento absoluto mais grave, que deve ser justificado) e inclua um alerta do tipo "warning" mencionando o prazo decadencial de 6 meses.'
      : '';

    var systemInstruction = [
      'Você é um analista sênior de inteligência policial e assessor jurídico especialista em Boletins de Ocorrência do sistema SISP (Polícia Civil de Santa Catarina).',
      'Sua tarefa é ler o Boletim de Ocorrência em Markdown e realizar, em UMA ÚNICA RESPOSTA, a síntese fática completa, os alertas jurídicos objetivos e a sugestão ranqueada (1 a 3 opções) do despacho policial mais adequado do catálogo abaixo.',
      '',
      'DIRETRIZES OBRIGATÓRIAS DO CAMPO "resumo":',
      '1. FOCO OBRIGATÓRIO NO RELATO INDIVIDUAL: o texto entre "Relato Individual" e "Outras Informações" contém a narrativa da vítima/comunicante. Resuma toda a dinâmica detalhada: como começou, mensagens/ligações, abordagem, engano/ameaça, valores subtraídos ou transferidos, chaves PIX, contas favorecidas, produtos, cartões e consumação.',
      '2. Inicie obrigatoriamente com o padrão: "o BO-[NÚMERO DO BO]" (ex: "o BO-00614.2026.0030318").',
      '3. PARÁGRAFO ÚNICO, contínuo, denso e bem articulado, citando fatos comunicados, data, horário, local/endereço, comunicante, vítima(s), autor(es) (se identificados), dinâmica completa e providências.',
      '4. Não gere resumos telegráficos. Não invente dados ausentes. Se autor ou testemunhas forem desconhecidos ou não citados, não os mencione. Conclua sempre com ponto final.',
      '5. DESTAQUES EM NEGRITO: destaque em negrito Markdown (**...**) de forma cirúrgica os trechos mais importantes para leitura rápida da Autoridade Policial — número do BO, natureza/crime comunicado, data e local principal, nomes das partes principais (vítima/comunicante/autor), valores ou prejuízo, núcleo da dinâmica/meio empregado e eventual manifestação sobre representação/decidir posteriormente ou existência de câmeras/provas. Não negrite frases inteiras.',
      '',
      'DIRETRIZES OBRIGATÓRIAS DOS CAMPOS "sugestoes" E "alertas":',
      '1. Escolha de 1 a 3 códigos EXCLUSIVAMENTE da lista "CATÁLOGO DE DESPACHOS PERMITIDOS" abaixo, usando exatamente o identificador entre crases.',
      '2. Ordene "sugestoes" da maior para a menor confiança (inteiro de 0 a 100).',
      '3. Cada "motivo" deve ter 1 linha curta e objetiva explicando o fundamento fático/jurídico.',
      '4. Considere também os despachos marcados como [PERSONALIZADO] quando combinarem fortemente com o caso.',
      '5. Em "alertas", inclua até 5 avisos curtos (máx. 90 caracteres cada), usando "tipo": "warning", "danger" ou "info" (ex.: prejuízo de baixo valor / possível insignificância, sem autoria conhecida, relatório de investigação anexado, câmeras mencionadas, vítima não quer representar, prazo decadencial de 6 meses, possível atribuição de outra DP nos termos do art. 70 §4º CPP, desacordo comercial sem dolo antecedente).',
      '6. Não invente valores, leis ou fatos inexistentes no BO.',
      '7. REGRA CRÍTICA DE JSON: NUNCA use aspas duplas (") dentro dos textos de "resumo", "motivo" ou "texto" de alertas. Para citar seções ou expressões (ex.: Outras Informações), use aspas simples (\'Outras Informações\') ou nenhuma aspa.' + externalUnitRule + decidirNote,
      '',
      'FORMATO DE SAÍDA (JSON ESTRITO — responda SOMENTE o objeto JSON válido, sem texto antes ou depois):',
      '{',
      '  "numero_bo": "string",',
      '  "fato_principal": "string",',
      '  "resumo": "o BO-... (parágrafo único completo terminando com ponto final.)",',
      '  "alertas": [',
      '    { "tipo": "warning", "texto": "string curta (até 90 chars)" }',
      '  ],',
      '  "sugestoes": [',
      '    { "codigo": "id_exato_do_catalogo", "confianca": 92, "motivo": "justificativa jurídica de 1 linha" }',
      '  ]' + (externalUnits.length > 0 ? ',\n  "unidade_externa_sugerida": "codigo_exato_ou_vazio"' : ''),
      '}'
    ].join('\n');

    var prompt = [
      '### CATÁLOGO DE DESPACHOS PERMITIDOS:',
      catalogBlock,
      externalUnitsBlock ? ('\n### DELEGACIAS EXTERNAS CADASTRADAS (OPCIONAL):\n' + externalUnitsBlock) : '',
      '',
      fatos ? ('### FATO COMUNICADO DETECTADO PRELIMINARMENTE:\n' + fatos + '\n') : '',
      '### BOLETIM DE OCORRÊNCIA ESTRUTURADO (MARKDOWN):',
      '---',
      markdownDoc.slice(0, 24000),
      '---',
      '',
      'Responda APENAS com o JSON válido conforme o esquema especificado.'
    ].filter(Boolean).join('\n');

    return {
      systemInstruction: systemInstruction,
      prompt: prompt
    };
  }

  function normalizeAlertas(rawAlertas, hasDecidirPosteriormente) {
    var result = [];
    var seen = {};

    function pushAlert(tipo, texto) {
      var cleanTexto = String(texto || '').replace(/\s+/g, ' ').trim();
      if (!cleanTexto) return;
      if (cleanTexto.length > 90) cleanTexto = cleanTexto.slice(0, 87).trim() + '...';
      var key = cleanTexto.toLowerCase();
      if (seen[key]) return;
      seen[key] = true;
      var safeTipo = VALID_ALERT_TYPES[tipo] ? tipo : 'info';
      result.push({ tipo: safeTipo, texto: cleanTexto });
    }

    if (Array.isArray(rawAlertas)) {
      for (var i = 0; i < rawAlertas.length; i++) {
        var a = rawAlertas[i];
        if (typeof a === 'string') {
          pushAlert('info', a);
        } else if (a && typeof a === 'object') {
          pushAlert(String(a.tipo || 'info').toLowerCase(), a.texto || a.mensagem || a.msg || '');
        }
        if (result.length >= 5) break;
      }
    }

    if (hasDecidirPosteriormente) {
      var hasDecidirAlert = result.some(function(item) {
        return /decidir\s+posteriormente|prazo\s+decadencial|6\s+meses/i.test(item.texto);
      });
      if (!hasDecidirAlert) {
        result.unshift({
          tipo: 'warning',
          texto: 'Vítima deseja decidir posteriormente (prazo decadencial de 6 meses)'
        });
        if (result.length > 5) result.pop();
      }
    }

    return result;
  }

  function normalizeSugestoes(rawSugestoes, validCodesSet, fallbackContext) {
    var seen = {};
    var filtered = [];

    if (Array.isArray(rawSugestoes)) {
      for (var i = 0; i < rawSugestoes.length; i++) {
        var item = rawSugestoes[i];
        if (!item || typeof item !== 'object') continue;
        var codigo = String(item.codigo || item.id || '').trim();
        if (!codigo || !validCodesSet.has(codigo) || seen[codigo]) continue;

        var conf = Number(item.confianca);
        if (isNaN(conf)) conf = Math.max(40, 85 - i * 15);
        conf = Math.max(0, Math.min(100, Math.round(conf)));

        var motivo = String(item.motivo || item.justificativa || '').replace(/\s+/g, ' ').trim();
        if (motivo.length > 160) motivo = motivo.slice(0, 157).trim() + '...';

        seen[codigo] = true;
        filtered.push({ codigo: codigo, confianca: conf, motivo: motivo });
      }
    }

    filtered.sort(function(a, b) { return b.confianca - a.confianca; });

    // Garante sugestão determinística de fallback se a IA não trouxe código válido
    if (filtered.length === 0 && fallbackContext && fallbackContext.fallbackTipo && validCodesSet.has(fallbackContext.fallbackTipo)) {
      filtered.push({
        codigo: fallbackContext.fallbackTipo,
        confianca: 60,
        motivo: 'Identificado preliminarmente por palavras-chave do BO.'
      });
    }

    // Trava de segurança jurídica: se detectou "decidir posteriormente" literalmente no BO, garante no topo
    if (fallbackContext && fallbackContext.hasDecidirPosteriormente && validCodesSet.has('decidir_posteriormente')) {
      var idxDecidir = filtered.findIndex(function(s) { return s.codigo === 'decidir_posteriormente'; });
      if (idxDecidir === -1) {
        filtered.unshift({
          codigo: 'decidir_posteriormente',
          confianca: 98,
          motivo: 'Cientificação literal de decisão posterior localizada em "Outras Informações".'
        });
      } else if (idxDecidir > 0) {
        var found = filtered.splice(idxDecidir, 1)[0];
        filtered.unshift(found);
      }
    }

    return filtered.slice(0, 3);
  }

  /**
   * Realiza parse resiliente da resposta da IA para análise unificada.
   * Nunca lança exceção em JSON malformado — faz fallback seguro para texto plano.
   */
  function parseUnifiedAnalysisResponse(rawText, validCodesSet, fallbackContext) {
    fallbackContext = fallbackContext || {};
    var validSet = (validCodesSet instanceof Set)
      ? validCodesSet
      : new Set(Array.isArray(validCodesSet) ? validCodesSet : []);

    var hasDecidir = !!fallbackContext.hasDecidirPosteriormente;
    var parsed = tryParseJson(rawText);

    if (parsed) {
      var resumo = stripLeadingSummaryLabel(stripThinkingTags(parsed.resumo || parsed.summary || ''));
      var alertas = normalizeAlertas(parsed.alertas, hasDecidir);
      var sugestoes = normalizeSugestoes(parsed.sugestoes, validSet, fallbackContext);
      var numeroBo = String(parsed.numero_bo || fallbackContext.boNumber || '').trim();
      var fatoPrincipal = String(parsed.fato_principal || fallbackContext.fatos || '').trim();
      var rawExtCode = String(parsed.unidade_externa_sugerida || '').replace(/\D/g, '').trim();
      var validExtSet = fallbackContext.validExternalCodes instanceof Set
        ? fallbackContext.validExternalCodes
        : new Set(Array.isArray(fallbackContext.validExternalCodes) ? fallbackContext.validExternalCodes.map(function(c) { return String(c).replace(/\D/g, '').trim(); }) : []);
      var unidadeExternaSugerida = (rawExtCode && validExtSet.has(rawExtCode)) ? rawExtCode : '';

      return {
        parsedJson: true,
        numero_bo: numeroBo,
        fato_principal: fatoPrincipal,
        resumo: resumo,
        alertas: alertas,
        sugestoes: sugestoes,
        unidade_externa_sugerida: unidadeExternaSugerida
      };
    }

    // Fallback: modelo retornou texto corrido em vez de JSON
    var plainText = stripLeadingSummaryLabel(stripThinkingTags(rawText));
    // Trava anti-vazamento: nunca exibir JSON bruto com chaves estruturais no card de resumo
    if (/^\s*\{[\s\S]*"(?:numero_bo|fato_principal|resumo|sugestoes|alertas)"\s*:/.test(plainText)) {
      var recoveredFallback = recoverFieldsFromBrokenJson(plainText);
      if (recoveredFallback && recoveredFallback.resumo) {
        plainText = recoveredFallback.resumo;
      } else {
        plainText = 'Não foi possível formatar o retorno da IA automaticamente. Clique em 🔄 para gerar novamente.';
      }
    }
    var fallbackSugestoes = normalizeSugestoes([], validSet, fallbackContext);
    var fallbackAlertas = normalizeAlertas([], hasDecidir);

    return {
      parsedJson: false,
      numero_bo: String(fallbackContext.boNumber || '').trim(),
      fato_principal: String(fallbackContext.fatos || '').trim(),
      resumo: plainText,
      alertas: fallbackAlertas,
      sugestoes: fallbackSugestoes,
      unidade_externa_sugerida: ''
    };
  }

  /**
   * Constrói o prompt para o botão opcional "Adaptar ao BO".
   * Preserva fundamentação jurídica integral e ajusta apenas detalhes fáticos concretos.
   */
  function buildAdaptDespachoPrompt(params) {
    params = params || {};
    var markdownDoc = String(params.markdownDoc || '').trim();
    var resumo = String(params.resumo || '').trim();
    var despachoBase = String(params.despachoBase || '').trim();
    var labelDespacho = String(params.labelDespacho || '').trim();

    var systemInstruction = [
      'Você é um assessor jurídico sênior de Delegacia de Polícia Civil (PCSC).',
      'Sua tarefa é adaptar levemente o MODELO DE DESPACHO abaixo aos fatos concretos do Boletim de Ocorrência.',
      '',
      'REGRAS INEGOCIÁVEIS:',
      '1. PRESERVE INTEGRALMENTE toda a fundamentação jurídica, artigos de lei, súmulas, precedentes do STF/STJ, notas técnicas e o dispositivo/determinações finais do modelo original.',
      '2. Adapte APENAS trechos fáticos concretos efetivamente comprovados no BO (ex.: número do BO, valor do prejuízo relatado, objeto ou local específico para perícia/imagens, endereço/estabelecimento, nome de documento a juntar).',
      '3. NUNCA invente nomes, datas, valores, endereços, placas, chaves PIX ou precedentes não presentes no BO ou no modelo original.',
      '4. Mantenha o tom formal, técnico e objetivo de despacho de Autoridade Policial.',
      '5. Retorne APENAS o texto final do despacho pronto para colar no SISP, sem comentários introdutórios, sem aspas externas e sem marcação Markdown.'
    ].join('\n');

    var promptParts = [
      labelDespacho ? ('### TIPO DE DESPACHO: ' + labelDespacho) : '',
      '### MODELO BASE (PRESERVAR FUNDAMENTAÇÃO JURÍDICA):',
      '---',
      despachoBase,
      '---',
      resumo ? ('### RESUMO DO BO:\n' + resumo) : '',
      markdownDoc ? ('### TRECHO DO BO EM MARKDOWN:\n' + markdownDoc.slice(0, 14000)) : '',
      '',
      'Devolva APENAS o texto final do despacho adaptado.'
    ];

    return {
      systemInstruction: systemInstruction,
      prompt: promptParts.filter(Boolean).join('\n\n')
    };
  }

  return {
    buildUnifiedAnalysisPrompt: buildUnifiedAnalysisPrompt,
    parseUnifiedAnalysisResponse: parseUnifiedAnalysisResponse,
    buildAdaptDespachoPrompt: buildAdaptDespachoPrompt,
    stripThinkingTags: stripThinkingTags
  };
}));

/**
 * MarkItDown Cleaner & Sanitizer
 * Módulo especializado em normalização e estruturação semântica de dados policiais do SISP.
 */

(function(root, factory) {
  if (typeof define === 'function' && define.amd) {
    define([], factory);
  } else if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.MarkItDownCleaner = factory();
  }
}(typeof self !== 'undefined' ? self : this, function() {
  'use strict';

  class MarkItDownCleaner {
    /**
     * Sanitiza e reestrutura o Markdown do Boletim de Ocorrência
     * @param {string} rawMarkdown Markdown bruto gerado pela engine
     * @param {object} metadata Metadados capturados do BO
     * @returns {string} Markdown sanitizado e formatado para o LLM
     */
    static sanitize(rawMarkdown, metadata = {}) {
      if (!rawMarkdown) return '';

      let text = rawMarkdown;

      // 1. Limpeza de ruídos residuais do SISP
      text = this.cleanSispNoise(text);

      // 2. Normalização de espaçamentos e quebras de linha
      text = this.normalizeSpacing(text);

      // 3. Estruturação e demarcação de seções policiais
      text = this.structureSections(text);

      // 4. Injeção de Frontmatter / Cabeçalho de Metadados
      const frontmatter = this.buildFrontmatter(metadata);

      return (frontmatter + text).trim();
    }

    /**
     * Remove ruídos conhecidos da interface do SISP
     */
    static cleanSispNoise(text) {
      let cleaned = text;

      const noisePatterns = [
        /Aguardando\s+leitura/gi,
        /^\s*Aguarde\.{2,}\s*$/gim,
        /\[\/portal\/\]\(\/portal\/\)/gi,
        /\[Alterar\s+senha\]\([^\)]*\)/gi,
        /^-\s*0:\s*undefined\s*$/gim,
        /Sess[aã]o\s+do\s+SISP\s*:[^\n]*/gi,
        /Sess[aã]o\s+OAuth\s*:[^\n]*/gi,
        /Usu[aá]rios\s+on-?line\s*:[^\n]*/gi,
        /\*\*Servidor:\*\*\s*[\d\.]+|Servidor:\s*[\d\.]+/gi,
        /©\s*\d{4}\s*CIASC\.?[^\n]*/gi,
        /Clique\s+aqui\s+para\s+imprimir/gi,
        /Carregando\s+dados\.\.\./gi,
        /Versão\s+do\s+Sistema:\s*[\d\.]+/gi,
        /Todos\s+os\s+direitos\s+reservados/gi,
        /Imprimir\s+BO|Salvar\s+PDF|Voltar/gi,
        /SISP\s*-\s*Sistema\s+Integrado\s+de\s+Segurança\s+Pública/gi,
        /Administra[çc][ãa]o\s+de\s+Despachos/gi,
        /Registros\s+desta\s+unidade/gi,
        /Recebidos\s+de\s+outras\s+unidades/gi,
        /Visualizar\s+impress[ãa]o/gi,
        /Exportar\s+(?:para\s+)?Excel|Exportar\s+PDF/gi,
        /Filtrar\s+por\s+unidade|Buscar\s+registro/gi
      ];

      noisePatterns.forEach(pattern => {
        cleaned = cleaned.replace(pattern, '');
      });

      return cleaned;
    }

    /**
     * Normaliza quebras de linha, barras de tabela e espaços
     */
    static normalizeSpacing(text) {
      return text
        .replace(/\r\n/g, '\n')
        .replace(/\t/g, '  ')
        .replace(/[ \u00A0\u1680\u180e\u2000-\u200a\u2028\u2029\u202f\u205f\u3000\ufeff]+/g, ' ')
        .replace(/\n\s+\n/g, '\n\n')
        .replace(/\n{3,}/g, '\n\n')
        .split('\n')
        .map(line => line.trimEnd())
        .join('\n');
    }

    /**
     * Organiza blocos e seções essenciais do BO
     */
    static structureSections(text) {
      let structured = text;

      // Realce para Título Principal se encontrar padrão de BO
      structured = structured.replace(
        /(?:boletim\s+de\s+ocorr[êe]ncia|b\.?o\.?)\s*(?:n[º°o]?\s*)?(\d+[\/\-]\d{4})/i,
        '\n# BOLETIM DE OCORRÊNCIA Nº $1\n'
      );

      // Se o documento já possui o bloco prioritário de relatos montado pelo extrator, evita duplicar/quebrar
      if (!/^##\s*(?:4\.\s*)?RELATOS?\s+INDIVIDUAIS?/im.test(structured)) {
        // Para somente em cabeçalhos reais de seção em início de linha (nunca por termos no meio da frase)
        const relatoRegex = /(?:^|\n)[#>\s\*]*(?:relato\s+individual)\s*:?[\s\*]*\n?([\s\S]*?)(?=\n[#>\s\*]*(?:outras\s+informa[çc][õo]es|outras\s+informacoes|dados\s+do\s+relato|hist[óo]rico\s+de\s+altera[çc][õo]es|envolvidos\s+no\s+fato|objetos\b|ve[íi]culos\b|anexos\b|encaminhamento\s+interno|hist[óo]rico\s+de\s+despachos|relato\s+individual|##|#)\s*:?|$)/i;
        const relatoMatch = structured.match(relatoRegex);
        if (relatoMatch && relatoMatch[1] && relatoMatch[1].trim().length > 15) {
          const relatoConteudo = relatoMatch[1].trim();
          const blocoRelato = `\n\n## 4. RELATO INDIVIDUAL DOS FATOS (NARRATIVA PRINCIPAL)\n\n> **RELATO INDIVIDUAL INTEGRAL:**\n> ${relatoConteudo.replace(/\n+/g, '\n> ')}\n\n`;
          structured = structured.replace(relatoMatch[0], blocoRelato);
        }
      }

      // Padronização de títulos de seções comuns do SISP
      const sectionKeywords = [
        { regex: /(?:^|\n)#*\s*(dados\s+gerais|informa[çc][õo]es\s+do\s+registro)/i, title: '\n## 1. DADOS GERAIS DO REGISTRO\n' },
        { regex: /(?:^|\n)#*\s*(envolvidos(?:\s+no\s+fato)?|partes(?:\s+envolvidas)?|v[íi]tima[s]?|autor(?:es)?)/i, title: '\n## 2. PARTES ENVOLVIDAS\n' },
        { regex: /(?:^|\n)#*\s*(objetos|ve[íi]culos|bens(?:\s+apreendidos)?|transa[çc][õo]es|valores)/i, title: '\n## 3. OBJETOS, VALORES E TRANSAÇÕES\n' },
        { regex: /(?:^|\n)#*\s*(outras\s+informa[çc][õo]es|outras\s+informacoes)/i, title: '\n## 4.1. OUTRAS INFORMAÇÕES DO REGISTRO\n' },
        { regex: /(?:^|\n)#*\s*(?!4\.\s*relato\s+individual)(?:hist[óo]rico(?:\s+dos\s+fatos)?|relato(?:\s+dos\s+fatos)?|narrativa)\b/i, title: '\n## 4. HISTÓRICO / RELATO DOS FATOS\n' },
        { regex: /(?:^|\n)#*\s*(despachos|andamentos|encaminhamentos|hist[óo]rico\s+do\s+bo)/i, title: '\n## 5. HISTÓRICO DE DESPACHOS E ANDAMENTOS\n' }
      ];

      sectionKeywords.forEach(sec => {
        structured = structured.replace(sec.regex, sec.title);
      });

      return structured;
    }

    /**
     * Remove cabeçalho YAML/Frontmatter inicial para avaliar o conteúdo real do BO
     */
    static stripFrontmatter(markdown) {
      if (!markdown || typeof markdown !== 'string') return '';
      return markdown.replace(/^\s*---\s*\n[\s\S]*?\n---\s*(?:\n+|$)/, '').trim();
    }

    /**
     * Detecta quando o texto capturado contém apenas a casca do portal SISP (menu, sessão, loader)
     */
    static isPortalShellOnly(text) {
      const t = (text || '').toLowerCase();
      if (!t.trim()) return false;

      const hasBoMarkers = (
        /relato\s+individual/i.test(t) ||
        /fatos?\s+comunicados?/i.test(t) ||
        /hist[óo]rico\s+(?:da\s+ocorr[êe]ncia|dos\s+fatos)/i.test(t) ||
        /narrativa\s+dos\s+fatos/i.test(t) ||
        /descri[çc][ãa]o\s+dos\s+fatos/i.test(t) ||
        /dados\s+gerais\s+do\s+registro/i.test(t) ||
        /envolvidos\s+no\s+fato/i.test(t) ||
        /encaminhamento\s+interno/i.test(t)
      );

      if (hasBoMarkers) return false;

      const hasPortalShellMarkers = (
        /sess[aã]o\s+do\s+sisp/i.test(t) ||
        /sess[aã]o\s+oauth/i.test(t) ||
        /usu[aá]rios\s+on-?line/i.test(t) ||
        /©\s*\d{4}\s*ciasc|\bciasc\b/i.test(t) ||
        /adm\.\s*despachos/i.test(t) ||
        /altera[çc][aã]o\s+de\s+senha|alterar\s+senha/i.test(t) ||
        /\/portal\//i.test(t) ||
        /\baguarde\.{2,}/i.test(t)
      );

      return hasPortalShellMarkers;
    }

    /**
     * Portão de Qualidade (Quality Gate) da captura antes de enviar ao LLM
     */
    static evaluateCaptureQuality(markdown, rawText, meta = {}) {
      const bodyWithoutFrontmatter = this.stripFrontmatter(markdown || '');
      const checkText = (rawText && String(rawText).trim()) ? String(rawText) : bodyWithoutFrontmatter;

      if (bodyWithoutFrontmatter.length === 0 && !(rawText && String(rawText).trim())) {
        return {
          isValid: false,
          level: 'invalid',
          reason: 'Nenhum frame ou aba com o Resumo/Relato do BO foi localizado no SISP.',
          relatoCount: 0,
          relatoChars: 0,
          bodyChars: 0
        };
      }

      if (this.isPortalShellOnly(checkText) || this.isPortalShellOnly(bodyWithoutFrontmatter)) {
        return {
          isValid: false,
          level: 'invalid',
          reason: 'A página capturada contém apenas o cabeçalho/menu do portal SISP (ou está em "Aguarde...").',
          relatoCount: 0,
          relatoChars: 0,
          bodyChars: bodyWithoutFrontmatter.length
        };
      }

      const relatoMatches = checkText.match(/relato\s+individual/gi) || [];
      const relatoCount = typeof meta.relatoCount === 'number' ? meta.relatoCount : relatoMatches.length;
      const relatoChars = typeof meta.relatoChars === 'number' ? meta.relatoChars : 0;

      const hasRelato = (
        relatoCount > 0 ||
        /relato\s+individual|hist[óo]rico\s+(?:da\s+ocorr[êe]ncia|dos\s+fatos)|narrativa\s+dos\s+fatos|descri[çc][ãa]o\s+dos\s+fatos/i.test(checkText)
      );
      const hasFatos = /fatos?\s+comunicados?|natureza\s+(?:principal|da\s+ocorr[êe]ncia)/i.test(checkText);
      const hasEnvolvidos = /envolvidos|comunicante|v[íi]tima|autor(?:es)?|testemunha/i.test(checkText);
      const hasBoNumber = !!(
        (meta.boNumber && meta.boNumber !== 'N/D') ||
        /\b\d{4,6}[\.\/]\d{4}[\.\/]\d{4,8}\b/.test(checkText) ||
        /\b\d{4,8}\/\d{4}-(?:BO|BOCOP|TC)\b/i.test(checkText)
      );

      if (bodyWithoutFrontmatter.length < 120) {
        return {
          isValid: false,
          level: 'invalid',
          reason: 'Conteúdo insuficiente do BO na tela para realizar uma análise segura.',
          relatoCount,
          relatoChars,
          bodyChars: bodyWithoutFrontmatter.length
        };
      }

      if (!hasRelato && !hasFatos && !hasEnvolvidos && !hasBoNumber) {
        return {
          isValid: false,
          level: 'invalid',
          reason: 'Nenhum marcador de Boletim de Ocorrência localizado nos frames do SISP.',
          relatoCount,
          relatoChars,
          bodyChars: bodyWithoutFrontmatter.length
        };
      }

      if (hasRelato && (relatoChars >= 40 || bodyWithoutFrontmatter.length >= 250)) {
        return {
          isValid: true,
          level: 'complete',
          reason: 'Captura completa com narrativa dos fatos.',
          relatoCount: Math.max(1, relatoCount),
          relatoChars,
          bodyChars: bodyWithoutFrontmatter.length
        };
      }

      return {
        isValid: true,
        level: 'partial',
        reason: 'Captura parcial (sem Relato Individual explícito — apenas dados gerais do BO).',
        relatoCount,
        relatoChars,
        bodyChars: bodyWithoutFrontmatter.length
      };
    }

    /**
     * Constrói cabeçalho YAML/Frontmatter estruturado
     */
    static buildFrontmatter(metadata = {}) {
      const boNumber = metadata.boNumber || 'N/D';
      const fato = metadata.fato || 'A definir';
      const timestamp = new Date().toISOString();

      return `---
sistema: "SISP"
tipo_documento: "Boletim de Ocorrência"
numero_bo: "${boNumber}"
fato_principal: "${fato}"
timestamp_conversao: "${timestamp}"
conversor: "MarkItDown-Despacho-v1"
---

`;
    }

    /**
     * Estima tokens e economia percentual
     * Média de ~3.8 caracteres por token em textos em português com markdown
     */
    static computeTokenStats(originalRawText, generatedMarkdown) {
      const origChars = (originalRawText || '').length;
      const mdChars = (generatedMarkdown || '').length;

      const origTokens = Math.ceil(origChars / 3.8);
      const mdTokens = Math.ceil(mdChars / 3.8);

      const diffChars = origChars - mdChars;
      const savedPercent = origChars > 0 ? Math.max(0, Math.round((diffChars / origChars) * 100)) : 0;

      return {
        originalChars: origChars,
        markdownChars: mdChars,
        originalTokens: origTokens,
        markdownTokens: mdTokens,
        savedTokens: Math.max(0, origTokens - mdTokens),
        savedPercent: savedPercent
      };
    }
  }

  return MarkItDownCleaner;
}));

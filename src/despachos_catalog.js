/**
 * Catálogo Unificado de Despachos — Fonte Única de Verdade
 * Consumido por content.js (content script) e popup.js (interface/IA).
 */

(function(root, factory) {
  if (typeof define === "function" && define.amd) {
    define([], factory);
  } else if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.DespachosCatalog = factory();
  }
}(typeof self !== "undefined" ? self : this, function() {
  "use strict";

  var DESPACHOS_CATALOG = {
  "fato_atipico": {
    "id": "fato_atipico",
    "label": "Fato Atípico",
    "optionLabel": "FATO ATÍPICO",
    "texto": "O Boletim de Ocorrência narra FATO ATÍPICO. Segundo entendimento do próprio STF, a instauração regular de procedimento investigativo depende necessariamente de \"base empírica para tanto idônea e indicação plausível do fato delituoso a ser apurado\", o que inexiste no caso em questão.(STF – Primeira Turma – Inq 3847 AgR/GO - Rel. Min. Dias Toffoli – j. em 07.04.2015 – Dje 108 de 05.06.2015 / STF – Primeira Turma – Pet 7354 AgR/DF - Rel. Min. Dias Toffoli – j. em 06.03.2018 – Dje 102 de 24.05.2018) Com efeito, a vedação legal ao poder investigativo em situações dessa natureza decorre, ainda, de eventuais ilações no campo penal por abuso de autoridade (arts. 27 e 30 da Lei n. 13.869/2019).",
    "fluxo": "interno",
    "requerDestinatario": false,
    "pausarAntesDeSalvar": false,
    "criterioIA": "Conduta narrada não constitui infração penal (ex.: mero acidente de trânsito apenas com danos materiais, fato cível ou administrativo sem tipicidade penal)."
  },
  "vitima_nao_representar": {
    "id": "vitima_nao_representar",
    "label": "Vítima não quer representar",
    "optionLabel": "VÍTIMA NÃO QUER REPRESENTAR",
    "texto": "Conforme consta no Boletim de Ocorrência, a vítima não deseja exercer o direito de representação ou queixa contra o autor. Segundo entendimento do próprio STF, a instauração regular de procedimento investigativo depende necessariamente de \"base empírica para tanto idônea e indicação plausível do fato delituoso a ser apurado\", o que inexiste no caso em questão.(STF – Primeira Turma – Inq 3847 AgR/GO - Rel. Min. Dias Toffoli – j. em 07.04.2015 – Dje 108 de 05.06.2015 / STF – Primeira Turma – Pet 7354 AgR/DF - Rel. Min. Dias Toffoli – j. em 06.03.2018 – Dje 102 de 24.05.2018) Com efeito, a vedação legal ao poder investigativo em situações dessa natureza decorre, ainda, de eventuais ilações no campo penal por abuso de autoridade (arts. 27 e 30 da Lei n. 13.869/2019).",
    "fluxo": "interno",
    "requerDestinatario": false,
    "pausarAntesDeSalvar": false,
    "criterioIA": "A vítima manifesta expressamente no BO que NÃO deseja exercer o direito de representação ou queixa contra o autor."
  },
  "pericia": {
    "id": "pericia",
    "label": "Perícia",
    "optionLabel": "PERÍCIA",
    "texto": "Requisite-se para Polícia Científica exame pericial no objeto ou local dos fatos mencionado no BO, e solicite-se o envio do laudo pericial a esta Delegacia, depois retorne para este signatário para nova apreciação.",
    "fluxo": "interno",
    "requerDestinatario": true,
    "pausarAntesDeSalvar": false,
    "criterioIA": "Necessidade de exame pericial pela Polícia Científica em objeto, arma, veículo, documento ou local dos fatos para comprovação de materialidade."
  },
  "dp_om_atribuicao": {
    "id": "dp_om_atribuicao",
    "label": "DP com atribuição",
    "optionLabel": "DP COM ATRIBUIÇÃO",
    "texto": "Exmo. (a) Senhor (a) Delegado (a),\nCumprimentando-o (a) cordialmente, encaminho o Boletim de Ocorrência a Vossa Excelência para ciência e providências que achar cabíveis.\nNa oportunidade, renovo protestos de elevada estima e distinta consideração.\nRespeitosamente,",
    "fluxo": "externo",
    "requerDestinatario": false,
    "pausarAntesDeSalvar": true,
    "criterioIA": "Fato ocorrido fora da área de atribuição desta Delegacia (exceto estelionato por transferência/depósito/cheque, que segue estelionato_atribuicao)."
  },
  "decidir_posteriormente": {
    "id": "decidir_posteriormente",
    "label": "Decidir Posterior.",
    "optionLabel": "DECIDIR POSTERIORMENTE",
    "texto": "VISTOS (Decidir posteriormente).\nAGUARDE-SE A MANIFESTAÇÃO DA VÍTIMA no prazo decadencial, conforme a cientificação constante no Boletim de Ocorrência, em que a vítima deseja decidir posteriormente sobre o direito de representação ou queixa, estando ciente de que o prazo para oferecer a representação ou a queixa é de 06 (seis) meses, contados da data do fato ou da data em que vier a saber quem é o autor do fato. Pois, nos termos do artigo 5º do CPP: \"§ 4º O inquérito, nos crimes em que a ação pública depender de representação, não poderá sem ela ser iniciado; e,\n§ 5º Nos crimes de ação privada, a autoridade policial somente poderá proceder a inquérito a requerimento de quem tenha qualidade para intentá-la.\"",
    "fluxo": "interno",
    "requerDestinatario": false,
    "pausarAntesDeSalvar": false,
    "criterioIA": "Em crimes de ação pública condicionada ou ação privada, a vítima declara em Outras Informações que deseja decidir posteriormente (prazo decadencial de 6 meses)."
  },
  "investigacao": {
    "id": "investigacao",
    "label": "Investigação",
    "optionLabel": "INVESTIGAÇÃO",
    "texto": "Efetuar a VERIFICAÇÃO PRELIMINAR DAS INFORMAÇÕES do presente Boletim de Ocorrência para a identificação do(s) autor(es), de acordo com as informações trazidas, nos termos do artigo 5º, parágrafo 3º do CPP. Caso pelas diligências investigatórias realizadas não seja possível identificar o(s) autor(es), aguarde-se outro elemento de informação caracterizador da autoria do delito, não necessitando realizar nova tramitação, em face da carência de substrato fático criminal razoável à indicação da autoria delitiva. Por oportuno, não custa lembrar que, segundo entendimento do próprio STF, a instauração regular de procedimento investigativo depende necessariamente de \"base empírica para tanto idônea e indicação plausível do fato delituoso a ser apurado\" (STF – Primeira Turma – Inq 3847 AgR/GO - Rel. Min. Dias Toffoli – j. em 07.04.2015 – Dje 108 de 05.06.2015 / STF – Primeira Turma – Pet 7354 AgR/DF - Rel. Min. Dias Toffoli – j. em 06.03.2018 – Dje 102 de 24.05.2018), o que inexiste no caso em questão.",
    "fluxo": "interno",
    "requerDestinatario": true,
    "pausarAntesDeSalvar": false,
    "criterioIA": "Furto, roubo ou crime patrimonial/grave de ação penal pública incondicionada que demanda verificação preliminar de informações para identificar autoria."
  },
  "estelionato": {
    "id": "estelionato",
    "label": "Estelionato",
    "optionLabel": "ESTELIONATO",
    "texto": "Intime-se a vítima para prestar declarações preliminares, e obrigatoriamente apresentar: a) comprovantes das transações financeiras (PIX, boletos, extratos com dados do recebedor); b) prints de conversas, telefones, perfis ou anúncios do fraudador; e c) dados de contratos ou entrega de mercadorias (se houver). Com o não comparecimento da vítima, certifique-se no SISP e sem tramitação.",
    "fluxo": "interno",
    "requerDestinatario": true,
    "pausarAntesDeSalvar": false,
    "criterioIA": "Estelionato (art. 171 CP) com prejuízo relevante ou sem elementos claros de insignificância/desacordo comercial, exigindo intimação da vítima para juntar comprovantes PIX, extratos, prints e contratos."
  },
  "estelionato_insignificancia": {
    "id": "estelionato_insignificancia",
    "label": "Estelionato - Insignificância",
    "optionLabel": "ESTELIONATO - INSIGNIFICÂNCIA",
    "texto": "Vistos,\nTrata-se de notícia-crime registrada mediante Boletim de Ocorrência que noticia, em tese, a suposta prática do delito de estelionato (art. 171 do Código Penal).\nConstata-se dos autos que o prejuízo econômico suportado pela vítima/vantagem ilícita auferida reveste-se de valor inexpressivo, sendo o fato despido de violência física, grave ameaça ou periculosidade social, impondo-se a análise da incidência do princípio da insignificância (crime de bagatela) à luz da Nota Técnica nº 007/2026/CAAPJ/ASJUR/DGPC da Polícia Civil do Estado de Santa Catarina.\nI. DA EXCLUSÃO DA TIPICIDADE MATERIAL PELO PRINCÍPIO DA INSIGNIFICÂNCIA\nSegundo a teoria tripartite do delito, a infração penal compõe-se analiticamente de fato típico, ilícito e culpável, sendo o primeiro substrato constituído por conduta, resultado, nexo causal e tipicidade. A tipicidade compreende as dimensões formal (juízo de subsunção entre o fato e o modelo abstrato da lei) e material (efetiva lesão ou perigo concreto de lesão ao bem jurídico tutelado).\nO princípio da insignificância, como vetor de política criminal (Claus Roxin), opera como causa supralegal de exclusão da tipicidade material por meio de interpretação restritiva do tipo penal, tornando a conduta formalmente típica em irrelevante penal, ante a ausência de lesão ou de perigo relevante de lesão ao bem jurídico albergado diante da inexpressividade do comportamento praticado (STF, HC 104.787/RJ, Rel. Min. Ayres Britto; Carlos Vico Mañas; Eugenio Raúl Zaffaroni; Pierpaolo Cruz Bottini).\nII. DOS REQUISITOS OBJETIVOS E CRITÉRIOS DE INCIDÊNCIA (STF E STJ)\nConforme fixado pelo Supremo Tribunal Federal (HC 84.412/SP, Rel. Min. Celso de Mello), o reconhecimento da insignificância reclama a presença cumulativa dos seguintes requisitos objetivos:\na) mínima ofensividade da conduta do agente;\nb) nenhuma periculosidade social da ação;\nc) reduzidíssimo grau de reprovabilidade do comportamento;\nd) inexpressividade da lesão jurídica provocada.\nNo plano dos crimes patrimoniais, o Superior Tribunal de Justiça (STJ) adota a diretriz geral de que o valor da res/prejuízo não ultrapasse 10% (dez por cento) do salário-mínimo vigente à época dos fatos (STJ, AgRg no REsp 1.992.226/RS), admitindo-se a flexibilização do parâmetro para patamares em torno de 30% (trinta por cento) do salário-mínimo conforme as peculiaridades do caso concreto (STJ, 5ª Turma, AgRg no HC 965.993/SP, Rel. Min. Maria Marluce Caldas, j. 13.05.2026), evidenciando o caráter relativo do critério estritamente econômico.\nIII. DA APLICAÇÃO AO DELITO DE ESTELIONATO (ART. 171 DO CÓDIGO PENAL)\nO Superior Tribunal de Justiça admite a aplicação do princípio da insignificância ao crime de estelionato (art. 171, caput, do CP), inclusive reconhecendo a atipicidade material em casos com prejuízo de até 14,72% do salário-mínimo mesmo em se tratando de agente com reincidência específica, quando as circunstâncias do caso recomendem a medida (STJ, 6ª Turma, AREsp 2.847.740/SC, Rel. Min. Otávio de Almeida Toledo, j. 11.06.2025).\nOutrossim, no estelionato eletrônico (art. 171, § 2º-A, do CP) e no estelionato contra vulneráveis (art. 171, § 4º, do CP), prevalece a diretriz das Cortes Superiores de que eventuais qualificadoras, reincidência ou concurso de pessoas não são óbices intransponíveis e automáticos à incidência da bagatela na ausência de especial censurabilidade, privilegiando-se o Direito Penal do Fato em detrimento do Direito Penal do Autor (STF, HC 188.494 AgR/SP; STF, HC 245.089 AgR/MG; STJ, AgRg no HC 834.558/GO; STJ, AgRg no AREsp 3.181.994/RJ).\nRessalva-se que a bagatela é inaplicável ao estelionato contra a Administração Pública (art. 171, § 3º, do CP; Súmula 599 do STJ), previdenciário e ao recebimento fraudulento de auxílio emergencial ou seguro-desemprego, admitida exceção apenas em hipóteses de mínimo desvalor da ação e valor ínfimo (STJ, RHC 153.480/CP).\nIV. DO PODER-DEVER DA AUTORIDADE POLICIAL DE CONTROLE DA TIPICIDADE MATERIAL\nA instauração de inquérito policial e a lavratura de auto de prisão em flagrante reclamam suporte empírico idôneo de fato aparentemente típico, ilícito, culpável e punível (justa causa / juízo de possibilidade investigativa - art. 3º-B, IX, do CPP; fundada suspeita - art. 304, § 1º, do CPP).\nA Autoridade Policial, como primeiro agente estatal juridicamente qualificado a analisar os fatos e filtro democrático e garantista do sistema penal (art. 2º da Lei Federal nº 12.830/2013 e art. 26 da Lei Federal nº 14.735/2023 - Lei Orgânica Nacional das Polícias Civis), possui a autonomia e o dever funcional de exercer o controle técnico-jurídico sobre a tipicidade formal e material da conduta (Alexandre Morais da Rosa, Salah Khaled Jr., André Nicolitt, Cleber Masson, Guilherme de Souza Nucci, Guilherme Merolli, Leonardo Marcondes Machado, Nereu Giacomolli).\nA constatação de atipicidade material em sede policial não configura arquivamento de inquérito policial (vedado pelo art. 17 do CPP), mas juízo prévio e fundamentado de não instauração de procedimento ou de não formalização de prisão em flagrante por ausência de justa causa investigativa. Ademais, a Resolução nº 279/2023 do CNMP dispensa comunicação individualizada prévia ao Ministério Público nessas hipóteses, ressalvado o pleno exercício do controle externo ordinário por amostragem e inspeções.\nV. DISPOSITIVO E DETERMINAÇÕES\nAnte o exposto, com fundamento na Nota Técnica nº 007/2026/CAAPJ/ASJUR/DGPC e nos precedentes jurisprudenciais do STF e STJ:\n1. RECONHEÇO A ATIPICIDADE MATERIAL da conduta em razão da incidência do PRINCÍPIO DA INSIGNIFICÂNCIA, ante a manifesta inexpressividade da lesão patrimonial e a ausência de relevância penal da conduta;\n2. Por conseguinte, DEIXO DE INSTAURAR INQUÉRITO POLICIAL / DEIXO DE RATIFICAR OU LAVRAR AUTO DE PRISÃO EM FLAGRANTE por ausência de justa causa investigativa (art. 3º-B, IX, do CPP);\n3. Proceda-se ao registro e baixa do presente Boletim de Ocorrência no sistema policial (SISP), com as devidas anotações no campo de deliberação da Autoridade Policial;\n4. Caso discorde do indeferimento da persecução criminal, poderá interpor recurso administrativo ao Chefe de Polícia, a teor do art. 5º, § 2º, do Código de Processo Penal, ou demandar a reparação civil cabível perante o Juízo Cível competente.",
    "fluxo": "interno",
    "requerDestinatario": false,
    "pausarAntesDeSalvar": false,
    "criterioIA": "Estelionato (art. 171 CP) sem violência ou grave ameaça, contra particular (não contra a Administração Pública/previdência), com prejuízo econômico inexpressivo/baixo valor (referência jurisprudencial: até ~10% a 30% do salário mínimo, Nota Técnica nº 007/2026/CAAPJ/ASJUR/DGPC)."
  },
  "queixa": {
    "id": "queixa",
    "label": "Queixa",
    "optionLabel": "QUEIXA",
    "texto": "Conforme o princípio da Celeridade e informalidade do JEC: Fazer contato com a vítima via aplicativo para alertar a vítima que terá que contratar um advogado para propor no juizado especial a queixa-crime em seis meses. Posteriormente, anexar no SISP, sem tramitação, a captura de tela para a vítima, ou certidão.",
    "fluxo": "interno",
    "requerDestinatario": true,
    "pausarAntesDeSalvar": false,
    "criterioIA": "Crime de ação penal privada (calúnia, difamação, injúria, dano sem qualificadora pública, exercício arbitrário das próprias razões, esbulho possessório etc.) em que a vítima deve ser orientada a constituir advogado para queixa-crime em 6 meses."
  },
  "jec_incondicionada": {
    "id": "jec_incondicionada",
    "label": "JEC-incond.",
    "optionLabel": "JEC-INCONDICIONADA",
    "texto": "Conforme o princípio da Celeridade e informalidade do JEC: Fazer contato com o AUTOR e informar que: Tem o direito de permanecer calado e se quer exercer esse direito; Pode fazer a gravação em vídeo ou áudio de seu depoimento e enviar via Whatsapp, ou Pode disponibilizar link para o AUTOR prestar declaração, ou Pode fazer o comparecimento pessoal na Delegacia, Posteriormente anexar no SISP o depoimento, o vídeo ou o áudio (com sua transcrição) e/ou demais informações e tramitar ao cartório de TC.",
    "fluxo": "interno",
    "requerDestinatario": true,
    "pausarAntesDeSalvar": false,
    "criterioIA": "Infração de menor potencial ofensivo de ação penal pública incondicionada (vias de fato, perturbação do sossego, desobediência, resistência, desacato, fuga do local de acidente etc.) para oitiva do autor e remessa a TC."
  },
  "jec_condicionada": {
    "id": "jec_condicionada",
    "label": "JEC-cond.",
    "optionLabel": "JEC-CONDICIONADA",
    "texto": "Conforme o princípio da Celeridade e informalidade do JEC:\n1) Intimar a vítima para comparecer na delegacia para prestar termo de declaração preliminar e alertar a vítima que ela deverá comparecer no juizado especial todas as vezes que for intimada, caso não queira representar, anexar no SISP esta informação e marcar como resolvido sem necessidade de tramitação.\n2) Caso a vítima não renuncie o direito de representação:\n2.1) Fazer contato com o AUTOR e informar que:\na) Tem o direito de permanecer calado e se quer exercer esse direito;\nb) Pode fazer a gravação em vídeo ou áudio de seu depoimento e enviar via Whatsapp, ou\nc) Pode disponibilizar link para o AUTOR prestar declaração, ou\nd) Pode fazer o comparecimento pessoal na Delegacia,\n3) Posteriormente anexar no SISP o depoimento, o vídeo ou o áudio (com sua transcrição) e/ou demais informações e tramitar ao cartório de TC.",
    "fluxo": "interno",
    "requerDestinatario": true,
    "pausarAntesDeSalvar": false,
    "criterioIA": "Infração de menor potencial ofensivo de ação penal pública condicionada à representação (ameaça, perseguição, lesão leve/culposa, omissão de socorro, invasão de dispositivo etc.) com necessidade de intimar vítima e depois autor."
  },
  "oitivas_preliminares": {
    "id": "oitivas_preliminares",
    "label": "Oitivas Prelim.",
    "optionLabel": "OITIVAS PRELIMINARES-VÍTIMA",
    "texto": "Intime-se a vítima para prestar termo de declaração preliminar e juntar documentos (laudos) comprobatórios e maiores informações sobre os fatos, depois retorne para ulterior deliberação.",
    "fluxo": "interno",
    "requerDestinatario": true,
    "pausarAntesDeSalvar": false,
    "criterioIA": "Fatos como apropriação indébita, falsidade documental, racismo ou ocorrências que demandam oitiva preliminar da vítima e juntada de documentos/laudos antes de deliberar."
  },
  "desacordo_comercial": {
    "id": "desacordo_comercial",
    "label": "Desacordo Comercial",
    "optionLabel": "DESACORDO COMERCIAL",
    "texto": "O STJ tem diversas decisões que tratam do tema. Entre os principais entendimentos, destaca-se: Ausência de dolo caracterizando desacordo comercial: \"A mera inadimplência contratual não configura o delito de estelionato, pois exige-se a demonstração do dolo antecedente, ou seja, a intenção de enganar a vítima no momento da celebração do contrato.\" (HC 455.252/SP, Rel. Min. Nefi Cordeiro, 6ª Turma, julgado em 10/04/2018) Simulação ou fraude no contrato pode configurar estelionato: \"Quando demonstrou que o agente celebrou contrato com o objetivo de, desde o início, não cumprir as obrigações pactuadas, valendo-se de planos para induzir a vítima em erro, caracterizando-se o delito de estelionato.\" (AgRg no AREsp 168.091/RS, Rel. Min. Maria Thereza de Assis Moura, 6ª Turma, julgada em 19/03/2019) Requisitos para caracterização do estelionato: \"É indispensável a demonstração de que o agente empregou fraude ou ardil, com dolo antecedente, para obter vantagem ilícita em prejuízo da vítima. A ausência desses elementos remete ao conflito à seara cível.\" (AgRg no REsp 1.829.943/SP, Rel. Min. Reynaldo Soares da Fonseca, 5ª Turma, julgado em 09/03/2019).\n\nNo caso em tela, não ficou caracterizado o dolo antecedente do suposto autor, afastando o delito de estelionato. Trata-se, portanto, de conflito a ser dirimido no âmbito cível e fatos desta natureza devem ser registrados como \"atípicos\".\n\nAssim, a pretensão da vítima reputa-se não plausível, conforme exposto acima, e caso não concorde com o indeferimento de instauração de inquérito policial é possível recurso para o chefe de Polícia, conforme o disposto no art. 5º, § 2º, do CPP (Do despacho que indeferir o requerimento de abertura de inquérito caberá recurso para o chefe de Polícia).",
    "fluxo": "interno",
    "requerDestinatario": false,
    "pausarAntesDeSalvar": false,
    "criterioIA": "Inadimplência contratual ou divergência comercial/prestação de serviço sem indícios de fraude ou dolo antecedente — conflito de natureza cível, não estelionato."
  },
  "fraude": {
    "id": "fraude",
    "label": "Fraude",
    "optionLabel": "FRAUDE",
    "texto": "Intimar a vítima para comparecer na delegacia para prestar termo de declaração preliminar e juntar os documentos comprobatórios, caso não compareça anexar no SISP esta informação e marcar como resolvido sem necessidade de tramitação. Deixar consignado na intimação que a vítima deverá:\nTrazer documentos que contenham o nome do banco, número da agência (cidade e bairro) e conta corrente do GOLPISTA na qual foi realizado o DEPÓSITO, ou esclarecer que não houve transferência (art. 70, §4, CPP -domicílio da vítima) e juntar o documento comprobatório;\nO documento que contenha o nome do banco, número da agência(cidade e bairro) da VÍTIMA no caso de FURTO de valores da CONTA (ag. da vítima);\nOu documentos para demonstrar o local onde foi efetuada a compra fraudulenta do produto, bairro, cidade e estado em que o autor foi beneficiado com a COMPRA utilizando-se de CARTÃO CLONADO (local da compra no estabelecimento comercial) e juntar o documento comprobatório;\nOu documentos que contenham o nome do banco, número da agência(cidade e bairro) e conta corrente de onde ocorreu o SAQUE de valor com uso de CARTÃO CLONADO (local onde ocorreu o saque fraudulento);\nPara a vítima informar onde foi o local em que ocorreu a ENTREGA DA MERCADORIA (retirada do produto) e juntar o documento comprobatório;",
    "fluxo": "interno",
    "requerDestinatario": true,
    "pausarAntesDeSalvar": false,
    "criterioIA": "Fraude bancária, clonagem de cartão, furto mediante fraude em conta ou compra/saque fraudulento onde é necessário levantar dados do banco/agência/local da compra ou entrega para fixar atribuição/competência."
  },
  "estelionato_atribuicao": {
    "id": "estelionato_atribuicao",
    "label": "Estelionato (Atribuição)",
    "optionLabel": "ESTELIONATO (ATRIBUIÇÃO)",
    "texto": "Exmo. (a) Senhor (a) Delegado (a),\nCumprimentando-o (a) cordialmente, encaminho o Boletim de Ocorrência de estelionato a Vossa Excelência para ciência e providências que achar cabíveis, nos termos do CPP, art. 70, § 4º Nos crimes previstos no art. 171 do Decreto-Lei nº 2.848, de 7 de dezembro de 1940 (Código Penal), quando praticados mediante depósito, mediante emissão de cheques sem suficiente provisão de fundos em poder do sacado ou com o pagamento frustrado ou mediante transferência de valores, a competência será definida pelo local do domicílio da vítima, e, em caso de pluralidade de vítimas, a competência firmar-se-á pela prevenção.",
    "fluxo": "externo",
    "requerDestinatario": false,
    "pausarAntesDeSalvar": true,
    "criterioIA": "Estelionato praticado mediante depósito, transferência/PIX ou cheque sem provisão de fundos cujo domicílio da vítima pertença a outra Delegacia/Comarca (art. 70, § 4º, do CPP)."
  },
  "conflito_visitacao": {
    "id": "conflito_visitacao",
    "label": "Conflito Visitação",
    "optionLabel": "CONFLITO VISITAÇÃO",
    "texto": "Trata-se de CONFLITO RELATIVO AO DIREITO DE VISITAÇÃO DOS FILHOS MENORES DE IDADE, QUE DEVERÁ SER DIRIMIDO EM ÂMBITO CÍVEL, desta forma, não configura delito de desobediência o descumprimento de acordo judicial de visitação dos filhos, vez que é pacífico na doutrina e jurisprudência que tal infração penal não se caracteriza quando a lei comina sanções civis e/ou administrativas para o descumprimento de uma determinação legal. Nesse sentido, inclusive, é a jurisprudência do STJ: PENAL. CRIME DE DESOBEDIÊNCIA. DETERMINAÇÃO JUDICIAL ASSEGURADA POR MULTA DIÁRIA DE NATUREZA CIVIL (ASTREINTES). ATIPICIDADE DA CONDUTA. Para a configuração do delito de desobediência, salvo se a lei ressalvar expressamente a possibilidade de cumulação da sanção de natureza civil ou administrativa com a de natureza penal, não basta apenas o não cumprimento de ordem legal, sendo indispensável que, além de legal a ordem, não haja sanção determinada em lei específica no caso de descumprimento. (Precedentes). Habeas corpus concedido, ratificando os termos da liminar anteriormente concedida. (STJ, HC nº 22721/SP, Rel. Min. Félix Fischer, 5ª Turma, 27.05.03) Trata-se, portanto, de conflito a ser dirimido no âmbito cível e fatos desta natureza devem ser registrados como \"atípicos\".\n\nAssim, a pretensão da vítima reputa-se não plausível, conforme exposto acima, e caso não concorde com o indeferimento de instauração de inquérito policial é possível recurso para o chefe de Polícia, conforme o disposto no art. 5º, § 2º, do CPP (Do despacho que indeferir o requerimento de abertura de inquérito caberá recurso para o chefe de Polícia).",
    "fluxo": "interno",
    "requerDestinatario": false,
    "pausarAntesDeSalvar": false,
    "criterioIA": "Descumprimento de acordo judicial de guarda/visitação de filhos menores — matéria cível, não configura crime de desobediência (STJ, HC 22721/SP)."
  },
  "devolucao_veiculo": {
    "id": "devolucao_veiculo",
    "label": "Devolução Veículo",
    "optionLabel": "DEVOLUÇÃO VEÍCULO",
    "texto": "1 - Verificar onde o veículo se encontra;\n2 - Fazer contato com o proprietário, caso este veículo não tenha sido entregue:\n3 - Analisar os documentos pessoais de propriedade do automóvel;\n4 - Caso esteja regular a documentação, proceder a realização do termo de entrega do veículo, inserindo no SISP;\n5 - Inserir os documentos (termo de entrega e documentos pessoais do proprietário e do veículo) no sistema para baixa no Detrannet/BIN;\n6 - Após as providências acima, encaminhar o BO de recuperação para Delegacia em que foi registrado o furto do veículo.",
    "fluxo": "interno",
    "requerDestinatario": true,
    "pausarAntesDeSalvar": false,
    "criterioIA": "Localização ou recuperação de veículo furtado/roubado exigindo conferência documental, termo de entrega, baixa no Detrannet/BIN e envio à DP do furto."
  },
  "cnh_sem_perigo": {
    "id": "cnh_sem_perigo",
    "label": "CNH sem perigo",
    "optionLabel": "CNH SEM PERIGO",
    "texto": "Trata-se de fato atípico, já que não se enquadra ao art 309 (Dirigir sem Habilitação ou com Direito Cassado, gerando perigo de dano), pois não gerou perigo de dano conforme descrito no relato.",
    "fluxo": "interno",
    "requerDestinatario": false,
    "pausarAntesDeSalvar": false,
    "criterioIA": "Conduzir veículo sem habilitação ou com direito suspenso/cassado sem geração de perigo concreto de dano (art. 309 CTB) — fato atípico."
  },
  "instaurar_ip": {
    "id": "instaurar_ip",
    "label": "Instaurar IP",
    "optionLabel": "INSTAURAR IP",
    "texto": "Em razão dos elementos constantes no BO instaurar IP",
    "fluxo": "interno",
    "requerDestinatario": true,
    "pausarAntesDeSalvar": false,
    "criterioIA": "BO com materialidade e indícios suficientes de autoria em crime de ação pública que já justificam instauração imediata de Inquérito Policial."
  },
  "oitivas_preliminares_testemunha": {
    "id": "oitivas_preliminares_testemunha",
    "label": "Oitivas Prelim.-Testemunha",
    "optionLabel": "OITIVAS PRELIMINARES-TESTEMUNHA",
    "texto": "Intime-se a(s) testemunha(s) para prestar termo de declaração preliminar para maiores informações sobre os fatos. Juntar documentos ou laudos, se houver, depois retorne para ulterior deliberação.",
    "fluxo": "interno",
    "requerDestinatario": true,
    "pausarAntesDeSalvar": false,
    "criterioIA": "Casos que exigem intimação de testemunha(s) para termo de declaração preliminar (ex.: suicídio, morte a esclarecer, ausência de vítima sobrevivente ou relato indireto)."
  },
  "imagens": {
    "id": "imagens",
    "label": "Imagens",
    "optionLabel": "IMAGENS",
    "texto": "Favor solicitar as imagens do local dos fatos, para esclarecimentos das circunstâncias em que ocorreu o evento.",
    "fluxo": "interno",
    "requerDestinatario": true,
    "pausarAntesDeSalvar": false,
    "criterioIA": "Ocorrência em que há menção expressa a câmeras de monitoramento ou possibilidade clara de obtenção de imagens do local dos fatos para esclarecer a dinâmica."
  },
  "aguardar_outro_elemento": {
    "id": "aguardar_outro_elemento",
    "label": "Aguardar outro elemento",
    "optionLabel": "AGUARDAR OUTRO ELEMENTO",
    "texto": "Aguarde-se OUTRO ELEMENTO DE INFORMAÇÃO caracterizador de algum delito.\nPor ora, impossível estabelecer, quanto à vertente notícia-crime, alguma linha investigativa concreta e condizente com níveis mínimos de eficácia a serem exigidos modernamente para a válida (e racional) instauração de qualquer procedimento oficial de persecução criminal.\nSublinhe-se, in casu, o teor da declaração da vítima é no sentido da absoluta carência de substrato fático criminal razoável à indicação de materialidade e eventual autoria delitiva.\nPor oportuno, não custa lembrar que, segundo entendimento do próprio STF, a instauração regular de procedimento investigativo depende necessariamente de \"base empírica para tanto idônea e indicação plausível do fato delituoso a ser apurado\" (STF – Primeira Turma – Inq 3847 AgR/GO - Rel. Min. Dias Toffoli – j. em 07.04.2015 – Dje 108 de 05.06.2015 / STF – Primeira Turma – Pet 7354 AgR/DF - Rel. Min. Dias Toffoli – j. em 06.03.2018 – Dje 102 de 24.05.2018), o que inexiste no caso em questão.\nCom efeito, a vedação legal ao poder investigativo em situações dessa natureza decorre, ainda, de eventuais ilações no campo penal por abuso de autoridade (arts. 27 e 30 da Lei n. 13.869/2019). \nAssim, a pretensão da vítima reputa-se não plausível, conforme exposto acima, e caso não concorde com o indeferimento de instauração de inquérito policial é possível recurso para o chefe de Polícia, conforme o disposto no art. 5º, § 2º, do CPP (Do despacho que indeferir o requerimento de abertura de inquérito caberá recurso para o chefe de Polícia).",
    "fluxo": "interno",
    "requerDestinatario": false,
    "pausarAntesDeSalvar": false,
    "criterioIA": "Notícia-crime com relato vago e absoluta carência de substrato fático razoável para materialidade ou autoria, impossibilitando linha investigativa concreta."
  },
  "rel_invest_sem_autoria": {
    "id": "rel_invest_sem_autoria",
    "label": "Rel. Invest. s/ Autoria",
    "optionLabel": "REL. INVEST. S/ AUTORIA",
    "texto": "CONFORME RELATÓRIO DE INVESTIGAÇÃO, não foi possível identificar o autor do fato.\nEm que pese diligências prévias, em anexo, realizadas com o fito de angariar elementos mínimos à instauração de procedimento formal de apuração (inquérito policial) que não se apresentasse natimorto, sob o viés jurídico-penal e investigativo operacional, ausentes na espécie condições necessárias para tanto. Por ora, impossível estabelecer, quanto à vertente notícia-crime, alguma linha investigativa concreta e condizente com níveis mínimos de eficácia a serem exigidos modernamente para a válida (e racional) instauração de qualquer procedimento oficial de persecução criminal.\nSublinhe-se, in casu, conforme o teor do relatório de investigação, todas as diligências cabíveis foram adotadas, não sendo possível identificar o autor do fato, assim, no sentido da absoluta carência de substrato fático criminal razoável à indicação da autoria delitiva. Por oportuno, não custa lembrar que, segundo entendimento do próprio STF, a instauração regular de procedimento investigativo depende necessariamente de \"base empírica para tanto idônea e indicação plausível do fato delituoso a ser apurado\" (STF – Primeira Turma – Inq 3847 AgR/GO - Rel. Min. Dias Toffoli – j. em 07.04.2015 – Dje 108 de 05.06.2015 / STF – Primeira Turma – Pet 7354 AgR/DF - Rel. Min. Dias Toffoli – j. em 06.03.2018 – Dje 102 de 24.05.2018), o que inexiste no caso em questão.\nCom efeito, a vedação legal ao poder investigativo em situações dessa natureza decorre, ainda, de eventuais ilações no campo penal por abuso de autoridade (arts. 27 e 30 da Lei n. 13.869/2019).\nAssim, a pretensão da vítima reputa-se não plausível, conforme exposto acima, e caso não concorde com o indeferimento de instauração de inquérito policial é possível recurso para o chefe de Polícia, conforme o disposto no art. 5º, § 2º, do CPP (Do despacho que indeferir o requerimento de abertura de inquérito caberá recurso para o chefe de Polícia).\nAnte todo o exposto, arquive-se, por ora, a vertente notícia-crime, de forma que, havendo novos dados informativos, retorne para providências ulteriores, ou esta autoridade policial poderá proceder a novas pesquisas, se de outras provas tiver notícia.",
    "fluxo": "interno",
    "requerDestinatario": false,
    "pausarAntesDeSalvar": false,
    "criterioIA": "BO já acompanhado de relatório de investigação concluindo que todas as diligências cabíveis foram realizadas sem identificação da autoria delitiva."
  }
};

  var FATO_OPTION_ORDER = ["fato_atipico","vitima_nao_representar","pericia","dp_om_atribuicao","decidir_posteriormente","investigacao","estelionato","estelionato_insignificancia","queixa","jec_incondicionada","jec_condicionada","oitivas_preliminares","oitivas_preliminares_testemunha","desacordo_comercial","fraude","estelionato_atribuicao","conflito_visitacao","devolucao_veiculo","cnh_sem_perigo","instaurar_ip","imagens","aguardar_outro_elemento","rel_invest_sem_autoria"];

  var DETECTION_KEYWORDS = {
  "fato_atipico": [
    "fato atipico",
    "fato atípico",
    "acidente de trânsito (apenas danos materiais)",
    "acidente de transito (apenas danos materiais)"
  ],
  "vitima_nao_representar": [
    "vitima nao quer representar",
    "vítima não quer representar",
    "não exercer o direito de representação",
    "não deseja representar"
  ],
  "pericia": [
    "pericia",
    "perícia"
  ],
  "dp_om_atribuicao": [
    "dp om atribuicao",
    "dp com atribuicao",
    "dp com atribuição",
    "dp om atribuição"
  ],
  "decidir_posteriormente": [
    "decidir posteriormente",
    "deseja decidir posteriormente"
  ],
  "estelionato": [
    "estelionato"
  ],
  "estelionato_insignificancia": [
    "estelionato insignificancia",
    "estelionato insignificância",
    "estelionato bagatela",
    "estelionato - insignificancia",
    "estelionato - insignificância",
    "estelionato valor inexpressivo"
  ],
  "queixa": [
    "calunia",
    "calúnia",
    "difamacao",
    "difamação",
    "injuria",
    "injúria",
    "exercicio arbitrario das proprias razoes",
    "exercício arbitrário das próprias razões",
    "dano",
    "fraude a execucao",
    "fraude à execução",
    "alteracao de limites",
    "alteração de limites",
    "esbulho possessorio",
    "esbulho possessório",
    "introducao ou abandono de animais em propriedade alheia",
    "introdução ou abandono de animais em propriedade alheia"
  ],
  "jec_incondicionada": [
    "vias de fato",
    "perturbacao do sossego",
    "desobediencia",
    "resistencia",
    "desacato",
    "fuga do local do acidente",
    "violacao da suspensao",
    "dirigir sem habilitacao",
    "entregar veiculo a pessoa nao habilitada",
    "trafegar em velocidade incompativel",
    "fraude processual no transito"
  ],
  "jec_condicionada": [
    "ameaca",
    "ameaça",
    "perseguicao",
    "outras fraudes",
    "omissao de socorro",
    "lesao corporal leve",
    "lesão corporal leve",
    "lesao corporal culposa",
    "lesão corporal culposa",
    "violacao do segredo profissional",
    "violação do segredo profissional",
    "invasao de dispositivo informatico",
    "invasão de dispositivo informático",
    "furto de coisa comum",
    "perigo de contagio venereo",
    "perigo de contágio venéreo",
    "violacao de correspondencia",
    "violação de correspondência"
  ],
  "oitivas_preliminares": [
    "apropriacao indebita",
    "falsidade documental",
    "racismo"
  ],
  "investigacao": [
    "furto",
    "roubo"
  ],
  "desacordo_comercial": [
    "desacordo comercial"
  ],
  "fraude": [
    "fraude"
  ],
  "conflito_visitacao": [
    "visitação",
    "visita",
    "conflito de visitação"
  ],
  "devolucao_veiculo": [
    "devolução de veículo",
    "veículo"
  ],
  "estelionato_atribuicao": [
    "estelionato atribuição",
    "estelionato atribuicao",
    "estelionato competência",
    "estelionato competencia"
  ],
  "cnh_sem_perigo": [
    "309",
    "sem habilitação",
    "sem perigo de dano"
  ],
  "instaurar_ip": [],
  "oitivas_preliminares_testemunha": [
    "suicídio",
    "suicidio"
  ],
  "imagens": [],
  "aguardar_outro_elemento": [
    "outro elemento",
    "aguarde-se outro elemento",
    "caracterizador de algum delito",
    "carência de substrato fático"
  ],
  "rel_invest_sem_autoria": [
    "relatorio de investigacao",
    "relatório de investigação",
    "não foi possível identificar o autor",
    "sem autoria"
  ]
};

  var DETECTION_PRIORITY = [
  "fato_atipico",
  "vitima_nao_representar",
  "pericia",
  "dp_om_atribuicao",
  "decidir_posteriormente",
  "estelionato_insignificancia",
  "estelionato",
  "queixa",
  "jec_incondicionada",
  "jec_condicionada",
  "oitivas_preliminares",
  "investigacao",
  "desacordo_comercial",
  "fraude",
  "estelionato_atribuicao",
  "conflito_visitacao",
  "devolucao_veiculo",
  "cnh_sem_perigo",
  "instaurar_ip",
  "oitivas_preliminares_testemunha",
  "imagens",
  "aguardar_outro_elemento",
  "rel_invest_sem_autoria"
];

  function getDespachosMap() {
    var map = {};
    var keys = Object.keys(DESPACHOS_CATALOG);
    for (var i = 0; i < keys.length; i++) {
      var k = keys[i];
      map[k] = DESPACHOS_CATALOG[k].texto;
    }
    return map;
  }

  function getTipoLabelsMap() {
    var map = {};
    var keys = Object.keys(DESPACHOS_CATALOG);
    for (var i = 0; i < keys.length; i++) {
      var k = keys[i];
      map[k] = DESPACHOS_CATALOG[k].label;
    }
    return map;
  }

  function getFatoOptions() {
    return FATO_OPTION_ORDER
      .filter(function(id) { return !!DESPACHOS_CATALOG[id]; })
      .map(function(id) {
        return { value: id, label: DESPACHOS_CATALOG[id].optionLabel };
      });
  }

  function getDespachoMeta(id) {
    if (!id || !DESPACHOS_CATALOG[id]) return null;
    return DESPACHOS_CATALOG[id];
  }

  function hasDecidirPosteriormenteNoBO(texto) {
    if (!texto || typeof texto !== "string") return false;
    var norm = texto.normalize("NFC").replace(/\s+/g, " ");
    var idxOutras = norm.search(/outras\s+informa[cç][oõ]es\s*:?/i);
    if (idxOutras === -1) return false;
    var trecho = norm.slice(idxOutras);
    return /deseja\s+decidir\s+posteriormente\s+sobre\s+o\s+direito\s+de\s+representa[cç][aã]o\s+ou\s+queixa[\s\S]{0,350}?autor\s+do\s+fato\.?/i.test(trecho);
  }

  function extractBoNumberFromText(texto) {
    if (!texto || typeof texto !== "string") return "";
    var match = texto.match(/(?:boletim\s+de\s+ocorr[êe]ncia|b\.?o\.?|registro)[:\s#º°nN]*([0-9]{4,6}[\.\/][0-9]{4}[\.\/][0-9]{4,8}|[0-9]{1,8}[\/\-][0-9]{4}(?:-(?:BO|BOCOP|TC|[A-Z]+))?)/i)
      || texto.match(/([0-9]{5}\.[0-9]{4}\.[0-9]{7})/)
      || texto.match(/([0-9]{4,8}\/[0-9]{4}-(?:BO|BOCOP|TC))/i);
    return (match && match[1]) ? match[1].trim() : "";
  }

  function parseCustomRule(rawText, whenToUse) {
    if (!rawText || typeof rawText !== "string" || !rawText.trim()) return null;
    var trimmed = rawText.trim();
    var match = trimmed.match(/^\s*\(([^)]+)\)\s*([\s\S]*)$/);
    var extraWhen = (typeof whenToUse === "string") ? whenToUse.trim() : "";
    if (match) {
      var label = match[1].trim();
      var despacho = match[2].trim();
      return {
        label: label || "Personalizado",
        despacho: despacho || label,
        whenToUse: extraWhen
      };
    }
    return {
      label: trimmed.length > 25 ? trimmed.slice(0, 25).trim() + "..." : trimmed,
      despacho: trimmed,
      whenToUse: extraWhen
    };
  }

  function buildCatalogForAI(customRules) {
    var list = [];
    var keys = Object.keys(DESPACHOS_CATALOG);
    for (var i = 0; i < keys.length; i++) {
      var meta = DESPACHOS_CATALOG[keys[i]];
      list.push({
        codigo: meta.id,
        titulo: meta.label,
        fluxo: meta.fluxo,
        requerDestinatario: meta.requerDestinatario,
        isCustom: false,
        criterio: meta.criterioIA
      });
    }

    if (Array.isArray(customRules)) {
      for (var j = 0; j < customRules.length; j++) {
        var rule = customRules[j];
        if (!rule || !rule.rawText || !rule.rawText.trim()) continue;
        var parsed = parseCustomRule(rule.rawText, rule.whenToUse);
        if (!parsed) continue;
        var snippet = parsed.despacho.replace(/\s+/g, " ").trim();
        if (snippet.length > 160) snippet = snippet.slice(0, 157).trim() + "...";
        list.push({
          codigo: "custom_" + j,
          titulo: parsed.label,
          fluxo: "interno",
          requerDestinatario: !!(rule.policial && rule.policial.trim()),
          isCustom: true,
          criterio: parsed.whenToUse || ("Despacho personalizado: " + snippet)
        });
      }
    }

    return list;
  }

  function resolveExecutionProfile(tipo, rules, customRules) {
    var rulesArr = Array.isArray(rules) ? rules : [];
    var customArr = Array.isArray(customRules) ? customRules : [];

    if (tipo && String(tipo).indexOf("custom_") === 0) {
      var idx = parseInt(String(tipo).replace("custom_", ""), 10);
      var item = customArr[idx];
      if (item) {
        var parsed = parseCustomRule(item.rawText, item.whenToUse);
        var polCustom = (item.policial && item.policial.trim()) ? item.policial.trim().toUpperCase() : "";
        return {
          tipo: tipo,
          label: parsed ? parsed.label : "Personalizado",
          despacho: parsed ? parsed.despacho : (item.rawText || ""),
          fluxo: "interno",
          requerDestinatario: !!polCustom,
          pausarAntesDeSalvar: false,
          policial: polCustom,
          isCustom: true
        };
      }
    }

    var meta = getDespachoMeta(tipo);
    if (meta) {
      var matchedRule = null;
      for (var i = 0; i < rulesArr.length; i++) {
        if (rulesArr[i] && rulesArr[i].fato === tipo && rulesArr[i].policial && rulesArr[i].policial.trim()) {
          matchedRule = rulesArr[i];
          break;
        }
      }
      var pol = matchedRule ? matchedRule.policial.trim().toUpperCase() : "";
      return {
        tipo: meta.id,
        label: meta.label,
        despacho: meta.texto,
        fluxo: meta.fluxo,
        requerDestinatario: meta.requerDestinatario,
        pausarAntesDeSalvar: meta.pausarAntesDeSalvar,
        policial: meta.requerDestinatario ? pol : "",
        isCustom: false
      };
    }

    return {
      tipo: tipo || "",
      label: tipo || "Despacho",
      despacho: "",
      fluxo: "interno",
      requerDestinatario: false,
      pausarAntesDeSalvar: false,
      policial: "",
      isCustom: false
    };
  }

  return {
    DESPACHOS_CATALOG: DESPACHOS_CATALOG,
    DETECTION_KEYWORDS: DETECTION_KEYWORDS,
    DETECTION_PRIORITY: DETECTION_PRIORITY,
    getDespachosMap: getDespachosMap,
    getTipoLabelsMap: getTipoLabelsMap,
    getFatoOptions: getFatoOptions,
    getDespachoMeta: getDespachoMeta,
    hasDecidirPosteriormenteNoBO: hasDecidirPosteriormenteNoBO,
    extractBoNumberFromText: extractBoNumberFromText,
    parseCustomRule: parseCustomRule,
    buildCatalogForAI: buildCatalogForAI,
    resolveExecutionProfile: resolveExecutionProfile
  };
}));

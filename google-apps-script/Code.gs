/**
 * Webhook Netlify Forms -> Google Sheets.
 * Configure SPREADSHEET_ID e WEBHOOK_TOKEN em Project Settings > Script properties.
 * Não coloque esses valores neste arquivo.
 */

const SHEET_NAME = 'Simulacoes';
const VALID_STATES = ['AC','AL','AP','AM','BA','CE','DF','ES','GO','MA','MT','MS','MG','PA','PB','PR','PE','PI','RJ','RN','RS','RO','RR','SC','SP','SE','TO'];

const HEADERS = [
  'Recebido em',
  'Data/hora da simulação',
  'Simulation ID',
  'Nome',
  'WhatsApp',
  'Estado',
  'Cidade',
  'Valor da conta',
  'Tipo de imóvel',
  'Situação do imóvel',
  'Tipo de ligação',
  'Percentual de economia',
  'Economia mensal',
  'Economia anual',
  'Período da projeção',
  'Economia de longo prazo',
  'URL da página',
  'Referrer',
  'UTM source',
  'UTM medium',
  'UTM campaign',
  'UTM term',
  'UTM content'
];

function doGet() {
  return jsonResponse_({ ok: true, service: 'Alpha Energia Solar - Google Sheets webhook' });
}

function doPost(e) {
  const properties = PropertiesService.getScriptProperties();
  const spreadsheetId = properties.getProperty('SPREADSHEET_ID');
  const expectedToken = properties.getProperty('WEBHOOK_TOKEN');
  const receivedToken = e && e.parameter ? e.parameter.token : '';

  if (!spreadsheetId || !expectedToken) {
    return jsonResponse_({ ok: false, error: 'Configuração do script incompleta.' });
  }

  if (!receivedToken || receivedToken !== expectedToken) {
    return jsonResponse_({ ok: false, error: 'Acesso não autorizado.' });
  }

  try {
    const payload = parsePayload_(e);
    const data = validatePayload_(payload.data || payload);
    const simulationId = data.simulation_id;

    const lock = LockService.getScriptLock();
    lock.waitLock(10000);

    try {
      const spreadsheet = SpreadsheetApp.openById(spreadsheetId);
      let sheet = spreadsheet.getSheetByName(SHEET_NAME);
      if (!sheet) sheet = spreadsheet.insertSheet(SHEET_NAME);

      if (sheet.getLastRow() === 0) {
        sheet.appendRow(HEADERS);
        sheet.setFrozenRows(1);
        sheet.getRange(1, 1, 1, HEADERS.length).setFontWeight('bold');
      }

      if (isDuplicate_(sheet, simulationId)) {
        return jsonResponse_({ ok: true, duplicate: true, simulation_id: simulationId });
      }

      sheet.appendRow([
        new Date(),
        safeCell_(data.data_hora),
        simulationId,
        safeCell_(data.nome),
        safeCell_(data.whatsapp),
        safeCell_(data.estado),
        safeCell_(data.cidade),
        numberCell_(data.valor_conta),
        safeCell_(data.tipo_imovel),
        safeCell_(data.situacao_imovel),
        safeCell_(data.tipo_ligacao),
        numberCell_(data.percentual_economia),
        numberCell_(data.economia_mensal),
        numberCell_(data.economia_anual),
        numberCell_(data.periodo_projecao_anos),
        numberCell_(data.economia_longo_prazo),
        safeCell_(data.pagina_url),
        safeCell_(data.referrer),
        safeCell_(data.utm_source),
        safeCell_(data.utm_medium),
        safeCell_(data.utm_campaign),
        safeCell_(data.utm_term),
        safeCell_(data.utm_content)
      ]);

      return jsonResponse_({ ok: true, simulation_id: simulationId });
    } finally {
      lock.releaseLock();
    }
  } catch (error) {
    console.error(error);
    return jsonResponse_({ ok: false, error: String(error.message || error) });
  }
}

function parsePayload_(e) {
  const raw = e && e.postData ? e.postData.contents : '';
  if (raw) {
    try {
      return JSON.parse(raw);
    } catch (error) {
      // Alguns serviços enviam application/x-www-form-urlencoded.
    }
  }
  return e && e.parameter ? e.parameter : {};
}

/**
 * Não confia nos valores recebidos do navegador. Limita textos, valida opções e
 * recalcula as economias antes de gravar para proteger a integridade da planilha.
 */
function validatePayload_(input) {
  if (!input || typeof input !== 'object') throw new Error('Payload inválido.');

  const simulationId = requiredText_(input.simulation_id, 100, 'simulation_id');
  if (!/^[A-Za-z0-9-]{10,100}$/.test(simulationId)) throw new Error('simulation_id inválido.');

  const nome = requiredText_(input.nome, 120, 'nome');
  if ((nome.match(/[A-Za-zÀ-ÿ]/g) || []).length < 2) throw new Error('Nome inválido.');

  const whatsapp = requiredText_(input.whatsapp, 13, 'whatsapp').replace(/\D/g, '');
  if (!/^55[1-9]{2}(?:9\d{8}|\d{8})$/.test(whatsapp)) throw new Error('WhatsApp inválido.');

  const estado = enumText_(input.estado, VALID_STATES, 'estado');
  const cidade = requiredText_(input.cidade, 120, 'cidade');
  const valorConta = boundedNumber_(input.valor_conta, 0.01, 10000000, 'valor_conta');
  const tipoImovel = enumText_(input.tipo_imovel, ['residencial','comercial','rural','industrial'], 'tipo_imovel');
  const situacaoImovel = enumText_(input.situacao_imovel, ['proprio','alugado'], 'situacao_imovel');
  const tipoLigacao = optionalEnumText_(input.tipo_ligacao, ['monofasica','bifasica','trifasica','nao-sei'], 'tipo_ligacao');
  const percentual = boundedNumber_(input.percentual_economia, 0, 100, 'percentual_economia');
  const periodo = boundedNumber_(input.periodo_projecao_anos, 1, 50, 'periodo_projecao_anos');
  const economiaMensal = roundMoney_(valorConta * percentual / 100);
  const economiaAnual = roundMoney_(economiaMensal * 12);
  const economiaLongoPrazo = roundMoney_(economiaAnual * periodo);

  return {
    simulation_id: simulationId,
    nome: nome,
    whatsapp: whatsapp,
    estado: estado,
    cidade: cidade,
    valor_conta: valorConta,
    tipo_imovel: tipoImovel,
    situacao_imovel: situacaoImovel,
    tipo_ligacao: tipoLigacao,
    percentual_economia: percentual,
    economia_mensal: economiaMensal,
    economia_anual: economiaAnual,
    periodo_projecao_anos: periodo,
    economia_longo_prazo: economiaLongoPrazo,
    data_hora: optionalText_(input.data_hora, 40),
    pagina_url: optionalText_(input.pagina_url, 2048),
    referrer: optionalText_(input.referrer, 2048),
    utm_source: optionalText_(input.utm_source, 200),
    utm_medium: optionalText_(input.utm_medium, 200),
    utm_campaign: optionalText_(input.utm_campaign, 200),
    utm_term: optionalText_(input.utm_term, 200),
    utm_content: optionalText_(input.utm_content, 200)
  };
}

function requiredText_(value, maxLength, field) {
  const text = String(value === undefined || value === null ? '' : value).trim();
  if (!text || text.length > maxLength) throw new Error(field + ' inválido.');
  return text;
}

function optionalText_(value, maxLength) {
  return String(value === undefined || value === null ? '' : value).trim().slice(0, maxLength);
}

function enumText_(value, allowed, field) {
  const text = String(value || '');
  if (allowed.indexOf(text) === -1) throw new Error(field + ' inválido.');
  return text;
}

function optionalEnumText_(value, allowed, field) {
  const text = String(value || '');
  if (!text) return '';
  return enumText_(text, allowed, field);
}

function boundedNumber_(value, min, max, field) {
  const number = Number(String(value).replace(',', '.'));
  if (!Number.isFinite(number) || number < min || number > max) throw new Error(field + ' inválido.');
  return number;
}

function roundMoney_(value) {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function isDuplicate_(sheet, simulationId) {
  if (sheet.getLastRow() < 2) return false;
  return sheet
    .getRange(2, 3, sheet.getLastRow() - 1, 1)
    .createTextFinder(simulationId)
    .matchEntireCell(true)
    .findNext() !== null;
}

function safeCell_(value) {
  if (value === undefined || value === null) return '';
  const text = String(value).trim();
  return /^[=+\-@]/.test(text) ? "'" + text : text;
}

function numberCell_(value) {
  if (value === undefined || value === null || value === '') return '';
  const number = Number(String(value).replace(',', '.'));
  return Number.isFinite(number) ? number : safeCell_(value);
}

function jsonResponse_(payload) {
  return ContentService
    .createTextOutput(JSON.stringify(payload))
    .setMimeType(ContentService.MimeType.JSON);
}

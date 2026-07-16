/**
 * Webhook Netlify Forms -> Google Sheets.
 * Configure SPREADSHEET_ID e WEBHOOK_TOKEN em Project Settings > Script properties.
 * Não coloque esses valores neste arquivo.
 */

const SHEET_NAME = 'Simulacoes';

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
    const data = payload.data || payload;
    const simulationId = safeCell_(data.simulation_id || '');

    if (!simulationId) {
      return jsonResponse_({ ok: false, error: 'simulation_id ausente.' });
    }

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

const MAX_ATTEMPTS = 3;
const REQUEST_TIMEOUT_MS = 5_000;

function env(name) {
  return globalThis.Netlify?.env?.get(name) || process.env[name] || "";
}

function googleEndpoint() {
  const webhookUrl = env("GOOGLE_SHEETS_WEBHOOK_URL");
  const webhookToken = env("GOOGLE_SHEETS_WEBHOOK_TOKEN");
  if (!webhookUrl || !webhookToken) throw new Error("Variáveis do Google Sheets ausentes.");

  const target = new URL(webhookUrl);
  if (target.protocol !== "https:" || target.hostname !== "script.google.com" || !target.pathname.endsWith("/exec")) {
    throw new Error("GOOGLE_SHEETS_WEBHOOK_URL inválida.");
  }
  target.searchParams.set("token", webhookToken);
  return target;
}

function isCompletedSimulation(data) {
  return Boolean(
    data &&
    data.simulation_id &&
    data.valor_conta &&
    data.economia_mensal &&
    String(data.simulation_id).length <= 100
  );
}

async function wait(milliseconds) {
  await new Promise((resolve) => setTimeout(resolve, milliseconds));
}

async function sendToGoogleSheets(data) {
  const target = googleEndpoint();
  const body = JSON.stringify({ data });
  let lastError;

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
    try {
      const upstream = await fetch(target, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body,
        redirect: "follow",
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS)
      });

      if (!upstream.ok) throw new Error(`Google respondeu com status ${upstream.status}.`);
      const result = await upstream.json().catch(() => null);
      if (!result || result.ok !== true) throw new Error("Google rejeitou a simulação.");
      return;
    } catch (error) {
      lastError = error;
      if (attempt < MAX_ATTEMPTS) await wait(250 * (2 ** (attempt - 1)));
    }
  }

  throw lastError || new Error("Falha ao sincronizar com o Google Sheets.");
}

export default {
  async formSubmitted(event) {
    const data = event?.data;
    if (!isCompletedSimulation(data)) return;

    try {
      await sendToGoogleSheets(data);
      console.log(`Simulação ${String(data.simulation_id).slice(0, 100)} sincronizada.`);
    } catch (error) {
      console.error(`Falha ao sincronizar simulação: ${error?.message || "erro desconhecido"}`);
      throw error;
    }
  }
};

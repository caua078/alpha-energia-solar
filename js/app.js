(function () {
  "use strict";

  const config = window.ALPHA_CONFIG;
  if (!config) {
    console.error("Configuração da página não encontrada.");
    return;
  }

  const $ = (selector, scope = document) => scope.querySelector(selector);
  const $$ = (selector, scope = document) => Array.from(scope.querySelectorAll(selector));
  const form = $("#solar-form");
  const live = $("#form-live");
  const currency = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
  const percentage = Math.max(0, Math.min(100, Number(config.estimatedSavingPercentage))) / 100;
  const utmKeys = ["utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content"];
  let currentStep = 1;
  let billValue = 0;
  let simulationId = "";
  let calculating = false;
  let citiesRequest = null;
  const citiesCache = new Map();

  function limitText(value, maxLength) {
    return String(value || "").trim().slice(0, maxLength);
  }

  function applyConfig() {
    if (/^#[0-9a-f]{6}$/i.test(config.colors.primary)) document.documentElement.style.setProperty("--primary", config.colors.primary);
    if (/^#[0-9a-f]{6}$/i.test(config.colors.secondary)) document.documentElement.style.setProperty("--secondary", config.colors.secondary);
    $$('[data-company-name]').forEach((el) => { el.textContent = config.companyName; });
    $$('[data-region]').forEach((el) => { el.textContent = config.region; });
    $("[data-headline]").textContent = config.texts.headline;
    $("[data-subheadline]").textContent = config.texts.subheadline;
    document.title = `Simulador de economia | ${config.companyName}`;
  }

  function createSimulationId() {
    if (window.crypto && typeof window.crypto.randomUUID === "function") return window.crypto.randomUUID();
    return `sim-${Date.now()}-${Math.random().toString(16).slice(2)}-${Math.random().toString(16).slice(2)}`;
  }

  function normalizePhone(value) {
    let digits = value.replace(/\D/g, "");
    if (digits.startsWith("55") && digits.length >= 12) digits = digits.slice(2);
    return /^([1-9]{2})(9?\d{8})$/.test(digits) ? `55${digits}` : "";
  }

  function maskPhone(value) {
    const digits = value.replace(/\D/g, "").replace(/^55(?=\d{10,11}$)/, "").slice(0, 11);
    if (digits.length <= 2) return digits.replace(/^(\d{0,2})/, "($1");
    if (digits.length <= 6) return digits.replace(/^(\d{2})(\d+)/, "($1) $2");
    if (digits.length <= 10) return digits.replace(/^(\d{2})(\d{4})(\d+)/, "($1) $2-$3");
    return digits.replace(/^(\d{2})(\d{5})(\d+)/, "($1) $2-$3");
  }

  function parseMoneyInput(value) {
    const digits = value.replace(/\D/g, "");
    return digits ? Number(digits) / 100 : 0;
  }

  function maskMoney(value) {
    const numeric = parseMoneyInput(value);
    return numeric ? numeric.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : "";
  }

  function setError(input, message) {
    const field = input.closest(".field");
    input.setAttribute("aria-invalid", "true");
    field.classList.add("has-error");
    const error = $(".field-error", field);
    error.textContent = message;
    input.setAttribute("aria-describedby", error.id);
  }

  function clearError(input) {
    const field = input.closest(".field");
    if (!field) return;
    input.removeAttribute("aria-invalid");
    input.removeAttribute("aria-describedby");
    field.classList.remove("has-error");
    const error = $(".field-error", field);
    if (error) error.textContent = "";
  }

  function validateStepOne() {
    const name = $("#full-name");
    const phone = $("#whatsapp");
    const state = $("#state");
    const city = $("#city");
    let valid = true;
    const letterCount = (name.value.match(/\p{L}/gu) || []).length;
    if (letterCount < 2) { setError(name, "Informe um nome com pelo menos duas letras."); valid = false; }
    if (!normalizePhone(phone.value)) { setError(phone, "Informe um WhatsApp brasileiro com DDD."); valid = false; }
    if (!state.value) { setError(state, "Selecione o estado onde você mora."); valid = false; }
    if (!city.value) { setError(city, city.disabled && state.value ? "Aguarde o carregamento das cidades." : "Selecione sua cidade."); valid = false; }
    if (!valid) focusFirstError();
    return valid;
  }

  function validateStepTwo() {
    const bill = $("#energy-bill");
    const property = $("#property-type");
    const status = $("#property-status");
    let valid = true;
    billValue = parseMoneyInput(bill.value);
    if (billValue < Number(config.minimumBill)) { setError(bill, "Informe um valor de conta maior que zero."); valid = false; }
    if (!property.value) { setError(property, "Selecione o tipo de imóvel."); valid = false; }
    if (!status.value) { setError(status, "Informe se o imóvel é próprio ou alugado."); valid = false; }
    if (!valid) focusFirstError();
    return valid;
  }

  function focusFirstError() {
    const first = $("[aria-invalid='true']:not(:disabled)", form);
    if (first) first.focus();
    live.textContent = "Revise os campos destacados antes de continuar.";
  }

  function goToStep(step) {
    currentStep = step;
    $$(".form-step").forEach((panel) => panel.classList.toggle("is-active", Number(panel.dataset.step) === step));
    $("#step-count").textContent = `${step} de 3`;
    $("#progress").dataset.step = String(step);
    live.textContent = `Etapa ${step} de 3.`;
    const active = $(`.form-step[data-step='${step}']`);
    const target = $("input, select, a, button", active);
    if (target) window.setTimeout(() => target.focus({ preventScroll: true }), 80);
    if (window.innerWidth < 768) $("#simulador").scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function buttonLoading(button, loading, text) {
    button.disabled = loading;
    button.classList.toggle("is-loading", loading);
    const label = $("span", button);
    if (!button.dataset.label) button.dataset.label = label.textContent;
    label.textContent = loading ? text : button.dataset.label;
  }

  function trackingData() {
    const params = new URLSearchParams(window.location.search);
    const data = {
      data_hora: new Date().toISOString(),
      pagina_url: limitText(window.location.href, 2048),
      referrer: limitText(document.referrer || "direto", 2048)
    };
    utmKeys.forEach((key) => { data[key] = limitText(params.get(key), 200); });
    return data;
  }

  async function submitNetlify(formName, data) {
    const payload = new URLSearchParams({ "form-name": formName, ...data });
    const response = await fetch("/", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: payload.toString() });
    if (!response.ok) throw new Error(`Netlify Forms respondeu com status ${response.status}`);
  }

  function setCityOptions(cities) {
    const city = $("#city");
    const fragment = document.createDocumentFragment();
    const placeholder = document.createElement("option");
    placeholder.value = "";
    placeholder.textContent = "Selecione sua cidade";
    fragment.appendChild(placeholder);
    cities.forEach((name) => {
      const option = document.createElement("option");
      option.value = name;
      option.textContent = name;
      fragment.appendChild(option);
    });
    city.replaceChildren(fragment);
    city.disabled = false;
    city.removeAttribute("aria-busy");
  }

  async function loadCities(stateCode) {
    const city = $("#city");
    if (citiesRequest) citiesRequest.abort();
    clearError(city);
    city.disabled = true;
    city.setAttribute("aria-busy", "true");
    city.replaceChildren(new Option(stateCode ? "Carregando cidades…" : "Selecione primeiro o estado", ""));
    if (!stateCode) {
      city.removeAttribute("aria-busy");
      return;
    }
    if (citiesCache.has(stateCode)) {
      setCityOptions(citiesCache.get(stateCode));
      return;
    }

    const request = new AbortController();
    citiesRequest = request;
    try {
      const endpoint = `${config.locationsApiBase}/estados/${encodeURIComponent(stateCode)}/municipios?orderBy=nome`;
      const response = await fetch(endpoint, { signal: request.signal });
      if (!response.ok) throw new Error(`API de localidades respondeu com status ${response.status}`);
      const records = await response.json();
      const cities = records.map((record) => record.nome).filter(Boolean);
      if (!cities.length) throw new Error("A API de localidades não retornou cidades.");
      citiesCache.set(stateCode, cities);
      setCityOptions(cities);
      live.textContent = `${cities.length} cidades disponíveis para o estado selecionado.`;
    } catch (error) {
      if (error.name === "AbortError") return;
      console.error("Falha ao carregar cidades:", error);
      city.replaceChildren(new Option("Não foi possível carregar as cidades", ""));
      city.removeAttribute("aria-busy");
      setError(city, "Não foi possível carregar as cidades. Selecione o estado novamente para tentar.");
    } finally {
      if (citiesRequest === request) citiesRequest = null;
    }
  }

  function stepOneData() {
    return {
      simulation_id: simulationId,
      nome: limitText($("#full-name").value, 120),
      whatsapp: normalizePhone($("#whatsapp").value),
      estado: $("#state").value,
      cidade: $("#city").value
    };
  }

  async function handleStepOne() {
    if (!validateStepOne()) return;
    const button = $("#step-one-submit");
    if (button.disabled) return;
    buttonLoading(button, true, "Salvando...");
    if (!simulationId) simulationId = createSimulationId();
    const data = { ...stepOneData(), ...trackingData() };
    try { sessionStorage.setItem("alpha_simulation", JSON.stringify(data)); } catch (error) { console.warn("Não foi possível usar sessionStorage.", error); }
    submitNetlify("lead-iniciado", data).catch((error) => console.error("Falha ao registrar lead-iniciado:", error));
    goToStep(2);
    buttonLoading(button, false);
  }

  async function handleCalculation() {
    if (calculating || !validateStepTwo()) return;
    calculating = true;
    const button = $("#calculate-submit");
    buttonLoading(button, true, "Calculando...");

    const monthly = billValue * percentage;
    const annual = monthly * 12;
    const longTerm = annual * Number(config.projectionYears);
    $("#current-bill").textContent = currency.format(billValue);
    $("#monthly-saving").textContent = currency.format(monthly);
    $("#annual-saving").textContent = currency.format(annual);
    $("#long-term-saving").textContent = currency.format(longTerm);
    $("#saving-percentage").textContent = `${percentage * 100}%`;
    $("#long-term-label").textContent = `Projeção em ${config.projectionYears} anos`;

    const first = stepOneData();
    const fullData = {
      ...first,
      valor_conta: billValue.toFixed(2),
      tipo_imovel: $("#property-type").value,
      situacao_imovel: $("#property-status").value,
      tipo_ligacao: $("#connection-type").value,
      percentual_economia: String(percentage * 100),
      economia_mensal: monthly.toFixed(2),
      economia_anual: annual.toFixed(2),
      periodo_projecao_anos: String(config.projectionYears),
      economia_longo_prazo: longTerm.toFixed(2),
      ...trackingData()
    };

    const message = `Olá! Meu nome é ${first.nome}. Fiz uma simulação de energia solar pelo site. Minha conta média é de ${currency.format(billValue)}. A economia mensal estimada apresentada foi de ${currency.format(monthly)}. Gostaria de receber uma análise completa.`;
    $("#whatsapp-link").href = `https://wa.me/${config.whatsapp.replace(/\D/g, "")}?text=${encodeURIComponent(message)}`;
    goToStep(3);
    buttonLoading(button, false);
    calculating = false;

    const status = $("#submission-status");
    status.textContent = "Salvando sua simulação…";
    try { sessionStorage.removeItem("alpha_simulation"); } catch (error) { console.warn("Não foi possível limpar o sessionStorage.", error); }
    try {
      await submitNetlify("simulacao-concluida", fullData);
      status.textContent = "Simulação registrada com segurança.";
    } catch (error) {
      console.error("Falha ao registrar simulacao-concluida:", error);
      status.textContent = "Seu resultado está pronto. Se desejar, fale conosco pelo WhatsApp.";
    }
  }

  function restart() {
    form.reset();
    billValue = 0;
    simulationId = "";
    $$(".field").forEach((field) => field.classList.remove("has-error"));
    $$(".field-error").forEach((error) => { error.textContent = ""; });
    $$("[aria-invalid]").forEach((input) => input.removeAttribute("aria-invalid"));
    $("#submission-status").textContent = "";
    try { sessionStorage.removeItem("alpha_simulation"); } catch (error) { console.warn(error); }
    goToStep(1);
  }

  applyConfig();
  $("#whatsapp").addEventListener("input", (event) => { event.target.value = maskPhone(event.target.value); if (normalizePhone(event.target.value)) clearError(event.target); });
  $("#energy-bill").addEventListener("input", (event) => { event.target.value = maskMoney(event.target.value); if (parseMoneyInput(event.target.value) > 0) clearError(event.target); });
  $("#state").addEventListener("change", (event) => { clearError(event.target); loadCities(event.target.value); });
  $$("input:not(#whatsapp):not(#energy-bill), select", form).forEach((input) => input.addEventListener(input.tagName === "SELECT" ? "change" : "input", () => clearError(input)));
  $("#step-one-submit").addEventListener("click", handleStepOne);
  $("#calculate-submit").addEventListener("click", handleCalculation);
  $("[data-back]").addEventListener("click", () => goToStep(1));
  $("#restart").addEventListener("click", restart);
  form.addEventListener("submit", (event) => event.preventDefault());
  form.addEventListener("keydown", (event) => {
    if (event.key !== "Enter" || event.target.tagName === "BUTTON") return;
    event.preventDefault();
    if (currentStep === 1) handleStepOne();
    if (currentStep === 2) handleCalculation();
  });
})();

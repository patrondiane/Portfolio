// Analyse Boursière Quantitative
// Utilise l'API gratuite Twelve Data (https://twelvedata.com) directement depuis le navigateur.
// Chaque visiteur utilise sa propre clé API (obtenue gratuitement sur twelvedata.com/apikey).

const form = document.getElementById("analyzeForm");
const loadingState = document.getElementById("loadingState");
const errorState = document.getElementById("errorState");
const errorMessage = document.getElementById("errorMessage");
const results = document.getElementById("results");

let priceChartInstance = null;

form.addEventListener("submit", async (e) => {
  e.preventDefault();

  const name = document.getElementById("userName").value.trim();
  const ticker = document.getElementById("ticker").value.trim().toUpperCase();
  const period = document.getElementById("period").value;
  const apiKey = document.getElementById("apiKey").value.trim();

  if (!name || !ticker || !apiKey) return;

  showLoading();

  try {
    const [quote, series] = await Promise.all([
      fetchQuote(ticker, apiKey),
      fetchTimeSeries(ticker, apiKey, period)
    ]);

    const stats = computeStats(series);
    renderResults({ name, ticker, quote, series, stats });
  } catch (err) {
    showError(err.message || "Impossible de récupérer les données. Vérifie le ticker et ta clé API.");
  }
});

async function fetchQuote(ticker, apiKey) {
  const url = `https://api.twelvedata.com/quote?symbol=${encodeURIComponent(ticker)}&apikey=${encodeURIComponent(apiKey)}`;
  const res = await fetch(url);
  const data = await res.json();
  if (data.status === "error" || data.code) {
    throw new Error(data.message || "Ticker introuvable ou clé API invalide.");
  }
  return data;
}

async function fetchTimeSeries(ticker, apiKey, outputsize) {
  const url = `https://api.twelvedata.com/time_series?symbol=${encodeURIComponent(ticker)}&interval=1day&outputsize=${outputsize}&apikey=${encodeURIComponent(apiKey)}`;
  const res = await fetch(url);
  const data = await res.json();
  if (data.status === "error" || !data.values) {
    throw new Error(data.message || "Impossible de récupérer l'historique des prix.");
  }
  // Twelve Data renvoie les valeurs du plus récent au plus ancien : on remet dans l'ordre chronologique
  return data.values.slice().reverse().map(v => ({
    date: v.datetime,
    close: parseFloat(v.close),
    high: parseFloat(v.high),
    low: parseFloat(v.low)
  }));
}

function computeStats(series) {
  const closes = series.map(v => v.close);
  const first = closes[0];
  const last = closes[closes.length - 1];

  const dailyReturns = [];
  for (let i = 1; i < closes.length; i++) {
    dailyReturns.push((closes[i] - closes[i - 1]) / closes[i - 1]);
  }

  const avgDailyReturn = dailyReturns.reduce((a, b) => a + b, 0) / dailyReturns.length;
  const variance = dailyReturns.reduce((sum, r) => sum + Math.pow(r - avgDailyReturn, 2), 0) / dailyReturns.length;
  const dailyVolatility = Math.sqrt(variance);
  const annualizedVolatility = dailyVolatility * Math.sqrt(252);

  const totalReturn = (last - first) / first;

  let maxPoint = series[0];
  let minPoint = series[0];
  series.forEach(v => {
    if (v.high > maxPoint.high) maxPoint = v;
    if (v.low < minPoint.low) minPoint = v;
  });

  return {
    totalReturn,
    avgDailyReturn,
    annualizedVolatility,
    maxPoint,
    minPoint
  };
}

function renderResults({ name, ticker, quote, series, stats }) {
  document.getElementById("greeting").textContent = `Bonjour ${name}, voici l'analyse de ${ticker}`;

  const price = parseFloat(quote.close);
  const change = parseFloat(quote.percent_change);
  const priceValueEl = document.getElementById("priceValue");
  const priceChangeEl = document.getElementById("priceChange");

  priceValueEl.textContent = formatCurrency(price);
  priceChangeEl.textContent = `${change >= 0 ? "+" : ""}${change.toFixed(2)}% aujourd'hui`;
  priceChangeEl.className = "price-change " + (change >= 0 ? "positive" : "negative");

  document.getElementById("tickerName").textContent = quote.name ? `${quote.name} (${quote.symbol})` : quote.symbol;

  document.getElementById("statTotalReturn").textContent = formatPercent(stats.totalReturn);
  document.getElementById("statTotalReturn").style.color = stats.totalReturn >= 0 ? "#1a8a4a" : "#d13438";

  document.getElementById("statAvgReturn").textContent = formatPercent(stats.avgDailyReturn);

  document.getElementById("statVolatility").textContent = formatPercent(stats.annualizedVolatility);

  document.getElementById("statMinMax").textContent =
    `${formatCurrency(stats.maxPoint.high)} / ${formatCurrency(stats.minPoint.low)}`;

  renderChart(series, ticker);

  loadingState.classList.add("hidden");
  errorState.classList.add("hidden");
  results.classList.remove("hidden");
}

function renderChart(series, ticker) {
  const ctx = document.getElementById("priceChart").getContext("2d");
  const labels = series.map(v => v.date);
  const data = series.map(v => v.close);

  if (priceChartInstance) {
    priceChartInstance.destroy();
  }

  priceChartInstance = new Chart(ctx, {
    type: "line",
    data: {
      labels,
      datasets: [{
        label: `Cours de clôture — ${ticker}`,
        data,
        borderColor: "#7f00ff",
        backgroundColor: "rgba(127, 0, 255, 0.08)",
        borderWidth: 2,
        pointRadius: 0,
        fill: true,
        tension: 0.25
      }]
    },
    options: {
      responsive: true,
      plugins: {
        legend: { display: false }
      },
      scales: {
        x: {
          ticks: { maxTicksLimit: 8, color: "#3d535f" },
          grid: { display: false }
        },
        y: {
          ticks: { color: "#3d535f" },
          grid: { color: "rgba(61, 83, 95, 0.08)" }
        }
      }
    }
  });
}

function formatCurrency(value) {
  return new Intl.NumberFormat("fr-FR", { style: "currency", currency: "USD" }).format(value);
}

function formatPercent(value) {
  const pct = value * 100;
  return `${pct >= 0 ? "+" : ""}${pct.toFixed(2)}%`;
}

function showLoading() {
  errorState.classList.add("hidden");
  results.classList.add("hidden");
  loadingState.classList.remove("hidden");
}

function showError(message) {
  loadingState.classList.add("hidden");
  results.classList.add("hidden");
  errorMessage.textContent = message;
  errorState.classList.remove("hidden");
}
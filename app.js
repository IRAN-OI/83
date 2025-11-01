/* eslint-disable no-undef */
(() => {
    "use strict";

    const DATE_OPTIONS = new Intl.DateTimeFormat("fa-IR", {
        year: "numeric",
        month: "2-digit",
        day: "2-digit"
    });

    const NUMBER_FORMATTER = new Intl.NumberFormat("fa-IR", {
        maximumFractionDigits: 0
    });

    const DECIMAL_FORMATTER = new Intl.NumberFormat("fa-IR", {
        minimumFractionDigits: 3,
        maximumFractionDigits: 3
    });

    const DEFAULT_DATES = [
        "14040726",
        "14040727",
        "14040728",
        "14040729",
        "14040730",
        "14040803",
        "14040804",
        "14040805",
        "14040806"
    ];

    const MARKET_RANGE_DEFAULT = 7;
    const MA_PERIOD_DEFAULT = 2;
    const TOP_SYMBOL_LIMIT = 10;
    const MIN_VOLUME_RATIO = 0.6;

    class MarketOIAnalysis {
        constructor() {
            this.data = {};
            this.dates = [...DEFAULT_DATES];
            this.marketOI = {};
            this.lastSuccessfulDate = null;
            this.chart = null;
            this.currentRange = MARKET_RANGE_DEFAULT;
        }

        async init() {
            try {
                await this.loadAllData();
                this.calculateMarketOI();
                this.renderChart();
                this.updateStats();
                this.setupRangeControls();
                this.setupTooltip();
            } catch (error) {
                console.error("خطا در اجرای برنامه:", error);
                this.displayError("marketChart", "در بارگذاری داده‌های بازار خطا رخ داد.");
            }
        }

        async loadAllData() {
            for (const date of this.dates) {
                try {
                    const response = await fetch(`processed_data_${date}.json`);
                    if (!response.ok) {
                        throw new Error(`HTTP error! status: ${response.status}`);
                    }

                    const json = await response.json();
                    this.data[date] = json;
                    this.lastSuccessfulDate = date;
                    console.log(`✅ ${date}: ${json.length} نماد بارگذاری شد`);
                } catch (error) {
                    console.error(`❌ خطا در بارگذاری ${date}:`, error);
                }
            }

            if (!this.lastSuccessfulDate) {
                throw new Error("هیچ فایل داده‌ای با موفقیت خوانده نشد.");
            }
        }

        calculateMarketOI() {
            const validDates = [];

            for (const date of this.dates) {
                const records = this.data[date];
                if (!records || !records.length) {
                    continue;
                }

                const filtered = records.filter(item => {
                    const volume7 = Number(item.volume_7days) || 0;
                    const monthly = Number(item.monthly_volume) || 0;
                    return monthly > 0 && volume7 >= MIN_VOLUME_RATIO * monthly;
                });

                if (!filtered.length) {
                    continue;
                }

                let totalWeight = 0;
                let totalBuy = 0;
                let totalSell = 0;

                for (const item of filtered) {
                    const weight = Number(item.volume_7days) || 0;
                    if (weight <= 0) continue;

                    const buyRatio = Number(item.buy_ratio) || 0;
                    const sellRatio = Number(item.sell_ratio) || 0;

                    const buyOI = buyRatio < 1
                        ? (1 - buyRatio) * weight
                        : -(buyRatio - 1) * weight;

                    const sellOI = sellRatio > 1
                        ? (sellRatio - 1) * weight
                        : -(1 - sellRatio) * weight;

                    totalBuy += buyOI;
                    totalSell += sellOI;
                    totalWeight += weight;
                }

                if (totalWeight <= 0) continue;

                this.marketOI[date] = {
                    buyOI: totalBuy / totalWeight,
                    sellOI: totalSell / totalWeight,
                    netOI: (totalBuy + totalSell) / totalWeight,
                    totalVolume: totalWeight,
                    totalSymbols: records.length,
                    filteredSymbols: filtered.length
                };

                validDates.push(date);
            }

            if (!validDates.length) {
                throw new Error("هیچ تاریخی شرایط فیلتر حجم را پاس نکرد.");
            }

            this.dates = validDates;
        }

        getDisplayDates() {
            const range = this.currentRange;
            return this.dates.slice(Math.max(0, this.dates.length - range));
        }

        setupRangeControls() {
            const container = document.getElementById("marketRange");
            if (!container) return;

            container.querySelectorAll("input[name='chartRange']").forEach(input => {
                input.addEventListener("change", () => {
                    const value = Number(input.value) || MARKET_RANGE_DEFAULT;
                    if (value !== this.currentRange) {
                        this.currentRange = value;
                        this.renderChart();
                        this.updateStats();
                    }
                });
            });
        }

        setupTooltip() {
            const canvas = document.getElementById("marketChart");
            const tooltip = document.getElementById("marketChartTooltip");
            if (!canvas || !tooltip) return;

            canvas.addEventListener("mouseleave", () => {
                tooltip.classList.remove("visible");
            });
        }

        destroyChart() {
            if (this.chart) {
                this.chart.destroy();
                this.chart = null;
            }

            const tooltip = document.getElementById("marketChartTooltip");
            if (tooltip) {
                tooltip.classList.remove("visible");
            }
        }

        renderChart() {
            const canvas = document.getElementById("marketChart");
            if (!canvas) return;

            const displayDates = this.getDisplayDates();
            const labels = displayDates.map(date => this.formatDate(date));
            const netValues = displayDates.map(date => this.marketOI[date]?.netOI ?? 0);

            this.destroyChart();

            const tooltip = document.getElementById("marketChartTooltip");
            const gradient = canvas.getContext("2d").createLinearGradient(0, 0, 0, canvas.height);
            gradient.addColorStop(0, "rgba(34, 197, 94, 0.32)");
            gradient.addColorStop(1, "rgba(34, 197, 94, 0.02)");

            this.chart = new Chart(canvas, {
                type: "line",
                data: {
                    labels,
                    datasets: [
                        {
                            label: "خالص OI",
                            data: netValues,
                            borderColor: "#22c55e",
                            backgroundColor: gradient,
                            fill: true,
                            tension: 0.35,
                            pointBackgroundColor: "#22c55e",
                            pointHoverRadius: 6,
                            pointRadius: 4,
                            borderWidth: 3
                        }
                    ]
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: false,
                    interaction: {
                        mode: "index",
                        intersect: false
                    },
                    plugins: {
                        legend: {
                            display: false
                        },
                        tooltip: {
                            enabled: false,
                            external: context => this.renderTooltip(context, tooltip)
                        }
                    },
                    scales: {
                        x: {
                            ticks: {
                                color: "#cbd5f5",
                                maxRotation: 0
                            },
                            grid: {
                                color: "rgba(148, 163, 184, 0.09)"
                            }
                        },
                        y: {
                            ticks: {
                                color: "#cbd5f5",
                                callback: value => DECIMAL_FORMATTER.format(value)
                            },
                            grid: {
                                color: "rgba(148, 163, 184, 0.05)"
                            }
                        }
                    }
                }
            });
        }

        renderTooltip(context, tooltip) {
            const active = context.tooltip;
            if (!tooltip) return;

            if (!active || active.opacity === 0) {
                tooltip.classList.remove("visible");
                return;
            }

            const dataIndex = active.dataPoints?.[0]?.dataIndex ?? 0;
            const date = this.getDisplayDates()[dataIndex];
            const stats = this.marketOI[date];
            if (!stats) return;

            tooltip.innerHTML = `
                <span class="tooltip-title">${this.formatDate(date)}</span>
                <div class="tooltip-row ${stats.netOI >= 0 ? "negative" : "positive"}">
                    <span>خالص OI:</span>
                    <span>${DECIMAL_FORMATTER.format(stats.netOI)}</span>
                </div>
                <div class="tooltip-row positive">
                    <span>OI خرید:</span>
                    <span>${DECIMAL_FORMATTER.format(stats.buyOI)}</span>
                </div>
                <div class="tooltip-row negative">
                    <span>OI فروش:</span>
                    <span>${DECIMAL_FORMATTER.format(stats.sellOI)}</span>
                </div>
                <div class="tooltip-row">
                    <span>نمادهای فیلترشده:</span>
                    <span>${NUMBER_FORMATTER.format(stats.filteredSymbols)}</span>
                </div>
            `;
            tooltip.classList.add("visible");
        }

        updateStats() {
            const displayDates = this.getDisplayDates();
            if (!displayDates.length) return;

            const lastDate = displayDates[displayDates.length - 1];
            const prevDate = this.getPreviousDate(lastDate);
            const firstDate = displayDates[0];

            const lastOI = this.marketOI[lastDate];
            const prevOI = prevDate ? this.marketOI[prevDate] : null;
            const firstOI = this.marketOI[firstDate];

            if (!lastOI || !firstOI) return;

            this.setStat("marketBuyOI", lastOI.buyOI);
            this.setStat("marketSellOI", lastOI.sellOI);
            this.setStat("marketNetOI", lastOI.netOI);

            this.setStatChange("marketBuyChange", lastOI?.buyOI, prevOI?.buyOI);
            this.setStatChange("marketSellChange", lastOI?.sellOI, prevOI?.sellOI);
            this.setStatChange("marketNetChange", lastOI?.netOI, prevOI?.netOI);

            const trend = this.analyzeTrend(displayDates);
            const trendElement = document.getElementById("marketTrendText");
            const trendDays = document.getElementById("marketTrendDays");
            const filteredCount = document.getElementById("marketFilteredCount");
            const volumeEl = document.getElementById("marketVolume");
            const updatedEl = document.getElementById("lastUpdated");
            const footerYear = document.getElementById("footerYear");

            if (trendElement) {
                trendElement.textContent = trend.text;
                trendElement.className = `stat-value ${trend.status}`;
            }

            if (trendDays) {
                trendDays.textContent = displayDates.length.toString();
            }

            if (filteredCount) {
                filteredCount.textContent = NUMBER_FORMATTER.format(lastOI.filteredSymbols ?? 0);
            }

            if (volumeEl) {
                volumeEl.textContent = NUMBER_FORMATTER.format(lastOI.totalVolume ?? 0);
            }

            if (updatedEl) {
                updatedEl.textContent = this.formatDate(lastDate);
            }

            if (footerYear) {
                footerYear.textContent = new Date().toLocaleDateString("fa-IR", { year: "numeric" });
            }

            this.updateCardHints(displayDates, lastOI, prevOI, firstOI);
        }

        setStat(id, value) {
            const element = document.getElementById(id);
            if (!element) return;
            element.textContent = DECIMAL_FORMATTER.format(value ?? 0);
            element.classList.toggle("positive", (value ?? 0) < 0);
            element.classList.toggle("negative", (value ?? 0) > 0);
        }

        setStatChange(id, current, previous) {
            const element = document.getElementById(id);
            if (!element) return;

            if (previous == null) {
                element.textContent = "—";
                element.className = "stat-change";
                return;
            }

            const change = (current ?? 0) - (previous ?? 0);
            const percent = previous === 0 ? 0 : (change / Math.abs(previous)) * 100;
            const arrow = change >= 0 ? "▲" : "▼";

            element.textContent = `${arrow} ${DECIMAL_FORMATTER.format(change)} (${percent.toFixed(1)}٪)`;
            element.className = `stat-change ${change > 0 ? "positive" : change < 0 ? "negative" : ""}`;
        }

        updateCardHints(displayDates, lastOI, previousOI, firstOI) {
            const cards = document.querySelectorAll(".stat-card");

            if (cards[0] && lastOI && firstOI) {
                const dayChange = previousOI
                    ? ((lastOI.buyOI - previousOI.buyOI) / Math.abs(previousOI.buyOI || 1)) * 100
                    : 0;
                const periodChange = ((lastOI.buyOI - firstOI.buyOI) / Math.abs(firstOI.buyOI || 1)) * 100;

                cards[0].title =
                    `📊 راهنمای OI خرید:\n` +
                    `• مقدار فعلی: ${lastOI.buyOI.toFixed(3)}\n` +
                    `• تغییر روزانه: ${dayChange.toFixed(1)}%\n` +
                    `• تغییر ${displayDates.length} روزه: ${periodChange.toFixed(1)}%\n\n` +
                    `✅ منفی = پول هوشمند خریدار\n❌ مثبت = پول هوشمند فروشنده`;
            }

            if (cards[1] && lastOI && firstOI) {
                const dayChange = previousOI
                    ? ((lastOI.sellOI - previousOI.sellOI) / Math.abs(previousOI.sellOI || 1)) * 100
                    : 0;
                const periodChange = ((lastOI.sellOI - firstOI.sellOI) / Math.abs(firstOI.sellOI || 1)) * 100;

                cards[1].title =
                    `📊 راهنمای OI فروش:\n` +
                    `• مقدار فعلی: ${lastOI.sellOI.toFixed(3)}\n` +
                    `• تغییر روزانه: ${dayChange.toFixed(1)}%\n` +
                    `• تغییر ${displayDates.length} روزه: ${periodChange.toFixed(1)}%\n\n` +
                    `✅ مثبت = حقیقی‌ها نمی‌فروشند\n❌ منفی = فشار فروش حقیقی‌ها`;
            }

            if (cards[2] && lastOI && firstOI) {
                const dayChange = previousOI
                    ? ((lastOI.netOI - previousOI.netOI) / Math.abs(previousOI.netOI || 1)) * 100
                    : 0;
                const periodChange = ((lastOI.netOI - firstOI.netOI) / Math.abs(firstOI.netOI || 1)) * 100;

                cards[2].title =
                    `📊 راهنمای خالص OI:\n` +
                    `• مقدار فعلی: ${lastOI.netOI.toFixed(3)}\n` +
                    `• تغییر روزانه: ${dayChange.toFixed(1)}%\n` +
                    `• تغییر ${displayDates.length} روزه: ${periodChange.toFixed(1)}%\n\n` +
                    `✅ منفی = غالب بودن فشار خرید\n❌ مثبت = غالب بودن فشار فروش`;
            }
        }

        analyzeTrend(displayDates) {
            const values = displayDates.map(date => this.marketOI[date]?.netOI ?? 0);
            const lastValue = values[values.length - 1];
            const average = values.reduce((sum, value) => sum + value, 0) / values.length;
            const slope = this.calculateSlope(values);

            if (lastValue < 0 && slope <= 0) {
                return {
                    text: "روند صعودی (ورود پول هوشمند)",
                    status: "positive"
                };
            }

            if (lastValue > 0 && slope >= 0) {
                return {
                    text: "روند نزولی (خروج پول هوشمند)",
                    status: "negative"
                };
            }

            if (Math.abs(lastValue - average) <= 0.05) {
                return {
                    text: "روند خنثی",
                    status: "neutral"
                };
            }

            return {
                text: slope < 0 ? "بهبود نسبی روند" : "تضعیف نسبی روند",
                status: slope < 0 ? "positive" : "negative"
            };
        }

        calculateSlope(values) {
            if (values.length < 2) return 0;
            let numerator = 0;
            let denominator = 0;
            const n = values.length;
            const xMean = (n + 1) / 2;
            const yMean = values.reduce((sum, y) => sum + y, 0) / n;

            for (let i = 0; i < n; i++) {
                const x = i + 1;
                const y = values[i];
                numerator += (x - xMean) * (y - yMean);
                denominator += (x - xMean) ** 2;
            }

            return denominator === 0 ? 0 : numerator / denominator;
        }

        getPreviousDate(currentDate) {
            const index = this.dates.indexOf(currentDate);
            return index > 0 ? this.dates[index - 1] : null;
        }

        formatDate(date) {
            const year = date.slice(0, 4);
            const month = date.slice(4, 6);
            const day = date.slice(6, 8);
            return `${year}/${month}/${day}`;
        }

        displayError(canvasId, message) {
            const canvas = document.getElementById(canvasId);
            if (!canvas) return;

            const parent = canvas.parentElement;
            parent.innerHTML = `
                <div class="empty-state fade-in">${message}</div>
            `;
        }
    }

    class SymbolOIManager {
        constructor(analysis) {
            this.analysis = analysis;
            this.symbolData = [];
            this.filteredSymbols = [];
            this.currentSymbol = null;
            this.currentMA = MA_PERIOD_DEFAULT;
            this.symbolChart = null;
        }

        init() {
            const lastDate = this.analysis.lastSuccessfulDate;
            if (!lastDate) {
                console.warn("هیچ داده‌ای برای مدیریت نمادها موجود نیست.");
                return;
            }

            this.symbolData = [...this.analysis.data[lastDate]];
            this.filteredSymbols = [...this.symbolData];

            this.initSearch();
            this.initMASelect();
            this.renderTable();
            this.updateSummary();
        }

        initSearch() {
            const input = document.getElementById("symbolSearch");
            if (!input) return;

            input.addEventListener("input", () => {
                const query = input.value.trim();
                this.filterSymbols(query);
            });
        }

        initMASelect() {
            const select = document.getElementById("maPeriodSelect");
            if (!select) return;

            select.value = String(this.currentMA);
            select.addEventListener("change", () => {
                this.currentMA = Number(select.value) || MA_PERIOD_DEFAULT;
                if (this.currentSymbol) {
                    this.updateSymbolChart(this.currentSymbol);
                }
            });
        }

        filterSymbols(query) {
            if (!query) {
                this.filteredSymbols = [...this.symbolData];
            } else {
                const normalized = query.toLowerCase();
                this.filteredSymbols = this.symbolData.filter(item =>
                    (item.ticker || "").toLowerCase().includes(normalized)
                );
            }

            this.renderTable();
        }

        renderTable() {
            const tbody = document.getElementById("symbolTable");
            const displayedCount = document.getElementById("symbolDisplayed");
            const totalCount = document.getElementById("symbolCount");

            if (!tbody) return;

            tbody.innerHTML = "";
            const topSymbols = this.filteredSymbols
                .sort((a, b) => (Number(b.volume_7days) || 0) - (Number(a.volume_7days) || 0))
                .slice(0, TOP_SYMBOL_LIMIT);

            if (!topSymbols.length) {
                tbody.innerHTML = `
                    <tr>
                        <td class="loading-row" colspan="6">داده‌ای برای نمایش وجود ندارد.</td>
                    </tr>
                `;
            } else {
                for (const symbol of topSymbols) {
                    const tr = document.createElement("tr");
                    tr.innerHTML = `
                        <td>${symbol.ticker ?? "—"}</td>
                        <td>${symbol.pm_ratio ?? "—"}</td>
                        <td>${this.formatPercent(symbol.diff_first_level)}</td>
                        <td>${symbol.risk_level ?? "—"}</td>
                        <td>${this.formatNumber(symbol.volume_7days)}</td>
                        <td>${this.formatNumber(symbol.volume_21days)}</td>
                    `;

                    tr.addEventListener("click", () => {
                        this.highlightRow(tr);
                        this.updateSymbolChart(symbol);
                    });

                    if (this.currentSymbol && this.currentSymbol.ticker === symbol.ticker) {
                        tr.classList.add("active");
                    }

                    tbody.appendChild(tr);
                }
            }

            if (displayedCount) {
                displayedCount.textContent = String(topSymbols.length);
            }

            if (totalCount) {
                totalCount.textContent = String(this.symbolData.length);
            }
        }

        highlightRow(activeRow) {
            const rows = activeRow.parentElement?.children ?? [];
            Array.from(rows).forEach(row => row.classList.remove("active"));
            activeRow.classList.add("active");
        }

        updateSymbolChart(symbol) {
            if (!symbol) return;
            this.currentSymbol = symbol;

            const symbolStatsEl = document.getElementById("symbolStats");
            const summary = {
                buyDiff: symbol.avg_buy_diff ?? 0,
                sellDiff: symbol.avg_sell_diff ?? 0,
                volume7: symbol.volume_7days ?? 0,
                volume21: symbol.volume_21days ?? 0
            };

            if (symbolStatsEl) {
                symbolStatsEl.innerHTML = this.buildSymbolStats(symbol);
            }

            this.updateSummary(summary);

            const dates = this.analysis.dates;
            const history = dates
                .map(date => {
                    const items = this.analysis.data[date];
                    if (!items) return null;
                    return items.find(item => item.ticker === symbol.ticker) ?? null;
                })
                .filter(Boolean);

            if (!history.length) {
                this.destroySymbolChart();
                this.displaySymbolPlaceholder("برای این نماد دادهٔ تاریخی یافت نشد.");
                return;
            }

            this.renderSymbolChart(history);
        }

        buildSymbolStats(symbol) {
            return `
                <dl class="fade-in">
                    <div>
                        <dt>آخرین وضعیت:</dt>
                        <dd>${symbol.status ?? "نامشخص"}</dd>
                    </div>
                    <div>
                        <dt>سیگنال ورود:</dt>
                        <dd>${symbol.entry_signal ?? "—"}</dd>
                    </div>
                    <div>
                        <dt>سیگنال خروج:</dt>
                        <dd>${symbol.exit_signal ?? "—"}</dd>
                    </div>
                    <div>
                        <dt>توضیحات:</dt>
                        <dd>${symbol.notes ?? "—"}</dd>
                    </div>
                </dl>
            `;
        }

        renderSymbolChart(history) {
            const canvas = document.getElementById("symbolChart");
            if (!canvas) return;

            this.destroySymbolChart();

            const labels = history.map(item => this.formatDate(item.date));
            const buyDiff = history.map(item => Number(item.buy_diff) || 0);
            const sellDiff = history.map(item => Number(item.sell_diff) || 0);
            const netDiff = history.map(item => Number(item.net_diff) || 0);
            const maValues = this.calculateMovingAverage(netDiff, this.currentMA);

            this.symbolChart = new Chart(canvas, {
                type: "line",
                data: {
                    labels,
                    datasets: [
                        {
                            label: "خالص",
                            data: netDiff,
                            borderColor: "#fbbf24",
                            tension: 0.35,
                            fill: false,
                            borderWidth: 2,
                            pointRadius: 3,
                            order: 1
                        },
                        {
                            label: `میانگین ${this.currentMA} روزه`,
                            data: maValues,
                            borderColor: "#38bdf8",
                            borderDash: [6, 6],
                            tension: 0.2,
                            fill: false,
                            borderWidth: 2,
                            pointRadius: 0,
                            order: 2
                        },
                        {
                            label: "خرید",
                            data: buyDiff,
                            borderColor: "#22c55e",
                            tension: 0.35,
                            fill: false,
                            borderWidth: 1.6,
                            pointRadius: 0,
                            order: 3
                        },
                        {
                            label: "فروش",
                            data: sellDiff,
                            borderColor: "#ef4444",
                            tension: 0.35,
                            fill: false,
                            borderWidth: 1.6,
                            pointRadius: 0,
                            order: 4
                        }
                    ]
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: false,
                    interaction: {
                        mode: "nearest",
                        intersect: false
                    },
                    plugins: {
                        legend: {
                            position: "bottom",
                            labels: {
                                color: "#cbd5f5"
                            }
                        },
                        tooltip: {
                            callbacks: {
                                label: ctx => `${ctx.dataset.label}: ${DECIMAL_FORMATTER.format(ctx.parsed.y)}`
                            }
                        }
                    },
 location: {
                        ticks: {
                            color: "#cbd5f5"
                        },
                        grid: {
                            color: "rgba(148, 163, 184, 0.08)"
                        }
                    },
                    y: {
                        ticks: {
                            color: "#cbd5f5",
                            callback: value => DECIMAL_FORMATTER.format(value)
                        },
                        grid: {
                            color: "rgba(148, 163, 184, 0.05)"
                        }
                    }
                }
            });
        }

        destroySymbolChart() {
            if (this.symbolChart) {
                this.symbolChart.destroy();
                this.symbolChart = null;
            }
        }

        displaySymbolPlaceholder(message) {
            const canvas = document.getElementById("symbolChart");
            if (!canvas) return;

            const parent = canvas.parentElement;
            parent.innerHTML = `<div class="empty-state">${message}</div>`;
        }

        updateSummary(summary = null) {
            const buy = document.getElementById("symbolBuyDiff");
            const sell = document.getElementById("symbolSellDiff");
            const volume7 = document.getElementById("symbolVolume7");
            const volume21 = document.getElementById("symbolVolume21");

            if (!buy || !sell || !volume7 || !volume21) return;

            if (!summary) {
                buy.textContent = "0.000";
                sell.textContent = "0.000";
                volume7.textContent = "0";
                volume21.textContent = "0";
                return;
            }

            buy.textContent = DECIMAL_FORMATTER.format(summary.buyDiff ?? 0);
            sell.textContent = DECIMAL_FORMATTER.format(summary.sellDiff ?? 0);
            volume7.textContent = NUMBER_FORMATTER.format(summary.volume7 ?? 0);
            volume21.textContent = NUMBER_FORMATTER.format(summary.volume21 ?? 0);

            buy.className = summary.buyDiff < 0 ? "positive" : summary.buyDiff > 0 ? "negative" : "";
            sell.className = summary.sellDiff > 0 ? "negative" : summary.sellDiff < 0 ? "positive" : "";
        }

        calculateMovingAverage(values, period) {
            const result = [];
            for (let i = 0; i < values.length; i++) {
                if (i < period - 1) {
                    result.push(null);
                    continue;
                }

                const window = values.slice(i - period + 1, i + 1);
                const sum = window.reduce((total, value) => total + (value ?? 0), 0);
                result.push(sum / period);
            }
            return result;
        }

        formatNumber(value) {
            return NUMBER_FORMATTER.format(Number(value) || 0);
        }

        formatPercent(value) {
            if (value == null || value === "") return "—";
            return `${Number(value).toFixed(1)}٪`;
        }

        formatDate(date) {
            if (!date) return "—";
            if (/^\d{8}$/.test(date)) {
                const year = date.slice(0, 4);
                const month = date.slice(4, 6);
                const day = date.slice(6, 8);
                return `${year}/${month}/${day}`;
            }
            return DATE_OPTIONS.format(new Date(date));
        }
    }

    document.addEventListener("DOMContentLoaded", async () => {
        const market = new MarketOIAnalysis();

        try {
            await market.init();
            const symbolManager = new SymbolOIManager(market);
            symbolManager.init();
        } catch (error) {
            console.error("راه‌اندازی برنامه با شکست روبه‌رو شد:", error);
        }
    });
})();

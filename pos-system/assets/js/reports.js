/* ============================================================
   reports.js — date-filtered sales, stock and CSV exports
   Gross = before discount/tax. Net = actually collected.
   ============================================================ */

(function () {
    "use strict";

    var POS = (window.POS = window.POS || {});
    var U = POS.Utils;

    var state = { from: U.todayKey(), to: U.todayKey() };
    var root = null;
    var data = null;

    function share(part, whole) {
        if (!whole) return "0%";
        return (part / whole * 100).toFixed(1).replace(/\.0$/, "") + "%";
    }

    function rangeKeys() {
        var from = state.from || U.todayKey();
        var to = state.to || from;
        if (from > to) {
            var swap = from;
            from = to;
            to = swap;
        }
        return { from: from, to: to };
    }

    function buildSeries(sales, fromKey, toKey) {
        var start = U.dayStart(fromKey);
        var end = U.dayEnd(toKey);
        var spanDays = Math.round((end - start) / 86400000) + 1;
        var buckets = [];
        var index = {};

        if (spanDays <= 62) {
            var cursor = new Date(start);
            while (U.todayKey(cursor) <= toKey) {
                var key = U.todayKey(cursor);
                index[key] = {
                    key: key,
                    label: cursor.toLocaleDateString(undefined, { day: "2-digit", month: "short" }),
                    total: 0,
                    count: 0
                };
                buckets.push(index[key]);
                cursor.setDate(cursor.getDate() + 1);
            }
            sales.forEach(function (sale) {
                var bucket = index[U.todayKey(sale.createdAt)];
                if (!bucket) return;
                bucket.total += U.toNumber(sale.grandTotal);
                bucket.count += 1;
            });
        } else {
            sales.forEach(function (sale) {
                var d = new Date(sale.createdAt);
                var key = U.todayKey(d).slice(0, 7);
                if (!index[key]) {
                    index[key] = {
                        key: key,
                        label: d.toLocaleDateString(undefined, { month: "short", year: "numeric" }),
                        total: 0,
                        count: 0
                    };
                    buckets.push(index[key]);
                }
                index[key].total += U.toNumber(sale.grandTotal);
                index[key].count += 1;
            });
            buckets.sort(function (a, b) { return a.key.localeCompare(b.key); });
        }

        buckets.forEach(function (b) { b.total = U.round2(b.total); });
        return buckets;
    }

    function computeData() {
        var range = rangeKeys();
        var sales = POS.Store.sales().filter(function (sale) {
            return U.inRange(sale.createdAt, range.from, range.to);
        });

        var totals = POS.Calc.totals(sales);
        var payments = {};
        var products = {};
        var categories = {};

        sales.forEach(function (sale) {
            payments[sale.paymentMethod] = payments[sale.paymentMethod] || { count: 0, total: 0 };
            payments[sale.paymentMethod].count += 1;
            payments[sale.paymentMethod].total += U.toNumber(sale.grandTotal);

            (sale.items || []).forEach(function (item) {
                var pKey = item.productId || item.name;
                if (!products[pKey]) {
                    products[pKey] = { name: item.name, quantity: 0, revenue: 0 };
                }
                products[pKey].quantity += U.toNumber(item.quantity);
                products[pKey].revenue += U.toNumber(item.lineTotal);

                var product = POS.Store.product(item.productId);
                var catId = product ? product.categoryId : "unknown";
                if (!categories[catId]) {
                    categories[catId] = { name: POS.Store.categoryName(catId), quantity: 0, revenue: 0 };
                }
                categories[catId].quantity += U.toNumber(item.quantity);
                categories[catId].revenue += U.toNumber(item.lineTotal);
            });
        });

        var series = buildSeries(sales, range.from, range.to);

        var movements = POS.Store.movements().filter(function (m) {
            return U.inRange(m.createdAt, range.from, range.to);
        }).sort(function (a, b) {
            return new Date(b.createdAt) - new Date(a.createdAt);
        });

        return {
            range: range,
            sales: sales,
            totals: totals,
            series: series,
            payments: Object.keys(payments).map(function (method) {
                return {
                    method: method,
                    label: POS.Receipt.paymentLabel(method),
                    count: payments[method].count,
                    total: U.round2(payments[method].total)
                };
            }).sort(function (a, b) { return b.total - a.total; }),
            products: Object.keys(products).map(function (key) {
                return products[key];
            }).sort(function (a, b) { return b.revenue - a.revenue; }),
            categories: Object.keys(categories).map(function (key) {
                return categories[key];
            }).sort(function (a, b) { return b.revenue - a.revenue; }),
            movements: movements,
            lowStock: POS.Store.lowStock()
        };
    }

    /* ---------------- render pieces ---------------- */

    function renderChart(d) {
        if (!d.sales.length) {
            return '<div class="empty" style="padding:26px"><strong>No sales in this period</strong>' +
                '<p>Choose a wider date range or complete a sale.</p></div>';
        }

        var max = Math.max.apply(null, d.series.map(function (b) { return b.total; }).concat([0]));
        return '<div class="chart" role="img" aria-label="Net sales per period">' +
            d.series.map(function (bucket) {
                var height = max ? Math.max(3, Math.round(bucket.total / max * 88)) : 3;
                return '<div class="chart-col" title="' + U.escapeHtml(bucket.label + ": " + U.money(bucket.total) +
                    " · " + bucket.count + " " + U.plural(bucket.count, "sale")) + '">' +
                    '<span class="chart-value">' + (bucket.total ? Math.round(bucket.total / 1000) + "k" : "") + '</span>' +
                    '<div class="chart-bar' + (bucket.key === U.todayKey() ? " is-today" : "") +
                    (bucket.total > 0 ? "" : " is-empty") + '" style="height:' + height + '%"></div>' +
                    '<span class="chart-label">' + U.escapeHtml(bucket.label) + '</span>' +
                    '</div>';
            }).join("") + '</div>';
    }

    function render(container) {
        root = container;
        data = computeData();
        var d = data;

        var exportBtn = function (kind) {
            return '<button type="button" class="btn btn-sm btn-secondary" data-export="' + kind + '">' +
                U.icon("download", 14) + ' CSV</button>';
        };

        var paymentRows = d.payments.length
            ? d.payments.map(function (p) {
                return '<tr><td>' + U.escapeHtml(p.label) + '</td>' +
                    '<td class="num">' + p.count + '</td>' +
                    '<td class="num nowrap">' + U.money(p.total) + '</td>' +
                    '<td class="num">' + share(p.total, d.totals.net) + '</td></tr>';
            }).join("")
            : '<tr><td colspan="4" class="table-empty">No sales in this period.</td></tr>';

        var productRows = d.products.length
            ? d.products.slice(0, 12).map(function (p) {
                return '<tr><td>' + U.escapeHtml(p.name) + '</td>' +
                    '<td class="num">' + U.round2(p.quantity) + '</td>' +
                    '<td class="num nowrap">' + U.money(p.revenue) + '</td>' +
                    '<td class="num">' + share(p.revenue, d.totals.gross) + '</td></tr>';
            }).join("")
            : '<tr><td colspan="4" class="table-empty">No products sold in this period.</td></tr>';

        var categoryRows = d.categories.length
            ? d.categories.map(function (c) {
                return '<tr><td>' + U.escapeHtml(c.name) + '</td>' +
                    '<td class="num">' + U.round2(c.quantity) + '</td>' +
                    '<td class="num nowrap">' + U.money(c.revenue) + '</td></tr>';
            }).join("")
            : '<tr><td colspan="3" class="table-empty">No category activity in this period.</td></tr>';

        var lowStockRows = d.lowStock.length
            ? d.lowStock.map(function (p) {
                var out = U.toNumber(p.stock) <= 0;
                return '<tr><td>' + U.escapeHtml(p.name) + '</td>' +
                    '<td class="num">' + U.toNumber(p.stock) + " " + U.escapeHtml(p.unit) + '</td>' +
                    '<td class="num">' + U.toNumber(p.lowStockThreshold) + '</td>' +
                    '<td>' + (out
                        ? '<span class="badge badge-danger">Out</span>'
                        : '<span class="badge badge-warn">Low</span>') + '</td></tr>';
            }).join("")
            : '<tr><td colspan="4" class="table-empty">No products are at or below their threshold.</td></tr>';

        var movementRows = d.movements.length
            ? d.movements.slice(0, 20).map(function (m) {
                var positive = U.toNumber(m.quantityChange) > 0;
                return '<tr><td class="small nowrap">' + U.escapeHtml(U.fmtDate(m.createdAt)) + '</td>' +
                    '<td>' + U.escapeHtml(m.productName || "—") + '</td>' +
                    '<td class="num ' + (positive ? "ok-text" : "danger-text") + '">' +
                    (positive ? "+" : "") + U.round2(m.quantityChange) + '</td>' +
                    '<td class="small">' + U.escapeHtml(m.reason) + '</td></tr>';
            }).join("")
            : '<tr><td colspan="4" class="table-empty">No stock movements in this period.</td></tr>';

        var taxNote = !POS.Store.settings().taxEnabled
            ? "Tax is disabled in Settings"
            : (POS.Store.settings().taxMode === "inclusive"
                ? "Tax is included in prices"
                : "Tax is added at checkout");

        container.innerHTML =
            '<div class="toolbar-card" style="align-items:center">' +
            '<div class="inline" style="gap:6px">' +
            '<button type="button" class="btn btn-sm btn-secondary" data-preset="today">Today</button>' +
            '<button type="button" class="btn btn-sm btn-secondary" data-preset="7">Last 7 days</button>' +
            '<button type="button" class="btn btn-sm btn-secondary" data-preset="month">This month</button>' +
            '</div>' +
            '<span class="spacer"></span>' +
            '<div class="field"><label for="rFrom">From</label>' +
            '<input id="rFrom" class="input" type="date" value="' + U.escapeHtml(d.range.from) + '"></div>' +
            '<div class="field"><label for="rTo">To</label>' +
            '<input id="rTo" class="input" type="date" value="' + U.escapeHtml(d.range.to) + '"></div>' +
            '</div>' +

            '<div class="grid-3 section">' +
            '<div class="stat"><span class="stat-label">Gross sales</span>' +
            '<span class="stat-value">' + U.money(d.totals.gross) + '</span>' +
            '<span class="stat-note">Before discount and tax</span></div>' +
            '<div class="stat"><span class="stat-label">Discounts</span>' +
            '<span class="stat-value">' + U.money(d.totals.discount) + '</span>' +
            '<span class="stat-note">Given to customers</span></div>' +
            '<div class="stat"><span class="stat-label">Tax</span>' +
            '<span class="stat-value">' + U.money(d.totals.tax) + '</span>' +
            '<span class="stat-note">' + taxNote + '</span></div>' +
            '<div class="stat"><span class="stat-label">Net collected</span>' +
            '<span class="stat-value">' + U.money(d.totals.net) + '</span>' +
            '<span class="stat-note">Amount actually taken</span></div>' +
            '<div class="stat"><span class="stat-label">Transactions</span>' +
            '<span class="stat-value">' + d.totals.count + '</span>' +
            '<span class="stat-note">Average ' + U.money(d.totals.average) + '</span></div>' +
            '<div class="stat"><span class="stat-label">Items sold</span>' +
            '<span class="stat-value">' + U.round2(d.totals.items) + '</span>' +
            '<span class="stat-note">' + d.sales.length + " completed " + U.plural(d.sales.length, "sale") + '</span></div>' +
            '</div>' +

            '<section class="card section">' +
            '<div class="card-head"><h2>Sales over time</h2><span class="spacer"></span>' +
            exportBtn("series") + '</div>' +
            renderChart(d) +
            '</section>' +

            '<div class="grid-2">' +
            '<section class="card">' +
            '<div class="card-head"><h2>By payment method</h2><span class="spacer"></span>' + exportBtn("payments") + '</div>' +
            '<div class="table-wrap"><table class="data">' +
            '<thead><tr><th>Method</th><th class="num">Sales</th><th class="num">Net</th><th class="num">Share</th></tr></thead>' +
            '<tbody>' + paymentRows + '</tbody></table></div></section>' +

            '<section class="card">' +
            '<div class="card-head"><h2>Top products</h2><span class="spacer"></span>' + exportBtn("products") + '</div>' +
            '<div class="table-wrap"><table class="data">' +
            '<thead><tr><th>Product</th><th class="num">Qty</th><th class="num">Revenue</th><th class="num">Share</th></tr></thead>' +
            '<tbody>' + productRows + '</tbody></table></div></section>' +
            '</div>' +

            '<div class="grid-2 section">' +
            '<section class="card">' +
            '<div class="card-head"><h2>By category</h2><span class="spacer"></span>' + exportBtn("categories") + '</div>' +
            '<div class="table-wrap"><table class="data">' +
            '<thead><tr><th>Category</th><th class="num">Qty</th><th class="num">Revenue</th></tr></thead>' +
            '<tbody>' + categoryRows + '</tbody></table></div></section>' +

            '<section class="card">' +
            '<div class="card-head"><h2>Low stock</h2><span class="spacer"></span>' + exportBtn("lowstock") + '</div>' +
            '<div class="table-wrap"><table class="data">' +
            '<thead><tr><th>Product</th><th class="num">Stock</th><th class="num">Threshold</th><th>Level</th></tr></thead>' +
            '<tbody>' + lowStockRows + '</tbody></table></div></section>' +
            '</div>' +

            '<section class="card section">' +
            '<div class="card-head"><h2>Stock movements in this period</h2><span class="spacer"></span>' +
            exportBtn("movements") + '</div>' +
            '<div class="table-wrap"><table class="data">' +
            '<thead><tr><th>Date</th><th>Product</th><th class="num">Change</th><th>Reason</th></tr></thead>' +
            '<tbody>' + movementRows + '</tbody></table></div>' +
            '<p class="small muted" style="margin-top:10px">Product and category totals use the item snapshots ' +
            'stored on each sale. Category grouping follows the product’s current category.</p>' +
            '</section>';

        // Date controls
        container.querySelector("#rFrom").addEventListener("change", function (event) {
            state.from = event.target.value || U.todayKey();
            render(container);
        });
        container.querySelector("#rTo").addEventListener("change", function (event) {
            state.to = event.target.value || U.todayKey();
            render(container);
        });

        container.onclick = function (event) {
            var preset = event.target.closest("[data-preset]");
            if (preset) {
                var kind = preset.getAttribute("data-preset");
                var today = new Date();
                state.to = U.todayKey(today);
                if (kind === "today") {
                    state.from = U.todayKey(today);
                } else if (kind === "7") {
                    var week = new Date(today);
                    week.setDate(week.getDate() - 6);
                    state.from = U.todayKey(week);
                } else {
                    state.from = U.todayKey(new Date(today.getFullYear(), today.getMonth(), 1));
                }
                render(container);
                return;
            }

            var exportButton = event.target.closest("[data-export]");
            if (exportButton) exportTable(exportButton.getAttribute("data-export"));
        };
    }

    function exportTable(kind) {
        if (!data) return;
        var d = data;
        var name = "report-" + kind + "-" + d.range.from + "-to-" + d.range.to + ".csv";
        var headers, rows;

        if (kind === "payments") {
            headers = ["Payment method", "Transactions", "Net collected", "Share"];
            rows = d.payments.map(function (p) {
                return [p.label, p.count, p.total, share(p.total, d.totals.net)];
            });
        } else if (kind === "products") {
            headers = ["Product", "Quantity sold", "Revenue", "Share"];
            rows = d.products.map(function (p) {
                return [p.name, p.quantity, p.revenue, share(p.revenue, d.totals.gross)];
            });
        } else if (kind === "categories") {
            headers = ["Category", "Quantity sold", "Revenue"];
            rows = d.categories.map(function (c) { return [c.name, c.quantity, c.revenue]; });
        } else if (kind === "lowstock") {
            headers = ["Product", "Stock", "Unit", "Threshold"];
            rows = d.lowStock.map(function (p) {
                return [p.name, p.stock, p.unit, p.lowStockThreshold];
            });
        } else if (kind === "movements") {
            headers = ["Date", "Product", "Change", "Reason"];
            rows = d.movements.map(function (m) {
                return [U.fmtDateTime(m.createdAt), m.productName, m.quantityChange, m.reason];
            });
        } else {
            headers = ["Period", "Transactions", "Net collected"];
            rows = d.series.map(function (b) { return [b.label, b.count, b.total]; });
        }

        U.download(name, U.toCsv(headers, rows), "text/csv;charset=utf-8");
    }

    POS.Views = POS.Views || {};
    POS.Views.reports = {
        title: "Reports",
        subtitle: "Sales, tax and stock summaries",
        roles: ["admin"],
        render: render
    };
})();

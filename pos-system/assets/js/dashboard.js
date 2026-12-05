/* ============================================================
   dashboard.js — all values derived from saved records
   ============================================================ */

(function () {
    "use strict";

    var POS = (window.POS = window.POS || {});
    var U = POS.Utils;

    function shortValue(value) {
        var n = U.toNumber(value);
        if (n >= 1000000) return (n / 1000000).toFixed(1).replace(/\.0$/, "") + "M";
        if (n >= 1000) return (n / 1000).toFixed(1).replace(/\.0$/, "") + "k";
        return String(Math.round(n));
    }

    function todaySales() {
        var key = U.todayKey();
        return POS.Store.sales().filter(function (sale) {
            return U.todayKey(sale.createdAt) === key;
        });
    }

    function lastSevenDays() {
        var days = [];
        for (var i = 6; i >= 0; i--) {
            var d = new Date();
            d.setDate(d.getDate() - i);
            days.push({
                key: U.todayKey(d),
                label: d.toLocaleDateString(undefined, { weekday: "short" }),
                total: 0,
                count: 0
            });
        }
        var index = {};
        days.forEach(function (day) { index[day.key] = day; });

        POS.Store.sales().forEach(function (sale) {
            var key = U.todayKey(sale.createdAt);
            var day = index[key];
            if (!day) return;
            day.total += U.toNumber(sale.grandTotal);
            day.count += 1;
        });

        days.forEach(function (day) { day.total = U.round2(day.total); });
        return days;
    }

    function bestSellers(sinceKey) {
        var map = {};
        POS.Store.sales().forEach(function (sale) {
            if (sinceKey && U.todayKey(sale.createdAt) < sinceKey) return;
            (sale.items || []).forEach(function (item) {
                var key = item.productId || item.name;
                if (!map[key]) {
                    map[key] = { name: item.name, quantity: 0, revenue: 0 };
                }
                map[key].quantity += U.toNumber(item.quantity);
                map[key].revenue += U.toNumber(item.lineTotal);
            });
        });
        return Object.keys(map).map(function (k) { return map[k]; })
            .sort(function (a, b) { return b.quantity - a.quantity; })
            .slice(0, 5);
    }

    function statCard(label, value, note, warn) {
        return '<div class="stat' + (warn ? " is-warn" : "") + '">' +
            '<span class="stat-label">' + U.escapeHtml(label) + '</span>' +
            '<span class="stat-value">' + value + '</span>' +
            (note ? '<span class="stat-note">' + note + '</span>' : "") +
            '</div>';
    }

    function render(container) {
        var settings = POS.Store.settings();
        var today = todaySales();
        var totals = POS.Calc.totals(today);
        var lowStock = POS.Store.lowStock();
        var activeCount = POS.Store.activeProducts().length;
        var days = lastSevenDays();
        var maxDay = Math.max.apply(null, days.map(function (d) { return d.total; }).concat([0]));
        var weekStart = days[0].key;
        var top = bestSellers(weekStart);
        var recent = POS.Store.sales().slice().sort(function (a, b) {
            return new Date(b.createdAt) - new Date(a.createdAt);
        }).slice(0, 6);

        var chart = days.map(function (day) {
            var height = maxDay ? Math.max(3, Math.round(day.total / maxDay * 88)) : 3;
            return '<div class="chart-col" title="' + U.escapeHtml(U.fmtDate(day.key)) + ': ' +
                U.escapeHtml(U.money(day.total)) + ' · ' + day.count + ' ' + U.plural(day.count, "sale") + '">' +
                '<span class="chart-value">' + shortValue(day.total) + '</span>' +
                '<div class="chart-bar' + (day.key === U.todayKey() ? " is-today" : "") +
                (day.total > 0 ? "" : " is-empty") + '" ' +
                'style="height:' + height + '%"></div>' +
                '<span class="chart-label">' + day.label + '</span>' +
                '</div>';
        }).join("");

        var recentRows = recent.length
            ? recent.map(function (sale) {
                var items = (sale.items || []).reduce(function (n, item) { return n + U.toNumber(item.quantity); }, 0);
                return '<tr>' +
                    '<td class="mono small">' + U.escapeHtml(sale.receiptNumber) + '</td>' +
                    '<td class="nowrap small">' + U.escapeHtml(U.fmtTime(sale.createdAt)) + '</td>' +
                    '<td class="small">' + U.escapeHtml(sale.cashierName || "—") + '</td>' +
                    '<td class="num">' + items + '</td>' +
                    '<td class="num nowrap">' + U.money(sale.grandTotal) + '</td>' +
                    '</tr>';
            }).join("")
            : '<tr><td colspan="5" class="table-empty">No sales recorded yet. Open Point of Sale to start the first sale.</td></tr>';

        var topRows = top.length
            ? top.map(function (item, i) {
                return '<tr>' +
                    '<td><span class="muted small">' + (i + 1) + '.</span> ' + U.escapeHtml(item.name) + '</td>' +
                    '<td class="num">' + U.round2(item.quantity) + '</td>' +
                    '<td class="num nowrap">' + U.money(item.revenue) + '</td>' +
                    '</tr>';
            }).join("")
            : '<tr><td colspan="3" class="table-empty">No products sold in the last seven days.</td></tr>';

        container.innerHTML =
            '<div class="page-toolbar">' +
            '<div class="quick-actions">' +
            '<a class="btn btn-primary" href="#/pos">' + U.icon("cartPlus") + ' New sale</a>' +
            '<a class="btn btn-secondary" href="#/products">' + U.icon("box") + ' Products</a>' +
            '<a class="btn btn-secondary" href="#/inventory">' + U.icon("layers") + ' Stock</a>' +
            '<a class="btn btn-secondary" href="#/reports">' + U.icon("chart") + ' Reports</a>' +
            '</div>' +
            '<span class="spacer"></span>' +
            '<span class="muted small">' + U.escapeHtml(U.fmtDate(new Date())) + '</span>' +
            '</div>' +

            '<div class="stat-grid">' +
            statCard("Gross sales today", U.money(totals.gross),
                totals.count ? "Net " + U.money(totals.net) + " after discount and tax" : "No sales yet today") +
            statCard("Sales today", String(totals.count), totals.items + " " + U.plural(totals.items, "item") + " sold") +
            statCard("Average sale", U.money(totals.average), "Per completed transaction") +
            statCard("Low stock", String(lowStock.length),
                lowStock.length ? "At or below threshold" : "Everything above threshold", lowStock.length > 0) +
            statCard("Active products", String(activeCount),
                POS.Store.categories().filter(function (c) { return c.status === "active"; }).length + " active categories") +
            '</div>' +

            '<section class="card section">' +
            '<div class="card-head"><div><h2>Sales trend</h2>' +
            '<p class="sub">Net collected per day, last seven days</p></div>' +
            '<span class="spacer"></span><span class="badge badge-neutral">' + U.escapeHtml(settings.currency) + '</span></div>' +
            '<div class="chart" role="img" aria-label="Bar chart of daily sales totals for the last seven days">' +
            chart + '</div>' +
            '</section>' +

            '<div class="grid-2">' +
            '<section class="card">' +
            '<div class="card-head"><h2>Recent transactions</h2><span class="spacer"></span>' +
            '<a class="small" href="#/sales">View all</a></div>' +
            '<div class="table-wrap"><table class="data">' +
            '<thead><tr><th>Receipt</th><th>Time</th><th>Cashier</th><th class="num">Items</th><th class="num">Total</th></tr></thead>' +
            '<tbody>' + recentRows + '</tbody></table></div>' +
            '</section>' +

            '<section class="card">' +
            '<div class="card-head"><h2>Best sellers</h2><span class="spacer"></span>' +
            '<span class="small muted">Last 7 days</span></div>' +
            '<div class="table-wrap"><table class="data">' +
            '<thead><tr><th>Product</th><th class="num">Qty</th><th class="num">Revenue</th></tr></thead>' +
            '<tbody>' + topRows + '</tbody></table></div>' +
            '</section>' +
            '</div>';
    }

    POS.Views = POS.Views || {};
    POS.Views.dashboard = {
        title: "Dashboard",
        subtitle: "Today at a glance",
        roles: ["admin"],
        render: render
    };
})();

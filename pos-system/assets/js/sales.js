/* ============================================================
   sales.js — completed sales history, details and reprints
   ============================================================ */

(function () {
    "use strict";

    var POS = (window.POS = window.POS || {});
    var U = POS.Utils;

    var state = { query: "", from: "", to: "", payment: "all" };
    var root = null;

    function visibleSales() {
        var user = POS.Auth.current();
        var list = POS.Store.sales().slice();

        if (user && user.role !== "admin") {
            list = list.filter(function (sale) { return sale.cashierId === user.id; });
        }

        if (state.from || state.to) {
            list = list.filter(function (sale) {
                return U.inRange(sale.createdAt, state.from, state.to);
            });
        }
        if (state.payment !== "all") {
            list = list.filter(function (sale) { return sale.paymentMethod === state.payment; });
        }

        var q = state.query.trim().toLowerCase();
        if (q) {
            list = list.filter(function (sale) {
                return String(sale.receiptNumber || "").toLowerCase().indexOf(q) !== -1 ||
                    String(sale.cashierName || "").toLowerCase().indexOf(q) !== -1;
            });
        }

        return list.sort(function (a, b) {
            return new Date(b.createdAt) - new Date(a.createdAt);
        });
    }

    function itemsOf(sale) {
        return (sale.items || []).reduce(function (n, item) {
            return n + U.toNumber(item.quantity);
        }, 0);
    }

    function renderRows() {
        var tbody = root.querySelector("#salesRows");
        var list = visibleSales();
        var count = root.querySelector("#salesCount");

        count.textContent = list.length + " " + U.plural(list.length, "sale");

        if (!list.length) {
            var user = POS.Auth.current();
            tbody.innerHTML = '<tr><td colspan="7"><div class="empty" style="padding:30px">' +
                '<div class="empty-icon">' + U.icon("receipt") + '</div>' +
                '<strong>No sales found</strong>' +
                '<p>' + (POS.Store.sales().length
                    ? "Try a different date range, payment method or search."
                    : (user && user.role !== "admin"
                        ? "Complete a sale and it will appear here."
                        : "Completed sales will appear here.")) + '</p>' +
                '</div></td></tr>';
            return;
        }

        tbody.innerHTML = list.map(function (sale) {
            return '<tr class="is-clickable" data-view="' + U.escapeHtml(sale.id) + '" tabindex="0">' +
                '<td class="mono small nowrap">' + U.escapeHtml(sale.receiptNumber) + '</td>' +
                '<td class="small nowrap">' + U.escapeHtml(U.fmtDateTime(sale.createdAt)) + '</td>' +
                '<td class="small">' + U.escapeHtml(sale.cashierName || "—") + '</td>' +
                '<td class="num">' + U.round2(itemsOf(sale)) + '</td>' +
                '<td class="small">' + U.escapeHtml(POS.Receipt.paymentLabel(sale.paymentMethod)) + '</td>' +
                '<td class="num nowrap strong">' + U.money(sale.grandTotal) + '</td>' +
                '<td><span class="badge badge-ok">Completed</span></td>' +
                '</tr>';
        }).join("");
    }

    function openDetails(sale) {
        var itemRows = (sale.items || []).map(function (item) {
            return '<tr><td>' + U.escapeHtml(item.name) +
                (item.sku ? '<div class="small muted mono">' + U.escapeHtml(item.sku) + '</div>' : "") + '</td>' +
                '<td class="num">' + U.round2(item.quantity) + '</td>' +
                '<td class="num nowrap">' + U.money(item.unitPrice) + '</td>' +
                '<td class="num nowrap">' + U.money(item.lineTotal) + '</td></tr>';
        }).join("");

        var body =
            '<dl class="kv">' +
            '<dt>Receipt</dt><dd class="mono">' + U.escapeHtml(sale.receiptNumber) + '</dd>' +
            '<dt>Date and time</dt><dd>' + U.escapeHtml(U.fmtDateTime(sale.createdAt)) + '</dd>' +
            '<dt>Cashier</dt><dd>' + U.escapeHtml(sale.cashierName || "—") + '</dd>' +
            '<dt>Status</dt><dd><span class="badge badge-ok">Completed</span></dd>' +
            '<dt>Payment</dt><dd>' + U.escapeHtml(POS.Receipt.paymentLabel(sale.paymentMethod)) + '</dd>' +
            (sale.paymentMethod === "cash"
                ? '<dt>Cash received</dt><dd>' + U.money(sale.amountReceived) + '</dd>' +
                  '<dt>Change</dt><dd>' + U.money(sale.change) + '</dd>'
                : "") +
            '</dl>' +
            '<hr class="divider">' +
            '<div class="table-wrap"><table class="data">' +
            '<thead><tr><th>Item</th><th class="num">Qty</th><th class="num">Unit price</th><th class="num">Line total</th></tr></thead>' +
            '<tbody>' + itemRows + '</tbody></table></div>' +
            '<div class="totals" style="margin-top:14px">' +
            '<div class="total-row"><span>Subtotal</span><span class="amt">' + U.money(sale.subtotal) + '</span></div>' +
            (U.toNumber(sale.discount) > 0
                ? '<div class="total-row discount"><span>Discount</span><span class="amt">-' +
                  U.money(sale.discount) + '</span></div>' : "") +
            (U.toNumber(sale.tax) > 0
                ? '<div class="total-row"><span>Tax</span><span class="amt">' + U.money(sale.tax) + '</span></div>' : "") +
            '<div class="total-row grand"><span>Grand total</span><span class="amt">' +
            U.money(sale.grandTotal) + '</span></div>' +
            '</div>' +
            '<p class="small muted" style="margin-top:12px">Item names and prices are stored with the sale, ' +
            'so later product edits do not change this receipt.</p>';

        U.openModal({
            title: "Sale " + sale.receiptNumber,
            body: body,
            wide: true,
            actions: [
                { label: "Close", className: "btn-ghost" },
                {
                    label: "Print receipt",
                    className: "btn-primary",
                    close: false,
                    onClick: function () { POS.Receipt.print(sale); }
                }
            ]
        });
    }

    function exportCsv() {
        var list = visibleSales();
        var rows = list.map(function (sale) {
            return [sale.receiptNumber, U.fmtDateTime(sale.createdAt), sale.cashierName || "",
                itemsOf(sale), POS.Receipt.paymentLabel(sale.paymentMethod),
                sale.subtotal, sale.discount, sale.tax, sale.grandTotal,
                sale.amountReceived, sale.change, sale.status];
        });
        U.download("sales-" + U.todayKey() + ".csv", U.toCsv(
            ["Receipt", "Date", "Cashier", "Items", "Payment", "Subtotal", "Discount",
                "Tax", "Grand total", "Amount received", "Change", "Status"], rows),
            "text/csv;charset=utf-8");
    }

    function render(container) {
        root = container;
        var user = POS.Auth.current();
        var isAdmin = user && user.role === "admin";

        container.innerHTML =
            '<div class="page-toolbar">' +
            '<button class="btn btn-secondary" type="button" data-export>' + U.icon("download") + ' Export CSV</button>' +
            '<span class="spacer"></span>' +
            '<span class="muted small" id="salesCount"></span>' +
            '</div>' +

            '<div class="toolbar-card">' +
            '<div class="field grow"><label class="sr-only" for="salesSearch">Search sales</label>' +
            '<input id="salesSearch" class="input search-input" type="search" ' +
            'placeholder="Search receipt number or cashier" value="' + U.escapeHtml(state.query) + '"></div>' +
            '<div class="field"><label for="salesFrom">From</label>' +
            '<input id="salesFrom" class="input" type="date" value="' + U.escapeHtml(state.from) + '"></div>' +
            '<div class="field"><label for="salesTo">To</label>' +
            '<input id="salesTo" class="input" type="date" value="' + U.escapeHtml(state.to) + '"></div>' +
            '<div class="field"><label for="salesPayment">Payment</label>' +
            '<select id="salesPayment" class="input">' +
            '<option value="all">All methods</option>' +
            ["cash", "card", "bank", "other"].map(function (method) {
                return '<option value="' + method + '"' +
                    (state.payment === method ? " selected" : "") + '>' +
                    POS.Receipt.paymentLabel(method) + '</option>';
            }).join("") + '</select></div>' +
            '</div>' +

            (isAdmin ? "" :
                '<p class="small muted" style="margin-top:-6px">Showing only sales completed by your account.</p>') +

            '<div class="card flush">' +
            '<div class="table-wrap"><table class="data">' +
            '<thead><tr><th>Receipt</th><th>Date and time</th><th>Cashier</th>' +
            '<th class="num">Items</th><th>Payment</th><th class="num">Total</th><th>Status</th></tr></thead>' +
            '<tbody id="salesRows"></tbody></table></div>' +
            '</div>';

        renderRows();

        container.querySelector("#salesSearch").addEventListener("input", U.debounce(function (event) {
            state.query = event.target.value;
            renderRows();
        }, 120));

        ["salesFrom", "salesTo"].forEach(function (id) {
            container.querySelector("#" + id).addEventListener("change", function (event) {
                if (id === "salesFrom") state.from = event.target.value;
                else state.to = event.target.value;
                renderRows();
            });
        });

        container.querySelector("#salesPayment").addEventListener("change", function (event) {
            state.payment = event.target.value;
            renderRows();
        });

        container.onclick = function (event) {
            if (event.target.closest("[data-export]")) { exportCsv(); return; }
            var row = event.target.closest("[data-view]");
            if (row) {
                var sale = POS.Store.sales().find(function (s) { return s.id === row.getAttribute("data-view"); });
                if (sale) openDetails(sale);
            }
        };

        container.querySelector("#salesRows").addEventListener("keydown", function (event) {
            if (event.key !== "Enter" && event.key !== " ") return;
            var row = event.target.closest("[data-view]");
            if (!row) return;
            event.preventDefault();
            var sale = POS.Store.sales().find(function (s) { return s.id === row.getAttribute("data-view"); });
            if (sale) openDetails(sale);
        });
    }

    POS.Views = POS.Views || {};
    POS.Views.sales = {
        title: "Sales",
        subtitle: "Completed transactions and receipts",
        roles: ["admin", "cashier"],
        render: render
    };
})();

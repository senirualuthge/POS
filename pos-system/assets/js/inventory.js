/* ============================================================
   inventory.js — stock levels, adjustments and movement history
   ============================================================ */

(function () {
    "use strict";

    var POS = (window.POS = window.POS || {});
    var U = POS.Utils;

    var state = { query: "", level: "all", movementProduct: "all", movementType: "all" };
    var root = null;

    function levelOf(product) {
        var stock = U.toNumber(product.stock);
        var threshold = U.toNumber(product.lowStockThreshold, POS.Store.settings().lowStockThreshold);
        if (stock <= 0) return "out";
        if (stock <= threshold) return "low";
        return "ok";
    }

    function levelBadge(product) {
        var level = levelOf(product);
        var stock = U.toNumber(product.stock);
        var unit = U.escapeHtml(product.unit || "item");
        if (level === "out") return '<span class="badge badge-danger">Out of stock</span>';
        if (level === "low") return '<span class="badge badge-warn">' + stock + " " + unit + ' — low</span>';
        return '<span class="badge badge-ok">' + stock + " " + unit + '</span>';
    }

    function lastMovement(productId) {
        var found = null;
        POS.Store.movements().forEach(function (m) {
            if (m.productId !== productId) return;
            if (!found || new Date(m.createdAt) > new Date(found.createdAt)) found = m;
        });
        return found;
    }

    function filteredProducts() {
        var q = state.query.trim().toLowerCase();
        return POS.Store.products().filter(function (p) {
            if (q && String(p.name).toLowerCase().indexOf(q) === -1 &&
                String(p.sku || "").toLowerCase().indexOf(q) === -1) return false;
            var level = levelOf(p);
            if (state.level === "low" && level !== "low" && level !== "out") return false;
            if (state.level === "out" && level !== "out") return false;
            if (state.level === "ok" && level !== "ok") return false;
            return true;
        });
    }

    function renderRows() {
        var tbody = root.querySelector("#inventoryRows");
        var list = filteredProducts();

        if (!list.length) {
            tbody.innerHTML = '<tr><td colspan="6"><div class="empty" style="padding:28px">' +
                '<strong>' + (POS.Store.products().length ? "No products match this filter" : "No products yet") + '</strong>' +
                '<p>' + (POS.Store.products().length
                    ? "Try another search or stock level."
                    : "Add products first; their stock appears here.") + '</p></div></td></tr>';
            return;
        }

        tbody.innerHTML = list.map(function (product) {
            var movement = lastMovement(product.id);
            var level = levelOf(product);
            return '<tr>' +
                '<td><strong>' + U.escapeHtml(product.name) + '</strong>' +
                (product.sku ? '<div class="small muted mono">' + U.escapeHtml(product.sku) + '</div>' : "") + '</td>' +
                '<td class="small">' + U.escapeHtml(POS.Store.categoryName(product.categoryId)) + '</td>' +
                '<td>' + levelBadge(product) + '</td>' +
                '<td class="num small">' + U.toNumber(product.lowStockThreshold) + '</td>' +
                '<td class="small muted nowrap">' + (movement
                    ? U.escapeHtml(U.fmtDate(movement.createdAt)) + " · " + U.escapeHtml(movement.reason)
                    : "—") + '</td>' +
                '<td><div class="table-actions">' +
                '<button type="button" class="btn btn-sm btn-secondary" data-adjust="' +
                U.escapeHtml(product.id) + '"' + (product.status !== "active" ? " disabled" : "") + '>Adjust</button>' +
                '</div></td>' +
                '</tr>';
        }).join("");
    }

    function renderMovements() {
        var tbody = root.querySelector("#movementRows");
        var list = POS.Store.movements().slice().sort(function (a, b) {
            return new Date(b.createdAt) - new Date(a.createdAt);
        });

        if (state.movementProduct !== "all") {
            list = list.filter(function (m) { return m.productId === state.movementProduct; });
        }
        if (state.movementType !== "all") {
            list = list.filter(function (m) { return m.type === state.movementType; });
        }
        list = list.slice(0, 60);

        if (!list.length) {
            tbody.innerHTML = '<tr><td colspan="5" class="table-empty">No stock movements recorded yet.</td></tr>';
            return;
        }

        tbody.innerHTML = list.map(function (m) {
            var positive = U.toNumber(m.quantityChange) > 0;
            return '<tr>' +
                '<td class="small nowrap">' + U.escapeHtml(U.fmtDateTime(m.createdAt)) + '</td>' +
                '<td>' + U.escapeHtml(m.productName || (POS.Store.product(m.productId) || {}).name || "—") + '</td>' +
                '<td>' + (m.type === "stock_in"
                    ? '<span class="badge badge-ok">Stock in</span>'
                    : '<span class="badge badge-warn">Stock out</span>') + '</td>' +
                '<td class="num ' + (positive ? "ok-text" : "danger-text") + '">' +
                (positive ? "+" : "") + U.round2(m.quantityChange) + '</td>' +
                '<td class="small">' + U.escapeHtml(m.reason) + '</td>' +
                '</tr>';
        }).join("");
    }

    function openAdjust(product) {
        var current = U.toNumber(product.stock);
        var unit = product.unit || "item";
        var user = POS.Auth.current();

        var modal = U.openModal({
            title: "Adjust stock — " + product.name,
            body:
                '<div class="summary-box"><div class="total-row"><span>Current stock</span>' +
                '<span class="amt strong">' + current + " " + U.escapeHtml(unit) + '</span></div></div>' +
                '<form id="adjustForm" novalidate>' +
                '<div class="pay-options">' +
                '<label class="pay-option"><input type="radio" name="direction" value="in" checked>' +
                '<span>Stock in</span></label>' +
                '<label class="pay-option"><input type="radio" name="direction" value="out">' +
                '<span>Stock out</span></label>' +
                '</div>' +
                '<div class="field"><label for="adjQty">Quantity</label>' +
                '<input id="adjQty" name="quantity" type="number" min="0" step="0.01" value="1">' +
                '<p class="hint" id="adjPreview">New stock will be ' + U.round2(current + 1) + " " + U.escapeHtml(unit) + '</p>' +
                '<p class="field-error" data-error="quantity"></p></div>' +
                '<div class="field"><label for="adjReason">Reason <span class="danger-text">*</span></label>' +
                '<input id="adjReason" name="reason" type="text" maxlength="120" ' +
                'placeholder="e.g. Delivery received, damaged, stock count">' +
                '<p class="field-error" data-error="reason"></p></div>' +
                '<p class="form-error" id="adjustError" role="alert"></p>' +
                '<p class="small muted">Every adjustment is recorded in the movement history with your name.</p>' +
                '</form>',
            actions: [
                { label: "Cancel", className: "btn-ghost" },
                {
                    label: "Record adjustment",
                    className: "btn-primary",
                    close: false,
                    onClick: function () {
                        var direction = modal.body.querySelector('input[name="direction"]:checked').value;
                        var qty = U.toNumber(modal.body.querySelector("#adjQty").value);
                        var reason = modal.body.querySelector("#adjReason").value.trim();
                        var error = modal.body.querySelector("#adjustError");
                        var qtyError = modal.body.querySelector('[data-error="quantity"]');
                        var reasonError = modal.body.querySelector('[data-error="reason"]');

                        qtyError.textContent = "";
                        reasonError.textContent = "";
                        error.textContent = "";

                        if (!(qty > 0)) {
                            qtyError.textContent = "Enter a quantity greater than zero.";
                            return false;
                        }
                        if (!reason) {
                            reasonError.textContent = "A reason is required.";
                            return false;
                        }

                        var change = direction === "in" ? qty : -qty;

                        try {
                            POS.Store.adjustStock({
                                productId: product.id,
                                quantityChange: change,
                                reason: reason,
                                operatorId: user ? user.id : ""
                            });
                        } catch (err) {
                            error.textContent = err.message;
                            return false;
                        }

                        modal.close();
                        U.toast("Stock updated for " + product.name + ".", "success");
                        render(root);
                        return false;
                    }
                }
            ]
        });

        var qtyInput = modal.body.querySelector("#adjQty");
        var preview = modal.body.querySelector("#adjPreview");

        function refreshPreview() {
            var direction = modal.body.querySelector('input[name="direction"]:checked').value;
            var qty = U.toNumber(qtyInput.value);
            var next = U.round2(current + (direction === "in" ? qty : -qty));
            preview.textContent = "New stock will be " + next + " " + unit + (next < 0 ? " (not allowed)" : "");
            preview.className = "hint" + (next < 0 ? " danger-text" : "");
        }

        modal.body.addEventListener("change", refreshPreview);
        qtyInput.addEventListener("input", refreshPreview);
    }

    function exportStock() {
        var rows = filteredProducts().map(function (p) {
            return [p.name, p.sku || "", POS.Store.categoryName(p.categoryId), p.stock, p.unit,
                p.lowStockThreshold, p.status, p.sellingPrice, p.costPrice === null ? "" : p.costPrice];
        });
        U.download("stock-" + U.todayKey() + ".csv", U.toCsv(
            ["Product", "SKU", "Category", "Stock", "Unit", "Low stock threshold",
                "Status", "Selling price", "Cost price"], rows), "text/csv;charset=utf-8");
    }

    function exportMovements() {
        var rows = POS.Store.movements().slice().sort(function (a, b) {
            return new Date(b.createdAt) - new Date(a.createdAt);
        }).map(function (m) {
            var user = POS.Store.user(m.operatorId);
            return [U.fmtDateTime(m.createdAt), m.productName || "", m.type, m.quantityChange,
                m.reason, user ? user.username : ""];
        });
        U.download("stock-movements-" + U.todayKey() + ".csv", U.toCsv(
            ["Date", "Product", "Type", "Quantity change", "Reason", "Operator"], rows),
            "text/csv;charset=utf-8");
    }

    function render(container) {
        root = container;

        var products = POS.Store.products();
        var low = products.filter(function (p) { return levelOf(p) === "low"; });
        var out = products.filter(function (p) { return levelOf(p) === "out"; });
        var stockValue = products.reduce(function (sum, p) {
            if (p.costPrice === null || p.costPrice === undefined) return sum;
            return sum + U.toNumber(p.stock) * U.toNumber(p.costPrice);
        }, 0);

        container.innerHTML =
            '<div class="page-toolbar">' +
            '<button class="btn btn-secondary" type="button" data-export-stock>' + U.icon("download") + ' Export stock CSV</button>' +
            '<button class="btn btn-secondary" type="button" data-export-movements>' + U.icon("download") + ' Export movements</button>' +
            '</div>' +

            '<div class="grid-3 section">' +
            '<div class="stat' + (low.length + out.length ? " is-warn" : "") + '">' +
            '<span class="stat-label">Needs attention</span>' +
            '<span class="stat-value">' + (low.length + out.length) + '</span>' +
            '<span class="stat-note">' + low.length + " low · " + out.length + " out of stock</span></div>" +
            '<div class="stat"><span class="stat-label">Active products</span>' +
            '<span class="stat-value">' + POS.Store.activeProducts().length + '</span>' +
            '<span class="stat-note">Available in the till</span></div>' +
            '<div class="stat"><span class="stat-label">Stock value at cost</span>' +
            '<span class="stat-value">' + U.money(stockValue) + '</span>' +
            '<span class="stat-note">Only products with a cost price</span></div>' +
            '</div>' +

            '<section class="card section">' +
            '<div class="card-head"><h2>Stock levels</h2><span class="spacer"></span></div>' +
            '<div class="toolbar-card" style="margin-bottom:12px;padding:0;border:0;background:none">' +
            '<div class="field grow"><label class="sr-only" for="invSearch">Search stock</label>' +
            '<input id="invSearch" class="input search-input" type="search" placeholder="Search name or SKU" value="' +
            U.escapeHtml(state.query) + '"></div>' +
            '<div class="field"><label for="invLevel">Stock level</label><select id="invLevel" class="input">' +
            '<option value="all"' + (state.level === "all" ? " selected" : "") + '>All products</option>' +
            '<option value="low"' + (state.level === "low" ? " selected" : "") + '>Low or out</option>' +
            '<option value="out"' + (state.level === "out" ? " selected" : "") + '>Out of stock</option>' +
            '<option value="ok"' + (state.level === "ok" ? " selected" : "") + '>Healthy stock</option>' +
            '</select></div></div>' +
            '<div class="table-wrap"><table class="data">' +
            '<thead><tr><th>Product</th><th>Category</th><th>Stock</th><th class="num">Threshold</th>' +
            '<th>Last movement</th><th></th></tr></thead>' +
            '<tbody id="inventoryRows"></tbody></table></div>' +
            '</section>' +

            '<section class="card section">' +
            '<div class="card-head"><h2>Stock movement history</h2><span class="spacer"></span>' +
            '<span class="small muted">Last 60 entries</span></div>' +
            '<div class="toolbar-card" style="margin-bottom:12px;padding:0;border:0;background:none">' +
            '<div class="field"><label for="movProduct">Product</label><select id="movProduct" class="input">' +
            '<option value="all">All products</option>' +
            products.map(function (p) {
                return '<option value="' + U.escapeHtml(p.id) + '"' +
                    (state.movementProduct === p.id ? " selected" : "") + '>' + U.escapeHtml(p.name) + '</option>';
            }).join("") + '</select></div>' +
            '<div class="field"><label for="movType">Type</label><select id="movType" class="input">' +
            '<option value="all"' + (state.movementType === "all" ? " selected" : "") + '>All movements</option>' +
            '<option value="stock_in"' + (state.movementType === "stock_in" ? " selected" : "") + '>Stock in</option>' +
            '<option value="stock_out"' + (state.movementType === "stock_out" ? " selected" : "") + '>Stock out</option>' +
            '</select></div></div>' +
            '<div class="table-wrap"><table class="data">' +
            '<thead><tr><th>Date</th><th>Product</th><th>Type</th><th class="num">Change</th><th>Reason</th></tr></thead>' +
            '<tbody id="movementRows"></tbody></table></div>' +
            '</section>';

        renderRows();
        renderMovements();

        container.querySelector("#invSearch").addEventListener("input", U.debounce(function (event) {
            state.query = event.target.value;
            renderRows();
        }, 120));

        container.querySelector("#invLevel").addEventListener("change", function (event) {
            state.level = event.target.value;
            renderRows();
        });

        container.querySelector("#movProduct").addEventListener("change", function (event) {
            state.movementProduct = event.target.value;
            renderMovements();
        });
        container.querySelector("#movType").addEventListener("change", function (event) {
            state.movementType = event.target.value;
            renderMovements();
        });

        container.onclick = function (event) {
            var adjust = event.target.closest("[data-adjust]");
            if (adjust) {
                var product = POS.Store.product(adjust.getAttribute("data-adjust"));
                if (product) openAdjust(product);
                return;
            }
            if (event.target.closest("[data-export-stock]")) { exportStock(); return; }
            if (event.target.closest("[data-export-movements]")) exportMovements();
        };
    }

    POS.Views = POS.Views || {};
    POS.Views.inventory = {
        title: "Inventory",
        subtitle: "Stock levels and movement history",
        roles: ["admin"],
        render: render
    };
})();

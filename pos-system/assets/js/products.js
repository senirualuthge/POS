/* ============================================================
   products.js — catalogue management
   Products are deactivated, never deleted, so receipts stay valid.
   ============================================================ */

(function () {
    "use strict";

    var POS = (window.POS = window.POS || {});
    var U = POS.Utils;
    var V = POS.Validation;

    var state = { query: "", category: "all", status: "all", sort: "name-asc" };
    var root = null;

    function products() {
        return POS.Store.products();
    }

    function filtered() {
        var q = state.query.trim().toLowerCase();
        var list = products().slice();

        if (q) {
            list = list.filter(function (p) {
                return [p.name, p.sku].some(function (value) {
                    return String(value || "").toLowerCase().indexOf(q) !== -1;
                });
            });
        }
        if (state.category !== "all") {
            list = list.filter(function (p) { return p.categoryId === state.category; });
        }
        if (state.status !== "all") {
            list = list.filter(function (p) { return p.status === state.status; });
        }

        var parts = state.sort.split("-");
        var key = parts[0] === "updated" ? "updatedAt" : parts[0];
        if (key === "name" || key === "updatedAt") {
            return U.sortBy(list, key, parts[1]);
        }
        return U.sortBy(list, key, parts[1]);
    }

    function stockBadge(product) {
        var threshold = U.toNumber(product.lowStockThreshold, POS.Store.settings().lowStockThreshold);
        var stock = U.toNumber(product.stock);
        var unit = product.unit || "item";
        if (stock <= 0) return '<span class="badge badge-danger">Out of stock</span>';
        if (stock <= threshold) return '<span class="badge badge-warn">' + stock + " " + U.escapeHtml(unit) + '</span>';
        return '<span class="badge badge-neutral">' + stock + " " + U.escapeHtml(unit) + '</span>';
    }

    function statusBadge(product) {
        return product.status === "active"
            ? '<span class="badge badge-ok">Active</span>'
            : '<span class="badge badge-neutral">Inactive</span>';
    }

    function renderTable() {
        var list = filtered();
        var tbody = root.querySelector("#productRows");
        var summary = root.querySelector("#productCount");
        var all = products();

        summary.textContent = all.length
            ? all.length + " " + U.plural(all.length, "product") + " · " +
              all.filter(function (p) { return p.status === "active"; }).length + " active"
            : "No products yet";

        if (!list.length) {
            tbody.innerHTML = '<tr><td colspan="7"><div class="empty">' +
                '<div class="empty-icon">' + U.icon("box") + '</div>' +
                '<strong>' + (all.length ? "No products match your filters" : "Your catalogue is empty") + '</strong>' +
                '<p>' + (all.length
                    ? "Try a different search, category or status."
                    : "Add your first product to start selling. Stock is tracked from the moment you begin.") + '</p>' +
                (all.length ? "" : '<button class="btn btn-primary" type="button" data-add>Add a product</button>') +
                '</div></td></tr>';
            return;
        }

        tbody.innerHTML = list.map(function (p) {
            var category = POS.Store.category(p.categoryId);
            return '<tr>' +
                '<td><button type="button" class="link-name" data-view="' + U.escapeHtml(p.id) + '">' +
                U.escapeHtml(p.name) + '</button>' +
                (p.sku ? '<div class="small muted mono">' + U.escapeHtml(p.sku) + '</div>' : "") + '</td>' +
                '<td class="small">' + U.escapeHtml(category ? category.name : "Uncategorised") + '</td>' +
                '<td class="num nowrap">' + U.money(p.sellingPrice) + '</td>' +
                '<td>' + stockBadge(p) + '</td>' +
                '<td>' + statusBadge(p) + '</td>' +
                '<td class="small muted nowrap">' + U.escapeHtml(U.fmtDate(p.updatedAt || p.createdAt)) + '</td>' +
                '<td><div class="table-actions">' +
                '<button type="button" class="btn btn-sm btn-secondary" data-edit="' + U.escapeHtml(p.id) + '">Edit</button>' +
                '<button type="button" class="btn btn-sm btn-ghost" data-toggle="' + U.escapeHtml(p.id) + '">' +
                (p.status === "active" ? "Deactivate" : "Activate") + '</button>' +
                '</div></td>' +
                '</tr>';
        }).join("");
    }

    function applyErrors(scope, errors) {
        U.$$("[data-error]", scope).forEach(function (el) { el.textContent = ""; });
        U.$$("[name]", scope).forEach(function (el) { el.removeAttribute("aria-invalid"); });
        var first = null;
        Object.keys(errors).forEach(function (key) {
            var slot = scope.querySelector('[data-error="' + key + '"]');
            if (slot) slot.textContent = errors[key];
            var field = scope.querySelector('[name="' + key + '"]');
            if (field) {
                field.setAttribute("aria-invalid", "true");
                if (!first) first = field;
            }
        });
        if (first) first.focus();
    }

    function categoryOptions(selectedId, includeId) {
        return POS.Store.categories().filter(function (c) {
            return c.status === "active" || c.id === includeId;
        }).map(function (c) {
            return '<option value="' + U.escapeHtml(c.id) + '"' + (c.id === selectedId ? " selected" : "") + '>' +
                U.escapeHtml(c.name) + (c.status !== "active" ? " (inactive)" : "") + '</option>';
        }).join("");
    }

    function openForm(product) {
        var isEdit = !!product;
        var settings = POS.Store.settings();
        var defaultThreshold = product
            ? product.lowStockThreshold
            : settings.lowStockThreshold;

        var body =
            '<form id="productForm" novalidate>' +
            '<div class="form-grid">' +
            '<div class="field span-2"><label for="pfName">Product name <span class="danger-text">*</span></label>' +
            '<input id="pfName" name="name" type="text" maxlength="80" value="' +
            U.escapeHtml(product ? product.name : "") + '"><p class="field-error" data-error="name"></p></div>' +

            '<div class="field"><label for="pfSku">SKU or barcode</label>' +
            '<input id="pfSku" name="sku" type="text" maxlength="40" placeholder="Optional, must be unique" value="' +
            U.escapeHtml(product && product.sku ? product.sku : "") + '"><p class="field-error" data-error="sku"></p></div>' +

            '<div class="field"><label for="pfCategory">Category</label>' +
            '<select id="pfCategory" name="categoryId">' + categoryOptions(product ? product.categoryId : "cat_general", product ? product.categoryId : null) +
            '</select><p class="field-error" data-error="categoryId"></p></div>' +

            '<div class="field"><label for="pfPrice">Selling price <span class="danger-text">*</span></label>' +
            '<input id="pfPrice" name="sellingPrice" type="number" min="0" step="0.01" value="' +
            U.escapeHtml(product ? product.sellingPrice : "") + '"><p class="field-error" data-error="sellingPrice"></p></div>' +

            '<div class="field"><label for="pfCost">Cost price</label>' +
            '<input id="pfCost" name="costPrice" type="number" min="0" step="0.01" placeholder="Optional" value="' +
            U.escapeHtml(product && product.costPrice !== null && product.costPrice !== undefined ? product.costPrice : "") +
            '"><p class="field-error" data-error="costPrice"></p></div>' +

            '<div class="field"><label for="pfUnit">Unit</label>' +
            '<select id="pfUnit" name="unit">' +
            ["item", "kg", "litre", "pack", "bottle", "box"].map(function (unit) {
                return '<option value="' + unit + '"' +
                    ((product ? product.unit : "item") === unit ? " selected" : "") + '>' + unit + '</option>';
            }).join("") +
            '</select><p class="field-error" data-error="unit"></p></div>' +

            (isEdit
                ? '<div class="field"><label for="pfStatus">Status</label><select id="pfStatus" name="status">' +
                  '<option value="active"' + (product.status === "active" ? " selected" : "") + '>Active</option>' +
                  '<option value="inactive"' + (product.status !== "active" ? " selected" : "") + '>Inactive</option>' +
                  '</select><p class="field-error" data-error="status"></p></div>'
                : '<div class="field"><label for="pfStock">Opening stock</label>' +
                  '<input id="pfStock" name="stock" type="number" min="0" step="0.01" value="0">' +
                  '<p class="field-error" data-error="stock"></p></div>') +

            '<div class="field"><label for="pfThreshold">Low-stock threshold</label>' +
            '<input id="pfThreshold" name="lowStockThreshold" type="number" min="0" step="0.01" value="' +
            U.escapeHtml(defaultThreshold) + '"><p class="field-error" data-error="lowStockThreshold"></p></div>' +

            '<div class="field span-2"><label for="pfDesc">Description</label>' +
            '<textarea id="pfDesc" name="description" rows="2" maxlength="300">' +
            U.escapeHtml(product && product.description ? product.description : "") + '</textarea>' +
            '<p class="field-error" data-error="description"></p></div>' +
            '</div>' +
            (isEdit
                ? '<p class="hint small muted">Stock is changed from Inventory so every movement has a reason. ' +
                  'Products are never deleted, so old receipts stay correct.</p>'
                : '<p class="hint small muted">Opening stock is recorded as a stock movement.</p>') +
            '</form>';

        var modal = U.openModal({
            title: isEdit ? "Edit product" : "Add product",
            body: body,
            wide: true,
            actions: [
                { label: "Cancel", className: "btn-ghost" },
                {
                    label: isEdit ? "Save changes" : "Add product",
                    className: "btn-primary",
                    close: false,
                    onClick: function () {
                        var form = modal.body.querySelector("#productForm");
                        var input = {
                            id: product ? product.id : undefined,
                            name: form.querySelector('[name="name"]').value,
                            sku: form.querySelector('[name="sku"]').value,
                            categoryId: form.querySelector('[name="categoryId"]').value,
                            unit: form.querySelector('[name="unit"]').value,
                            sellingPrice: form.querySelector('[name="sellingPrice"]').value,
                            costPrice: form.querySelector('[name="costPrice"]').value,
                            stock: form.querySelector('[name="stock"]')
                                ? form.querySelector('[name="stock"]').value
                                : (product ? product.stock : 0),
                            lowStockThreshold: form.querySelector('[name="lowStockThreshold"]').value,
                            description: form.querySelector('[name="description"]').value,
                            status: form.querySelector('[name="status"]')
                                ? form.querySelector('[name="status"]').value
                                : "active",
                            originalCategoryId: product ? product.categoryId : ""
                        };

                        var result = V.product(input, {
                            products: products(),
                            categories: POS.Store.categories()
                        });
                        if (!result.ok) {
                            applyErrors(modal.body, result.errors);
                            return false;
                        }

                        var now = new Date().toISOString();
                        var user = POS.Auth.current();

                        try {
                            if (isEdit) {
                                var updated = Object.assign({}, product, {
                                    name: input.name.trim(),
                                    sku: input.sku.trim(),
                                    categoryId: input.categoryId,
                                    unit: input.unit,
                                    sellingPrice: U.round2(U.toNumber(input.sellingPrice)),
                                    costPrice: String(input.costPrice).trim() === ""
                                        ? null : U.round2(U.toNumber(input.costPrice)),
                                    lowStockThreshold: U.round2(U.toNumber(input.lowStockThreshold)),
                                    description: input.description.trim(),
                                    status: input.status,
                                    updatedAt: now
                                });
                                POS.Store.updateProduct(updated);
                                U.toast("Product updated.", "success");
                            } else {
                                var record = {
                                    id: U.uid("prd"),
                                    name: input.name.trim(),
                                    sku: input.sku.trim(),
                                    categoryId: input.categoryId,
                                    description: input.description.trim(),
                                    sellingPrice: U.round2(U.toNumber(input.sellingPrice)),
                                    costPrice: String(input.costPrice).trim() === ""
                                        ? null : U.round2(U.toNumber(input.costPrice)),
                                    stock: 0,
                                    lowStockThreshold: U.round2(U.toNumber(input.lowStockThreshold)),
                                    unit: input.unit,
                                    status: "active",
                                    createdAt: now,
                                    updatedAt: now
                                };
                                POS.Store.saveProducts(products().concat([record]));

                                var opening = U.round2(U.toNumber(input.stock));
                                if (opening > 0) {
                                    POS.Store.adjustStock({
                                        productId: record.id,
                                        quantityChange: opening,
                                        reason: "Opening stock",
                                        operatorId: user ? user.id : ""
                                    });
                                }
                                U.toast("Product added.", "success");
                            }
                        } catch (err) {
                            U.toast(err.message, "error");
                            return false;
                        }

                        modal.close();
                        renderTable();
                        return false;
                    }
                }
            ]
        });
    }

    function openDetails(product) {
        var soldQty = 0;
        var revenue = 0;
        var salesCount = 0;

        POS.Store.sales().forEach(function (sale) {
            var hit = false;
            (sale.items || []).forEach(function (item) {
                if (item.productId !== product.id) return;
                hit = true;
                soldQty += U.toNumber(item.quantity);
                revenue += U.toNumber(item.lineTotal);
            });
            if (hit) salesCount += 1;
        });

        var movements = POS.Store.movements().filter(function (m) {
            return m.productId === product.id;
        }).sort(function (a, b) {
            return new Date(b.createdAt) - new Date(a.createdAt);
        }).slice(0, 5);

        var movementRows = movements.length
            ? movements.map(function (m) {
                return '<tr><td class="small nowrap">' + U.escapeHtml(U.fmtDate(m.createdAt)) + '</td>' +
                    '<td class="num ' + (m.quantityChange > 0 ? "ok-text" : "danger-text") + '">' +
                    (m.quantityChange > 0 ? "+" : "") + m.quantityChange + '</td>' +
                    '<td class="small">' + U.escapeHtml(m.reason) + '</td></tr>';
            }).join("")
            : '<tr><td colspan="3" class="table-empty">No stock movements yet.</td></tr>';

        var body =
            '<dl class="kv">' +
            '<dt>Name</dt><dd>' + U.escapeHtml(product.name) + '</dd>' +
            '<dt>SKU / barcode</dt><dd>' + (product.sku ? U.escapeHtml(product.sku) : "—") + '</dd>' +
            '<dt>Category</dt><dd>' + U.escapeHtml(POS.Store.categoryName(product.categoryId)) + '</dd>' +
            '<dt>Selling price</dt><dd>' + U.money(product.sellingPrice) + '</dd>' +
            '<dt>Cost price</dt><dd>' + (product.costPrice === null || product.costPrice === undefined
                ? "—" : U.money(product.costPrice)) + '</dd>' +
            '<dt>Stock on hand</dt><dd>' + U.toNumber(product.stock) + " " + U.escapeHtml(product.unit) +
            " (threshold " + U.toNumber(product.lowStockThreshold) + ')</dd>' +
            '<dt>Status</dt><dd>' + (product.status === "active" ? "Active" : "Inactive") + '</dd>' +
            '<dt>Created</dt><dd>' + U.escapeHtml(U.fmtDateTime(product.createdAt)) + '</dd>' +
            '<dt>Updated</dt><dd>' + U.escapeHtml(U.fmtDateTime(product.updatedAt || product.createdAt)) + '</dd>' +
            (product.description ? '<dt>Description</dt><dd>' + U.escapeHtml(product.description) + '</dd>' : "") +
            '</dl>' +
            '<hr class="divider">' +
            '<div class="inline" style="gap:18px">' +
            '<span class="small"><strong>' + salesCount + '</strong> sales</span>' +
            '<span class="small"><strong>' + U.round2(soldQty) + '</strong> units sold</span>' +
            '<span class="small"><strong>' + U.money(revenue) + '</strong> revenue</span>' +
            '</div>' +
            '<h3 style="margin:18px 0 6px;font-size:13px">Recent stock movements</h3>' +
            '<div class="table-wrap"><table class="data">' +
            '<thead><tr><th>Date</th><th class="num">Change</th><th>Reason</th></tr></thead>' +
            '<tbody>' + movementRows + '</tbody></table></div>';

        var modal = U.openModal({
            title: product.name,
            body: body,
            wide: true,
            actions: [
                { label: "Close", className: "btn-ghost" },
                {
                    label: "Edit product",
                    className: "btn-primary",
                    onClick: function () {
                        setTimeout(function () { openForm(product); }, 0);
                    }
                }
            ]
        });
        return modal;
    }

    function toggleStatus(product) {
        var nextActive = product.status !== "active";
        U.confirm({
            title: nextActive ? "Activate product?" : "Deactivate product?",
            message: nextActive
                ? "\u201C" + product.name + "\u201D will be available for new sales again."
                : "\u201C" + product.name + "\u201D will be hidden from new sales. Past receipts are not affected, and you can reactivate it later.",
            confirmText: nextActive ? "Activate" : "Deactivate",
            danger: !nextActive
        }).then(function (yes) {
            if (!yes) return;
            var updated = Object.assign({}, product, {
                status: nextActive ? "active" : "inactive",
                updatedAt: new Date().toISOString()
            });
            POS.Store.updateProduct(updated);
            U.toast(nextActive ? "Product activated." : "Product deactivated.", "success");
            renderTable();
        });
    }

    function render(container) {
        root = container;
        var categories = POS.Store.categories();
        var categoryFilter = '<option value="all">All categories</option>' + categories.map(function (c) {
            return '<option value="' + U.escapeHtml(c.id) + '"' +
                (state.category === c.id ? " selected" : "") + '>' + U.escapeHtml(c.name) + '</option>';
        }).join("");

        container.innerHTML =
            '<div class="page-toolbar">' +
            '<button class="btn btn-primary" type="button" id="addProductBtn">' + U.icon("plus") + ' Add product</button>' +
            '<span class="spacer"></span>' +
            '<span class="muted small" id="productCount"></span>' +
            '</div>' +

            '<div class="toolbar-card">' +
            '<div class="field grow"><label for="pSearch" class="sr-only">Search products</label>' +
            '<input id="pSearch" class="input search-input" type="search" placeholder="Search name, SKU or barcode" value="' +
            U.escapeHtml(state.query) + '"></div>' +
            '<div class="field"><label for="pCategory">Category</label><select id="pCategory" class="input">' +
            categoryFilter + '</select></div>' +
            '<div class="field"><label for="pStatus">Status</label><select id="pStatus" class="input">' +
            '<option value="all"' + (state.status === "all" ? " selected" : "") + '>All</option>' +
            '<option value="active"' + (state.status === "active" ? " selected" : "") + '>Active</option>' +
            '<option value="inactive"' + (state.status === "inactive" ? " selected" : "") + '>Inactive</option>' +
            '</select></div>' +
            '<div class="field"><label for="pSort">Sort</label><select id="pSort" class="input">' +
            '<option value="name-asc"' + (state.sort === "name-asc" ? " selected" : "") + '>Name A–Z</option>' +
            '<option value="name-desc"' + (state.sort === "name-desc" ? " selected" : "") + '>Name Z–A</option>' +
            '<option value="sellingPrice-asc"' + (state.sort === "sellingPrice-asc" ? " selected" : "") + '>Price low–high</option>' +
            '<option value="sellingPrice-desc"' + (state.sort === "sellingPrice-desc" ? " selected" : "") + '>Price high–low</option>' +
            '<option value="stock-asc"' + (state.sort === "stock-asc" ? " selected" : "") + '>Stock low–high</option>' +
            '<option value="stock-desc"' + (state.sort === "stock-desc" ? " selected" : "") + '>Stock high–low</option>' +
            '</select></div>' +
            '</div>' +

            '<div class="card flush">' +
            '<div class="table-wrap"><table class="data">' +
            '<thead><tr><th>Product</th><th>Category</th><th class="num">Price</th>' +
            '<th>Stock</th><th>Status</th><th>Updated</th><th></th></tr></thead>' +
            '<tbody id="productRows"></tbody></table></div>' +
            '</div>';

        renderTable();

        container.querySelector("#addProductBtn").addEventListener("click", function () {
            openForm(null);
        });

        var search = container.querySelector("#pSearch");
        search.addEventListener("input", U.debounce(function () {
            state.query = search.value;
            renderTable();
        }, 120));

        container.querySelector("#pCategory").addEventListener("change", function (event) {
            state.category = event.target.value;
            renderTable();
        });
        container.querySelector("#pStatus").addEventListener("change", function (event) {
            state.status = event.target.value;
            renderTable();
        });
        container.querySelector("#pSort").addEventListener("change", function (event) {
            state.sort = event.target.value;
            renderTable();
        });

        container.addEventListener("click", function (event) {
            var add = event.target.closest("[data-add]");
            if (add) { openForm(null); return; }

            var view = event.target.closest("[data-view]");
            if (view) {
                var product = POS.Store.product(view.getAttribute("data-view"));
                if (product) openDetails(product);
                return;
            }

            var edit = event.target.closest("[data-edit]");
            if (edit) {
                var editProduct = POS.Store.product(edit.getAttribute("data-edit"));
                if (editProduct) openForm(editProduct);
                return;
            }

            var toggle = event.target.closest("[data-toggle]");
            if (toggle) {
                var toggleProduct = POS.Store.product(toggle.getAttribute("data-toggle"));
                if (toggleProduct) toggleStatus(toggleProduct);
            }
        });
    }

    POS.Views = POS.Views || {};
    POS.Views.products = {
        title: "Products",
        subtitle: "Catalogue, prices and status",
        roles: ["admin"],
        render: render
    };
})();

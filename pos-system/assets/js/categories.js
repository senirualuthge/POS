/* ============================================================
   categories.js — category add, rename, deactivate
   ============================================================ */

(function () {
    "use strict";

    var POS = (window.POS = window.POS || {});
    var U = POS.Utils;
    var V = POS.Validation;

    var root = null;

    function counts(categoryId) {
        var all = POS.Store.products().filter(function (p) { return p.categoryId === categoryId; });
        return {
            all: all.length,
            active: all.filter(function (p) { return p.status === "active"; }).length
        };
    }

    function renderTable() {
        var tbody = root.querySelector("#categoryRows");
        var list = POS.Store.categories();

        tbody.innerHTML = list.map(function (category) {
            var c = counts(category.id);
            var isDefault = category.id === "cat_general";
            return '<tr>' +
                '<td><strong>' + U.escapeHtml(category.name) + '</strong>' +
                (isDefault ? ' <span class="badge badge-info">Default</span>' : "") + '</td>' +
                '<td class="num">' + c.active + (c.all !== c.active ? ' <span class="muted small">/ ' + c.all + '</span>' : "") + '</td>' +
                '<td>' + (category.status === "active"
                    ? '<span class="badge badge-ok">Active</span>'
                    : '<span class="badge badge-neutral">Inactive</span>') + '</td>' +
                '<td class="small muted nowrap">' + U.escapeHtml(U.fmtDate(category.createdAt)) + '</td>' +
                '<td><div class="table-actions">' +
                '<button type="button" class="btn btn-sm btn-secondary" data-rename="' + U.escapeHtml(category.id) + '">Rename</button>' +
                (isDefault ? '<span class="small muted">Always available</span>' :
                    '<button type="button" class="btn btn-sm btn-ghost" data-toggle="' + U.escapeHtml(category.id) + '">' +
                    (category.status === "active" ? "Deactivate" : "Activate") + '</button>') +
                '</div></td>' +
                '</tr>';
        }).join("");
    }

    function addCategory() {
        var input = root.querySelector("#newCategory");
        var error = root.querySelector("#newCategoryError");
        var result = V.category(input.value, { categories: POS.Store.categories() });

        if (!result.ok) {
            error.textContent = result.errors.name;
            input.setAttribute("aria-invalid", "true");
            input.focus();
            return;
        }

        var record = {
            id: U.uid("cat"),
            name: result.value,
            status: "active",
            createdAt: new Date().toISOString()
        };

        POS.Store.saveCategories(POS.Store.categories().concat([record]));
        input.value = "";
        input.removeAttribute("aria-invalid");
        error.textContent = "";
        U.toast("Category added.", "success");
        renderTable();
        refreshCategoryOptions();
    }

    function refreshCategoryOptions() {
        var select = root.querySelector("#categoryFilter");
        var current = select.value;
        select.innerHTML = '<option value="all">All categories</option>' + POS.Store.categories().map(function (c) {
            return '<option value="' + U.escapeHtml(c.id) + '">' + U.escapeHtml(c.name) + '</option>';
        }).join("");
        select.value = current || "all";
    }

    function renameCategory(category) {
        var modal = U.openModal({
            title: "Rename category",
            body: '<form id="renameForm" novalidate>' +
                '<div class="field"><label for="renameValue">Category name</label>' +
                '<input id="renameValue" name="name" type="text" maxlength="40" value="' +
                U.escapeHtml(category.name) + '"><p class="field-error" data-error="name"></p></div>' +
                '</form>',
            actions: [
                { label: "Cancel", className: "btn-ghost" },
                {
                    label: "Save name",
                    className: "btn-primary",
                    close: false,
                    onClick: function () {
                        var input = modal.body.querySelector("#renameValue");
                        var error = modal.body.querySelector('[data-error="name"]');
                        var result = V.category(input.value, {
                            categories: POS.Store.categories(),
                            ignoreId: category.id
                        });

                        if (!result.ok) {
                            error.textContent = result.errors.name;
                            input.setAttribute("aria-invalid", "true");
                            input.focus();
                            return false;
                        }

                        var updated = Object.assign({}, category, { name: result.value });
                        POS.Store.saveCategories(POS.Store.categories().map(function (c) {
                            return c.id === category.id ? updated : c;
                        }));
                        modal.close();
                        U.toast("Category renamed.", "success");
                        renderTable();
                        refreshCategoryOptions();
                        return false;
                    }
                }
            ]
        });
    }

    function toggleCategory(category) {
        var activate = category.status !== "active";

        if (!activate) {
            var used = counts(category.id);
            if (used.active > 0) {
                U.toast("Move or deactivate the " + used.active + " active " +
                    U.plural(used.active, "product") + " in this category first.", "error");
                return;
            }
        }

        var message = activate
            ? "\u201C" + category.name + "\u201D will be available when adding products."
            : "\u201C" + category.name + "\u201D will be hidden from new products. Products already in it keep working.";

        U.confirm({
            title: activate ? "Activate category?" : "Deactivate category?",
            message: message,
            confirmText: activate ? "Activate" : "Deactivate",
            danger: !activate
        }).then(function (yes) {
            if (!yes) return;
            var updated = Object.assign({}, category, { status: activate ? "active" : "inactive" });
            POS.Store.saveCategories(POS.Store.categories().map(function (c) {
                return c.id === category.id ? updated : c;
            }));
            U.toast(activate ? "Category activated." : "Category deactivated.", "success");
            renderTable();
            refreshCategoryOptions();
        });
    }

    function render(container) {
        root = container;

        container.innerHTML =
            '<div class="grid-2">' +
            '<section class="card">' +
            '<div class="card-head"><h2>Add a category</h2></div>' +
            '<div class="field" style="margin-bottom:6px"><label for="newCategory">Category name</label>' +
            '<div class="inline" style="flex-wrap:nowrap">' +
            '<input id="newCategory" class="input" type="text" maxlength="40" placeholder="e.g. Beverages" aria-describedby="newCategoryError">' +
            '<button class="btn btn-primary" type="button" id="addCategoryBtn">Add</button>' +
            '</div><p class="field-error" id="newCategoryError" role="alert"></p></div>' +
            '<p class="small muted">Categories help you filter the catalogue and reports. ' +
            'A category cannot be deactivated while active products still use it.</p>' +
            '</section>' +

            '<section class="card">' +
            '<div class="card-head"><h2>Category filters</h2></div>' +
            '<div class="field" style="margin:0"><label for="categoryFilter">Preview the catalogue by category</label>' +
            '<select id="categoryFilter" class="input">' +
            '<option value="all">All categories</option>' +
            POS.Store.categories().map(function (c) {
                return '<option value="' + U.escapeHtml(c.id) + '">' + U.escapeHtml(c.name) + '</option>';
            }).join("") + '</select></div>' +
            '<p class="small muted" id="categoryHint" style="margin-top:10px"></p>' +
            '</section>' +
            '</div>' +

            '<section class="card section">' +
            '<div class="card-head"><h2>All categories</h2><span class="spacer"></span>' +
            '<span class="badge badge-neutral">' + POS.Store.categories().length + '</span></div>' +
            '<div class="table-wrap"><table class="data">' +
            '<thead><tr><th>Name</th><th class="num">Active products</th><th>Status</th><th>Created</th><th></th></tr></thead>' +
            '<tbody id="categoryRows"></tbody></table></div>' +
            '</section>';

        renderTable();

        container.querySelector("#addCategoryBtn").addEventListener("click", addCategory);
        container.querySelector("#newCategory").addEventListener("keydown", function (event) {
            if (event.key === "Enter") {
                event.preventDefault();
                addCategory();
            }
        });
        container.querySelector("#newCategory").addEventListener("input", function (event) {
            event.target.removeAttribute("aria-invalid");
            container.querySelector("#newCategoryError").textContent = "";
        });

        var filter = container.querySelector("#categoryFilter");
        var hint = container.querySelector("#categoryHint");
        function updateHint() {
            if (filter.value === "all") {
                var active = POS.Store.activeProducts().length;
                hint.textContent = active + " active " + U.plural(active, "product") + " across all categories.";
            } else {
                var c = counts(filter.value);
                hint.textContent = c.active + " active " + U.plural(c.active, "product") + " in this category.";
            }
        }
        filter.addEventListener("change", updateHint);
        updateHint();

        container.addEventListener("click", function (event) {
            var rename = event.target.closest("[data-rename]");
            if (rename) {
                var category = POS.Store.category(rename.getAttribute("data-rename"));
                if (category) renameCategory(category);
                return;
            }
            var toggle = event.target.closest("[data-toggle]");
            if (toggle) {
                var target = POS.Store.category(toggle.getAttribute("data-toggle"));
                if (target) toggleCategory(target);
            }
        });
    }

    POS.Views = POS.Views || {};
    POS.Views.categories = {
        title: "Categories",
        subtitle: "Group products for browsing and reports",
        roles: ["admin"],
        render: render
    };
})();

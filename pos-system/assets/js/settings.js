/* ============================================================
   settings.js — shop configuration, staff, backup and restore
   ============================================================ */

(function () {
    "use strict";

    var POS = (window.POS = window.POS || {});
    var U = POS.Utils;
    var V = POS.Validation;

    var root = null;

    function fieldError(scope, key, message) {
        var slot = scope.querySelector('[data-error="' + key + '"]');
        if (slot) slot.textContent = message || "";
        var input = scope.querySelector('[name="' + key + '"]');
        if (input) {
            if (message) input.setAttribute("aria-invalid", "true");
            else input.removeAttribute("aria-invalid");
        }
    }

    function showErrors(scope, errors) {
        U.$$("[data-error]", scope).forEach(function (el) { el.textContent = ""; });
        U.$$("[name]", scope).forEach(function (el) { el.removeAttribute("aria-invalid"); });
        var first = null;
        Object.keys(errors).forEach(function (key) {
            fieldError(scope, key, errors[key]);
            if (!first) first = scope.querySelector('[name="' + key + '"]');
        });
        if (first) first.focus();
    }

    /* ---------------- staff ---------------- */

    function renderStaff() {
        var tbody = root.querySelector("#staffRows");
        var current = POS.Auth.current();
        var users = POS.Store.users();

        tbody.innerHTML = users.map(function (user) {
            var isSelf = current && user.id === current.id;
            var activeAdmins = users.filter(function (u) {
                return u.role === "admin" && u.status === "active";
            }).length;
            var isLastAdmin = user.role === "admin" && user.status === "active" && activeAdmins <= 1;

            return '<tr>' +
                '<td><strong>' + U.escapeHtml(user.displayName) + '</strong>' +
                (isSelf ? ' <span class="badge badge-info">You</span>' : "") +
                '<div class="small muted mono">' + U.escapeHtml(user.username) + '</div></td>' +
                '<td><span class="badge ' + (user.role === "admin" ? "badge-info" : "badge-neutral") + '">' +
                (user.role === "admin" ? "Administrator" : "Cashier") + '</span></td>' +
                '<td>' + (user.status === "active"
                    ? '<span class="badge badge-ok">Active</span>'
                    : '<span class="badge badge-neutral">Inactive</span>') + '</td>' +
                '<td class="small muted nowrap">' + U.escapeHtml(U.fmtDate(user.createdAt)) + '</td>' +
                '<td><div class="table-actions">' +
                '<button type="button" class="btn btn-sm btn-ghost" data-reset-pw="' +
                U.escapeHtml(user.id) + '">Reset password</button>' +
                '<button type="button" class="btn btn-sm btn-secondary" data-toggle-user="' +
                U.escapeHtml(user.id) + '"' +
                ((isSelf || (isLastAdmin && user.status === "active")) ? " disabled" : "") + '>' +
                (user.status === "active" ? "Deactivate" : "Activate") + '</button>' +
                '</div></td></tr>';
        }).join("");
    }

    function addUser() {
        var modal = U.openModal({
            title: "Add staff account",
            body:
                '<form id="userForm" novalidate>' +
                '<div class="form-grid">' +
                '<div class="field"><label for="suName">Display name</label>' +
                '<input id="suName" name="displayName" type="text" maxlength="60">' +
                '<p class="field-error" data-error="displayName"></p></div>' +
                '<div class="field"><label for="suUser">Username</label>' +
                '<input id="suUser" name="username" type="text" maxlength="24" autocapitalize="none" spellcheck="false">' +
                '<p class="field-error" data-error="username"></p></div>' +
                '<div class="field"><label for="suRole">Role</label>' +
                '<select id="suRole" name="role"><option value="cashier">Cashier</option>' +
                '<option value="admin">Administrator</option></select>' +
                '<p class="field-error" data-error="role"></p></div>' +
                '<div class="field"><label for="suPass">Password</label>' +
                '<input id="suPass" name="password" type="password" autocomplete="new-password">' +
                '<p class="hint">At least 6 characters. Stored as a salted hash, not plain text.</p>' +
                '<p class="field-error" data-error="password"></p></div>' +
                '</div></form>',
            actions: [
                { label: "Cancel", className: "btn-ghost" },
                {
                    label: "Create account",
                    className: "btn-primary",
                    close: false,
                    onClick: function () {
                        var form = modal.body.querySelector("#userForm");
                        var input = {
                            displayName: form.querySelector('[name="displayName"]').value,
                            username: form.querySelector('[name="username"]').value,
                            role: form.querySelector('[name="role"]').value,
                            password: form.querySelector('[name="password"]').value
                        };
                        var result = V.user(input, { users: POS.Store.users() });
                        if (!result.ok) {
                            showErrors(modal.body, result.errors);
                            return false;
                        }

                        var salt = POS.Store.makeSalt();
                        var record = {
                            id: U.uid("usr"),
                            username: input.username.trim().toLowerCase(),
                            displayName: input.displayName.trim(),
                            role: input.role,
                            salt: salt,
                            hash: POS.Store.hashPassword(input.password, salt),
                            status: "active",
                            createdAt: new Date().toISOString()
                        };

                        POS.Store.saveUsers(POS.Store.users().concat([record]));
                        modal.close();
                        U.toast("Staff account created.", "success");
                        renderStaff();
                        return false;
                    }
                }
            ]
        });
    }

    function resetPassword(user) {
        var modal = U.openModal({
            title: "Reset password — " + user.displayName,
            body:
                '<form novalidate><div class="field"><label for="newPass">New password</label>' +
                '<input id="newPass" name="password" type="password" autocomplete="new-password">' +
                '<p class="hint">At least 6 characters. The user can keep their username.</p>' +
                '<p class="field-error" data-error="password"></p></div></form>',
            actions: [
                { label: "Cancel", className: "btn-ghost" },
                {
                    label: "Update password",
                    className: "btn-primary",
                    close: false,
                    onClick: function () {
                        var input = modal.body.querySelector("#newPass");
                        var error = modal.body.querySelector('[data-error="password"]');
                        if (String(input.value).length < 6) {
                            error.textContent = "Password must be at least 6 characters.";
                            input.focus();
                            return false;
                        }
                        var salt = POS.Store.makeSalt();
                        var updated = Object.assign({}, user, {
                            salt: salt,
                            hash: POS.Store.hashPassword(input.value, salt)
                        });
                        POS.Store.saveUsers(POS.Store.users().map(function (u) {
                            return u.id === user.id ? updated : u;
                        }));
                        modal.close();
                        U.toast("Password updated.", "success");
                        return false;
                    }
                }
            ]
        });
    }

    function toggleUser(user) {
        var current = POS.Auth.current();
        if (current && user.id === current.id) {
            U.toast("You cannot deactivate your own account.", "error");
            return;
        }

        var users = POS.Store.users();
        var activeAdmins = users.filter(function (u) {
            return u.role === "admin" && u.status === "active";
        }).length;

        if (user.role === "admin" && user.status === "active" && activeAdmins <= 1) {
            U.toast("At least one active administrator is required.", "error");
            return;
        }

        var activate = user.status !== "active";
        U.confirm({
            title: activate ? "Activate account?" : "Deactivate account?",
            message: activate
                ? user.displayName + " will be able to sign in again."
                : user.displayName + " will no longer be able to sign in. Their past sales stay in the records.",
            confirmText: activate ? "Activate" : "Deactivate",
            danger: !activate
        }).then(function (yes) {
            if (!yes) return;
            POS.Store.saveUsers(users.map(function (u) {
                return u.id === user.id
                    ? Object.assign({}, u, { status: activate ? "active" : "inactive" })
                    : u;
            }));
            U.toast(activate ? "Account activated." : "Account deactivated.", "success");
            renderStaff();
        });
    }

    /* ---------------- backup ---------------- */

    function exportBackup() {
        var payload = POS.Store.backup();
        var stamp = U.todayKey() + "-" + String(new Date().getHours()).padStart(2, "0") +
            String(new Date().getMinutes()).padStart(2, "0");
        U.download("shop-pos-backup-" + stamp + ".json",
            JSON.stringify(payload, null, 2), "application/json");
        U.toast("Backup exported.", "success");
    }

    function importBackup(file) {
        if (!file) return;
        var reader = new FileReader();

        reader.onload = function () {
            var payload;
            try {
                payload = JSON.parse(String(reader.result));
            } catch (err) {
                U.toast("That file is not valid backup data.", "error");
                return;
            }

            var check = V.backup(payload);
            if (!check.ok) {
                U.toast(check.error, "error");
                return;
            }

            U.confirm({
                title: "Replace all current data?",
                message: "This backup contains " + check.data.sales.length + " sales and " +
                    check.data.products.length + " products. Restoring replaces everything currently saved " +
                    "in this browser. Export a backup first if you are unsure.",
                confirmText: "Restore backup",
                danger: true
            }).then(function (yes) {
                if (!yes) return;
                try {
                    POS.Store.restore(check.data);
                } catch (err) {
                    U.toast(err.message, "error");
                    return;
                }
                sessionStorage.removeItem(POS.Store.CART_KEY);
                U.toast("Backup restored.", "success");
                if (POS.App && POS.App.reload) POS.App.reload();
            });
        };

        reader.onerror = function () {
            U.toast("Could not read that file.", "error");
        };

        reader.readAsText(file);
    }

    function resetAll() {
        U.confirm({
            title: "Reset all application data?",
            message: "Every product, sale, stock movement and staff account in this browser will be removed " +
                "and replaced with a fresh starter store. This cannot be undone. Export a backup first.",
            confirmText: "Reset everything",
            danger: true
        }).then(function (yes) {
            if (!yes) return;
            POS.Store.reset();
            sessionStorage.removeItem(POS.Store.CART_KEY);
            U.toast("Application data reset.", "success");
            if (POS.App && POS.App.reload) POS.App.reload();
        });
    }

    /* ---------------- render ---------------- */

    function render(container) {
        root = container;
        var settings = POS.Store.settings();
        var currency = POS.Store.settings().currency;

        container.innerHTML =
            '<div class="grid-2">' +
            '<section class="card">' +
            '<div class="card-head"><h2>Shop details</h2></div>' +
            '<form id="shopForm" novalidate>' +
            '<div class="field"><label for="setShopName">Shop name</label>' +
            '<input id="setShopName" name="shopName" type="text" maxlength="60" value="' +
            U.escapeHtml(settings.shopName) + '"><p class="field-error" data-error="shopName"></p></div>' +
            '<div class="field"><label for="setAddress">Address</label>' +
            '<textarea id="setAddress" name="shopAddress" rows="2" maxlength="160">' +
            U.escapeHtml(settings.shopAddress) + '</textarea></div>' +
            '<div class="form-grid">' +
            '<div class="field"><label for="setPhone">Phone</label>' +
            '<input id="setPhone" name="shopPhone" type="text" maxlength="30" value="' +
            U.escapeHtml(settings.shopPhone) + '"></div>' +
            '<div class="field"><label for="setEmail">Email</label>' +
            '<input id="setEmail" name="shopEmail" type="email" maxlength="60" value="' +
            U.escapeHtml(settings.shopEmail) + '"></div>' +
            '</div>' +
            '<div class="field"><label for="setCurrency">Currency label</label>' +
            '<input id="setCurrency" name="currency" type="text" maxlength="8" value="' +
            U.escapeHtml(settings.currency) + '"><p class="hint">Shown before every amount, e.g. LKR.</p>' +
            '<p class="field-error" data-error="currency"></p></div>' +
            '<div class="field"><label for="setFooter">Receipt footer</label>' +
            '<textarea id="setFooter" name="receiptFooter" rows="2" maxlength="160">' +
            U.escapeHtml(settings.receiptFooter) + '</textarea></div>' +
            '<button class="btn btn-primary" type="submit">Save shop details</button>' +
            '</form></section>' +

            '<section class="card">' +
            '<div class="card-head"><h2>Tax, discount and stock rules</h2></div>' +
            '<form id="rulesForm" novalidate>' +
            '<label class="checkbox-row" style="margin-bottom:14px">' +
            '<input type="checkbox" id="setTaxEnabled" name="taxEnabled"' +
            (settings.taxEnabled ? " checked" : "") + '>' +
            '<span>Charge tax on sales<p class="small muted" style="margin:0">Turn off if your shop does not charge tax.</p></span>' +
            '</label>' +
            '<div class="form-grid">' +
            '<div class="field"><label for="setTaxRate">Tax rate (%)</label>' +
            '<input id="setTaxRate" name="taxRate" type="number" min="0" max="100" step="0.01" value="' +
            U.escapeHtml(settings.taxRate) + '"><p class="field-error" data-error="taxRate"></p></div>' +
            '<div class="field"><label for="setTaxMode">Tax mode</label>' +
            '<select id="setTaxMode" name="taxMode">' +
            '<option value="exclusive"' + (settings.taxMode === "exclusive" ? " selected" : "") +
            '>Added at checkout</option>' +
            '<option value="inclusive"' + (settings.taxMode === "inclusive" ? " selected" : "") +
            '>Included in prices</option></select></div>' +
            '<div class="field"><label for="setDiscount">Discount limit (%)</label>' +
            '<input id="setDiscount" name="discountLimitPercent" type="number" min="0" max="100" step="1" value="' +
            U.escapeHtml(settings.discountLimitPercent) + '"><p class="field-error" data-error="discountLimitPercent"></p></div>' +
            '<div class="field"><label for="setLowStock">Low-stock threshold</label>' +
            '<input id="setLowStock" name="lowStockThreshold" type="number" min="0" step="1" value="' +
            U.escapeHtml(settings.lowStockThreshold) + '"><p class="field-error" data-error="lowStockThreshold"></p></div>' +
            '</div>' +
            '<button class="btn btn-primary" type="submit">Save rules</button>' +
            '<p class="small muted" style="margin-top:10px">Sale totals are stored with each sale, ' +
            'so changing these rules only affects future sales.</p>' +
            '</form></section>' +
            '</div>' +

            '<section class="card section">' +
            '<div class="card-head"><h2>Staff accounts</h2><span class="spacer"></span>' +
            '<button class="btn btn-secondary btn-sm" type="button" id="addUserBtn">' +
            U.icon("plus", 15) + ' Add account</button></div>' +
            '<div class="table-wrap"><table class="data">' +
            '<thead><tr><th>Name</th><th>Role</th><th>Status</th><th>Created</th><th></th></tr></thead>' +
            '<tbody id="staffRows"></tbody></table></div>' +
            '<p class="small muted" style="margin-top:10px">Credentials are stored as salted SHA-256 hashes. ' +
            'This is a local demonstration login only — not production security.</p>' +
            '</section>' +

            '<div class="grid-2">' +
            '<section class="card">' +
            '<div class="card-head"><h2>Backup and restore</h2></div>' +
            '<p class="small muted">A backup is a single file containing products, categories, sales, ' +
            'stock movements, settings and staff accounts. Keep a copy outside this browser.</p>' +
            '<div class="inline" style="margin-top:12px">' +
            '<button class="btn btn-primary" type="button" id="exportBackupBtn">' +
            U.icon("download") + ' Export backup</button>' +
            '<button class="btn btn-secondary" type="button" id="importBackupBtn">' +
            U.icon("upload") + ' Restore from file</button>' +
            '<input type="file" id="backupFile" accept="application/json,.json" hidden>' +
            '</div>' +
            '<p class="small" id="backupHint" style="margin-top:10px;color:var(--muted)">' +
            'Export before restoring or resetting.</p>' +
            '</section>' +

            '<section class="card" style="border-color:#f0c9c4;background:#fffdfc">' +
            '<div class="card-head"><h2 class="danger-text">Reset data</h2></div>' +
            '<p class="small muted">Deletes all data in this browser and starts a fresh store with the ' +
            'default admin account. Useful before a demonstration.</p>' +
            '<button class="btn btn-danger" type="button" id="resetBtn" style="margin-top:12px">' +
            U.icon("trash") + ' Reset all data</button>' +
            '</section>' +
            '</div>' +

            '<section class="card section" style="margin-top:22px">' +
            '<div class="card-head"><h2>Security notice</h2></div>' +
            '<p class="small">' + U.escapeHtml(POS.Auth.securityNotice) + '</p>' +
            '<p class="small muted" style="margin-bottom:0">Currency in use: ' +
            U.escapeHtml(currency) + ' · Data lives in this browser only · Clearing browser storage erases it.</p>' +
            '</section>';

        renderStaff();

        var shopForm = container.querySelector("#shopForm");
        shopForm.addEventListener("submit", function (event) {
            event.preventDefault();
            var settingsNow = POS.Store.settings();
            var input = {
                shopName: shopForm.querySelector('[name="shopName"]').value,
                shopAddress: shopForm.querySelector('[name="shopAddress"]').value,
                shopPhone: shopForm.querySelector('[name="shopPhone"]').value,
                shopEmail: shopForm.querySelector('[name="shopEmail"]').value,
                currency: shopForm.querySelector('[name="currency"]').value,
                receiptFooter: shopForm.querySelector('[name="receiptFooter"]').value,
                taxRate: settingsNow.taxRate,
                discountLimitPercent: settingsNow.discountLimitPercent,
                lowStockThreshold: settingsNow.lowStockThreshold
            };

            var result = V.settings(input);
            if (!result.ok) {
                showErrors(shopForm, result.errors);
                return;
            }
            if (!V.isEmail(input.shopEmail)) {
                fieldError(shopForm, "shopEmail", "Enter a valid email address or leave it empty.");
                return;
            }

            POS.Store.saveSettings(Object.assign({}, settingsNow, {
                shopName: input.shopName.trim(),
                shopAddress: input.shopAddress.trim(),
                shopPhone: input.shopPhone.trim(),
                shopEmail: input.shopEmail.trim(),
                currency: input.currency.trim(),
                receiptFooter: input.receiptFooter.trim()
            }));

            var foot = document.getElementById("shopNameFoot");
            if (foot) foot.textContent = input.shopName.trim();
            U.toast("Shop details saved.", "success");
        });

        var rulesForm = container.querySelector("#rulesForm");
        rulesForm.addEventListener("submit", function (event) {
            event.preventDefault();
            var settingsNow = POS.Store.settings();
            var input = {
                shopName: settingsNow.shopName,
                currency: settingsNow.currency,
                taxEnabled: rulesForm.querySelector('[name="taxEnabled"]').checked,
                taxRate: rulesForm.querySelector('[name="taxRate"]').value,
                taxMode: rulesForm.querySelector('[name="taxMode"]').value,
                discountLimitPercent: rulesForm.querySelector('[name="discountLimitPercent"]').value,
                lowStockThreshold: rulesForm.querySelector('[name="lowStockThreshold"]').value
            };

            var result = V.settings(input);
            if (!result.ok) {
                showErrors(rulesForm, result.errors);
                return;
            }

            POS.Store.saveSettings(Object.assign({}, settingsNow, {
                taxEnabled: input.taxEnabled,
                taxRate: U.round2(U.toNumber(input.taxRate)),
                taxMode: input.taxMode,
                discountLimitPercent: U.round2(U.toNumber(input.discountLimitPercent)),
                lowStockThreshold: U.round2(U.toNumber(input.lowStockThreshold))
            }));

            U.toast("Sales rules saved.", "success");
        });

        container.querySelector("#addUserBtn").addEventListener("click", addUser);
        container.querySelector("#exportBackupBtn").addEventListener("click", exportBackup);

        var fileInput = container.querySelector("#backupFile");
        container.querySelector("#importBackupBtn").addEventListener("click", function () {
            fileInput.value = "";
            fileInput.click();
        });
        fileInput.addEventListener("change", function (event) {
            importBackup(event.target.files && event.target.files[0]);
        });

        container.querySelector("#resetBtn").addEventListener("click", resetAll);

        container.onclick = function (event) {
            var resetPw = event.target.closest("[data-reset-pw]");
            if (resetPw) {
                var user = POS.Store.user(resetPw.getAttribute("data-reset-pw"));
                if (user) resetPassword(user);
                return;
            }
            var toggle = event.target.closest("[data-toggle-user]");
            if (toggle) {
                var target = POS.Store.user(toggle.getAttribute("data-toggle-user"));
                if (target) toggleUser(target);
            }
        };
    }

    POS.Views = POS.Views || {};
    POS.Views.settings = {
        title: "Settings",
        subtitle: "Shop, tax rules, staff and backups",
        roles: ["admin"],
        render: render
    };
})();

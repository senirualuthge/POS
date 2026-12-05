/* ============================================================
   checkout.js — payment capture and the one atomic sale commit
   ============================================================ */

(function () {
    "use strict";

    var POS = (window.POS = window.POS || {});
    var U = POS.Utils;
    var V = POS.Validation;

    var PAYMENTS = [
        { value: "cash", label: "Cash" },
        { value: "card", label: "Card" },
        { value: "bank", label: "Bank transfer" },
        { value: "other", label: "Other" }
    ];

    var Checkout = {};

    Checkout.open = function (input) {
        var settings = POS.Store.settings();
        var lines = (input.lines || []).map(function (line) { return Object.assign({}, line); });
        var totals = POS.Calc.computeSale({
            lines: lines,
            discountType: input.discountType,
            discountValue: input.discountValue,
            settings: settings
        });

        var user = POS.Auth.current();
        var submitting = false;

        var itemRows = lines.map(function (line) {
            return '<div class="total-row"><span>' + U.escapeHtml(line.quantity) + " × " +
                U.escapeHtml(line.name) + '</span><span class="amt">' + U.money(line.lineTotal) + '</span></div>';
        }).join("");

        var body =
            '<div class="summary-box">' +
            itemRows +
            '<div class="total-row" style="margin-top:8px;padding-top:8px;border-top:1px solid var(--line)">' +
            '<span>Subtotal</span><span class="amt">' + U.money(totals.subtotal) + '</span></div>' +
            (totals.discount > 0
                ? '<div class="total-row discount"><span>Discount</span><span class="amt">-' +
                  U.money(totals.discount) + '</span></div>'
                : "") +
            (totals.tax > 0
                ? '<div class="total-row"><span>Tax (' + totals.taxRate + '%)</span><span class="amt">' +
                  U.money(totals.tax) + '</span></div>'
                : "") +
            '<div class="total-row grand"><span>Amount due</span><span class="amt">' +
            U.money(totals.grandTotal) + '</span></div>' +
            '</div>' +

            '<div class="field"><span class="field-label">Payment method</span>' +
            '<div class="pay-options">' +
            PAYMENTS.map(function (method) {
                return '<label class="pay-option"><input type="radio" name="paymentMethod" value="' +
                    method.value + '"' + (method.value === "cash" ? " checked" : "") + '>' +
                    '<span>' + method.label + '</span></label>';
            }).join("") +
            '</div></div>' +

            '<div id="cashSection">' +
            '<div class="field"><label for="cashReceived">Cash received</label>' +
            '<div class="inline" style="flex-wrap:nowrap">' +
            '<input id="cashReceived" type="number" min="0" step="0.01" inputmode="decimal" value="' +
            totals.grandTotal.toFixed(2) + '">' +
            '<button class="btn btn-secondary btn-sm" type="button" id="exactBtn">Exact</button>' +
            '</div><p class="field-error" data-error="amountReceived"></p></div>' +
            '<div class="change-box" id="changeBox"><span>Change</span><span id="changeAmount">' +
            U.money(0) + '</span></div>' +
            '</div>' +

            '<p class="small muted" id="nonCashNote" hidden>No card numbers, PINs or bank credentials are collected or stored.</p>' +
            '<p class="form-error" id="checkoutError" role="alert"></p>';

        var modal = U.openModal({
            title: "Complete sale",
            body: body,
            actions: [
                { label: "Cancel", className: "btn-ghost", onClick: function () { input.onCancel && input.onCancel(); } },
                {
                    label: "Complete sale",
                    className: "btn-primary",
                    close: false,
                    onClick: function (ctx) { return submit(ctx); }
                }
            ]
        });

        var cashSection = modal.body.querySelector("#cashSection");
        var nonCashNote = modal.body.querySelector("#nonCashNote");
        var cashInput = modal.body.querySelector("#cashReceived");
        var changeBox = modal.body.querySelector("#changeBox");
        var changeAmount = modal.body.querySelector("#changeAmount");
        var errorBox = modal.body.querySelector("#checkoutError");
        var confirmButton = modal.el.querySelector(".modal-foot .btn-primary");

        function method() {
            var checked = modal.body.querySelector('input[name="paymentMethod"]:checked');
            return checked ? checked.value : "cash";
        }

        function refreshChange() {
            var isCash = method() === "cash";
            cashSection.hidden = !isCash;
            nonCashNote.hidden = isCash;

            var received = isCash ? U.toNumber(cashInput.value) : totals.grandTotal;
            var change = U.round2(received - totals.grandTotal);
            changeBox.classList.toggle("short", isCash && change < 0);
            changeAmount.textContent = U.money(change > 0 ? change : 0);
            errorBox.textContent = "";
        }

        modal.body.addEventListener("change", function (event) {
            if (event.target.name === "paymentMethod") refreshChange();
        });

        cashInput.addEventListener("input", refreshChange);

        modal.body.querySelector("#exactBtn").addEventListener("click", function () {
            cashInput.value = totals.grandTotal.toFixed(2);
            refreshChange();
        });

        function submit(ctx) {
            if (submitting) return false;
            errorBox.textContent = "";

            var fresh = POS.Calc.computeSale({
                lines: lines,
                discountType: input.discountType,
                discountValue: input.discountValue,
                settings: POS.Store.settings()
            });

            var paymentMethod = method();
            var amountReceived = paymentMethod === "cash"
                ? U.toNumber(cashInput.value)
                : fresh.grandTotal;

            var result = V.sale({
                lines: lines,
                discountType: input.discountType,
                discountValue: input.discountValue,
                grandTotal: fresh.grandTotal,
                paymentMethod: paymentMethod,
                amountReceived: paymentMethod === "cash" ? cashInput.value : fresh.grandTotal
            }, { settings: POS.Store.settings() });

            if (!result.ok) {
                errorBox.textContent = result.errors.amountReceived || result.errors.discount ||
                    result.errors.paymentMethod || result.errors.cart || "Check the sale before completing it.";
                if (result.errors.amountReceived) cashInput.focus();
                return false;
            }

            if (!user) {
                errorBox.textContent = "Your session has ended. Sign in again.";
                return false;
            }

            submitting = true;
            confirmButton.disabled = true;
            confirmButton.textContent = "Saving…";

            var now = new Date().toISOString();
            var receiptNumber = POS.Store.nextReceiptNumber();

            var sale = {
                id: U.uid("sale"),
                receiptNumber: receiptNumber,
                createdAt: now,
                cashierId: user.id,
                cashierName: user.displayName || user.username,
                items: lines.map(function (line) {
                    return {
                        productId: line.productId,
                        name: line.name,
                        sku: line.sku || "",
                        quantity: line.quantity,
                        unitPrice: line.unitPrice,
                        lineTotal: line.lineTotal
                    };
                }),
                subtotal: fresh.subtotal,
                discount: fresh.discount,
                discountType: fresh.discountType,
                discountValue: fresh.discountValue,
                tax: fresh.tax,
                taxRate: fresh.taxRate,
                taxMode: fresh.taxMode,
                grandTotal: fresh.grandTotal,
                paymentMethod: paymentMethod,
                amountReceived: U.round2(amountReceived),
                change: paymentMethod === "cash" ? U.round2(amountReceived - fresh.grandTotal) : 0,
                status: "completed"
            };

            var movements = lines.map(function (line) {
                return {
                    id: U.uid("mov"),
                    productId: line.productId,
                    productName: line.name,
                    quantityChange: -Math.abs(U.toNumber(line.quantity)),
                    reason: "Sale " + receiptNumber,
                    type: "stock_out",
                    createdAt: now,
                    operatorId: user.id
                };
            });

            try {
                POS.Store.commitSale(sale, movements);
            } catch (err) {
                submitting = false;
                confirmButton.disabled = false;
                confirmButton.textContent = "Complete sale";
                errorBox.textContent = err.message;
                return false;
            }

            modal.close();
            U.toast("Sale " + receiptNumber + " completed.", "success");
            if (input.onComplete) input.onComplete(sale);
            return false;
        }

        refreshChange();
        setTimeout(function () {
            if (cashInput) {
                cashInput.focus();
                cashInput.select();
            }
        }, 60);

        return modal;
    };

    POS.Checkout = Checkout;
})();

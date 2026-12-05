/* ============================================================
   receipt.js — receipt rendering, modal and printing
   ============================================================ */

(function () {
    "use strict";

    var POS = (window.POS = window.POS || {});
    var U = POS.Utils;

    var Receipt = {};

    var METHOD_LABEL = {
        cash: "Cash",
        card: "Card",
        bank: "Bank transfer",
        other: "Other"
    };

    Receipt.paymentLabel = function (method) {
        return METHOD_LABEL[method] || "Other";
    };

    function shopBlock(settings) {
        var lines = [];
        if (settings.shopAddress) lines.push(settings.shopAddress);
        var contact = [settings.shopPhone, settings.shopEmail].filter(Boolean).join(" · ");
        if (contact) lines.push(contact);
        return lines.join("\n");
    }

    Receipt.html = function (sale) {
        var settings = POS.Store.settings();
        var items = (sale.items || []).map(function (item) {
            return '<div class="receipt-line item">' +
                '<span>' + U.escapeHtml(item.quantity) + " × " + U.escapeHtml(item.name) + '</span>' +
                '<span>' + U.money(item.lineTotal) + '</span>' +
                '</div>' +
                '<div class="receipt-line"><span class="qty">@ ' + U.money(item.unitPrice) + '</span><span></span></div>';
        }).join("");

        var discount = "";
        if (U.toNumber(sale.discount) > 0) {
            var label = sale.discountType === "percent"
                ? "Discount (" + sale.discountValue + "%)"
                : "Discount";
            discount = '<div class="receipt-line"><span>' + label + '</span><span>-' +
                U.money(sale.discount) + '</span></div>';
        }

        var tax = "";
        if (U.toNumber(sale.tax) > 0) {
            var taxLabel = "Tax";
            if (sale.taxRate) taxLabel += " (" + sale.taxRate + "%" + (sale.taxMode === "inclusive" ? " incl." : "") + ")";
            tax = '<div class="receipt-line"><span>' + taxLabel + '</span><span>' + U.money(sale.tax) + '</span></div>';
        }

        var payment = '<div class="receipt-line"><span>' + (METHOD_LABEL[sale.paymentMethod] || "Other") + '</span><span></span></div>';

        var cash = "";
        if (sale.paymentMethod === "cash") {
            cash = '<div class="receipt-line"><span>Cash received</span><span>' + U.money(sale.amountReceived) + '</span></div>' +
                '<div class="receipt-line"><span>Change</span><span>' + U.money(sale.change) + '</span></div>';
        }

        return '<div class="receipt-paper">' +
            '<h2>' + U.escapeHtml(settings.shopName) + '</h2>' +
            '<div class="receipt-shop">' + U.escapeHtml(shopBlock(settings)) + '</div>' +
            '<hr class="receipt-hr">' +
            '<div class="receipt-line"><span>Receipt</span><span>' + U.escapeHtml(sale.receiptNumber) + '</span></div>' +
            '<div class="receipt-line"><span>Date</span><span>' + U.escapeHtml(U.fmtDateTime(sale.createdAt)) + '</span></div>' +
            '<div class="receipt-line"><span>Cashier</span><span>' + U.escapeHtml(sale.cashierName || sale.cashierId || "—") + '</span></div>' +
            '<hr class="receipt-hr">' +
            items +
            '<hr class="receipt-hr">' +
            '<div class="receipt-line"><span>Subtotal</span><span>' + U.money(sale.subtotal) + '</span></div>' +
            discount + tax +
            '<div class="receipt-line receipt-total"><span>Total</span><span>' + U.money(sale.grandTotal) + '</span></div>' +
            '<hr class="receipt-hr">' +
            payment + cash +
            '<div class="receipt-foot">' + U.escapeHtml(settings.receiptFooter || "") + '</div>' +
            '</div>';
    };

    Receipt.show = function (sale, options) {
        var opts = options || {};
        var modal = U.openModal({
            title: opts.title || "Sale completed",
            wide: true,
            body: '<div id="receiptHolder">' + Receipt.html(sale) + '</div>',
            actions: [
                { label: "Close", className: "btn-ghost" },
                {
                    label: "Print receipt",
                    className: "btn-primary",
                    close: false,
                    onClick: function () { Receipt.print(sale); }
                }
            ],
            onClose: opts.onClose
        });
        return modal;
    };

    Receipt.print = function (sale) {
        var area = document.getElementById("printArea");
        if (!area) return;
        area.innerHTML = Receipt.html(sale);
        document.body.classList.add("is-printing");

        var cleanup = function () {
            document.body.classList.remove("is-printing");
            window.removeEventListener("afterprint", cleanup);
            setTimeout(function () { area.innerHTML = ""; }, 300);
        };

        window.addEventListener("afterprint", cleanup);
        window.print();
        // Some browsers do not fire afterprint; clear shortly after anyway.
        setTimeout(cleanup, 1200);
    };

    POS.Receipt = Receipt;
})();

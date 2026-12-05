
(function () {
    "use strict";

    var POS = (window.POS = window.POS || {});
    var U = POS.Utils;

    var Calc = {};

    Calc.lineTotal = function (unitPrice, quantity) {
        return U.round2(U.toNumber(unitPrice) * U.toNumber(quantity));
    };

    Calc.subtotal = function (lines) {
        var total = 0;
        (lines || []).forEach(function (line) {
            total += Calc.lineTotal(line.unitPrice, line.quantity);
        });
        return U.round2(total);
    };

    Calc.discountAmount = function (subtotal, type, value) {
        var amount = 0;
        if (type === "percent") {
            amount = subtotal * U.clamp(U.toNumber(value), 0, 100) / 100;
        } else {
            amount = U.toNumber(value);
        }
        return U.round2(U.clamp(amount, 0, subtotal));
    };

    Calc.computeSale = function (input) {
        var lines = input.lines || [];
        var settings = input.settings || (POS.Store ? POS.Store.settings() : {});
        var subtotal = Calc.subtotal(lines);
        var discount = Calc.discountAmount(subtotal, input.discountType, input.discountValue);
        var taxable = U.round2(subtotal - discount);
        var rate = settings.taxEnabled ? U.toNumber(settings.taxRate) : 0;
        var mode = settings.taxMode === "inclusive" ? "inclusive" : "exclusive";

        var tax = 0;
        var grandTotal = taxable;

        if (rate > 0) {
            if (mode === "inclusive") {
                tax = U.round2(taxable - (taxable / (1 + rate / 100)));
            } else {
                tax = U.round2(taxable * rate / 100);
                grandTotal = U.round2(taxable + tax);
            }
        }

        return {
            subtotal: subtotal,
            discount: discount,
            discountType: input.discountType === "fixed" ? "fixed" : "percent",
            discountValue: U.round2(U.toNumber(input.discountValue)),
            taxable: taxable,
            tax: tax,
            taxRate: rate,
            taxMode: mode,
            grandTotal: U.round2(grandTotal)
        };
    };

    Calc.totals = function (sales) {
        var out = {
            count: 0,
            items: 0,
            gross: 0,
            discount: 0,
            tax: 0,
            net: 0,
            cash: 0,
            card: 0,
            bank: 0,
            other: 0
        };

        (sales || []).forEach(function (sale) {
            out.count += 1;
            out.gross += U.toNumber(sale.subtotal);
            out.discount += U.toNumber(sale.discount);
            out.tax += U.toNumber(sale.tax);
            out.net += U.toNumber(sale.grandTotal);
            if (sale.paymentMethod === "cash") out.cash += U.toNumber(sale.grandTotal);
            else if (sale.paymentMethod === "card") out.card += U.toNumber(sale.grandTotal);
            else if (sale.paymentMethod === "bank") out.bank += U.toNumber(sale.grandTotal);
            else out.other += U.toNumber(sale.grandTotal);
            (sale.items || []).forEach(function (item) {
                out.items += U.toNumber(item.quantity);
            });
        });

        ["gross", "discount", "tax", "net", "cash", "card", "bank", "other"].forEach(function (key) {
            out[key] = U.round2(out[key]);
        });

        out.average = out.count ? U.round2(out.net / out.count) : 0;
        return out;
    };

    POS.Calc = Calc;
})();

(function () {
    "use strict";

    var POS = (window.POS = window.POS || {});
    var U = POS.Utils;

    var Validation = {};

    function clean(value) {
        return String(value === undefined || value === null ? "" : value).trim();
    }

    Validation.isEmail = function (value) {
        var v = clean(value);
        if (!v) return true;
        return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
    };

    Validation.product = function (input, context) {
        var ctx = context || {};
        var products = ctx.products || [];
        var categories = ctx.categories || [];
        var errors = {};

        var name = clean(input.name);
        if (!name) errors.name = "Product name is required.";
        else if (name.length > 80) errors.name = "Product name must be 80 characters or fewer.";

        var sku = clean(input.sku);
        if (sku.length > 40) {
            errors.sku = "SKU or barcode must be 40 characters or fewer.";
        } else if (sku) {
            var duplicate = products.some(function (p) {
                return p.id !== input.id && clean(p.sku).toLowerCase() === sku.toLowerCase();
            });
            if (duplicate) errors.sku = "That SKU or barcode is already used by another product.";
        }

        var price = Number(input.sellingPrice);
        if (String(input.sellingPrice).trim() === "") {
            errors.sellingPrice = "Selling price is required.";
        } else if (!isFinite(price) || price < 0) {
            errors.sellingPrice = "Selling price must be a number of 0 or more.";
        }

        if (String(input.costPrice).trim() !== "") {
            var cost = Number(input.costPrice);
            if (!isFinite(cost) || cost < 0) {
                errors.costPrice = "Cost price must be 0 or more, or left empty.";
            }
        }

        if (String(input.stock).trim() !== "") {
            var stock = Number(input.stock);
            if (!isFinite(stock) || stock < 0) {
                errors.stock = "Opening stock must be 0 or more.";
            }
        }

        if (String(input.lowStockThreshold).trim() !== "") {
            var threshold = Number(input.lowStockThreshold);
            if (!isFinite(threshold) || threshold < 0) {
                errors.lowStockThreshold = "Low-stock threshold must be 0 or more.";
            }
        }

        if (!clean(input.unit)) errors.unit = "Unit is required.";

        var category = categories.find(function (c) { return c.id === input.categoryId; });
        if (!category) {
            errors.categoryId = "Choose a category.";
        } else if (category.status !== "active" && category.id !== input.originalCategoryId) {
            errors.categoryId = "That category is inactive.";
        }

        return { ok: Object.keys(errors).length === 0, errors: errors };
    };

    Validation.category = function (name, context) {
        var ctx = context || {};
        var categories = ctx.categories || [];
        var value = clean(name);
        var errors = {};

        if (!value) errors.name = "Category name is required.";
        else if (value.length > 40) errors.name = "Category name must be 40 characters or fewer.";
        else if (categories.some(function (c) {
            return c.id !== ctx.ignoreId && clean(c.name).toLowerCase() === value.toLowerCase();
        })) {
            errors.name = "A category with that name already exists.";
        }

        return { ok: Object.keys(errors).length === 0, errors: errors, value: value };
    };

    Validation.user = function (input, context) {
        var ctx = context || {};
        var users = ctx.users || [];
        var errors = {};
        var username = clean(input.username).toLowerCase();
        var password = String(input.password || "");

        if (!username) errors.username = "Username is required.";
        else if (!/^[a-z0-9._-]{3,24}$/i.test(username)) {
            errors.username = "Use 3–24 letters, numbers, dots, dashes or underscores.";
        } else if (users.some(function (u) { return u.username.toLowerCase() === username; })) {
            errors.username = "That username is already taken.";
        }

        if (!clean(input.displayName)) errors.displayName = "A display name is required.";

        if (!ctx.ignorePassword) {
            if (password.length < 6) errors.password = "Password must be at least 6 characters.";
        }

        if (["admin", "cashier"].indexOf(input.role) === -1) {
            errors.role = "Choose a role.";
        }

        return { ok: Object.keys(errors).length === 0, errors: errors };
    };

    Validation.settings = function (input) {
        var errors = {};

        if (!clean(input.shopName)) errors.shopName = "Shop name is required.";
        if (!clean(input.currency)) errors.currency = "Currency label is required.";
        else if (clean(input.currency).length > 8) errors.currency = "Use a short currency label, e.g. LKR.";

        var rate = Number(input.taxRate);
        if (!isFinite(rate) || rate < 0 || rate > 100) {
            errors.taxRate = "Tax rate must be between 0 and 100.";
        }

        var limit = Number(input.discountLimitPercent);
        if (!isFinite(limit) || limit < 0 || limit > 100) {
            errors.discountLimitPercent = "Discount limit must be between 0 and 100.";
        }

        var threshold = Number(input.lowStockThreshold);
        if (!isFinite(threshold) || threshold < 0) {
            errors.lowStockThreshold = "Low-stock threshold must be 0 or more.";
        }

        return { ok: Object.keys(errors).length === 0, errors: errors };
    };

    Validation.sale = function (input, context) {
        var ctx = context || {};
        var lines = input.lines || [];
        var settings = ctx.settings || {};
        var errors = {};

        if (!lines.length) errors.cart = "Add at least one product to the cart.";

        lines.forEach(function (line) {
            if (!(U.toNumber(line.quantity) > 0)) {
                errors.cart = "Every item needs a quantity greater than zero.";
            }
        });

        if (input.discountType === "percent") {
            var percent = U.toNumber(input.discountValue);
            if (percent < 0) errors.discount = "Discount cannot be negative.";
            else if (percent > U.toNumber(settings.discountLimitPercent, 100)) {
                errors.discount = "Discount cannot exceed the " + settings.discountLimitPercent + "% limit.";
            }
        } else if (U.toNumber(input.discountValue) < 0) {
            errors.discount = "Discount cannot be negative.";
        }

        var total = U.toNumber(input.grandTotal);
        if (input.paymentMethod === "cash") {
            if (String(input.amountReceived).trim() === "") {
                errors.amountReceived = "Enter the cash received.";
            } else if (U.toNumber(input.amountReceived) < total) {
                errors.amountReceived = "Cash received is less than the amount due.";
            }
        }

        if (["cash", "card", "bank", "other"].indexOf(input.paymentMethod) === -1) {
            errors.paymentMethod = "Choose a payment method.";
        }

        return { ok: Object.keys(errors).length === 0, errors: errors };
    };

    Validation.backup = function (payload) {
        if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
            return { ok: false, error: "This file is not a Shop POS backup." };
        }
        if (payload.app !== "shop-pos") {
            return { ok: false, error: "This file was not created by Shop POS." };
        }
        if (Number(payload.version) !== 1) {
            return { ok: false, error: "This backup version is not supported by this build." };
        }
        var data = payload.data;
        if (!data || typeof data !== "object") {
            return { ok: false, error: "The backup does not contain a data section." };
        }
        var arrays = ["products", "categories", "sales", "movements", "users"];
        for (var i = 0; i < arrays.length; i++) {
            if (!Array.isArray(data[arrays[i]])) {
                return { ok: false, error: "The backup is missing the " + arrays[i] + " list." };
            }
        }
        if (!data.settings || typeof data.settings !== "object") {
            return { ok: false, error: "The backup is missing shop settings." };
        }
        var badProduct = data.products.find(function (p) {
            return !p || !p.id || !p.name || !isFinite(Number(p.sellingPrice));
        });
        if (badProduct) return { ok: false, error: "A product record in this backup is invalid." };

        var badSale = data.sales.find(function (s) {
            return !s || !s.id || !s.receiptNumber || !Array.isArray(s.items);
        });
        if (badSale) return { ok: false, error: "A sale record in this backup is invalid." };

        var admin = data.users.find(function (u) { return u && u.role === "admin" && u.status === "active"; });
        if (!admin) return { ok: false, error: "The backup must include at least one active admin account." };

        return { ok: true, error: "", data: data };
    };

    POS.Validation = Validation;
})();

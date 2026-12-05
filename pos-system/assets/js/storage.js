/* ============================================================
   storage.js — localStorage wrapper and data rules
   All reads go through here; all writes are validated there.
   ============================================================ */

(function () {
    "use strict";

    var POS = (window.POS = window.POS || {});
    var U = POS.Utils;

    var KEYS = {
        products: "pos_products",
        categories: "pos_categories",
        sales: "pos_sales",
        movements: "pos_stock_movements",
        settings: "pos_settings",
        users: "pos_users",
        meta: "pos_meta"
    };

    var SCHEMA_VERSION = 1;
    var APP_ID = "shop-pos";
    var CART_KEY = "pos_open_cart";

    var DEFAULT_SETTINGS = {
        shopName: "My Shop",
        shopAddress: "",
        shopPhone: "",
        shopEmail: "",
        currency: "LKR",
        taxEnabled: false,
        taxRate: 0,
        taxMode: "exclusive",
        discountLimitPercent: 20,
        lowStockThreshold: 5,
        receiptFooter: "Thank you for shopping with us!"
    };

    var db = null;
    var problems = [];
    var available = true;

    /* ---------------- low level ---------------- */

    function checkStorage() {
        try {
            var probe = "__pos_probe__";
            localStorage.setItem(probe, "1");
            localStorage.removeItem(probe);
            return true;
        } catch (err) {
            return false;
        }
    }

    function readJSON(key, fallback) {
        try {
            var raw = localStorage.getItem(key);
            if (raw === null) return fallback;
            return JSON.parse(raw);
        } catch (err) {
            problems.push("Saved data for " + key + " was unreadable and has been reset.");
            return fallback;
        }
    }

    function writeJSON(key, value) {
        localStorage.setItem(key, JSON.stringify(value));
    }

    function persist(entries) {
        var previous = entries.map(function (entry) {
            return [entry.key, localStorage.getItem(entry.key)];
        });
        try {
            entries.forEach(function (entry) {
                writeJSON(entry.key, entry.value);
            });
        } catch (err) {
            previous.forEach(function (pair) {
                try {
                    if (pair[1] === null) localStorage.removeItem(pair[0]);
                    else localStorage.setItem(pair[0], pair[1]);
                } catch (ignored) { /* best effort rollback */ }
            });
            throw new Error("Could not save to browser storage. It may be full.");
        }
    }

    function asArray(value) {
        return Array.isArray(value) ? value : [];
    }

    function mergeSettings(saved) {
        var merged = Object.assign({}, DEFAULT_SETTINGS);
        if (saved && typeof saved === "object") {
            Object.keys(DEFAULT_SETTINGS).forEach(function (key) {
                if (saved[key] !== undefined) merged[key] = saved[key];
            });
        }
        return merged;
    }

    /* ---------------- seed ---------------- */

    function makeSalt() {
        return Math.random().toString(36).slice(2, 10) + Math.random().toString(36).slice(2, 10);
    }

    function hashPassword(password, salt) {
        return U.sha256(salt + ":" + password);
    }

    function seedUser(id, username, displayName, role, password, now) {
        var salt = makeSalt();
        return {
            id: id,
            username: username,
            displayName: displayName,
            role: role,
            salt: salt,
            hash: hashPassword(password, salt),
            status: "active",
            createdAt: now
        };
    }

    function defaultCategory(now) {
        return {
            id: "cat_general",
            name: "General",
            status: "active",
            isDefault: true,
            createdAt: now
        };
    }

    /* ---------------- load / init ---------------- */

    function loadFromStorage() {
        db = {
            products: asArray(readJSON(KEYS.products, [])),
            categories: asArray(readJSON(KEYS.categories, [])),
            sales: asArray(readJSON(KEYS.sales, [])),
            movements: asArray(readJSON(KEYS.movements, [])),
            users: asArray(readJSON(KEYS.users, [])),
            settings: mergeSettings(readJSON(KEYS.settings, null)),
            meta: readJSON(KEYS.meta, null)
        };
    }

    function seedMissing() {
        var now = new Date().toISOString();
        var writes = [];

        if (!db.meta || typeof db.meta !== "object") {
            db.meta = { version: SCHEMA_VERSION, createdAt: now, updatedAt: now };
            writes.push({ key: KEYS.meta, value: db.meta });
        }

        if (!db.categories.length) {
            db.categories = [defaultCategory(now)];
            writes.push({ key: KEYS.categories, value: db.categories });
        }

        if (!db.users.length) {
            db.users = [
                seedUser("usr_admin", "admin", "Administrator", "admin", "admin123", now),
                seedUser("usr_cashier", "cashier", "Cashier", "cashier", "cashier123", now)
            ];
            writes.push({ key: KEYS.users, value: db.users });
        }

        if (writes.length) persist(writes);
    }

    function init() {
        available = checkStorage();
        if (!available) {
            problems.push("Browser storage is unavailable. Changes will be lost when this tab closes.");
        }
        loadFromStorage();
        seedMissing();

        // Guarantee the default category is always present.
        if (!db.categories.some(function (c) { return c.id === "cat_general"; })) {
            db.categories.push(defaultCategory(new Date().toISOString()));
            persist([{ key: KEYS.categories, value: db.categories }]);
        }
    }

    /* ---------------- reads ---------------- */

    var Store = {};

    Store.KEYS = KEYS;
    Store.SCHEMA_VERSION = SCHEMA_VERSION;
    Store.APP_ID = APP_ID;
    Store.CART_KEY = CART_KEY;
    Store.DEFAULT_SETTINGS = DEFAULT_SETTINGS;

    Store.init = init;

    Store.problems = function () { return problems.slice(); };

    Store.isAvailable = function () { return available; };

    Store.products = function () { return db.products; };
    Store.categories = function () { return db.categories; };
    Store.sales = function () { return db.sales; };
    Store.movements = function () { return db.movements; };
    Store.users = function () { return db.users; };
    Store.meta = function () { return db.meta; };
    Store.settings = function () { return db.settings; };

    Store.product = function (id) {
        return db.products.find(function (p) { return p.id === id; }) || null;
    };

    Store.category = function (id) {
        return db.categories.find(function (c) { return c.id === id; }) || null;
    };

    Store.categoryName = function (id) {
        var category = Store.category(id);
        return category ? category.name : "Uncategorised";
    };

    Store.user = function (id) {
        return db.users.find(function (u) { return u.id === id; }) || null;
    };

    Store.hashPassword = hashPassword;
    Store.makeSalt = makeSalt;

    Store.activeProducts = function () {
        return db.products.filter(function (p) { return p.status === "active"; });
    };

    Store.lowStock = function () {
        return Store.activeProducts().filter(function (p) {
            var threshold = U.toNumber(p.lowStockThreshold, db.settings.lowStockThreshold);
            return U.toNumber(p.stock) <= threshold;
        });
    };

    /* ---------------- writes ---------------- */

    Store.saveProducts = function (list) {
        persist([{ key: KEYS.products, value: list }]);
        db.products = list;
    };

    Store.saveCategories = function (list) {
        persist([{ key: KEYS.categories, value: list }]);
        db.categories = list;
    };

    Store.saveUsers = function (list) {
        persist([{ key: KEYS.users, value: list }]);
        db.users = list;
    };

    Store.saveSettings = function (settings) {
        var merged = mergeSettings(settings);
        persist([{ key: KEYS.settings, value: merged }]);
        db.settings = merged;
        return merged;
    };

    Store.updateProduct = function (product) {
        var list = db.products.map(function (p) {
            return p.id === product.id ? product : p;
        });
        Store.saveProducts(list);
        return product;
    };

    /* ---------------- receipt numbers ---------------- */

    Store.nextReceiptNumber = function (date) {
        var day = U.todayKey(date).replace(/-/g, "");
        var prefix = "POS-" + day + "-";
        var highest = 0;
        db.sales.forEach(function (sale) {
            if (!sale.receiptNumber || sale.receiptNumber.indexOf(prefix) !== 0) return;
            var n = parseInt(sale.receiptNumber.slice(prefix.length), 10);
            if (isFinite(n) && n > highest) highest = n;
        });
        return prefix + String(highest + 1).padStart(4, "0");
    };

    /* ---------------- stock ---------------- */

    Store.adjustStock = function (input) {
        var product = Store.product(input.productId);
        if (!product) throw new Error("Product not found.");

        var reason = String(input.reason || "").trim();
        if (!reason) throw new Error("A reason is required for a stock adjustment.");

        var change = U.round2(U.toNumber(input.quantityChange));
        if (!isFinite(change) || change === 0) {
            throw new Error("Enter a stock change other than zero.");
        }

        var nextStock = U.round2(U.toNumber(product.stock) + change);
        if (nextStock < 0) {
            throw new Error("That adjustment would make stock negative (currently " + product.stock + ").");
        }

        var now = new Date().toISOString();
        var movement = {
            id: U.uid("mov"),
            productId: product.id,
            productName: product.name,
            quantityChange: change,
            reason: reason,
            type: change > 0 ? "stock_in" : "stock_out",
            createdAt: now,
            operatorId: input.operatorId || ""
        };

        var nextProduct = Object.assign({}, product, { stock: nextStock, updatedAt: now });
        var nextProducts = db.products.map(function (p) {
            return p.id === product.id ? nextProduct : p;
        });
        var nextMovements = db.movements.concat([movement]);

        persist([
            { key: KEYS.products, value: nextProducts },
            { key: KEYS.movements, value: nextMovements }
        ]);

        db.products = nextProducts;
        db.movements = nextMovements;
        return movement;
    };

    /* ---------------- sale commit (one controlled operation) ---------------- */

    Store.commitSale = function (sale, movements) {
        var byId = {};
        db.products.forEach(function (p) { byId[p.id] = p; });

        sale.items.forEach(function (item) {
            var product = byId[item.productId];
            if (!product) throw new Error(item.name + " is no longer available.");
            if (U.toNumber(product.stock) < U.toNumber(item.quantity)) {
                throw new Error("Not enough stock for " + product.name + " (" + product.stock + " left).");
            }
        });

        if (db.sales.some(function (s) { return s.id === sale.id; })) {
            throw new Error("This sale has already been recorded.");
        }
        if (db.sales.some(function (s) { return s.receiptNumber === sale.receiptNumber; })) {
            throw new Error("That receipt number is already in use. Please try again.");
        }

        var nextProducts = db.products.map(function (product) {
            var line = sale.items.find(function (item) { return item.productId === product.id; });
            if (!line) return product;
            return Object.assign({}, product, {
                stock: U.round2(U.toNumber(product.stock) - U.toNumber(line.quantity)),
                updatedAt: sale.createdAt
            });
        });

        var nextSales = db.sales.concat([sale]);
        var nextMovements = db.movements.concat(movements || []);

        persist([
            { key: KEYS.sales, value: nextSales },
            { key: KEYS.products, value: nextProducts },
            { key: KEYS.movements, value: nextMovements }
        ]);

        db.sales = nextSales;
        db.products = nextProducts;
        db.movements = nextMovements;
        return sale;
    };

    /* ---------------- backup / restore / reset ---------------- */

    Store.backup = function () {
        return {
            app: APP_ID,
            version: SCHEMA_VERSION,
            exportedAt: new Date().toISOString(),
            data: {
                products: db.products,
                categories: db.categories,
                sales: db.sales,
                movements: db.movements,
                settings: db.settings,
                users: db.users
            }
        };
    };

    Store.restore = function (data) {
        var next = {
            products: data.products,
            categories: data.categories,
            sales: data.sales,
            movements: data.movements,
            users: data.users,
            settings: mergeSettings(data.settings),
            meta: { version: SCHEMA_VERSION, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() }
        };

        persist([
            { key: KEYS.products, value: next.products },
            { key: KEYS.categories, value: next.categories },
            { key: KEYS.sales, value: next.sales },
            { key: KEYS.movements, value: next.movements },
            { key: KEYS.users, value: next.users },
            { key: KEYS.settings, value: next.settings },
            { key: KEYS.meta, value: next.meta }
        ]);

        db = next;
        if (!db.categories.some(function (c) { return c.id === "cat_general"; })) {
            db.categories.push(defaultCategory(db.meta.createdAt));
            persist([{ key: KEYS.categories, value: db.categories }]);
        }
    };

    Store.reset = function () {
        [KEYS.products, KEYS.categories, KEYS.sales, KEYS.movements,
            KEYS.settings, KEYS.users, KEYS.meta].forEach(function (key) {
            localStorage.removeItem(key);
        });
        sessionStorage.removeItem(CART_KEY);
        problems = [];
        loadFromStorage();
        seedMissing();
    };

    POS.Store = Store;
})();

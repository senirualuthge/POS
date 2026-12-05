/* ============================================================
   pos.js — search, cart, discount rules and totals
   ============================================================ */

(function () {
    "use strict";

    var POS = (window.POS = window.POS || {});
    var U = POS.Utils;

    var cart = [];
    var discountType = "percent";
    var discountValue = 0;
    var query = "";
    var categoryId = "all";
    var loaded = false;

    var root = null;

    function saveCart() {
        U.writeSessionJSON(POS.Store.CART_KEY, {
            lines: cart,
            discountType: discountType,
            discountValue: discountValue
        });
    }

    function loadCart() {
        if (loaded) return;
        loaded = true;
        var saved = U.readSessionJSON(POS.Store.CART_KEY, null);
        if (saved && Array.isArray(saved.lines)) {
            cart = saved.lines;
            discountType = saved.discountType === "fixed" ? "fixed" : "percent";
            discountValue = U.toNumber(saved.discountValue);
        }
    }

    function sanitize() {
        cart = cart.filter(function (line) {
            var product = POS.Store.product(line.productId);
            if (!product || product.status !== "active") return false;
            line.name = product.name;
            line.sku = product.sku || "";
            line.unit = product.unit || "item";
            line.unitPrice = U.round2(U.toNumber(product.sellingPrice));
            var stock = Math.max(0, U.toNumber(product.stock));
            if (U.toNumber(line.quantity) > stock) line.quantity = stock;
            line.quantity = U.round2(line.quantity);
            line.lineTotal = POS.Calc.lineTotal(line.unitPrice, line.quantity);
            return line.quantity > 0;
        });
    }

    function itemCount() {
        return cart.reduce(function (n, line) { return n + U.toNumber(line.quantity); }, 0);
    }

    function computeTotals() {
        return POS.Calc.computeSale({
            lines: cart,
            discountType: discountType,
            discountValue: discountValue,
            settings: POS.Store.settings()
        });
    }

    function discountError(totals) {
        var settings = POS.Store.settings();
        var value = U.toNumber(discountValue);
        if (value < 0) return "Discount cannot be negative.";
        if (discountType === "percent") {
            if (value > U.toNumber(settings.discountLimitPercent)) {
                return "Discount cannot exceed the " + settings.discountLimitPercent + "% limit.";
            }
        } else if (value > totals.subtotal) {
            return "Discount cannot be more than the subtotal.";
        }
        return "";
    }

    /* ---------------- product grid ---------------- */

    function visibleProducts() {
        var q = query.trim().toLowerCase();
        var list = POS.Store.activeProducts();

        if (q) {
            list = list.filter(function (p) {
                return [p.name, p.sku].some(function (value) {
                    return String(value || "").toLowerCase().indexOf(q) !== -1;
                });
            });
        }
        if (categoryId !== "all") {
            list = list.filter(function (p) { return p.categoryId === categoryId; });
        }
        return U.sortBy(list, "name", "asc");
    }

    function inCartQuantity(productId) {
        var line = cart.find(function (l) { return l.productId === productId; });
        return line ? line.quantity : 0;
    }

    function renderGrid() {
        var grid = root.querySelector("#posGrid");
        var count = root.querySelector("#posCount");
        var list = visibleProducts();
        var allActive = POS.Store.activeProducts().length;

        count.textContent = allActive
            ? allActive + " active · " + itemCount() + " in cart"
            : "No active products";

        if (!list.length) {
            grid.innerHTML = '<div class="empty" style="grid-column:1/-1">' +
                '<div class="empty-icon">' + U.icon("search") + '</div>' +
                '<strong>' + (allActive ? "No products match that search" : "No products to sell yet") + '</strong>' +
                '<p>' + (allActive
                    ? "Try a different name, SKU or category."
                    : "Add products and stock before opening the till.") + '</p>' +
                (allActive ? "" : '<a class="btn btn-primary btn-sm" href="#/products">Add products</a>') +
                '</div>';
            return;
        }

        grid.innerHTML = list.map(function (product) {
            var stock = U.toNumber(product.stock);
            var threshold = U.toNumber(product.lowStockThreshold, POS.Store.settings().lowStockThreshold);
            var inCart = inCartQuantity(product.id);
            var out = stock <= 0;
            var stockTone = out ? "out" : (stock <= threshold ? "low" : "");
            var stockText = out ? "Out of stock" : stock + " " + product.unit + " left";

            return '<button type="button" class="product-tile" data-add="' + U.escapeHtml(product.id) + '"' +
                (out ? " disabled" : "") +
                ' aria-label="' + U.escapeHtml(product.name + ", " + U.money(product.sellingPrice) + ", " + stockText) + '">' +
                '<span class="tile-name">' + U.escapeHtml(product.name) + '</span>' +
                '<span class="tile-sku mono">' + U.escapeHtml(product.sku || POS.Store.categoryName(product.categoryId)) + '</span>' +
                '<span class="tile-foot"><span class="tile-price">' + U.money(product.sellingPrice) + '</span>' +
                '<span class="tile-stock ' + stockTone + '">' + (inCart ? inCart + " in cart" : stockText) + '</span></span>' +
                '</button>';
        }).join("");
    }

    /* ---------------- cart ---------------- */

    function renderCart() {
        sanitize();
        var body = root.querySelector("#cartBody");
        var countBadge = root.querySelector("#cartCount");
        var totals = computeTotals();

        countBadge.textContent = itemCount();

        if (!cart.length) {
            body.innerHTML = '<div class="empty" style="padding:26px 12px">' +
                '<div class="empty-icon">' + U.icon("cart") + '</div>' +
                '<strong>Cart is empty</strong>' +
                '<p>Tap a product to start a sale.</p></div>';
        } else {
            body.innerHTML = cart.map(function (line, index) {
                var product = POS.Store.product(line.productId);
                var maxStock = product ? U.toNumber(product.stock) : line.quantity;
                return '<div class="cart-line">' +
                    '<div><div class="cart-name">' + U.escapeHtml(line.name) + '</div>' +
                    '<div class="cart-meta">' + U.money(line.unitPrice) + ' / ' + U.escapeHtml(line.unit) + '</div></div>' +
                    '<div class="cart-line-total">' + U.money(line.lineTotal) + '</div>' +
                    '<div class="cart-line-actions">' +
                    '<div class="qty-stepper">' +
                    '<button type="button" data-dec="' + index + '" aria-label="Decrease quantity of ' +
                    U.escapeHtml(line.name) + '">&minus;</button>' +
                    '<span>' + line.quantity + '</span>' +
                    '<button type="button" data-inc="' + index + '" aria-label="Increase quantity of ' +
                    U.escapeHtml(line.name) + '"' + (line.quantity >= maxStock ? " disabled" : "") + '>+</button>' +
                    '</div>' +
                    '<button type="button" class="link-btn" data-remove="' + index + '">Remove</button>' +
                    '</div></div>';
            }).join("");
        }

        updateTotals(totals);
        saveCart();
    }

    function updateTotals(totals, persist) {
        var settings = POS.Store.settings();
        totals = totals || computeTotals();

        root.querySelector("#lblSubtotal").textContent = U.money(totals.subtotal);
        root.querySelector("#lblDiscount").textContent = totals.discount > 0
            ? "-" + U.money(totals.discount)
            : U.money(0);

        var discountLabel = root.querySelector("#lblDiscountLabel");
        discountLabel.textContent = discountType === "percent"
            ? "Discount (" + U.toNumber(discountValue) + "%)"
            : "Discount (fixed)";

        var taxRow = root.querySelector("#taxRow");
        if (settings.taxEnabled) {
            taxRow.hidden = false;
            root.querySelector("#lblTaxLabel").textContent = "Tax (" + U.toNumber(settings.taxRate) + "%" +
                (settings.taxMode === "inclusive" ? " incl." : "") + ")";
            root.querySelector("#lblTax").textContent = U.money(totals.tax);
        } else {
            taxRow.hidden = true;
        }

        root.querySelector("#lblGrand").textContent = U.money(totals.grandTotal);
        root.querySelector("#lblChangeHint").textContent = totals.discount > 0
            ? "Discount applied"
            : "No discount";

        var error = discountError(totals);
        root.querySelector("#discountError").textContent = error;

        var button = root.querySelector("#checkoutBtn");
        button.disabled = !cart.length || !!error;

        if (persist) saveCart();
    }

    function addProduct(productId) {
        var product = POS.Store.product(productId);
        if (!product || product.status !== "active") {
            U.toast("That product is not available for sale.", "warn");
            return;
        }

        var stock = U.toNumber(product.stock);
        if (stock <= 0) {
            U.toast(product.name + " is out of stock.", "warn");
            return;
        }

        var line = cart.find(function (l) { return l.productId === product.id; });
        var current = line ? line.quantity : 0;

        if (current + 1 > stock) {
            U.toast("Only " + stock + " " + product.unit + " of " + product.name + " left.", "warn");
            return;
        }

        if (line) {
            line.quantity += 1;
            line.lineTotal = POS.Calc.lineTotal(line.unitPrice, line.quantity);
        } else {
            cart.push({
                productId: product.id,
                name: product.name,
                sku: product.sku || "",
                unit: product.unit || "item",
                unitPrice: U.round2(U.toNumber(product.sellingPrice)),
                quantity: 1,
                lineTotal: U.round2(U.toNumber(product.sellingPrice))
            });
        }

        renderCart();
        renderGrid();
    }

    function changeQuantity(index, delta) {
        var line = cart[index];
        if (!line) return;

        var product = POS.Store.product(line.productId);
        var stock = product ? U.toNumber(product.stock) : 0;
        var next = U.round2(line.quantity + delta);

        if (next > stock) {
            U.toast("Only " + stock + " " + line.unit + " available.", "warn");
            return;
        }

        if (next <= 0) {
            cart.splice(index, 1);
        } else {
            line.quantity = next;
            line.lineTotal = POS.Calc.lineTotal(line.unitPrice, line.quantity);
        }

        renderCart();
        renderGrid();
    }

    function removeLine(index) {
        if (!cart[index]) return;
        cart.splice(index, 1);
        renderCart();
        renderGrid();
    }

    function clearCart() {
        if (!cart.length) return;
        U.confirm({
            title: "Clear this sale?",
            message: "All " + itemCount() + " items will be removed from the cart. Stock is not changed until a sale is completed.",
            confirmText: "Clear cart",
            danger: true
        }).then(function (yes) {
            if (!yes) return;
            cart = [];
            discountType = "percent";
            discountValue = 0;
            root.querySelector("#discountType").value = "percent";
            root.querySelector("#discountValue").value = "0";
            renderCart();
            renderGrid();
        });
    }

    function startCheckout() {
        var totals = computeTotals();
        var error = discountError(totals);
        if (error) {
            U.toast(error, "error");
            return;
        }
        if (!cart.length) {
            U.toast("Add at least one product first.", "warn");
            return;
        }

        POS.Checkout.open({
            lines: cart,
            discountType: discountType,
            discountValue: discountValue,
            onComplete: function (sale) {
                cart = [];
                discountType = "percent";
                discountValue = 0;
                var typeSelect = root.querySelector("#discountType");
                var valueInput = root.querySelector("#discountValue");
                if (typeSelect) typeSelect.value = "percent";
                if (valueInput) valueInput.value = "0";
                renderCart();
                renderGrid();
                POS.Receipt.show(sale, { title: "Sale completed" });
            }
        });
    }

    function render(container) {
        root = container;
        loadCart();
        sanitize();

        var settings = POS.Store.settings();
        var categories = POS.Store.categories().filter(function (c) { return c.status === "active"; });

        container.innerHTML =
            '<div class="pos-layout">' +
            '<section class="card pos-catalog">' +
            '<div class="card-head"><h2>Products</h2><span class="spacer"></span>' +
            '<span class="small muted" id="posCount"></span></div>' +
            '<div class="pos-search-row">' +
            '<div><label for="posSearch" class="sr-only">Search products by name, SKU or barcode</label>' +
            '<input id="posSearch" class="input search-input" type="search" autocomplete="off" ' +
            'placeholder="Search or scan barcode, then press Enter" value="' + U.escapeHtml(query) + '"></div>' +
            '<div><label for="posCategory" class="sr-only">Filter by category</label>' +
            '<select id="posCategory" class="input"><option value="all">All categories</option>' +
            categories.map(function (c) {
                return '<option value="' + U.escapeHtml(c.id) + '"' +
                    (categoryId === c.id ? " selected" : "") + '>' + U.escapeHtml(c.name) + '</option>';
            }).join("") + '</select></div>' +
            '</div>' +
            '<div class="product-grid" id="posGrid"></div>' +
            '</section>' +

            '<aside class="card cart-panel" aria-label="Current sale">' +
            '<div class="cart-head"><h2>Current sale</h2>' +
            '<span class="badge badge-neutral" id="cartCount">0</span>' +
            '<span class="spacer"></span>' +
            '<button type="button" class="btn btn-sm btn-ghost" id="clearCartBtn">Clear</button></div>' +

            '<div class="cart-body" id="cartBody"></div>' +

            '<div class="cart-foot">' +
            '<div class="discount-row">' +
            '<div><label for="discountType" class="sr-only">Discount type</label>' +
            '<select id="discountType" class="input" aria-label="Discount type">' +
            '<option value="percent"' + (discountType === "percent" ? " selected" : "") + '>%</option>' +
            '<option value="fixed"' + (discountType === "fixed" ? " selected" : "") + '>Fixed</option>' +
            '</select></div>' +
            '<div><label for="discountValue" class="sr-only">Discount value</label>' +
            '<input id="discountValue" class="input" type="number" min="0" step="0.01" value="' +
            U.toNumber(discountValue) + '" aria-label="Discount value"></div>' +
            '</div>' +
            '<p class="field-error" id="discountError" role="alert"></p>' +

            '<div class="totals">' +
            '<div class="total-row"><span>Subtotal</span><span class="amt" id="lblSubtotal"></span></div>' +
            '<div class="total-row discount"><span id="lblDiscountLabel">Discount</span>' +
            '<span class="amt" id="lblDiscount"></span></div>' +
            '<div class="total-row" id="taxRow" hidden><span id="lblTaxLabel">Tax</span>' +
            '<span class="amt" id="lblTax"></span></div>' +
            '<div class="total-row grand"><span>Total</span><span class="amt" id="lblGrand"></span></div>' +
            '</div>' +
            '<p class="small muted" id="lblChangeHint" style="margin:2px 0 0"></p>' +

            '<div class="cart-actions">' +
            '<button type="button" class="btn btn-secondary" id="clearCartBtn2">Clear</button>' +
            '<button type="button" class="btn btn-primary" id="checkoutBtn">Checkout</button>' +
            '</div>' +
            '</div>' +
            '</aside>' +
            '</div>';

        renderGrid();
        renderCart();

        // Discount controls
        var typeSelect = container.querySelector("#discountType");
        var valueInput = container.querySelector("#discountValue");

        typeSelect.addEventListener("change", function () {
            discountType = typeSelect.value;
            updateTotals(computeTotals(), true);
        });

        valueInput.addEventListener("input", function () {
            discountValue = U.toNumber(valueInput.value);
            updateTotals(computeTotals(), true);
        });

        // Search
        var search = container.querySelector("#posSearch");
        search.addEventListener("input", function () {
            query = search.value;
            renderGrid();
        });

        search.addEventListener("keydown", function (event) {
            if (event.key !== "Enter") return;
            event.preventDefault();
            var value = search.value.trim().toLowerCase();
            if (!value) return;

            var exact = POS.Store.activeProducts().find(function (p) {
                return String(p.sku || "").toLowerCase() === value;
            });
            if (exact) {
                addProduct(exact.id);
                search.select();
                return;
            }

            var results = visibleProducts();
            if (results.length === 1) {
                addProduct(results[0].id);
                search.select();
            } else if (!results.length) {
                U.toast("No product matches \u201C" + search.value.trim() + "\u201D.", "warn");
            }
        });

        container.querySelector("#posCategory").addEventListener("change", function (event) {
            categoryId = event.target.value;
            renderGrid();
        });

        // Grid clicks
        container.querySelector("#posGrid").addEventListener("click", function (event) {
            var tile = event.target.closest("[data-add]");
            if (tile) addProduct(tile.getAttribute("data-add"));
        });

        // Cart clicks
        container.querySelector("#cartBody").addEventListener("click", function (event) {
            var inc = event.target.closest("[data-inc]");
            if (inc) { changeQuantity(Number(inc.getAttribute("data-inc")), 1); return; }
            var dec = event.target.closest("[data-dec]");
            if (dec) { changeQuantity(Number(dec.getAttribute("data-dec")), -1); return; }
            var remove = event.target.closest("[data-remove]");
            if (remove) removeLine(Number(remove.getAttribute("data-remove")));
        });

        container.querySelector("#clearCartBtn").addEventListener("click", clearCart);
        container.querySelector("#clearCartBtn2").addEventListener("click", clearCart);
        container.querySelector("#checkoutBtn").addEventListener("click", startCheckout);
    }

    POS.Views = POS.Views || {};
    POS.Views.pos = {
        title: "Point of Sale",
        subtitle: "Build a sale and take payment",
        roles: ["admin", "cashier"],
        render: render
    };
})();

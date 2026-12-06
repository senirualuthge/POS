const SALES_KEY = "pos_sales";
const SALE_NO_KEY = "pos_next_sale_no";
const PRODUCT_KEY = "pos_products";
const CART_SESSION_KEY = "pos_active_cart";
const LOW_STOCK_THRESHOLD = 5;

const defaultProducts = [
    { id: 1, sku: "SKU-001", name: "Bun", category: "Bakery", price: 120, stock: 24, image: "images/bun.jpg" },
    { id: 2, sku: "SKU-002", name: "Cake", category: "Bakery", price: 750, stock: 10, image: "images/cake.jpg" },
    { id: 3, sku: "SKU-003", name: "Milk", category: "Dairy", price: 420, stock: 15, image: "images/milk.jpg" },
    { id: 4, sku: "SKU-004", name: "Rice 1kg", category: "Groceries", price: 1280, stock: 20, image: "images/rice.jpg" },
    { id: 5, sku: "SKU-005", name: "Sugar 1kg", category: "Groceries", price: 310, stock: 18, image: "images/sugar.jpg" },
    { id: 6, sku: "SKU-006", name: "Tea 100g", category: "Beverages", price: 260, stock: 25, image: "images/tea.jpg" },
    { id: 7, sku: "SKU-007", name: "Egg (10)", category: "Dairy", price: 590, stock: 12, image: "images/eggs.jpg" },
    { id: 8, sku: "SKU-008", name: "Water 1L", category: "Beverages", price: 150, stock: 40, image: "images/water.jpg" },
    { id: 9, sku: "SKU-009", name: "Yoghurt", category: "Dairy", price: 180, stock: 4, image: "images/yoghurt.jpg" },
    { id: 10, sku: "SKU-010", name: "Biscuit", category: "Snacks", price: 240, stock: 22, image: "images/biscuit.jpg" }
];

let productList = [];
let cart = [];
let sales = [];
let nextSaleNo = 1001;
let activeCategory = "All";
let pendingNewPhoto = "";
let pendingEditPhoto = "";



function roundMoney(value) {
    return Math.round((Number(value) + Number.EPSILON) * 100) / 100;
}

function money(value) {
    return "Rs. " + roundMoney(value).toFixed(2);
}


function escapeHtml(value) {
    return String(value === undefined || value === null ? "" : value).replace(/[&<>"']/g, function (ch) {
        return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch];
    });
}


function csvEscape(value) {
    let text = String(value === undefined || value === null ? "" : value);
    if (/^[=+\-@]/.test(text)) {
        text = "'" + text;
    }
    return '"' + text.replace(/"/g, '""') + '"';
}

function setStatusMessage(elementId, text, isSuccess) {
    let el = document.getElementById(elementId);
    if (!el) return;
    el.innerText = text;
    el.className = isSuccess ? "message ok" : "message";
}

function formatSku(id) {
    return "SKU-" + String(id).padStart(3, "0");
}

function cloneDefaultProducts() {
    return defaultProducts.map(function (p) {
        return {
            id: p.id,
            sku: p.sku,
            name: p.name,
            category: p.category,
            price: p.price,
            stock: p.stock,
            image: p.image || ""
        };
    });
}

function normalizeProduct(raw, index) {
    let id = Number(raw.id) || (index + 1);
    let defaultMatch = defaultProducts.find(p => p.id === id);
    let fallbackImage = defaultMatch ? defaultMatch.image : "";

    return {
        id: id,
        sku: raw.sku ? String(raw.sku) : formatSku(id),
        name: String(raw.name || "Unnamed Item"),
        category: raw.category ? String(raw.category).trim() : "General",
        price: roundMoney(Math.max(0, Number(raw.price) || 0)),
        stock: Number.isFinite(Number(raw.stock)) ? Math.max(0, Math.floor(Number(raw.stock))) : 20,
        image: typeof raw.image === "string" && raw.image.trim() !== "" ? raw.image : fallbackImage
    };
}

function loadProducts() {
    try {
        let saved = localStorage.getItem(PRODUCT_KEY);
        if (saved) {
            let parsed = JSON.parse(saved);
            if (Array.isArray(parsed)) {
                productList = parsed.map(normalizeProduct);
            } else {
                productList = cloneDefaultProducts();
            }
        } else {
            productList = cloneDefaultProducts();
            saveProducts();
        }
    } catch (err) {
        productList = cloneDefaultProducts();
        setStatusMessage("lblProductMessage", "Saved product data was unreadable; loaded default products.", false);
    }

    renderCategoryFilters();
    renderProducts();
}

function saveProducts() {
    try {
        localStorage.setItem(PRODUCT_KEY, JSON.stringify(productList));
        return true;
    } catch (err) {
        setStatusMessage("lblMessage", "Unable to save product stock to browser storage.", false);
        return false;
    }
}

function loadSales() {
    try {
        let saved = localStorage.getItem(SALES_KEY);
        sales = saved ? JSON.parse(saved) : [];
        if (!Array.isArray(sales)) sales = [];

        let savedNo = localStorage.getItem(SALE_NO_KEY);
        nextSaleNo = savedNo ? Number(savedNo) : 1001;
        if (!Number.isFinite(nextSaleNo) || nextSaleNo < 1001) nextSaleNo = 1001;
    } catch (err) {
        sales = [];
        nextSaleNo = 1001;
    }

    renderSales();
}

function saveSales() {
    try {
        localStorage.setItem(SALES_KEY, JSON.stringify(sales));
        localStorage.setItem(SALE_NO_KEY, String(nextSaleNo));
        return true;
    } catch (err) {
        setStatusMessage("lblMessage", "Unable to save sale: browser storage is full or blocked.", false);
        return false;
    }
}

function saveCartSession() {
    try {
        sessionStorage.setItem(CART_SESSION_KEY, JSON.stringify(cart));
    } catch (err) {
        
    }
}

function loadCartSession() {
    try {
        let saved = sessionStorage.getItem(CART_SESSION_KEY);
        if (!saved) return;
        let parsed = JSON.parse(saved);
        if (!Array.isArray(parsed)) return;

        
        cart = [];
        for (let line of parsed) {
            let product = productList.find(p => p.id === line.id);
            if (!product || product.stock <= 0) continue;
            let qty = Math.min(Math.max(1, Math.floor(Number(line.quantity) || 1)), product.stock);
            cart.push({
                id: product.id,
                sku: product.sku,
                name: product.name,
                price: product.price,
                quantity: qty
            });
        }
    } catch (err) {
        cart = [];
    }
}

function getCategories() {
    let set = new Set(["All"]);
    for (let product of productList) {
        if (product.category) set.add(product.category);
    }
    return Array.from(set);
}

function renderCategoryFilters() {
    let container = document.getElementById("categoryFilter");
    let categories = getCategories();

    if (!categories.includes(activeCategory)) {
        activeCategory = "All";
    }

    let html = "";
    for (let cat of categories) {
        let activeClass = cat === activeCategory ? " active" : "";
        html += `<button type="button" class="pill-btn${activeClass}" onclick="setCategoryFilter('${escapeHtml(cat)}')">${escapeHtml(cat)}</button>`;
    }
    container.innerHTML = html;
}

function setCategoryFilter(category) {
    activeCategory = category;
    renderCategoryFilters();
    renderProducts();
}

function getFilteredProducts() {
    let query = (document.getElementById("txtSearchProduct").value || "").trim().toLowerCase();

    return productList.filter(function (product) {
        let matchesCategory = activeCategory === "All" || product.category === activeCategory;
        if (!matchesCategory) return false;

        if (!query) return true;
        return product.name.toLowerCase().includes(query) || product.sku.toLowerCase().includes(query);
    });
}

/** resize **/
function resizeImageFileToDataUrl(file, onDone) {
    if (!file || !file.type || !file.type.startsWith("image/")) {
        onDone("");
        return;
    }

    let reader = new FileReader();
    reader.onload = function (e) {
        let img = new Image();
        img.onload = function () {
            let maxDim = 260;
            let scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
            let w = Math.max(1, Math.round(img.width * scale));
            let h = Math.max(1, Math.round(img.height * scale));

            let canvas = document.createElement("canvas");
            canvas.width = w;
            canvas.height = h;
            let ctx = canvas.getContext("2d");
            if (ctx) {
                ctx.fillStyle = "#ffffff";
                ctx.fillRect(0, 0, w, h);
                ctx.drawImage(img, 0, 0, w, h);
                onDone(canvas.toDataURL("image/jpeg", 0.8));
            } else {
                onDone(e.target.result);
            }
        };
        img.onerror = function () { onDone(""); };
        img.src = e.target.result;
    };
    reader.onerror = function () { onDone(""); };
    reader.readAsDataURL(file);
}

function handleNewPhotoChange(event) {
    let file = event.target.files && event.target.files[0];
    let labelEl = document.getElementById("lblNewPhoto");
    if (!file) {
        pendingNewPhoto = "";
        labelEl.innerText = "Photo";
        return;
    }

    resizeImageFileToDataUrl(file, function (dataUrl) {
        pendingNewPhoto = dataUrl;
        labelEl.innerText = dataUrl ? "Added" : "Photo";
    });
}

function handleEditPhotoChange(event) {
    let file = event.target.files && event.target.files[0];
    if (!file) return;

    resizeImageFileToDataUrl(file, function (dataUrl) {
        if (!dataUrl) return;
        pendingEditPhoto = dataUrl;
        renderEditPhotoPreview(pendingEditPhoto, document.getElementById("txtEditName").value);
    });
}

function clearEditPhoto() {
    pendingEditPhoto = "";
    let fileInput = document.getElementById("txtEditPhoto");
    if (fileInput) fileInput.value = "";
    renderEditPhotoPreview("", document.getElementById("txtEditName").value);
}

function buildFallbackThumbHtml(name, category) {
    let initials = (name || "?").trim().slice(0, 2).toUpperCase();
    return `<div class="product-thumb-fallback"><span>${escapeHtml(initials)}</span><small>${escapeHtml(category || "Item")}</small></div>`;
}

function renderEditPhotoPreview(src, name) {
    let preview = document.getElementById("editPhotoPreview");
    if (!preview) return;
    if (src) {
        preview.innerHTML = `<img src="${escapeHtml(src)}" alt="${escapeHtml(name || "Preview")}">`;
    } else {
        preview.innerHTML = buildFallbackThumbHtml(name, "No photo");
    }
}

function handleThumbError(imgEl) {
    let box = imgEl.parentElement;
    if (!box) return;
    box.innerHTML = buildFallbackThumbHtml(imgEl.getAttribute("data-name"), imgEl.getAttribute("data-cat"));
}

function renderProducts() {
    let grid = document.getElementById("productGrid");
    let filtered = getFilteredProducts();

    if (productList.length === 0) {
        grid.innerHTML = `<p class="empty">No products yet. Add one with the form above.</p>`;
        return;
    }

    if (filtered.length === 0) {
        grid.innerHTML = `<p class="empty">No products match your search or category filter.</p>`;
        return;
    }

    let body = "";
    for (let product of filtered) {
        let stockClass = product.stock === 0 ? "out" : (product.stock <= LOW_STOCK_THRESHOLD ? "low" : "");
        let stockLabel = product.stock === 0 ? "Out" : (product.stock + " left");
        let disabledAttr = product.stock === 0 ? "disabled" : "";
        let cardClass = product.stock === 0 ? "product out-of-stock" : "product";

        let thumbHtml = product.image
            ? `<img src="${escapeHtml(product.image)}" alt="${escapeHtml(product.name)}" data-name="${escapeHtml(product.name)}" data-cat="${escapeHtml(product.category)}" onerror="handleThumbError(this)">`
            : buildFallbackThumbHtml(product.name, product.category);

        body += `
            <div class="${cardClass}">
                <button type="button" class="product-add" onclick="addToCart(${product.id})" ${disabledAttr}>
                    <div class="product-thumb">${thumbHtml}</div>
                    <div class="product-body">
                        <div class="product-top">
                            <span class="product-sku">${escapeHtml(product.sku)}</span>
                            <span class="product-cat">${escapeHtml(product.category)}</span>
                        </div>
                        <span class="product-name">${escapeHtml(product.name)}</span>
                        <div class="product-bottom">
                            <span class="product-price">${money(product.price)}</span>
                            <span class="stock-badge ${stockClass}">${stockLabel}</span>
                        </div>
                    </div>
                </button>
                <div class="product-tools">
                    <button type="button" class="product-tool" title="Edit product" aria-label="Edit ${escapeHtml(product.name)}" onclick="openEditModal(${product.id})">&#9998;</button>
                    <button type="button" class="product-tool remove" title="Remove product" aria-label="Remove ${escapeHtml(product.name)}" onclick="removeProduct(${product.id})">&times;</button>
                </div>
            </div>
        `;
    }

    grid.innerHTML = body;
}

function handleProductSearchKey(event) {
    if (event.key !== "Enter") return;
    event.preventDefault();

    let searchInput = document.getElementById("txtSearchProduct");
    let query = searchInput.value.trim().toLowerCase();
    if (!query) return;

    let exactSku = productList.find(p => p.sku.toLowerCase() === query);
    let target = exactSku;

    if (!target) {
        let matches = getFilteredProducts();
        if (matches.length === 1) {
            target = matches[0];
        }
    }

    if (target) {
        addToCart(target.id);
        searchInput.value = "";
        renderProducts();
    } else {
        setStatusMessage("lblProductMessage", "No single match for '" + searchInput.value.trim() + "'.", false);
    }
}

function addProduct() {
    let nameInput = document.getElementById("txtNewProduct");
    let catInput = document.getElementById("txtNewCategory");
    let priceInput = document.getElementById("txtNewPrice");
    let stockInput = document.getElementById("txtNewStock");

    let name = nameInput.value.trim();
    let category = catInput.value.trim() || "General";
    let price = roundMoney(priceInput.value);
    let stock = Number(stockInput.value);

    if (name === "") {
        setStatusMessage("lblProductMessage", "Enter a product name.", false);
        nameInput.focus();
        return;
    }

    let exists = productList.find(p => p.name.toLowerCase() === name.toLowerCase());
    if (exists) {
        setStatusMessage("lblProductMessage", "That product is already in the catalogue.", false);
        nameInput.focus();
        return;
    }

    if (!Number.isFinite(price) || price <= 0) {
        setStatusMessage("lblProductMessage", "Enter a selling price greater than 0.", false);
        priceInput.focus();
        return;
    }

    if (!Number.isInteger(stock) || stock < 0) {
        setStatusMessage("lblProductMessage", "Enter a whole number stock quantity (0 or more).", false);
        stockInput.focus();
        return;
    }

    let newId = 1;
    for (let product of productList) {
        if (product.id >= newId) newId = product.id + 1;
    }

    productList.push({
        id: newId,
        sku: formatSku(newId),
        name: name,
        category: category,
        price: price,
        stock: stock,
        image: pendingNewPhoto
    });

    saveProducts();
    renderCategoryFilters();
    renderProducts();
    renderSummary();

    setStatusMessage("lblProductMessage", "Added '" + name + "' (" + formatSku(newId) + ").", true);
    nameInput.value = "";
    catInput.value = "";
    priceInput.value = "";
    stockInput.value = "";
    pendingNewPhoto = "";
    let photoInput = document.getElementById("txtNewPhoto");
    if (photoInput) photoInput.value = "";
    let photoLabel = document.getElementById("lblNewPhoto");
    if (photoLabel) photoLabel.innerText = "Photo";
    nameInput.focus();
}

function openEditModal(productId) {
    let product = productList.find(p => p.id === productId);
    if (!product) return;

    document.getElementById("editProductId").value = product.id;
    document.getElementById("txtEditName").value = product.name;
    document.getElementById("txtEditCategory").value = product.category;
    document.getElementById("txtEditPrice").value = product.price;
    document.getElementById("txtEditStock").value = product.stock;
    pendingEditPhoto = product.image || "";
    let editPhotoInput = document.getElementById("txtEditPhoto");
    if (editPhotoInput) editPhotoInput.value = "";
    renderEditPhotoPreview(pendingEditPhoto, product.name);
    setStatusMessage("lblEditMessage", "", false);

    document.getElementById("editModal").hidden = false;
    document.getElementById("txtEditName").focus();
}

function closeEditModal() {
    document.getElementById("editModal").hidden = true;
}

function saveProductEdit() {
    let id = Number(document.getElementById("editProductId").value);
    let name = document.getElementById("txtEditName").value.trim();
    let category = document.getElementById("txtEditCategory").value.trim() || "General";
    let price = roundMoney(document.getElementById("txtEditPrice").value);
    let stock = Number(document.getElementById("txtEditStock").value);

    let product = productList.find(p => p.id === id);
    if (!product) return;

    if (!name) {
        setStatusMessage("lblEditMessage", "Product name cannot be empty.", false);
        return;
    }

    let duplicate = productList.find(p => p.id !== id && p.name.toLowerCase() === name.toLowerCase());
    if (duplicate) {
        setStatusMessage("lblEditMessage", "Another product already uses that name.", false);
        return;
    }

    if (!Number.isFinite(price) || price <= 0) {
        setStatusMessage("lblEditMessage", "Price must be greater than 0.", false);
        return;
    }

    if (!Number.isInteger(stock) || stock < 0) {
        setStatusMessage("lblEditMessage", "Stock must be a whole number (0 or more).", false);
        return;
    }

    product.name = name;
    product.category = category;
    product.price = price;
    product.stock = stock;
    product.image = pendingEditPhoto;

    // Keep any active cart line aligned with updated name/price/stock cap
    for (let i = cart.length - 1; i >= 0; i--) {
        if (cart[i].id === id) {
            if (stock === 0) {
                cart.splice(i, 1);
            } else {
                cart[i].name = name;
                cart[i].price = price;
                if (cart[i].quantity > stock) cart[i].quantity = stock;
            }
        }
    }

    saveProducts();
    saveCartSession();
    renderCategoryFilters();
    renderProducts();
    renderCart();
    renderSummary();
    closeEditModal();
    setStatusMessage("lblProductMessage", "Updated '" + name + "'.", true);
}

function removeProduct(productId) {
    let product = productList.find(p => p.id === productId);
    if (!product) return;

    if (!confirm("Remove '" + product.name + "' from the product list? Past sales remain intact.")) return;

    productList = productList.filter(p => p.id !== productId);
    cart = cart.filter(line => line.id !== productId);

    saveProducts();
    saveCartSession();
    renderCategoryFilters();
    renderProducts();
    renderCart();
    renderSummary();
    setStatusMessage("lblProductMessage", "Removed '" + product.name + "'.", true);
}



function calculateCartTotals() {
    let itemCount = 0;
    let subtotal = 0;

    for (let line of cart) {
        let lineTotal = roundMoney(line.price * line.quantity);
        subtotal = roundMoney(subtotal + lineTotal);
        itemCount += line.quantity;
    }

    let rawPercent = Number(document.getElementById("txtDiscount").value);
    let percent = Number.isFinite(rawPercent) ? rawPercent : 0;
    let clampedPercent = Math.min(100, Math.max(0, percent));

    let discount = roundMoney((subtotal * clampedPercent) / 100);
    let total = roundMoney(subtotal - discount);

    return {
        itemCount: itemCount,
        subtotal: subtotal,
        rawPercent: percent,
        discountPercent: clampedPercent,
        discount: discount,
        total: total
    };
}

function addToCart(productId) {
    let product = productList.find(p => p.id === productId);
    if (!product) return;

    if (product.stock <= 0) {
        setStatusMessage("lblMessage", product.name + " is out of stock.", false);
        return;
    }

    let line = cart.find(item => item.id === productId);
    let currentQty = line ? line.quantity : 0;

    if (currentQty + 1 > product.stock) {
        setStatusMessage("lblMessage", "Cannot exceed available stock for " + product.name + " (" + product.stock + ").", false);
        return;
    }

    if (line) {
        line.quantity++;
        line.price = product.price;
        line.name = product.name;
    } else {
        cart.push({
            id: product.id,
            sku: product.sku,
            name: product.name,
            price: product.price,
            quantity: 1
        });
    }

    saveCartSession();
    setStatusMessage("lblMessage", "", false);
    renderCart();
}

function changeQty(index, amount) {
    let line = cart[index];
    if (!line) return;

    let product = productList.find(p => p.id === line.id);
    let nextQty = line.quantity + amount;

    if (nextQty <= 0) {
        cart.splice(index, 1);
        setStatusMessage("lblMessage", "", false);
    } else if (product && nextQty > product.stock) {
        setStatusMessage("lblMessage", "Only " + product.stock + " unit(s) of " + product.name + " in stock.", false);
        return;
    } else {
        line.quantity = nextQty;
        setStatusMessage("lblMessage", "", false);
    }

    saveCartSession();
    renderCart();
}

function removeFromCart(index) {
    cart.splice(index, 1);
    saveCartSession();
    setStatusMessage("lblMessage", "", false);
    renderCart();
}

function clearCart() {
    cart = [];
    saveCartSession();
    document.getElementById("txtCustomer").value = "";
    document.getElementById("txtCash").value = "";
    document.getElementById("txtDiscount").value = "0";
    document.getElementById("selPayment").value = "Cash";
    togglePaymentFields();
    setStatusMessage("lblMessage", "", false);
    renderCart();
}

function togglePaymentFields() {
    let method = document.getElementById("selPayment").value;
    document.getElementById("cashPaymentBox").hidden = (method !== "Cash");
    renderCart();
}

function setExactCash() {
    let totals = calculateCartTotals();
    document.getElementById("txtCash").value = totals.total.toFixed(2);
    renderCart();
}

function addQuickCash(amount) {
    let current = Number(document.getElementById("txtCash").value) || 0;
    document.getElementById("txtCash").value = roundMoney(current + amount).toFixed(2);
    renderCart();
}

function renderCart() {
    let tbody = document.getElementById("cartBody");

    if (cart.length === 0) {
        tbody.innerHTML = `<tr><td class="empty" colspan="4">Cart is empty. Click a product to add it.</td></tr>`;
    } else {
        let body = "";
        for (let i = 0; i < cart.length; i++) {
            let line = cart[i];
            let lineTotal = roundMoney(line.price * line.quantity);

            body += `
                <tr>
                    <td>
                        ${escapeHtml(line.name)}
                        <small class="unit">${money(line.price)}</small>
                    </td>
                    <td class="qty">
                        <button type="button" class="step" aria-label="Decrease quantity of ${escapeHtml(line.name)}" onclick="changeQty(${i}, -1)">&minus;</button>
                        <span>${line.quantity}</span>
                        <button type="button" class="step" aria-label="Increase quantity of ${escapeHtml(line.name)}" onclick="changeQty(${i}, 1)">+</button>
                    </td>
                    <td>${money(lineTotal)}</td>
                    <td><button type="button" class="remove-line" aria-label="Remove ${escapeHtml(line.name)}" onclick="removeFromCart(${i})">&times;</button></td>
                </tr>
            `;
        }
        tbody.innerHTML = body;
    }

    let totals = calculateCartTotals();
    let method = document.getElementById("selPayment").value;
    let cash = Number(document.getElementById("txtCash").value) || 0;
    let change = roundMoney(cash - totals.total);

    document.getElementById("lblCartBadge").innerText = totals.itemCount + (totals.itemCount === 1 ? " item" : " items");
    document.getElementById("lblCount").innerText = totals.itemCount;
    document.getElementById("lblSubtotal").innerText = money(totals.subtotal);
    document.getElementById("lblDiscountLabel").innerText = "Discount (" + totals.discountPercent + "%)";
    document.getElementById("lblDiscount").innerText = totals.discount > 0 ? "-" + money(totals.discount) : money(0);
    document.getElementById("lblTotal").innerText = money(totals.total);

    let changeEl = document.getElementById("lblChange");
    if (method === "Cash") {
        changeEl.innerText = money(change > 0 ? change : 0);
        changeEl.className = (cash > 0 && cash < totals.total) ? "short" : "";
    }

    if (totals.rawPercent < 0 || totals.rawPercent > 100) {
        setStatusMessage("lblMessage", "Discount must be between 0% and 100%.", false);
    }
}

function completeSale() {
    if (cart.length === 0) {
        setStatusMessage("lblMessage", "Add at least one product before checkout.", false);
        return;
    }

    let totals = calculateCartTotals();
    if (totals.rawPercent < 0 || totals.rawPercent > 100) {
        setStatusMessage("lblMessage", "Discount must be between 0% and 100%.", false);
        return;
    }

    let method = document.getElementById("selPayment").value;
    let cash = method === "Cash" ? roundMoney(Number(document.getElementById("txtCash").value) || 0) : totals.total;

    if (method === "Cash" && cash < totals.total) {
        setStatusMessage("lblMessage", "Not enough cash received. Need " + money(totals.total) + ".", false);
        document.getElementById("txtCash").focus();
        return;
    }

    for (let line of cart) {
        let product = productList.find(p => p.id === line.id);
        if (!product || product.stock < line.quantity) {
            setStatusMessage("lblMessage", "Insufficient stock for " + line.name + ".", false);
            return;
        }
    }

    
    let previousProducts = JSON.stringify(productList);

    // Deduct stock 
    for (let line of cart) {
        let product = productList.find(p => p.id === line.id);
        product.stock -= line.quantity;
    }

    let customer = document.getElementById("txtCustomer").value.trim();

 
    let sale = {
        no: nextSaleNo,
        date: new Date().toISOString(),
        customer: customer === "" ? "Walk-in" : customer,
        paymentMethod: method,
        items: cart.map(function (line) {
            return {
                id: line.id,
                sku: line.sku,
                name: line.name,
                price: line.price,
                quantity: line.quantity,
                lineTotal: roundMoney(line.price * line.quantity)
            };
        }),
        subtotal: totals.subtotal,
        discountPercent: totals.discountPercent,
        discount: totals.discount,
        total: totals.total,
        cash: cash,
        change: roundMoney(cash - totals.total)
    };

    if (!saveProducts()) {
        productList = JSON.parse(previousProducts);
        return;
    }

    sales.push(sale);
    nextSaleNo++;

    if (!saveSales()) {
        sales.pop();
        nextSaleNo--;
        productList = JSON.parse(previousProducts);
        saveProducts();
        return;
    }

    clearCart();
    renderProducts();
    renderSales();
    showReceipt(sale);
}



function showReceipt(sale) {
    let date = new Date(sale.date).toLocaleString();
    let payment = sale.paymentMethod || "Cash";

    document.getElementById("receiptMeta").innerText =
        "Receipt #" + sale.no +
        "\nDate: " + date +
        "\nCustomer: " + sale.customer +
        "\nPayment: " + payment;

    let itemsHtml = "";
    for (let line of sale.items) {
        let lineTotal = line.lineTotal !== undefined ? line.lineTotal : roundMoney(line.price * line.quantity);
        itemsHtml += `
            <div class="receipt-line">
                <span>${line.quantity} x ${escapeHtml(line.name)} (@ ${money(line.price)})</span>
                <span>${money(lineTotal)}</span>
            </div>
        `;
    }
    document.getElementById("receiptItems").innerHTML = itemsHtml;

    let discountLine = "";
    if (sale.discount > 0) {
        discountLine = `<div class="receipt-line"><span>Discount (${sale.discountPercent}%)</span><span>-${money(sale.discount)}</span></div>`;
    }

    let paymentLines = payment === "Cash"
        ? `<div class="receipt-line"><span>Cash Tendered</span><span>${money(sale.cash)}</span></div>
           <div class="receipt-line"><span>Change</span><span>${money(sale.change)}</span></div>`
        : `<div class="receipt-line"><span>Paid via Card</span><span>${money(sale.total)}</span></div>`;

    document.getElementById("receiptTotals").innerHTML = `
        <div class="receipt-line"><span>Subtotal</span><span>${money(sale.subtotal)}</span></div>
        ${discountLine}
        <div class="receipt-line grand"><span>TOTAL</span><span>${money(sale.total)}</span></div>
        ${paymentLines}
    `;

    document.getElementById("receiptModal").hidden = false;
}

function reprintSale(saleNo) {
    let sale = sales.find(s => s.no === saleNo);
    if (sale) showReceipt(sale);
}

function printReceipt() {
    window.print();
}

function newSale() {
    document.getElementById("receiptModal").hidden = true;
}



function renderSummary() {
    let today = new Date().toDateString();
    let revenue = 0;
    let saleCount = 0;
    let itemCount = 0;
    let bestSellers = [];

    for (let sale of sales) {
        if (new Date(sale.date).toDateString() !== today) continue;

        saleCount++;
        revenue = roundMoney(revenue + sale.total);

        for (let line of sale.items) {
            itemCount += line.quantity;
            let lineRevenue = line.lineTotal !== undefined ? line.lineTotal : roundMoney(line.price * line.quantity);
            let found = bestSellers.find(b => b.name === line.name);

            if (found) {
                found.quantity += line.quantity;
                found.revenue = roundMoney(found.revenue + lineRevenue);
            } else {
                bestSellers.push({
                    name: line.name,
                    quantity: line.quantity,
                    revenue: lineRevenue
                });
            }
        }
    }

    let lowStockCount = productList.filter(p => p.stock <= LOW_STOCK_THRESHOLD).length;

    bestSellers.sort((a, b) => b.quantity - a.quantity || b.revenue - a.revenue);

    document.getElementById("lblSummaryDate").innerText = today;
    document.getElementById("statRevenue").innerText = money(revenue);
    document.getElementById("statSales").innerText = saleCount;
    document.getElementById("statItems").innerText = itemCount;
    document.getElementById("statLowStock").innerText = lowStockCount;

    let tbody = document.getElementById("bestSellersBody");
    if (bestSellers.length === 0) {
        tbody.innerHTML = `<tr><td class="empty" colspan="3">No sales recorded today yet.</td></tr>`;
        return;
    }

    let body = "";
    let limit = Math.min(bestSellers.length, 5);
    for (let i = 0; i < limit; i++) {
        let item = bestSellers[i];
        body += `
            <tr>
                <td>${i + 1}. ${escapeHtml(item.name)}</td>
                <td>${item.quantity}</td>
                <td>${money(item.revenue)}</td>
            </tr>
        `;
    }
    tbody.innerHTML = body;
}

function getFilteredSales() {
    let query = (document.getElementById("txtSalesSearch").value || "").trim().toLowerCase();
    let paymentFilter = document.getElementById("selSalesPayment").value;

    let filtered = [];
    for (let i = sales.length - 1; i >= 0; i--) {
        let sale = sales[i];
        let method = sale.paymentMethod || "Cash";

        if (paymentFilter !== "All" && method !== paymentFilter) continue;

        if (query) {
            let receiptStr = ("#" + sale.no).toLowerCase();
            let customerStr = (sale.customer || "").toLowerCase();
            if (!receiptStr.includes(query) && !customerStr.includes(query)) continue;
        }

        filtered.push(sale);
    }
    return filtered;
}

function renderSales() {
    renderSummary();

    let tbody = document.getElementById("salesBody");
    let filtered = getFilteredSales();

    if (sales.length === 0) {
        tbody.innerHTML = `<tr><td class="empty" colspan="7">No sales completed yet.</td></tr>`;
        return;
    }

    if (filtered.length === 0) {
        tbody.innerHTML = `<tr><td class="empty" colspan="7">No sales match your current filter.</td></tr>`;
        return;
    }

    let body = "";
    for (let sale of filtered) {
        let count = 0;
        for (let line of sale.items) {
            count += line.quantity;
        }
        let method = sale.paymentMethod || "Cash";

        body += `
            <tr>
                <td>#${sale.no}</td>
                <td>${escapeHtml(new Date(sale.date).toLocaleString())}</td>
                <td>${escapeHtml(sale.customer)}</td>
                <td><span class="pay-pill">${escapeHtml(method)}</span></td>
                <td>${count}</td>
                <td><strong>${money(sale.total)}</strong></td>
                <td><button type="button" class="btn-secondary small" onclick="reprintSale(${sale.no})">Receipt</button></td>
            </tr>
        `;
    }

    tbody.innerHTML = body;
}

function exportSalesCsv() {
    let rows = getFilteredSales();
    if (rows.length === 0) {
        alert("There are no sales to export.");
        return;
    }

    let lines = [
        ["Receipt No", "Date", "Customer", "Payment Method", "Items", "Subtotal", "Discount", "Total"].map(csvEscape).join(",")
    ];

    for (let sale of rows) {
        let itemSummary = sale.items.map(i => i.quantity + "x " + i.name).join("; ");
        lines.push([
            "#" + sale.no,
            new Date(sale.date).toLocaleString(),
            sale.customer,
            sale.paymentMethod || "Cash",
            itemSummary,
            roundMoney(sale.subtotal).toFixed(2),
            roundMoney(sale.discount).toFixed(2),
            roundMoney(sale.total).toFixed(2)
        ].map(csvEscape).join(","));
    }

    let blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    let url = URL.createObjectURL(blob);
    let link = document.createElement("a");
    let dateStamp = new Date().toISOString().slice(0, 10);

    link.href = url;
    link.download = "mini-pos-sales-" + dateStamp + ".csv";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
}

function clearHistory() {
    if (!confirm("Delete all saved sales history? Product stock will stay as it is.")) return;

    sales = [];
    nextSaleNo = 1001;
    saveSales();
    renderSales();
}

function resetDemoData() {
    if (!confirm("Reset catalogue to default 10 products and clear all sales history?")) return;

    productList = cloneDefaultProducts();
    sales = [];
    nextSaleNo = 1001;
    activeCategory = "All";

    saveProducts();
    saveSales();
    clearCart();
    renderCategoryFilters();
    renderProducts();
    renderSales();
    setStatusMessage("lblProductMessage", "Demo data restored.", true);
}



document.addEventListener("keydown", function (event) {
    if (event.key === "Escape") {
        if (!document.getElementById("editModal").hidden) closeEditModal();
        if (!document.getElementById("receiptModal").hidden) newSale();
    }
});

document.getElementById("lblToday").innerText = new Date().toDateString();

loadProducts();
loadCartSession();
loadSales();
togglePaymentFields();
renderCart();

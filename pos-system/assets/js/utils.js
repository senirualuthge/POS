

(function () {
    "use strict";

    var POS = (window.POS = window.POS || {});

    var Utils = {};

    Utils.$ = function (selector, root) {
        return (root || document).querySelector(selector);
    };

    Utils.$$ = function (selector, root) {
        return Array.prototype.slice.call((root || document).querySelectorAll(selector));
    };

    Utils.escapeHtml = function (value) {
        return String(value === undefined || value === null ? "" : value)
            .replace(/[&<>"']/g, function (ch) {
                return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch];
            });
    };

    Utils.uid = function (prefix) {
        return ((prefix || "id") + "_" +
            Date.now().toString(36) +
            Math.random().toString(36).slice(2, 7));
    };

    Utils.round2 = function (value) {
        var n = Number(value);
        if (!isFinite(n)) return 0;
        return Math.round((n + Number.EPSILON) * 100) / 100;
    };

    Utils.toNumber = function (value, fallback) {
        var n = typeof value === "string" ? Number(value.trim()) : Number(value);
        return isFinite(n) ? n : (fallback === undefined ? 0 : fallback);
    };

    Utils.isBlank = function (value) {
        return String(value === undefined || value === null ? "" : value).trim() === "";
    };

    Utils.clamp = function (n, min, max) {
        return Math.min(max, Math.max(min, n));
    };

    Utils.todayKey = function (date) {
        var d = date ? new Date(date) : new Date();
        return d.getFullYear() + "-" +
            String(d.getMonth() + 1).padStart(2, "0") + "-" +
            String(d.getDate()).padStart(2, "0");
    };

    Utils.dayStart = function (key) {
        return new Date(key + "T00:00:00").getTime();
    };

    Utils.dayEnd = function (key) {
        return new Date(key + "T23:59:59.999").getTime();
    };

    Utils.fmtDate = function (value) {
        var d = new Date(value);
        if (isNaN(d.getTime())) return "—";
        return d.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "2-digit" });
    };

    Utils.fmtTime = function (value) {
        var d = new Date(value);
        if (isNaN(d.getTime())) return "";
        return d.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });
    };

    Utils.fmtDateTime = function (value) {
        return Utils.fmtDate(value) + ", " + Utils.fmtTime(value);
    };

    Utils.money = function (value) {
        var settings = POS.Store ? POS.Store.settings() : { currency: "LKR" };
        var n = Utils.round2(Utils.toNumber(value));
        var suffix = Math.abs(n).toLocaleString("en-US", {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2
        });
        return settings.currency + " " + (n < 0 ? "-" : "") + suffix;
    };

    Utils.plural = function (count, singular, plural) {
        return count === 1 ? singular : (plural || singular + "s");
    };

    Utils.debounce = function (fn, wait) {
        var timer = null;
        return function () {
            var args = arguments;
            var self = this;
            clearTimeout(timer);
            timer = setTimeout(function () { fn.apply(self, args); }, wait || 200);
        };
    };

    Utils.inRange = function (iso, fromKey, toKey) {
        var t = new Date(iso).getTime();
        if (isNaN(t)) return false;
        if (fromKey && t < Utils.dayStart(fromKey)) return false;
        if (toKey && t > Utils.dayEnd(toKey)) return false;
        return true;
    };

    Utils.sortBy = function (list, key, dir) {
        var d = dir === "desc" ? -1 : 1;
        return list.slice().sort(function (a, b) {
            var av = a[key], bv = b[key];
            if (typeof av === "string" || typeof bv === "string") {
                return String(av || "").localeCompare(String(bv || ""), undefined, { sensitivity: "base" }) * d;
            }
            return ((av || 0) - (bv || 0)) * d;
        });
    };

    /* ---------------- storage-ish helpers ---------------- */

    Utils.readSessionJSON = function (key, fallback) {
        try {
            var raw = sessionStorage.getItem(key);
            return raw ? JSON.parse(raw) : fallback;
        } catch (err) {
            return fallback;
        }
    };

    Utils.writeSessionJSON = function (key, value) {
        try {
            sessionStorage.setItem(key, JSON.stringify(value));
        } catch (err) {
            /* session storage can be unavailable; ignore quietly */
        }
    };

    /* ---------------- downloads ---------------- */

    Utils.download = function (filename, content, mime) {
        var blob = new Blob([content], { type: mime || "text/plain;charset=utf-8" });
        var url = URL.createObjectURL(blob);
        var link = document.createElement("a");
        link.href = url;
        link.download = filename;
        document.body.appendChild(link);
        link.click();
        link.remove();
        setTimeout(function () { URL.revokeObjectURL(url); }, 1500);
    };

    Utils.toCsv = function (headers, rows) {
        function cell(value) {
            var text = String(value === undefined || value === null ? "" : value);
            return /[",\r\n]/.test(text) ? '"' + text.replace(/"/g, '""') + '"' : text;
        }
        var lines = [headers.map(cell).join(",")];
        rows.forEach(function (row) {
            lines.push(row.map(cell).join(","));
        });
        return "\uFEFF" + lines.join("\r\n");
    };

    /* ---------------- toasts ---------------- */

    Utils.toast = function (message, type) {
        var root = document.getElementById("toastRoot");
        if (!root) return;
        while (root.children.length >= 3) root.removeChild(root.firstElementChild);
        var el = document.createElement("div");
        el.className = "toast toast-" + (type || "info");
        el.setAttribute("role", type === "error" ? "alert" : "status");
        el.textContent = message;
        root.appendChild(el);
        setTimeout(function () {
            el.classList.add("is-out");
            setTimeout(function () { el.remove(); }, 240);
        }, 3200);
    };

    /* ---------------- modal ---------------- */

    Utils.openModal = function (options) {
        var root = document.getElementById("modalRoot");
        var opts = options || {};
        var wrap = document.createElement("div");
        wrap.className = "modal-backdrop";
        wrap.innerHTML =
            '<div class="modal ' + (opts.wide ? "modal-wide" : "") + '" role="dialog" aria-modal="true" ' +
            'aria-label="' + Utils.escapeHtml(opts.title || "Dialog") + '" tabindex="-1">' +
            '<header class="modal-head"><h2>' + Utils.escapeHtml(opts.title || "") + '</h2>' +
            '<button type="button" class="icon-btn modal-close" aria-label="Close dialog">&times;</button></header>' +
            '<div class="modal-body"></div>' +
            (opts.actions && opts.actions.length ? '<footer class="modal-foot"></footer>' : "") +
            '</div>';

        var bodyEl = wrap.querySelector(".modal-body");
        if (typeof opts.body === "string") {
            bodyEl.innerHTML = opts.body;
        } else if (opts.body) {
            bodyEl.appendChild(opts.body);
        }

        var closed = false;
        var api = {
            el: wrap,
            body: bodyEl,
            close: function (result) { close(result); }
        };

        function close(result) {
            if (closed) return;
            closed = true;
            document.removeEventListener("keydown", onKeyDown);
            wrap.remove();
            document.body.classList.remove("modal-open");
            if (typeof opts.onClose === "function") opts.onClose(result);
        }

        function onKeyDown(event) {
            if (event.key === "Escape") {
                event.stopPropagation();
                close();
            }
        }

        wrap.querySelector(".modal-close").addEventListener("click", function () { close(); });
        wrap.addEventListener("mousedown", function (event) {
            if (event.target === wrap) close();
        });
        document.addEventListener("keydown", onKeyDown);

        if (opts.actions && opts.actions.length) {
            var foot = wrap.querySelector(".modal-foot");
            opts.actions.forEach(function (action) {
                var button = document.createElement("button");
                button.type = "button";
                button.className = "btn " + (action.className || "btn-secondary");
                button.textContent = action.label;
                if (action.disabled) button.disabled = true;
                button.addEventListener("click", function () {
                    var result = action.onClick ? action.onClick({ close: close, modal: api, button: button }) : undefined;
                    if (action.close !== false && result !== false) close();
                });
                foot.appendChild(button);
            });
        }

        root.appendChild(wrap);
        document.body.classList.add("modal-open");

        setTimeout(function () {
            var target = wrap.querySelector("input:not([type=hidden]), select, textarea, .btn-primary, .btn-danger") ||
                wrap.querySelector(".modal");
            if (target) target.focus();
        }, 30);

        return api;
    };

    Utils.confirm = function (options) {
        var opts = options || {};
        return new Promise(function (resolve) {
            var settled = false;
            var answer = function (value) {
                if (settled) return;
                settled = true;
                resolve(value);
            };
            Utils.openModal({
                title: opts.title || "Are you sure?",
                body: '<p class="confirm-text">' + Utils.escapeHtml(opts.message || "") + '</p>',
                actions: [
                    { label: opts.cancelText || "Cancel", className: "btn-ghost", onClick: function () { answer(false); } },
                    {
                        label: opts.confirmText || "Confirm",
                        className: opts.danger ? "btn-danger" : "btn-primary",
                        onClick: function () { answer(true); }
                    }
                ],
                onClose: function () { answer(false); }
            });
        });
    };

    /* ---------------- icons ---------------- */

    var ICONS = {
        dashboard: '<path d="M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z"/>',
        cart: '<circle cx="9" cy="20" r="1.6"/><circle cx="18" cy="20" r="1.6"/><path d="M2 3h3l2.6 12.4a2 2 0 0 0 2 1.6h8.2a2 2 0 0 0 2-1.6L21 7H6"/>',
        box: '<path d="M21 8l-9-5-9 5 9 5 9-5z"/><path d="M3 8v8l9 5 9-5V8"/><path d="M12 13v8"/>',
        tag: '<path d="M20.6 13.4L13.4 20.6a2 2 0 0 1-2.8 0l-7.2-7.2V4h9.4l7.8 7.8a2 2 0 0 1 0 2.6z"/><circle cx="8" cy="8" r="1.4"/>',
        layers: '<path d="M12 3l9 5-9 5-9-5 9-5z"/><path d="M3 13l9 5 9-5"/><path d="M3 17l9 5 9-5"/>',
        receipt: '<path d="M6 2h12v20l-3-2-3 2-3-2-3 2z"/><path d="M9 7h6M9 11h6M9 15h4"/>',
        chart: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
        settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .34 1.87l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.7 1.7 0 0 0-1.87-.34 1.7 1.7 0 0 0-1 1.56V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.56 1.7 1.7 0 0 0-1.87.34l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.7 1.7 0 0 0 4.6 15a1.7 1.7 0 0 0-1.56-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.56-1.1 1.7 1.7 0 0 0-.34-1.87l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.7 1.7 0 0 0 9 4.6h.05A1.7 1.7 0 0 0 10 3.1V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.56 1.7 1.7 0 0 0 1.87-.34l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.7 1.7 0 0 0 19.4 9v.05a1.7 1.7 0 0 0 1.56 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
        menu: '<path d="M3 6h18M3 12h18M3 18h18"/>',
        close: '<path d="M18 6L6 18M6 6l12 12"/>',
        plus: '<path d="M12 5v14M5 12h14"/>',
        search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.6-3.6"/>',
        download: '<path d="M12 3v12"/><path d="M7 11l5 5 5-5"/><path d="M4 20h16"/>',
        upload: '<path d="M12 16V4"/><path d="M7 9l5-5 5 5"/><path d="M4 20h16"/>',
        print: '<path d="M6 9V3h12v6"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><path d="M6 14h12v7H6z"/>',
        alert: '<path d="M10.3 3.9L1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/><path d="M12 9v4M12 17h.01"/>',
        edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
        trash: '<path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v6M14 11v6"/>',
        check: '<path d="M20 6L9 17l-5-5"/>',
        refresh: '<path d="M21 12a9 9 0 1 1-3-6.7"/><path d="M21 3v6h-6"/>',
        arrowLeft: '<path d="M19 12H5"/><path d="M12 19l-7-7 7-7"/>',
        user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
        cartPlus: '<circle cx="9" cy="20" r="1.6"/><circle cx="18" cy="20" r="1.6"/><path d="M2 3h3l2.6 12.4a2 2 0 0 0 2 1.6h8.2a2 2 0 0 0 2-1.6L21 7H6"/><path d="M13 7v4M11 9h4"/>',
        filter: '<path d="M3 5h18l-7 8v6l-4 2v-8z"/>'
    };

    Utils.icon = function (name, size) {
        return '<svg viewBox="0 0 24 24" width="' + (size || 18) + '" height="' + (size || 18) + '" ' +
            'fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" ' +
            'stroke-linejoin="round" aria-hidden="true">' + (ICONS[name] || "") + '</svg>';
    };

    /* ---------------- SHA-256 (pure JS, works on file://) ---------------- */

    var K = [
        0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
        0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
        0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
        0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
        0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
        0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
        0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
        0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
    ];

    Utils.sha256 = function (text) {
        var bytes = [];
        var str = String(text);
        var i, c;

        for (i = 0; i < str.length; i++) {
            c = str.charCodeAt(i);
            if (c < 0x80) {
                bytes.push(c);
            } else if (c < 0x800) {
                bytes.push(0xc0 | (c >> 6), 0x80 | (c & 63));
            } else {
                bytes.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
            }
        }

        var bitLength = bytes.length * 8;
        bytes.push(0x80);
        while (bytes.length % 64 !== 56) bytes.push(0);
        bytes.push(0, 0, 0, 0,
            (bitLength >>> 24) & 255, (bitLength >>> 16) & 255,
            (bitLength >>> 8) & 255, bitLength & 255);

        var h = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
            0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];

        function rotr(x, n) { return (x >>> n) | (x << (32 - n)); }

        for (var offset = 0; offset < bytes.length; offset += 64) {
            var w = new Array(64);
            for (i = 0; i < 16; i++) {
                var j = offset + i * 4;
                w[i] = (bytes[j] << 24) | (bytes[j + 1] << 16) | (bytes[j + 2] << 8) | bytes[j + 3];
            }
            for (i = 16; i < 64; i++) {
                var s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
                var s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
                w[i] = (w[i - 16] + s0 + w[i - 7] + s1) | 0;
            }

            var a = h[0], b = h[1], cc = h[2], d = h[3];
            var e = h[4], f = h[5], g = h[6], hh = h[7];

            for (i = 0; i < 64; i++) {
                var S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
                var ch = (e & f) ^ (~e & g);
                var temp1 = (hh + S1 + ch + K[i] + w[i]) | 0;
                var S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
                var maj = (a & b) ^ (a & cc) ^ (b & cc);
                var temp2 = (S0 + maj) | 0;

                hh = g; g = f; f = e;
                e = (d + temp1) | 0;
                d = cc; cc = b; b = a;
                a = (temp1 + temp2) | 0;
            }

            h[0] = (h[0] + a) | 0;
            h[1] = (h[1] + b) | 0;
            h[2] = (h[2] + cc) | 0;
            h[3] = (h[3] + d) | 0;
            h[4] = (h[4] + e) | 0;
            h[5] = (h[5] + f) | 0;
            h[6] = (h[6] + g) | 0;
            h[7] = (h[7] + hh) | 0;
        }

        return h.map(function (x) {
            return (x >>> 0).toString(16).padStart(8, "0");
        }).join("");
    };

    POS.Utils = Utils;
})();

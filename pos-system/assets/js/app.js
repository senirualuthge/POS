/* ============================================================
   app.js — shell, navigation, session and routing
   ============================================================ */

(function () {
    "use strict";

    var POS = (window.POS = window.POS || {});
    var U = POS.Utils;

    var NAV = [
        { id: "dashboard", label: "Dashboard", icon: "dashboard", roles: ["admin"] },
        { id: "pos", label: "Point of Sale", icon: "cart", roles: ["admin", "cashier"] },
        { id: "products", label: "Products", icon: "box", roles: ["admin"] },
        { id: "categories", label: "Categories", icon: "tag", roles: ["admin"] },
        { id: "inventory", label: "Inventory", icon: "layers", roles: ["admin"] },
        { id: "sales", label: "Sales", icon: "receipt", roles: ["admin", "cashier"] },
        { id: "reports", label: "Reports", icon: "chart", roles: ["admin"] },
        { id: "settings", label: "Settings", icon: "settings", roles: ["admin"] }
    ];

    var DEFAULT_VIEW = { admin: "dashboard", cashier: "pos" };

    var el = {};

    function currentId() {
        return String(location.hash || "").replace(/^#\/?/, "").trim();
    }

    function defaultView(role) {
        return DEFAULT_VIEW[role] || "pos";
    }

    function canSee(view, role) {
        return view && Array.isArray(view.roles) && view.roles.indexOf(role) !== -1;
    }

    function initials(name) {
        return String(name || "?")
            .trim()
            .split(/\s+/)
            .slice(0, 2)
            .map(function (part) { return part.charAt(0); })
            .join("")
            .toUpperCase();
    }

    /* ---------------- shell ---------------- */

    function renderNav(role) {
        el.nav.innerHTML = NAV.filter(function (item) {
            return item.roles.indexOf(role) !== -1;
        }).map(function (item) {
            return '<a class="nav-link" href="#/' + item.id + '" data-nav="' + item.id + '">' +
                U.icon(item.icon) + '<span>' + item.label + '</span></a>';
        }).join("");
    }

    function setActive(id) {
        U.$$(".nav-link", el.nav).forEach(function (link) {
            var active = link.getAttribute("data-nav") === id;
            link.classList.toggle("is-active", active);
            if (active) link.setAttribute("aria-current", "page");
            else link.removeAttribute("aria-current");
        });
    }

    function hydrate(user) {
        el.userChip.innerHTML = '<span class="avatar">' + U.escapeHtml(initials(user.displayName)) + '</span>' +
            '<span class="chip-name">' + U.escapeHtml(user.displayName) + '</span>';
        el.userChip.title = user.displayName + " (" + (user.role === "admin" ? "Administrator" : "Cashier") + ")";
        el.shopNameFoot.textContent = POS.Store.settings().shopName;
        renderNav(user.role);
    }

    function openNav() {
        el.appShell.classList.add("nav-open");
        el.backdrop.hidden = false;
        el.menuBtn.setAttribute("aria-expanded", "true");
    }

    function closeNav() {
        el.appShell.classList.remove("nav-open");
        el.backdrop.hidden = true;
        el.menuBtn.setAttribute("aria-expanded", "false");
    }

    function showLogin() {
        closeNav();
        el.appShell.hidden = true;
        el.login.hidden = false;
        el.loginError.textContent = "";
        setTimeout(function () {
            var user = document.getElementById("loginUser");
            if (user) user.focus();
        }, 40);
    }

    function enterApp() {
        var user = POS.Auth.current();
        if (!user) {
            showLogin();
            return;
        }

        el.login.hidden = true;
        el.appShell.hidden = false;
        hydrate(user);

        var id = currentId();
        var view = POS.Views[id];
        var want = defaultView(user.role);

        if (!id || !canSee(view, user.role)) {
            if (location.hash === "#/" + want) route();
            else location.hash = "#/" + want;
            return;
        }

        route();
    }

    /* ---------------- router ---------------- */

    function route() {
        var user = POS.Auth.current();
        if (!user) {
            showLogin();
            return;
        }

        var id = currentId();
        var view = POS.Views[id];
        var want = defaultView(user.role);

        if (!canSee(view, user.role)) {
            if (id !== want) {
                location.hash = "#/" + want;
                return;
            }
            view = POS.Views[want];
            id = want;
        }

        if (!view) {
            renderError("This page is not available.");
            return;
        }

        document.getElementById("pageTitle").textContent = view.title;
        document.getElementById("pageSubtitle").textContent = view.subtitle || "";
        document.title = view.title + " · Shop POS";

        setActive(id);
        closeNav();

        // Each view renders into a brand-new node. Views attach delegated
        // click listeners to their container, so reusing one node would let
        // listeners from the previous page keep firing on the next page.
        var box = document.createElement("div");
        box.className = "view-body";
        el.view.innerHTML = "";
        el.view.appendChild(box);

        try {
            view.render(box);
        } catch (err) {
            console.error(err);
            renderError("Something went wrong while drawing this page. " +
                "Check the browser console for details.");
        }

        el.view.focus({ preventScroll: true });
        window.scrollTo(0, 0);
    }

    function renderError(message) {
        el.view.innerHTML = '<div class="card"><div class="empty">' +
            '<div class="empty-icon">' + U.icon("alert") + '</div>' +
            '<strong>Page could not be shown</strong>' +
            '<p>' + U.escapeHtml(message) + '</p>' +
            '<a class="btn btn-primary btn-sm" href="#/' + defaultView((POS.Auth.current() || {}).role) + '">Go to start</a>' +
            '</div></div>';
    }

    /* ---------------- actions ---------------- */

    function onLogin(event) {
        event.preventDefault();
        el.loginError.textContent = "";

        var username = document.getElementById("loginUser").value;
        var password = document.getElementById("loginPass").value;

        if (!String(username).trim() || !String(password)) {
            el.loginError.textContent = "Enter both your username and password.";
            return;
        }

        var result = POS.Auth.login(username, password);
        if (!result.ok) {
            el.loginError.textContent = result.error;
            document.getElementById("loginPass").select();
            return;
        }

        document.getElementById("loginPass").value = "";
        enterApp();
        U.toast("Signed in as " + result.user.displayName + ".", "success");
    }

    function onLogout() {
        U.confirm({
            title: "Sign out?",
            message: "Any cart open in this tab will be cleared. Saved sales and stock are not affected.",
            confirmText: "Sign out"
        }).then(function (yes) {
            if (!yes) return;
            POS.Auth.logout();
            try { sessionStorage.removeItem(POS.Store.CART_KEY); } catch (err) { /* ignore */ }
            location.hash = "";
            showLogin();
        });
    }

    // Called after a backup restore or a full reset.
    function reload() {
        var user = POS.Auth.current();
        if (!user) {
            showLogin();
            return;
        }
        hydrate(user);
        route();
    }

    /* ---------------- boot ---------------- */

    function boot() {
        el.login = document.getElementById("loginScreen");
        el.appShell = document.getElementById("appShell");
        el.nav = document.getElementById("nav");
        el.view = document.getElementById("view");
        el.loginError = document.getElementById("loginError");
        el.userChip = document.getElementById("userChip");
        el.shopNameFoot = document.getElementById("shopNameFoot");
        el.menuBtn = document.getElementById("menuBtn");
        el.backdrop = document.getElementById("sidebarBackdrop");

        el.menuBtn.innerHTML = U.icon("menu");

        POS.Store.init();

        var problems = POS.Store.problems();
        if (problems.length) {
            setTimeout(function () {
                problems.forEach(function (problem) { U.toast(problem, "warn"); });
            }, 350);
        }

        document.getElementById("loginForm").addEventListener("submit", onLogin);
        document.getElementById("logoutBtn").addEventListener("click", onLogout);

        el.menuBtn.addEventListener("click", function () {
            if (el.appShell.classList.contains("nav-open")) closeNav();
            else openNav();
        });
        el.backdrop.addEventListener("click", closeNav);
        el.nav.addEventListener("click", function (event) {
            if (event.target.closest(".nav-link")) closeNav();
        });
        document.addEventListener("keydown", function (event) {
            if (event.key === "Escape" && el.appShell.classList.contains("nav-open")) closeNav();
        });

        window.addEventListener("hashchange", route);

        if (POS.Auth.current()) enterApp();
        else showLogin();
    }

    POS.App = { reload: reload, route: route };

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", boot);
    } else {
        boot();
    }
})();

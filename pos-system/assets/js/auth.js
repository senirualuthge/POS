(function () {
    "use strict";

    var POS = (window.POS = window.POS || {});
    var U = POS.Utils;

    var SESSION_KEY = "pos_session";

    var PERMISSIONS = {
        admin: ["*"],
        cashier: ["pos.use", "sales.view", "receipt.print"]
    };

    var Auth = {};

    Auth.login = function (username, password) {
        var name = String(username || "").trim().toLowerCase();
        var user = POS.Store.users().find(function (u) {
            return u.username.toLowerCase() === name;
        });

        if (!user || user.status !== "active") {
            return { ok: false, error: "Invalid username or password." };
        }

        var hash = POS.Store.hashPassword(String(password || ""), user.salt);
        if (hash !== user.hash) {
            return { ok: false, error: "Invalid username or password." };
        }

        var session = {
            userId: user.id,
            username: user.username,
            displayName: user.displayName,
            role: user.role,
            loginAt: new Date().toISOString()
        };

        try {
            sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
        } catch (err) {
            return { ok: false, error: "Could not start a session in this browser." };
        }

        return { ok: true, user: user, session: session };
    };

    Auth.current = function () {
        var session;
        try {
            var raw = sessionStorage.getItem(SESSION_KEY);
            session = raw ? JSON.parse(raw) : null;
        } catch (err) {
            session = null;
        }
        if (!session || !session.userId) return null;

        var user = POS.Store.user(session.userId);
        if (!user || user.status !== "active") {
            Auth.logout();
            return null;
        }

        return {
            id: user.id,
            username: user.username,
            displayName: user.displayName,
            role: user.role,
            loginAt: session.loginAt || null
        };
    };

    Auth.logout = function () {
        try {
            sessionStorage.removeItem(SESSION_KEY);
        } catch (err) { /* ignore */ }
    };

    Auth.isAdmin = function () {
        var user = Auth.current();
        return !!user && user.role === "admin";
    };

    Auth.can = function (permission) {
        var user = Auth.current();
        if (!user) return false;
        var list = PERMISSIONS[user.role] || [];
        return list.indexOf("*") !== -1 || list.indexOf(permission) !== -1;
    };

    // Demo-only caveat shown in Settings so nobody mistakes this for security.
    Auth.securityNotice = "Login runs in the browser only. Someone with access to the " +
        "developer tools could inspect or bypass it. Use real server-side authentication " +
        "before using this with staff or real customer data.";

    Auth.SESSION_KEY = SESSION_KEY;
    POS.Auth = Auth;
})();

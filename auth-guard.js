
"use strict";

const SUPABASE_URL = "https://qdsiiiydabkqxnwiztti.supabase.co";
const SUPABASE_KEY = "sb_publishable_wZdH0gjZvyPxanZnzYd9OA_3X3nXlKJ";

const SESSION_KEY = "billingSession";

async function requireLogin() {
    const rawSession = sessionStorage.getItem(SESSION_KEY);

    if (!rawSession) {
        window.location.replace("login.html");
        return;
    }

    try {
        const session = JSON.parse(rawSession);

        if (!session.token) {
            throw new Error("Missing session token.");
        }

        const response = await fetch(
            `${SUPABASE_URL}/rest/v1/rpc/validate_user_session`,
            {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    "apikey": SUPABASE_KEY
                },
                body: JSON.stringify({
                    p_token: session.token
                })
            }
        );

        const result = await response.json();

        console.log("SESSION VALIDATION:", result);

        if (!response.ok || !result.success || !result.user?.id) {
            throw new Error("Invalid or expired session.");
        }

        if (
            new Date(result.expires_at).getTime() <= Date.now()
        ) {
            throw new Error("Your session has expired.");
        }

        // Save validated user information.
        session.user = result.user;
        session.expires_at = result.expires_at;

        sessionStorage.setItem(
            SESSION_KEY,
            JSON.stringify(session)
        );

        // Allow dashboard to display.
        document.documentElement.classList.remove("auth-checking");

        window.dispatchEvent(
            new CustomEvent("billing-authenticated", {
                detail: { user: result.user }
            })
        );

    } catch (error) {
        console.error("AUTHENTICATION ERROR:", error);

        sessionStorage.removeItem(SESSION_KEY);
        window.location.replace("login.html");
    }
}

requireLogin();

async function logout() {
    const rawSession = sessionStorage.getItem(SESSION_KEY);

    sessionStorage.removeItem(SESSION_KEY);

    if (rawSession) {
        try {
            const session = JSON.parse(rawSession);

            await fetch(
                `${SUPABASE_URL}/rest/v1/rpc/logout_user`,
                {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json",
                        "apikey": SUPABASE_KEY
                    },
                    body: JSON.stringify({
                        p_token: session.token
                    })
                }
            );
        } catch (error) {
            console.error("Logout error:", error);
        }
    }

    window.location.replace("login.html");
}

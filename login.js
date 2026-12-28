"use strict";

const SUPABASE_URL = "https://qdsiiiydabkqxnwiztti.supabase.co";
const SUPABASE_KEY = "sb_publishable_wZdH0gjZvyPxanZnzYd9OA_3X3nXlKJ";

document.addEventListener("DOMContentLoaded", () => {
    console.log("LOGIN.JS LOADED");

    const loginForm = document.getElementById("loginForm");
    const loginButton = document.getElementById("loginButton");
    const loginMessage = document.getElementById("loginMessage");

    if (!loginForm || !loginButton || !loginMessage) {
        console.error("Login elements not found. Check login.html IDs.");
        alert("Login page setup error. Please check login.html.");
        return;
    }

    loginForm.addEventListener("submit", async (event) => {

        event.preventDefault();

        const username = document.getElementById("username").value.trim();
        const password = document.getElementById("password").value;

        loginMessage.textContent = "";
        loginMessage.className = "message";

        if (!username || !password) {
            loginMessage.textContent = "Please enter your username and password.";
            loginMessage.classList.add("error");
            return;
        }

        loginButton.disabled = true;
        loginButton.textContent = "Signing in...";

        try {

            const response = await fetch(
                `${SUPABASE_URL}/rest/v1/rpc/login_user`,
                {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json",
                        "apikey": SUPABASE_KEY
                    },
                    body: JSON.stringify({
                        p_username: username,
                        p_password: password
                    })
                }
            );

            const responseText = await response.text();

            console.log("Supabase status:", response.status);
            console.log("Supabase response:", responseText);

            let result;

            try {
                result = JSON.parse(responseText);
            } catch {
                throw new Error("Invalid response from Supabase.");
            }

            if (!response.ok) {
                throw new Error(
                    result.message || result.hint || result.error || "Supabase login request failed."
                );
            }

            if (!result.success || !result.token) {
                throw new Error(
                    result.message || "Invalid username or password."
                );
            }

            sessionStorage.setItem(
                "billingSession",
                JSON.stringify({
                    token: result.token,
                    expires_at: result.expires_at,
                    user: result.user
                })
            );

            loginMessage.textContent = "Login successful. Redirecting...";
            loginMessage.className = "message success";

            window.location.href = "/index.html";

        } catch (error) {

            console.error("Login error:", error);

            loginMessage.textContent = error.message;
            loginMessage.className = "message error";

        } finally {

            loginButton.disabled = false;
            loginButton.textContent = "Sign In";

        }
    });

});

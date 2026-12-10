document.addEventListener("DOMContentLoaded", function () {
    const ensureSupportChatAssets = () => {
        if (!document.getElementById("support-chat-css")) {
            const link = document.createElement("link");
            link.id = "support-chat-css";
            link.rel = "stylesheet";
            link.href = "/assets/css/support-chat.css";
            document.head.appendChild(link);
        }
        if (!document.getElementById("support-chat-js")) {
            const script = document.createElement("script");
            script.id = "support-chat-js";
            script.src = "/assets/js/support-chat.js";
            document.body.appendChild(script);
        }
    };
    // Load Header
    fetch("/pages/header.html")
        .then(response => response.text())
        .then(data => {
            const headerContainer = document.getElementById("header-container");
            if (headerContainer) {
                headerContainer.innerHTML = data;

                // --- Mobile Toggle Logic ---
                const toggle = document.getElementById("mobile-toggle");
                const menu = document.querySelector(".nav-container");

                if (toggle && menu) {
                    toggle.addEventListener("click", () => {
                        menu.classList.toggle("active");
                        // Change icon to 'X'
                        const icon = toggle.querySelector("i");
                        icon.classList.toggle("fa-bars");
                        icon.classList.toggle("fa-times");
                    });
                }
                // --- End Toggle Logic ---

                const currentPath = window.location.pathname;
                const links = headerContainer.querySelectorAll("nav ul li a");
                links.forEach(link => {
                    if (link.getAttribute("href") === currentPath) {
                        link.classList.add("active");
                    }
                });
            }
        });

    // Load Footer (same as before)
    fetch("/pages/footer.html")
        .then(response => response.text())
        .then(data => {
            const footerContainer = document.getElementById("footer-container");
            if (footerContainer) footerContainer.innerHTML = data;
            ensureSupportChatAssets();
        });
});
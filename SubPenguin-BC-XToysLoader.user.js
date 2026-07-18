// ==UserScript==
// @name         SubPenguin BC XToys Integration Loader
// @namespace    SubPenguin-BC-XToys
// @description  Loader opcional para la integracion SubPenguin BC XToys.
// @author       SubPenguin
// @version      1.1.0
// @match        https://bondageprojects.elementfx.com/*
// @match        https://www.bondageprojects.elementfx.com/*
// @match        https://bondage-europe.com/*
// @match        https://www.bondage-europe.com/*
// @match        http://localhost:*/*
// @run-at       document-end
// @grant        none
// ==/UserScript==

(function () {
    "use strict";

    const SCRIPT_URL = "https://subpenguin.github.io/Bondage-Club-XToys-Integration/SubPenguin-BC-XToys.user.js";

    setTimeout(() => {
        const script = document.createElement("script");
        script.language = "JavaScript";
        script.crossOrigin = "anonymous";
        script.src = SCRIPT_URL;
        document.head.appendChild(script);
    }, 2000);
})();

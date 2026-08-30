// ==UserScript==
// @name         SubPenguin BC XToys Integration
// @namespace    SubPenguin-BC-XToys
// @version      1.1.2-boost-button
// @description  Sends Bondage Club toy and activity events to XToys webhooks.
// @author       SubPenguin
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

    const VERSION = "1.1.2-boost-button";
    const FULL_NAME = "SubPenguin BC XToys Integration";
    const SHORT_NAME = "SubPenguin-XToys";
    const COMMAND = "subxtoys";
    const STORAGE_PREFIX = "SubPenguin BC XToys";
    const XToys_WEBHOOK_PREFIX = "wss://webhook.xtoys.app/";

    const IGNORED_CONTENT = new Set([
        "BCXMsg",
        "BCEMsg",
        "Preference",
        "Wardrobe",
        "SlowLeaveAttempt",
        "ServerUpdateRoom",
        "bctMsg",
    ]);
    const IGNORED_TYPES = new Set(["Status", "Hidden"]);
    const SHOCK_ACTIONS = ["ShockLow", "ShockMed", "ShockHigh"];
    const SYNC_GROUPS = [
        "ItemVulva",
        "ItemVulvaPiercings",
        "ItemButt",
        "ItemBreast",
        "ItemNipples",
        "ItemNipplesPiercings",
        "ItemPelvis",
    ];

    let shouldSendJoinMessage = true;
    let defaultPunishShockLevel = 1;
    let minTimeBetweenShocks = 500;

    function storageKey(name) {
        return `${STORAGE_PREFIX} ${name}`;
    }

    function sendLocal(message, timeout = 60000) {
        if (typeof ChatRoomSendLocal === "function") {
            ChatRoomSendLocal(message, timeout);
        }
        console.log(`${SHORT_NAME}: ${stripHtml(message)}`);
    }

    function stripHtml(message) {
        return String(message).replace(/<[^>]*>/g, "");
    }

    function sleep(ms) {
        return new Promise((resolve) => setTimeout(resolve, ms));
    }

    async function waitFor(predicate, cancelPredicate = () => false) {
        while (!predicate()) {
            if (cancelPredicate()) return false;
            await sleep(50);
        }
        return true;
    }

    function readJsonLocalStorage(key, fallback) {
        try {
            const parsed = JSON.parse(localStorage.getItem(storageKey(key)));
            return parsed == null ? fallback : parsed;
        } catch (_error) {
            return fallback;
        }
    }

    function writeJsonLocalStorage(key, value) {
        localStorage.setItem(storageKey(key), JSON.stringify(value));
    }

    function normalizeWebhook(input) {
        if (typeof input !== "string") return null;
        const trimmed = input.trim();
        if (/^wss:\/\/[0-9A-Za-z.-]+\/[0-9A-Za-z_-]+$/i.test(trimmed)) return trimmed;
        if (/^ws:\/\/[0-9A-Za-z.:-]+\/?[0-9A-Za-z_-]*$/i.test(trimmed)) return trimmed;
        if (/^[0-9A-Za-z_-]+$/i.test(trimmed)) return XToys_WEBHOOK_PREFIX + trimmed;
        return null;
    }

    const sockets = {
        map: new Map(),
        reconnectAttempts: new Map(),
        sendMessages: true,

        get autoConnect() {
            return readJsonLocalStorage("AutoConnect", false) === true;
        },
        set autoConnect(value) {
            writeJsonLocalStorage("AutoConnect", value === true);
        },
        get autoReconnect() {
            return readJsonLocalStorage("AutoReconnect", false) === true;
        },
        set autoReconnect(value) {
            writeJsonLocalStorage("AutoReconnect", value === true);
        },
        get lastWebhook() {
            return readJsonLocalStorage("LastWebhook", "");
        },
        set lastWebhook(value) {
            writeJsonLocalStorage("LastWebhook", String(value || ""));
        },
        get savedUrls() {
            const urls = readJsonLocalStorage("Websockets", []);
            return Array.isArray(urls) ? urls : [];
        },
        save() {
            if (this.autoConnect) {
                writeJsonLocalStorage("Websockets", Array.from(this.map.keys()));
            }
        },
        has(url) {
            const socket = this.map.get(url);
            return socket != null && socket.readyState === WebSocket.OPEN;
        },
        hasAny() {
            for (const url of this.map.keys()) {
                if (this.has(url)) return true;
            }
            return false;
        },
        connect(rawUrl) {
            const rawInput = String(rawUrl ?? "").trim();
            const url = normalizeWebhook(rawInput || this.lastWebhook);
            if (!url) {
                sendLocal(`No pude conectar: usa <b>/${COMMAND} connect WEBHOOK_ID</b> primero.`, 30000);
                return;
            }
            if (this.has(url)) {
                this.lastWebhook = url;
                sendLocal(`Ya estas conectado a ${url}`);
                return;
            }

            const existing = this.map.get(url);
            if (existing && existing.readyState === WebSocket.CONNECTING) {
                sendLocal(`Conexion en progreso con ${url}`);
                return;
            }

            const socket = new WebSocket(url);
            this.map.set(url, socket);

            socket.onopen = () => {
                sendLocal(`Conectado a ${url}`);
                this.lastWebhook = url;
                if (this.autoReconnect) this.reconnectAttempts.set(url, 3);
                this.save();
            };

            socket.onmessage = (event) => {
                console.log(`${SHORT_NAME}: XToys ->`, event.data);
            };

            socket.onerror = () => {
                console.warn(`${SHORT_NAME}: WebSocket error on ${url}`);
            };

            socket.onclose = () => {
                const knownSocket = this.map.get(url);
                if (knownSocket === socket) this.map.delete(url);
                this.save();

                if (!this.autoReconnect) {
                    sendLocal(`Desconectado de ${url}`);
                    return;
                }

                const attemptsLeft = this.reconnectAttempts.get(url) ?? 3;
                if (attemptsLeft <= 0) {
                    this.reconnectAttempts.delete(url);
                    sendLocal(`Desconectado de ${url}. Sin mas reintentos.`);
                    return;
                }

                this.reconnectAttempts.set(url, attemptsLeft - 1);
                sendLocal(`Desconectado de ${url}. Reintentando... (${attemptsLeft})`);
                setTimeout(() => this.connect(url), 1000);
            };
        },
        connectSaved() {
            if (!this.autoConnect) return;
            for (const url of this.savedUrls) this.connect(url);
        },
        close(rawUrl) {
            const url = normalizeWebhook(rawUrl);
            if (!url) return;
            this.reconnectAttempts.delete(url);
            const socket = this.map.get(url);
            if (socket && socket.readyState <= WebSocket.OPEN) socket.close(1000);
            this.map.delete(url);
            this.save();
            sendLocal(`Desconectado de ${url}`);
        },
        closeAll() {
            const urls = Array.from(this.map.keys());
            if (urls.length === 0) {
                sendLocal("No hay conexiones activas.");
                return;
            }
            for (const url of urls) this.close(url);
        },
        list() {
            const urls = Array.from(this.map.keys());
            const last = this.lastWebhook || "ninguno";
            if (urls.length === 0) return `Conexiones: ninguna\nUltimo webhook: ${last}`;
            return `Conexiones:${urls.map((url) => `\n${this.has(url) ? "OK" : "--"} ${url}`).join("")}\nUltimo webhook: ${last}`;
        },
        sendPayload(action, payload = {}) {
            if (!this.hasAny()) {
                console.log(`${SHORT_NAME}: no hay conexiones activas.`);
                return;
            }
            if (!this.sendMessages) return;

            const text = JSON.stringify({ action, ...payload });
            for (const socket of this.map.values()) {
                if (socket.readyState === WebSocket.OPEN) socket.send(text);
            }
            console.log(`${SHORT_NAME}: -> ${text}`);
        },
    };

    const itemState = (function () {
        const states = new Map();
        const shockHistory = [];

        function ensureSlot(slotName) {
            if (!states.has(slotName)) {
                states.set(slotName, { itemName: null, effects: new Map() });
            }
            return states.get(slotName);
        }

        function clearOldShocks() {
            const now = Date.now();
            while (shockHistory.length > 0 && now - shockHistory[0].time > minTimeBetweenShocks) {
                shockHistory.shift();
            }
        }

        function hasRecentShock(slotName, level) {
            return shockHistory.some((entry) => entry.slotName === slotName && entry.level === level);
        }

        return {
            updateEffect(effectName, eventName, slotName, itemName, level, offset = 0) {
                if (slotName == null || itemName == null || level == null) return;
                const normalizedLevel = Number(level) + offset;
                if (!Number.isFinite(normalizedLevel)) return;

                const slot = ensureSlot(slotName);
                if (slot.effects.get(effectName) === normalizedLevel && slot.itemName === itemName) return;

                slot.itemName = itemName;
                slot.effects.set(effectName, normalizedLevel);
                sockets.sendPayload(eventName, {
                    assetGroupName: slotName,
                    level: normalizedLevel,
                    itemName,
                });
            },
            updateAppearanceItem(appearanceItem) {
                this.updateEffect(
                    "Vibration",
                    "toyEvent",
                    appearanceItem?.Asset?.DynamicGroupName,
                    appearanceItem?.Asset?.Name,
                    appearanceItem?.Property?.Intensity,
                    1,
                );
                this.updateEffect(
                    "Inflation",
                    "inflationEvent",
                    appearanceItem?.Asset?.DynamicGroupName,
                    appearanceItem?.Asset?.Name,
                    appearanceItem?.Property?.InflateLevel,
                );
            },
            clearSlot(slotName) {
                const slot = states.get(slotName);
                if (!slot) return;
                if (slot.effects.has("Vibration")) {
                    this.updateEffect("Vibration", "toyEvent", slotName, slot.itemName, 0);
                }
                if (slot.effects.has("Inflation")) {
                    this.updateEffect("Inflation", "inflationEvent", slotName, slot.itemName, 0);
                }
                states.delete(slotName);
            },
            sendShock(slotName, level, assetName = null) {
                const normalizedLevel = Number(level);
                if (slotName == null || !Number.isInteger(normalizedLevel) || normalizedLevel < 0 || normalizedLevel > 2) return;

                clearOldShocks();
                if (hasRecentShock(slotName, normalizedLevel)) return;

                sockets.sendPayload("activityEvent", {
                    assetGroupName: slotName,
                    actionName: SHOCK_ACTIONS[normalizedLevel],
                    assetName,
                });
                shockHistory.push({
                    time: Date.now(),
                    slotName,
                    level: normalizedLevel,
                    assetName,
                });
            },
        };
    })();

    const autoSync = {
        intervalMS: 60000,
        timer: null,
        groups: SYNC_GROUPS,

        isEnabled() {
            return readJsonLocalStorage("AutoSync", false) === true;
        },
        saveEnabled(enabled) {
            writeJsonLocalStorage("AutoSync", enabled === true);
        },
        getAppearanceItem(groupName) {
            if (!Array.isArray(Player?.Appearance)) return null;
            return Player.Appearance.find((item) =>
                item?.Asset?.DynamicGroupName === groupName
                || item?.Asset?.Group?.Name === groupName
            ) ?? null;
        },
        forceSendAll(showMessage = true) {
            if (edgeMode.active || boostMode.active) {
                if (showMessage) sendLocal("Sync bloqueado mientras un modo temporal esta activo.", 30000);
                return false;
            }
            if (!sockets.hasAny()) {
                if (showMessage) sendLocal("Sync omitido: XToys no esta conectado.", 30000);
                return false;
            }
            if (!sockets.sendMessages) {
                if (showMessage) sendLocal("Sync omitido: los envios estan pausados.", 30000);
                return false;
            }

            for (const groupName of this.groups) {
                const item = this.getAppearanceItem(groupName);
                const rawIntensity = Number(item?.Property?.Intensity);
                sockets.sendPayload("toyEvent", {
                    assetGroupName: groupName,
                    level: Number.isFinite(rawIntensity) ? rawIntensity + 1 : 0,
                    itemName: item?.Asset?.Name ?? null,
                });
            }

            if (showMessage) sendLocal("XToys: slots soportados sincronizados.", 30000);
            return true;
        },
        start(showMessage = true) {
            this.stop(false);
            this.saveEnabled(true);
            this.forceSendAll(false);
            this.timer = setInterval(() => this.forceSendAll(false), this.intervalMS);
            if (showMessage) sendLocal("Auto sync <b>activado</b> cada 60 segundos.", 30000);
        },
        stop(showMessage = true) {
            if (this.timer != null) {
                clearInterval(this.timer);
                this.timer = null;
            }
            this.saveEnabled(false);
            if (showMessage) sendLocal("Auto sync <b>desactivado</b>.", 30000);
        },
        restore() {
            if (!this.isEnabled() || this.timer != null) return;
            this.timer = setInterval(() => this.forceSendAll(false), this.intervalMS);
        },
    };

    const edgeMode = {
        active: false,
        endTime: 0,
        restoreTimer: null,
        buttonTimer: null,
        enforceZeroTimer: null,
        enforceZeroMS: 30000,
        button: null,
        minDurationMS: 2 * 60 * 1000,
        maxDurationMS: 5 * 60 * 1000,
        excludedGroups: ["ItemNipples", "ItemNipplesPiercings"],

        getAffectedGroups() {
            return autoSync.groups.filter((groupName) => !this.excludedGroups.includes(groupName));
        },
        getRandomDurationMS() {
            return Math.floor(Math.random() * (this.maxDurationMS - this.minDurationMS + 1)) + this.minDurationMS;
        },
        formatRemaining(milliseconds) {
            const totalSeconds = Math.max(0, Math.ceil(milliseconds / 1000));
            const minutes = Math.floor(totalSeconds / 60);
            const seconds = totalSeconds % 60;
            return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
        },
        sendZeroLevels() {
            if (!sockets.hasAny()) {
                sendLocal("EDGE no pudo iniciar: XToys no esta conectado.", 30000);
                return false;
            }
            if (!sockets.sendMessages) {
                sendLocal("EDGE no pudo iniciar: los envios estan pausados.", 30000);
                return false;
            }

            for (const groupName of this.getAffectedGroups()) {
                const item = autoSync.getAppearanceItem(groupName);
                sockets.sendPayload("toyEvent", {
                    assetGroupName: groupName,
                    level: 0,
                    itemName: item?.Asset?.Name ?? null,
                });
            }
            return true;
        },
        start(durationMinutes = null) {
            if (boostMode.active) {
                sendLocal("EDGE no puede iniciar mientras 100% esta activo.", 30000);
                return;
            }
            if (this.active) {
                sendLocal(`EDGE ya esta activo. Restante: <b>${this.formatRemaining(this.endTime - Date.now())}</b>.`, 30000);
                return;
            }
            if (!this.sendZeroLevels()) return;

            const fixedMinutes = Number(durationMinutes);
            const duration = Number.isFinite(fixedMinutes)
                ? Math.max(1, Math.min(15, Math.floor(fixedMinutes))) * 60 * 1000
                : this.getRandomDurationMS();

            this.active = true;
            this.endTime = Date.now() + duration;
            this.restoreTimer = setTimeout(() => this.finish(false), duration);

            if (this.enforceZeroTimer != null) clearInterval(this.enforceZeroTimer);
            this.enforceZeroTimer = setInterval(() => {
                if (this.active) this.sendZeroLevels();
            }, this.enforceZeroMS);

            this.startButtonTimer();
            this.updateButton();
            sendLocal(
                `EDGE iniciado por <b>${this.formatRemaining(duration)}</b>. ItemNipples e ItemNipplesPiercings no cambian.`,
                30000,
            );
        },
        finish(cancelled = false) {
            if (!this.active) {
                if (cancelled) sendLocal("EDGE no esta activo.", 30000);
                return;
            }
            if (this.restoreTimer != null) clearTimeout(this.restoreTimer);
            if (this.enforceZeroTimer != null) clearInterval(this.enforceZeroTimer);

            this.restoreTimer = null;
            this.enforceZeroTimer = null;
            this.active = false;
            this.endTime = 0;
            this.stopButtonTimer();
            autoSync.forceSendAll(false);
            this.updateButton();

            sendLocal(
                cancelled
                    ? "EDGE cancelado; niveles actuales restaurados."
                    : "EDGE terminado; niveles actuales restaurados.",
                30000,
            );
        },
        status() {
            if (!this.active) {
                sendLocal("EDGE esta <b>inactivo</b>.", 30000);
                return;
            }
            sendLocal(`EDGE activo. Restante: <b>${this.formatRemaining(this.endTime - Date.now())}</b>.`, 30000);
        },
        startButtonTimer() {
            this.stopButtonTimer();
            this.buttonTimer = setInterval(() => this.updateButton(), 1000);
        },
        stopButtonTimer() {
            if (this.buttonTimer != null) {
                clearInterval(this.buttonTimer);
                this.buttonTimer = null;
            }
        },
        createButton() {
            if (this.button || !document.body) return;

            const button = document.createElement("button");
            button.id = "SubPenguinXToysEdgeButton";
            button.type = "button";
            button.style.position = "fixed";
            button.style.right = "18px";
            button.style.bottom = "92px";
            button.style.zIndex = "100000";
            button.style.minWidth = "108px";
            button.style.padding = "9px 12px";
            button.style.border = "2px solid #ffffff";
            button.style.borderRadius = "8px";
            button.style.background = "#22577a";
            button.style.color = "#ffffff";
            button.style.fontWeight = "bold";
            button.style.cursor = "pointer";
            button.style.boxShadow = "0 2px 8px rgba(0,0,0,0.45)";
            button.addEventListener("click", () => {
                if (this.active) this.status();
                else this.start();
            });

            document.body.appendChild(button);
            this.button = button;
            this.updateButton();
        },
        updateButton() {
            if (!this.button) return;
            if (this.active) {
                this.button.textContent = `EDGE ${this.formatRemaining(this.endTime - Date.now())}`;
                this.button.title = `EDGE activo. Usa /${COMMAND} edge stop para cancelar y restaurar.`;
            } else {
                this.button.textContent = "EDGE";
                this.button.title = "Iniciar EDGE aleatorio de 2 a 5 minutos.";
            }
        },
    };

    const boostMode = {
        active: false,
        endTime: 0,
        restoreTimer: null,
        buttonTimer: null,
        enforceFullTimer: null,
        durationMS: 30 * 1000,
        enforceFullMS: 5000,
        button: null,
        groups: SYNC_GROUPS,

        sendFullLevels() {
            if (!sockets.hasAny()) {
                sendLocal("100% no pudo iniciar: XToys no esta conectado.", 30000);
                return false;
            }
            if (!sockets.sendMessages) {
                sendLocal("100% no pudo iniciar: los envios estan pausados.", 30000);
                return false;
            }

            for (const groupName of this.groups) {
                const item = autoSync.getAppearanceItem(groupName);
                sockets.sendPayload("toyEvent", {
                    assetGroupName: groupName,
                    level: 100,
                    itemName: item?.Asset?.Name ?? null,
                });
            }
            return true;
        },
        start() {
            if (edgeMode.active) {
                sendLocal("100% no puede iniciar mientras EDGE esta activo.", 30000);
                return;
            }
            if (this.active) {
                sendLocal(`100% ya esta activo. Restante: <b>${edgeMode.formatRemaining(this.endTime - Date.now())}</b>.`, 30000);
                return;
            }
            if (!this.sendFullLevels()) return;

            this.active = true;
            this.endTime = Date.now() + this.durationMS;
            this.restoreTimer = setTimeout(() => this.finish(false), this.durationMS);

            if (this.enforceFullTimer != null) clearInterval(this.enforceFullTimer);
            this.enforceFullTimer = setInterval(() => {
                if (this.active) this.sendFullLevels();
            }, this.enforceFullMS);

            this.startButtonTimer();
            this.updateButton();
            sendLocal("Juguetes al <b>100%</b> por 30 segundos.", 30000);
        },
        finish(cancelled = false) {
            if (!this.active) {
                if (cancelled) sendLocal("100% no esta activo.", 30000);
                return;
            }
            if (this.restoreTimer != null) clearTimeout(this.restoreTimer);
            if (this.enforceFullTimer != null) clearInterval(this.enforceFullTimer);

            this.restoreTimer = null;
            this.enforceFullTimer = null;
            this.active = false;
            this.endTime = 0;
            this.stopButtonTimer();
            autoSync.forceSendAll(false);
            this.updateButton();

            sendLocal(
                cancelled
                    ? "100% cancelado; niveles actuales restaurados."
                    : "100% terminado; niveles actuales restaurados.",
                30000,
            );
        },
        status() {
            if (!this.active) {
                sendLocal("100% esta <b>inactivo</b>.", 30000);
                return;
            }
            sendLocal(`100% activo. Restante: <b>${edgeMode.formatRemaining(this.endTime - Date.now())}</b>.`, 30000);
        },
        startButtonTimer() {
            this.stopButtonTimer();
            this.buttonTimer = setInterval(() => this.updateButton(), 1000);
        },
        stopButtonTimer() {
            if (this.buttonTimer != null) {
                clearInterval(this.buttonTimer);
                this.buttonTimer = null;
            }
        },
        createButton() {
            if (this.button || !document.body) return;

            const button = document.createElement("button");
            button.id = "SubPenguinXToysBoostButton";
            button.type = "button";
            button.style.position = "fixed";
            button.style.right = "18px";
            button.style.bottom = "132px";
            button.style.zIndex = "100000";
            button.style.minWidth = "108px";
            button.style.padding = "9px 12px";
            button.style.border = "2px solid #ffffff";
            button.style.borderRadius = "8px";
            button.style.background = "#7a2239";
            button.style.color = "#ffffff";
            button.style.fontWeight = "bold";
            button.style.cursor = "pointer";
            button.style.boxShadow = "0 2px 8px rgba(0,0,0,0.45)";
            button.addEventListener("click", () => {
                if (this.active) this.status();
                else this.start();
            });

            document.body.appendChild(button);
            this.button = button;
            this.updateButton();
        },
        updateButton() {
            if (!this.button) return;
            if (this.active) {
                this.button.textContent = `100% ${edgeMode.formatRemaining(this.endTime - Date.now())}`;
                this.button.title = `100% activo. Usa /${COMMAND} boost stop para cancelar y restaurar.`;
            } else {
                this.button.textContent = "100%";
                this.button.title = "Poner los juguetes soportados al 100% por 30 segundos.";
            }
        },
    };

    function searchDictionary(message, tag, subKey = null) {
        if (!message || !Array.isArray(message.Dictionary)) return null;
        for (const entry of message.Dictionary) {
            if (!entry || typeof entry !== "object") continue;

            if (Object.prototype.hasOwnProperty.call(entry, tag)) return entry[tag];
            if (entry.Tag === tag && subKey && Object.prototype.hasOwnProperty.call(entry, subKey)) {
                return entry[subKey];
            }
        }
        return null;
    }

    function playerAssetByName(assetName) {
        return Player?.Appearance?.find((item) => item?.Asset?.Name === assetName) ?? null;
    }

    function playerAssetBySlot(slotName) {
        return Player?.Appearance?.find((item) => item?.Asset?.DynamicGroupName === slotName) ?? null;
    }

    function shockLevelFromMessage(message) {
        switch (message?.Content) {
            case "TriggerShock0": return 0;
            case "TriggerShock1": return 1;
            case "TriggerShock2": return 2;
            default: return -1;
        }
    }

    function sendActivity(eventName, groupName, actionName, assetName) {
        if (groupName == null || actionName == null) return;
        sockets.sendPayload(eventName, {
            assetGroupName: groupName,
            actionName,
            assetName,
        });
    }

    function handleActivities(data) {
        if (data.Type !== "Activity") return;

        const groupName = searchDictionary(data, "FocusAssetGroup", "FocusGroupName");
        const actionName = searchDictionary(data, "ActivityName");
        const assetName = searchDictionary(data, "ActivityAsset", "AssetName");
        const targetMember = searchDictionary(data, "TargetCharacter", "MemberNumber");
        const sourceMember = searchDictionary(data, "SourceCharacter", "MemberNumber");

        if (targetMember === Player.MemberNumber) {
            sendActivity("activityEvent", groupName, actionName, assetName);
        } else if (sourceMember === Player.MemberNumber) {
            sendActivity("activityOnOtherEvent", groupName, actionName, assetName);
        }
    }

    function handlePortalLink(data) {
        if (data.Type !== "Action") return;

        const activityByContent = {
            PortalLinkFunctionActivityCaress: "Caress",
            PortalLinkFunctionActivityKiss: "Kiss",
            PortalLinkFunctionActivityMasturbateHand: "MasturbateHand",
            PortalLinkFunctionActivitySlap: "Slap",
            PortalLinkFunctionActivityMasturbateTongue: "MasturbateTongue",
        };

        const actionName = activityByContent[data.Content];
        const groupName = searchDictionary(data, "FocusAssetGroup", "FocusGroupName");
        const assetName = searchDictionary(data, "AssetName", "AssetName");
        const targetMember = searchDictionary(data, "TargetCharacter", "MemberNumber");
        const sourceMember = searchDictionary(data, "SourceCharacter", "MemberNumber");

        if (assetName !== "PortalPanties" || actionName == null) return;
        if (targetMember === Player.MemberNumber) {
            sendActivity("activityEvent", groupName, actionName, assetName);
        } else if (sourceMember === Player.MemberNumber) {
            sendActivity("activityOnOtherEvent", groupName, actionName, assetName);
        }
    }

    function handleCustomItemTextAsVibe(slotName, itemName, content, itemRegex, offRegex, lowRegex, mediumRegex, highRegex, maxRegex) {
        if (!itemRegex.test(content)) return;
        let intensity = -1;
        if (offRegex.test(content)) intensity = 0;
        else if (lowRegex.test(content)) intensity = 1;
        else if (mediumRegex.test(content)) intensity = 2;
        else if (highRegex.test(content)) intensity = 3;
        else if (maxRegex.test(content)) intensity = 4;
        if (intensity >= 0) itemState.updateEffect("Vibration", "toyEvent", slotName, itemName, intensity);
    }

    function handleCustomTextItems(data) {
        if (
            data.Type !== "Action"
            || searchDictionary(data, "DestinationCharacter", "MemberNumber") !== Player.MemberNumber
        ) {
            return;
        }

        handleCustomItemTextAsVibe("ItemNipples", "LactationPump", data.Content, /LactationPumpPower/i, /ToOff/i, /LowSuction/i, /MediumSuction/i, /HighSuction/i, /MaximumSuction/i);
        handleCustomItemTextAsVibe("ItemNipples", "NippleSuctionCups", data.Content, /NipSuc/i, /ToLoose/i, /ToLight/i, /ToMedium/i, /ToHeavy/i, /ToMaximum/i);
        handleCustomItemTextAsVibe("ItemNipples", "PlateClamps", data.Content, /ItemNipplesPlate/i, /ClampsLoose/i, /ClampsLoose/i, /ClampsLoose/i, /ClampsLoose/i, /ClampsTight/i);
        handleCustomItemTextAsVibe("ItemButt", "ButtPump", data.Content, /BPumps/i, /ToEmpty/i, /ToLight/i, /ToInflated/i, /ToBloated/i, /ToMaximum/i);
    }

    function equipItem(itemName, slotName) {
        if (itemName == null || slotName == null) return;
        sockets.sendPayload("itemAdded", { assetName: itemName, assetGroupName: slotName });
        itemState.updateAppearanceItem(playerAssetByName(itemName));
    }

    function removeItem(itemName, slotName) {
        if (itemName == null || slotName == null) return;
        sockets.sendPayload("itemRemoved", { assetName: itemName, assetGroupName: slotName });
        itemState.clearSlot(slotName);
    }

    function handleItemEquip(data) {
        if (
            data.Type !== "Action"
            || searchDictionary(data, "DestinationCharacter", "MemberNumber") !== Player.MemberNumber
            || searchDictionary(data, "SourceCharacter", "MemberNumber") === Player.MemberNumber
        ) {
            return;
        }

        const slotName = searchDictionary(data, "FocusAssetGroup", "FocusGroupName");
        if (slotName == null) return;

        if (data.Content === "ActionUse") {
            equipItem(searchDictionary(data, "NextAsset", "AssetName"), slotName);
        } else if (data.Content === "ActionRemove") {
            removeItem(searchDictionary(data, "PrevAsset", "AssetName"), slotName);
        } else if (data.Content === "ActionSwap") {
            removeItem(searchDictionary(data, "PrevAsset", "AssetName"), slotName);
            equipItem(searchDictionary(data, "NextAsset", "AssetName"), slotName);
        }
    }

    function handleToyEvents(data) {
        if (
            data.Type !== "Action"
            || ![
                searchDictionary(data, "DestinationCharacter", "MemberNumber"),
                searchDictionary(data, "DestinationCharacterName", "MemberNumber"),
                searchDictionary(data, "TargetCharacterName", "MemberNumber"),
            ].includes(Player.MemberNumber)
        ) {
            return;
        }

        const assetName = searchDictionary(data, "AssetName", "AssetName");
        const currentAsset = playerAssetByName(assetName);
        const groupName = currentAsset?.Asset?.Group?.Name ?? currentAsset?.Asset?.DynamicGroupName;
        if (groupName == null || currentAsset == null) return;

        itemState.updateAppearanceItem(currentAsset);
        itemState.sendShock(groupName, shockLevelFromMessage(data), assetName);
    }

    function maybeSendJoinMessage(data) {
        if (
            !shouldSendJoinMessage
            || data.Content !== "ServerEnter"
            || searchDictionary(data, "SourceCharacter", "MemberNumber") !== Player.MemberNumber
        ) {
            return;
        }
        sendLocal(`${FULL_NAME} v${VERSION} listo. Usa <b>/${COMMAND}</b> para ayuda.`);
        shouldSendJoinMessage = false;
    }

    function commandHelp() {
        return [
            `<b>${FULL_NAME}</b> v${VERSION}`,
            "",
            "<b>Comandos</b>",
            `<b>/${COMMAND} status</b> - muestra estado actual`,
            `<b>/${COMMAND} list</b> - lista conexiones`,
            `<b>/${COMMAND} connect [webhook]</b> - conecta a XToys`,
            `<b>/${COMMAND} disconnect [webhook]</b> - desconecta una o todas`,
            `<b>/${COMMAND} pause</b> - pausa envios`,
            `<b>/${COMMAND} resume</b> - reanuda envios`,
            `<b>/${COMMAND} auto_connect</b> - alterna conexion automatica`,
            `<b>/${COMMAND} auto_reconnect</b> - alterna reconexion automatica`,
            `<b>/${COMMAND} punish_shock_level [0-2]</b> - shock por defecto`,
            `<b>/${COMMAND} all</b> - sincroniza todos los slots soportados`,
            `<b>/${COMMAND} autosync [on/off]</b> - sync completo cada 60 segundos`,
            `<b>/${COMMAND} edge [stop/status]</b> - EDGE XToys-only de 2 a 5 minutos`,
            `<b>/${COMMAND} boost [stop/status]</b> - juguetes al 100% por 30 segundos`,
        ].join("\n");
    }

    function registerCommand() {
        const command = {
            Tag: COMMAND,
            Description: `Muestra informacion de ${FULL_NAME}`,
            Action: (_parsed, rawCommand, args) => {
                const subCommand = String(args[0] ?? "help").toLowerCase();
                const option = String(args[1] ?? "").toLowerCase();
                const commandText = rawCommand ?? "";

                switch (subCommand) {
                    case "help":
                        sendLocal(commandHelp());
                        break;
                    case "status":
                        sendLocal([
                            `<b>${FULL_NAME}</b>`,
                            sockets.sendMessages ? "Envios: activos" : "Envios: pausados",
                            `Auto connect: ${sockets.autoConnect ? "on" : "off"}`,
                            `Auto reconnect: ${sockets.autoReconnect ? "on" : "off"}`,
                            `Auto sync: ${autoSync.isEnabled() ? "on" : "off"}`,
                            `EDGE: ${edgeMode.active ? edgeMode.formatRemaining(edgeMode.endTime - Date.now()) : "off"}`,
                            `100%: ${boostMode.active ? edgeMode.formatRemaining(boostMode.endTime - Date.now()) : "off"}`,
                            sockets.list(),
                        ].join("\n"));
                        break;
                    case "list":
                    case "connections":
                    case "sockets":
                        sendLocal(sockets.list());
                        break;
                    case "c":
                    case "connect": {
                        const offset = commandText.toLowerCase().indexOf(subCommand) + subCommand.length;
                        sockets.connect(commandText.slice(offset).trim());
                        break;
                    }
                    case "d":
                    case "disconnect": {
                        if (args.length < 2) sockets.closeAll();
                        else {
                            const offset = commandText.toLowerCase().indexOf(subCommand) + subCommand.length;
                            sockets.close(commandText.slice(offset).trim());
                        }
                        break;
                    }
                    case "p":
                    case "pause":
                        sockets.sendMessages = false;
                        sendLocal(`Envios pausados. Usa <b>/${COMMAND} resume</b> para continuar.`);
                        break;
                    case "r":
                    case "resume":
                        sockets.sendMessages = true;
                        sendLocal(`Envios reanudados. Usa <b>/${COMMAND} pause</b> para pausar.`);
                        break;
                    case "auto_connect":
                        sockets.autoConnect = !sockets.autoConnect;
                        if (sockets.autoConnect) sockets.save();
                        sendLocal(`Auto connect: <b>${sockets.autoConnect ? "activado" : "desactivado"}</b>`);
                        break;
                    case "auto_reconnect":
                        sockets.autoReconnect = !sockets.autoReconnect;
                        sendLocal(`Auto reconnect: <b>${sockets.autoReconnect ? "activado" : "desactivado"}</b>`);
                        break;
                    case "punish_shock_level": {
                        const level = Number(args[1]);
                        if (!Number.isInteger(level) || level < 0 || level > 2) {
                            sendLocal("Usa un nivel valido: 0, 1 o 2.");
                            return;
                        }
                        defaultPunishShockLevel = level;
                        sendLocal(`Shock por defecto configurado en ${level}.`);
                        break;
                    }
                    case "all":
                    case "sync":
                    case "syncall":
                    case "resync":
                        autoSync.forceSendAll(true);
                        break;
                    case "autosync":
                        if (args.length < 2) {
                            sendLocal(
                                `Auto sync esta <b>${autoSync.isEnabled() ? "activado" : "desactivado"}</b> cada 60 segundos.`,
                                30000,
                            );
                        } else if (["on", "enable", "1"].includes(option)) {
                            autoSync.start(true);
                        } else if (["off", "disable", "0"].includes(option)) {
                            autoSync.stop(true);
                        } else {
                            sendLocal(`Usa <b>/${COMMAND} autosync on</b> o <b>/${COMMAND} autosync off</b>.`, 30000);
                        }
                        break;
                    case "edge":
                        if (args.length < 2 || option === "start" || option === "on") {
                            edgeMode.start();
                        } else if (["stop", "off", "cancel"].includes(option)) {
                            edgeMode.finish(true);
                        } else if (["status", "time"].includes(option)) {
                            edgeMode.status();
                        } else {
                            sendLocal(`Usa <b>/${COMMAND} edge</b>, <b>/${COMMAND} edge status</b> o <b>/${COMMAND} edge stop</b>.`, 30000);
                        }
                        break;
                    case "boost":
                    case "max":
                    case "100":
                        if (args.length < 2 || option === "start" || option === "on") {
                            boostMode.start();
                        } else if (["stop", "off", "cancel"].includes(option)) {
                            boostMode.finish(true);
                        } else if (["status", "time"].includes(option)) {
                            boostMode.status();
                        } else {
                            sendLocal(`Usa <b>/${COMMAND} boost</b>, <b>/${COMMAND} boost status</b> o <b>/${COMMAND} boost stop</b>.`, 30000);
                        }
                        break;
                    default:
                        sendLocal(commandHelp());
                        break;
                }
            },
        };

        if (Commands.some((entry) => entry.Tag === command.Tag)) {
            console.warn(`${SHORT_NAME}: no pude registrar /${COMMAND}; ya existe.`);
            return;
        }
        Commands.push(command);
    }

    function installHooks(modApi) {
        modApi.hookFunction("ServerSetConnected", 2, (args, next) => {
            const result = next(args);
            if (args[0] === true) sockets.connectSaved();
            return result;
        });

        ServerSocket.on("ChatRoomMessage", (data) => {
            if (
                data == null
                || data.Content == null
                || IGNORED_CONTENT.has(data.Content)
                || data.Type == null
                || IGNORED_TYPES.has(data.Type)
            ) {
                return;
            }

            maybeSendJoinMessage(data);
            handlePortalLink(data);
            handleActivities(data);
            handleItemEquip(data);
            handleToyEvents(data);
            handleCustomTextItems(data);
        });

        modApi.hookFunction("InventoryItemPelvisFuturisticTrainingBeltUpdateVibeMode", 4, (args, next) => {
            const result = next(args);
            if (
                Array.isArray(args)
                && args[3]?.Asset?.Name === "FuturisticTrainingBelt"
                && args[3]?.Property?.Intensity != null
            ) {
                itemState.updateEffect("Vibration", "toyEvent", "ItemPelvis", "FuturisticTrainingBelt", args[3].Property.Intensity, 1);
            }
            return result;
        });

        modApi.hookFunction("AssetsItemPelvisFuturisticChastityBeltScriptTrigger", 3, (args, next) => {
            const result = next(args);
            if (
                Array.isArray(args)
                && typeof args[2] === "string"
                && ["Struggle", "StruggleOther", "Orgasm", "Standup", "Speech", "RequiredSpeech", "ProhibitedSpeech"].includes(args[2])
            ) {
                itemState.sendShock("ItemPelvis", defaultPunishShockLevel, "FuturisticTrainingBelt");
            }
            return result;
        });

        modApi.hookFunction("PropertyShockPublishAction", 3, (args, next) => {
            const shockItem = args?.[1]?.Property != null ? args[1] : (typeof DialogFocusItem !== "undefined" ? DialogFocusItem : null);
            if (shockItem?.Property != null) {
                itemState.sendShock(
                    shockItem?.Asset?.DynamicGroupName,
                    shockItem?.Property?.ShockLevel ?? defaultPunishShockLevel,
                    shockItem?.Asset?.Name,
                );
            }
            return next(args);
        });

        modApi.hookFunction("ExtendedItemSetOption", 7, (args, next) => {
            const result = next(args);
            if (args.length >= 6 && args[1]?.MemberNumber === Player.MemberNumber) {
                itemState.updateAppearanceItem(args[2]);
            }
            return result;
        });

        modApi.hookFunction("InventoryRemove", 3, (args, next) => {
            if (args[0]?.MemberNumber === Player.MemberNumber) {
                const item = playerAssetBySlot(args[1]);
                removeItem(item?.Asset?.Name, item?.Asset?.DynamicGroupName);
            }
            return next(args);
        });

        modApi.hookFunction("InventoryWear", 8, (args, next) => {
            const result = next(args);
            if (args[0]?.MemberNumber === Player.MemberNumber) {
                const item = playerAssetByName(args[1]);
                equipItem(item?.Asset?.Name, item?.Asset?.DynamicGroupName);
            }
            return result;
        });

        modApi.hookFunction("VibratorModePublish", 3, (args, next) => {
            const result = next(args);
            if (args[1]?.MemberNumber === Player.MemberNumber) {
                itemState.updateAppearanceItem(playerAssetBySlot(args[2]?.Asset?.DynamicGroupName));
            }
            return result;
        });
    }

    async function main() {
        console.log(`${SHORT_NAME}: esperando bcModSdk.`);
        await waitFor(() => window.hasOwnProperty("bcModSdk"));
        await waitFor(() => typeof ServerIsConnected !== "undefined" && ServerIsConnected && ServerSocket);
        await waitFor(() => Array.isArray(Commands));

        const modApi = bcModSdk.registerMod({
            name: FULL_NAME,
            fullName: FULL_NAME,
            version: VERSION,
            repository: "local-subpenguin-bc-xtoys",
        });

        registerCommand();
        installHooks(modApi);
        sockets.connectSaved();
        autoSync.restore();
        edgeMode.createButton();
        boostMode.createButton();
        console.log(`${FULL_NAME} v${VERSION} loaded with bcModSdk v${bcModSdk.version}.`);
    }

    main().catch((error) => {
        console.error(`${SHORT_NAME}: fallo al iniciar`, error);
    });
})();

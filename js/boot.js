// v7.4 js/boot.js — Unified Startup Order (loaded last after all modules)
initTheme();
applyRadarDepthUI();
if (typeof syncHotelTierOptions === "function") syncHotelTierOptions();
if (typeof bindStayLinksGuard === "function") bindStayLinksGuard();
initPwaOfflineEngine();
captureIncomingSyncHash();
checkLock();

// Defer ?pocket= shortcut until DOM is parsed
const _runPocketBoot = () => {
  try {
    const _qPocketBoot = (new URLSearchParams(window.location.search).get("pocket") || "").toLowerCase();
    if (["diet", "tax", "taxi", "shop"].includes(_qPocketBoot)) openPocketToolsModal(_qPocketBoot);
  } catch (_) {}
};
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", _runPocketBoot, { once: true });
else _runPocketBoot();

window.addEventListener("hashchange", () => {
  captureIncomingSyncHash();
  if (isUnlocked()) checkIncomingSyncHash();
});

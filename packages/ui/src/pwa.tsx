"use client";

import { useEffect, useState } from "react";
import "./pwa.css";

interface InstallPrompt extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

export function PwaControls() {
  const [installPrompt, setInstallPrompt] = useState<InstallPrompt | null>(null);
  const [ios, setIos] = useState(false);
  const [installed, setInstalled] = useState(false);
  const [offline, setOffline] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [instructions, setInstructions] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [editing, setEditing] = useState(false);

  useEffect(() => {
    const display = window.matchMedia("(display-mode: standalone)");
    const syncDisplay = () => setInstalled(display.matches || Boolean((navigator as Navigator & { standalone?: boolean }).standalone));
    syncDisplay();
    setIos(/iPad|iPhone|iPod/.test(navigator.userAgent) ||
      (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1));
    const syncOnline = () => setOffline(!navigator.onLine);
    const syncEditing = () => setEditing(Boolean(document.activeElement?.matches("input:not([type=checkbox]):not([type=radio]), textarea, select, [contenteditable=true]")));
    const onFocusOut = () => queueMicrotask(syncEditing);
    document.addEventListener("focusin", syncEditing);
    document.addEventListener("focusout", onFocusOut);
    syncOnline();
    const captureInstall = (event: Event) => {
      event.preventDefault();
      setInstallPrompt(event as InstallPrompt);
    };
    const onInstalled = () => { setInstalled(true); setInstallPrompt(null); };
    display.addEventListener("change", syncDisplay);
    window.addEventListener("online", syncOnline);
    window.addEventListener("offline", syncOnline);
    window.addEventListener("beforeinstallprompt", captureInstall);
    window.addEventListener("appinstalled", onInstalled);
    if ("serviceWorker" in navigator && window.isSecureContext) {
      navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" })
        .catch(() => { /* The website remains usable if workers are unavailable. */ });
    }
    return () => {
      display.removeEventListener("change", syncDisplay);
      window.removeEventListener("online", syncOnline);
      window.removeEventListener("offline", syncOnline);
      window.removeEventListener("beforeinstallprompt", captureInstall);
      window.removeEventListener("appinstalled", onInstalled);
      document.removeEventListener("focusin", syncEditing);
      document.removeEventListener("focusout", onFocusOut);
    };
  }, []);

  async function install() {
    if (!installPrompt) { setInstructions(value => !value); return; }
    setBusy(true);
    setMessage("");
    try {
      await installPrompt.prompt();
      const choice = await installPrompt.userChoice;
      setInstallPrompt(null);
      if (choice.outcome === "accepted") setInstalled(true);
      else setDismissed(true);
    } catch {
      setMessage("Installation wasn’t available. Use your browser’s menu to install IRSSPL.");
      setInstallPrompt(null);
    } finally { setBusy(false); }
  }

  return (
    <aside className="pwa-controls" aria-label="IRSSPL app" data-editing={editing}>
      {offline && <div className="pwa-notice" role="status">You’re offline. Live data and submissions need a connection.</div>}
      {!installed && !dismissed && (installPrompt || ios) && <div className="pwa-install">
        <button type="button" disabled={busy || offline} aria-expanded={ios && !installPrompt ? instructions : undefined} onClick={() => void install()}>
          {busy ? "Opening…" : "Install IRSSPL"}
        </button>
        <button type="button" className="pwa-dismiss" aria-label="Dismiss installation suggestion" onClick={() => { setDismissed(true); setInstructions(false); }}>×</button>
      </div>}
      {instructions && !dismissed && <p className="pwa-notice">In Safari, tap Share, then Add to Home Screen.</p>}
      {message && <p className="pwa-notice" role="status">{message}</p>}
    </aside>
  );
}


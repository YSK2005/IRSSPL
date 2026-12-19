import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { accountSecurityApi, logoutAllSessions, type ActiveSessionItem, type AuthUser } from "@irsspl/shared";
import "./student-security.css";

type Confirm = { type: "all" } | { type: "session"; id: string };
const emptyPassword = { current: "", next: "", confirm: "" };
const formatExpiry = (value: string) => {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Unavailable" : date.toLocaleString();
};

export function StudentSecurity({ user, token, refreshSignal = 0, showProvisioningUri = false }: { user: AuthUser; token: string; refreshSignal?: number; showProvisioningUri?: boolean }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [sessions, setSessions] = useState<ActiveSessionItem[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [signedOut, setSignedOut] = useState(false);
  const [confirm, setConfirm] = useState<Confirm | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [confirmError, setConfirmError] = useState("");
  const [password, setPassword] = useState(emptyPassword);
  const [mfaEnabled, setMfaEnabled] = useState(Boolean(user.mfa_enabled));
  const [enrollment, setEnrollment] = useState<{ secret: string; provisioning_uri: string } | null>(null);
  const [code, setCode] = useState("");
  const [disablePassword, setDisablePassword] = useState("");
  const supportsOptionalMfa = user.role === "STUDENT" || user.role === "COACH";
  const refresh = useCallback(async () => {
    setLoading(true);
    try { setSessions(await accountSecurityApi.listSessions(token)); }
    catch { setSessions(null); }
    finally { setLoading(false); }
  }, [token]);
  useEffect(() => { if (!signedOut) void refresh(); }, [refresh, refreshSignal, signedOut]);

  async function run(task: () => Promise<void>) {
    if (busy || signedOut) return;
    setError("");
    setNotice("");
    setBusy(true);
    try { await task(); }
    catch (err) { setError(err instanceof Error ? err.message : "The change could not be completed."); }
    finally { setBusy(false); }
  }

  function requestSignOut(target: Confirm) {
    setConfirm(target);
    setConfirmError("");
    dialog.current?.showModal();
  }

  async function signOut(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!confirm || busy || signedOut) return;
    setConfirmError("");
    setNotice("");
    setBusy(true);
    try {
      if (confirm.type === "all") {
        await logoutAllSessions(token);
        setSessions([]);
        setPassword(emptyPassword);
        setEnrollment(null);
        setCode("");
        setDisablePassword("");
        setSignedOut(true);
      } else {
        await accountSecurityApi.revokeSession(token, confirm.id);
        setNotice("Session signed out.");
        await refresh();
      }
      dialog.current?.close();
    } catch (err) {
      setConfirmError(err instanceof Error ? err.message : "Could not sign out.");
    } finally { setBusy(false); }
  }

  const ordered = sessions ? [...sessions].sort((a, b) => Number(b.is_current) - Number(a.is_current)) : [];
  if (signedOut) return <p className="irsspl-security-message" role="status">All sessions, including this browser, were signed out. Sign in again to continue.</p>;

  return (
    <div className="irsspl-security">
      {notice && <p className="irsspl-security-message" role="status">{notice}</p>}
      {error && <p className="irsspl-security-error" role="alert">{error}</p>}
      <div className="irsspl-security-layout">
        <section className="irsspl-security-sessions" aria-label="Active sessions" aria-busy={loading}>
          <header><h3>Where you’re signed in</h3>{sessions && !loading && <span>{sessions.length} active</span>}</header>
          {loading ? <p role="status">Loading sessions...</p> : !sessions ? <p role="status">Sessions could not be loaded. Try Refresh.</p> : ordered.length === 0 ? (
            <p>No active sessions found.</p>
          ) : (
            <ul>
              {ordered.map((session) => (
                <li key={session.session_id} data-current={session.is_current}>
                  <span className="irsspl-security-device" aria-hidden="true"><svg width="22" height="22" viewBox="0 0 24 24" stroke="currentColor" fill="none" strokeWidth="1.7" strokeLinecap="round"><rect x="3" y="4" width="18" height="13" rx="2"/><path d="M8 21h8m-4-4v4"/></svg></span>
                  <div><strong>{session.is_current ? "This browser" : "Other session"}</strong>
                    <small>Session {session.session_id.slice(0, 8)}</small><small>Expires {formatExpiry(session.expires_at)}</small>
                  </div>
                  {session.is_current ? <span className="irsspl-security-tag">Current</span> : <button type="button" disabled={busy} onClick={() => requestSignOut({ type:"session", id:session.session_id })} aria-label={"Sign out session " + session.session_id.slice(0, 8)}>Sign out</button>}
                </li>
              ))}
            </ul>
          )}
          {!!sessions?.length && !loading && <footer><button type="button" className="irsspl-security-danger" disabled={busy} onClick={() => requestSignOut({ type:"all" })}>Sign out all sessions</button></footer>}
        </section>

        {!user.restricted_mode && (
          <section className="irsspl-security-settings" aria-label="Sign-in settings">
            <h3>Sign-in settings</h3>
            <details><summary>Password <span>Change</span></summary>
              <form onSubmit={(event) => {
                event.preventDefault();
                void run(async () => {
                  if (password.next !== password.confirm) throw new Error("New passwords do not match.");
                  await accountSecurityApi.changePassword(token, { current_password: password.current, new_password: password.next });
                  setPassword(emptyPassword);
                  setNotice("Password updated.");
                });
              }}>
                <label>Current password<input type="password" autoComplete="current-password" required value={password.current} onChange={(e) => setPassword({ ...password, current:e.target.value })} /></label>
                <label>New password (10+ characters)<input type="password" autoComplete="new-password" required minLength={10} value={password.next} onChange={(e) => setPassword({ ...password, next:e.target.value })} /></label>
                <label>Confirm new password<input type="password" autoComplete="new-password" required minLength={10} value={password.confirm} onChange={(e) => setPassword({ ...password, confirm:e.target.value })} /></label>
                <button className="irsspl-security-primary" type="submit" disabled={busy}>Change password</button>
              </form>
            </details>
            {supportsOptionalMfa && <details><summary>Two-factor authentication <span>{mfaEnabled ? "On" : "Off"}</span></summary>
              <div className="irsspl-security-mfa">
                {!mfaEnabled && !enrollment && <button type="button" className="irsspl-security-primary" disabled={busy} onClick={() => void run(async () => setEnrollment(await accountSecurityApi.enrollMfa(token)))}>Set up authenticator</button>}
                {!mfaEnabled && enrollment && (
                  <form onSubmit={(event) => { event.preventDefault(); void run(async () => {
                    await accountSecurityApi.verifyMfa(token, code);
                    setMfaEnabled(true); setEnrollment(null); setCode(""); setNotice("Two-factor authentication enabled.");
                  }); }}>
                    <p>Enter this setup key in your authenticator app.</p><code>{enrollment.secret}</code>
                    {showProvisioningUri && <details><summary>Authenticator setup URI</summary><code>{enrollment.provisioning_uri}</code></details>}
                    <label>Authenticator code<input type="text" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" required value={code} onChange={(e) => setCode(e.target.value)} /></label>
                    <div className="irsspl-security-buttons"><button type="submit" className="irsspl-security-primary" disabled={busy}>Confirm &amp; activate</button><button type="button" disabled={busy} onClick={() => { setEnrollment(null); setCode(""); }}>Cancel setup</button></div>
                  </form>
                )}
                {mfaEnabled && <form onSubmit={(event) => { event.preventDefault(); void run(async () => {
                  await accountSecurityApi.disableMfa(token, { password: disablePassword });
                  setMfaEnabled(false); setDisablePassword(""); setNotice("Two-factor authentication disabled.");
                }); }}>
                  <label>Confirm password to turn off<input type="password" autoComplete="current-password" required value={disablePassword} onChange={(e) => setDisablePassword(e.target.value)} /></label>
                  <button type="submit" className="irsspl-security-danger" disabled={busy}>Turn off two-factor authentication</button>
                </form>}
              </div>
            </details>}
          </section>
        )}
      </div>
      <dialog className="irsspl-security-dialog irsspl-security" ref={dialog} aria-label="Confirm session sign-out" onCancel={(event) => { if (busy) event.preventDefault(); }}>
        <form onSubmit={(event) => void signOut(event)}>
          <h3>{confirm?.type === "all" ? "Sign out all sessions?" : "Sign out this session?"}</h3>
          <p>{confirm?.type === "all" ? "This includes the browser you’re using now. You’ll need to sign in again." : "You’ll stay signed in on this browser."}</p>
          {confirmError && <p className="irsspl-security-error" role="alert">{confirmError}</p>}
          <div className="irsspl-security-buttons"><button type="button" autoFocus disabled={busy} onClick={() => dialog.current?.close()}>Cancel</button><button type="submit" className="irsspl-security-danger" disabled={busy}>{busy ? "Signing out..." : "Confirm sign out"}</button></div>
        </form>
      </dialog>
    </div>
  );
}

"use client";

import { useState } from "react";
import {
  getPortalUrl,
  loginWithUserCode,
  verifyMfaCode,
  type UserRole,
} from "@irsspl/shared";
import { GoogleSignInControl, LeagueSignIn } from "@irsspl/ui";

function roleToPortalUrl(role: UserRole, accessToken?: string | null): string {
  let base = "/";
  switch (role) {
    case "STUDENT":
      base = getPortalUrl("student");
      break;
    case "COACH":
      base = getPortalUrl("coach");
      break;
    case "ADMIN":
      base = getPortalUrl("admin");
      break;
    case "SUPER_ADMIN":
      base = getPortalUrl("superadmin");
      break;
    default:
      base = "/";
  }
  if (accessToken && base !== "/") {
    return `${base}#auth_token=${encodeURIComponent(accessToken)}`;
  }
  return base;
}

export default function PublicLoginPage() {
  const [userCode, setUserCode] = useState("");
  const [password, setPassword] = useState("");
  const [pendingToken, setPendingToken] = useState<string | null>(null);
  const [mfaCode, setMfaCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function completeLoginRedirect(role: UserRole, accessToken: string) {
    if (typeof window !== "undefined") {
      window.localStorage.setItem(`irsspl_token_${role.toLowerCase()}`, accessToken);
      window.location.href = roleToPortalUrl(role, accessToken);
    }
  }

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await loginWithUserCode(userCode, password);
      if (res.mfa_required) {
        setPendingToken(res.access_token);
      } else {
        completeLoginRedirect(res.role, res.access_token);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Invalid credentials.");
    } finally {
      setLoading(false);
    }
  }

  async function handleMfa(e: React.FormEvent) {
    e.preventDefault();
    if (!pendingToken) return;
    setError(null);
    setLoading(true);
    try {
      const res = await verifyMfaCode(pendingToken, mfaCode);
      setPendingToken(null);
      completeLoginRedirect(res.role, res.access_token);
    } catch (err) {
      setError(err instanceof Error ? err.message : "MFA verification failed.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <LeagueSignIn subtitle="Use your IRSSPL account to open your portal."
      userCode={userCode} password={password} code={mfaCode}
      mfa={Boolean(pendingToken)} busy={loading} error={error}
      setUserCode={setUserCode} setPassword={setPassword} setCode={setMfaCode}
      onSubmit={pendingToken ? handleMfa : handleLogin}
      onBack={() => { setPendingToken(null); setMfaCode(""); setError(null); }}>
      <GoogleSignInControl mode="login" buttonLabel="Continue with Google"
        onSuccessLogin={(res) => {
          setError(null);
          if (res.role !== "STUDENT" && res.role !== "COACH") {
            setError("Administrators must sign in with their ID and password.");
          } else if (res.mfa_required) {
            setPendingToken(res.access_token);
          } else {
            completeLoginRedirect(res.role, res.access_token);
          }
        }}
        onError={setError} />
    </LeagueSignIn>
  );
}

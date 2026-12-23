"use client";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { authClient } from "@/lib/auth-client";

const input = "mt-1 min-h-11 w-full rounded-lg border border-line bg-bg px-3 text-base";
const button = "min-h-11 w-full rounded-lg bg-brand px-4 font-semibold text-on-brand disabled:opacity-60";

export function LoginForm() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const { error } = sent
        ? await authClient.signIn.emailOtp({ email, otp: code.trim() })
        : await authClient.emailOtp.sendVerificationOtp({ email, type: "sign-in" });
      if (error) {
        setError(error.status === 429 ? "Too many attempts. Wait a minute and try again."
          : sent && error.status < 500 ? "That code is wrong or has expired. Check it, or ask for a new one."
          : "Something went wrong on our side. Try again shortly.");
      } else if (sent) router.refresh();
      else setSent(true);
    } catch {
      setError("Could not reach the server. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      {sent ? (
        <>
          <p>If <b className="break-all">{email}</b> can use this app, a 6-digit code is on its way.</p>
          <label className="block">Login code
            <input key="code" className={input} value={code} onChange={(e) => setCode(e.target.value)} inputMode="numeric" autoComplete="one-time-code" pattern="\s*\d{6}\s*" title="6 digits" required autoFocus />
          </label>
        </>
      ) : (
        <label className="block">Email
          <input key="email" className={input} type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required />
        </label>
      )}
      {error && <p role="alert" className="text-loss">{error}</p>}
      <button className={button} disabled={busy}>{busy ? "Please wait" : sent ? "Sign in" : "Email me a code"}</button>
      {sent && <button type="button" className="min-h-11 w-full text-brand" onClick={() => { setSent(false); setCode(""); setError(""); }}>Use another email or get a new code</button>}
    </form>
  );
}

export function SignOut() {
  const router = useRouter();
  const [failed, setFailed] = useState(false);
  return (
    <>
      {failed && <p role="alert" className="text-loss">Could not sign you out. Try again.</p>}
      <button className={button} onClick={async () => {
        const result = await authClient.signOut().catch(() => null);
        setFailed(!result || !!result.error);
        router.refresh();
      }}>Sign out</button>
    </>
  );
}

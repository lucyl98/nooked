"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { createClient, supabaseConfigured } from "@/lib/supabase/client";
import { randomGuestName } from "@/lib/palette";

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const next = searchParams.get("next");
  const authError = searchParams.get("error") === "auth";

  // generated only on the client after mount — calling randomGuestName()
  // during render would produce different values on server vs client and
  // trip a hydration mismatch
  const [suggestedName, setSuggestedName] = useState("");
  useEffect(() => setSuggestedName(randomGuestName()), []);
  const [name, setName] = useState("");
  const [starting, setStarting] = useState(false);
  const [showEmail, setShowEmail] = useState(false);

  // Supabase auth (PKCE) needs crypto.subtle, which browsers only expose in a
  // secure context (https or localhost). Over http://<LAN-IP> it's missing and
  // sign-in throws — detect that up front so we can explain instead of stalling.
  const [insecure, setInsecure] = useState(false);
  useEffect(() => {
    setInsecure(!window.isSecureContext);
  }, []);

  const [email, setEmail] = useState("");
  const [status, setStatus] = useState<"idle" | "sending" | "sent" | "error">(
    "idle"
  );
  const [errorMsg, setErrorMsg] = useState("");

  // ---- one-tap anonymous start ----
  async function startAnonymously() {
    if (insecure) {
      setErrorMsg(
        "This page is running over an insecure connection, so sign-in can't work. Open it over https:// (or localhost) instead."
      );
      return;
    }
    setStarting(true);
    setErrorMsg("");
    try {
      const supabase = createClient();
      const chosen = name.trim();
      const { error } = await supabase.auth.signInAnonymously({
        options: chosen ? { data: { name: chosen } } : undefined,
      });
      if (error) {
        // Most common cause: anonymous sign-ins not enabled in the dashboard.
        setErrorMsg(
          /anonymous/i.test(error.message)
            ? "Anonymous sign-ins aren't enabled yet — turn them on in Supabase → Authentication → Sign In / Providers."
            : error.message
        );
        setStarting(false);
        return;
      }
      router.push(next || "/boards");
      router.refresh();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Something went wrong — try again."
      );
      setStarting(false);
    }
  }

  // ---- optional magic-link (sync across devices) ----
  async function sendLink(e: React.FormEvent) {
    e.preventDefault();
    setStatus("sending");
    const supabase = createClient();
    const callback = `${window.location.origin}/auth/callback${
      next ? `?next=${encodeURIComponent(next)}` : ""
    }`;
    const { error } = await supabase.auth.signInWithOtp({
      email,
      options: { emailRedirectTo: callback },
    });
    if (error) {
      setErrorMsg(error.message);
      setStatus("error");
    } else {
      setStatus("sent");
    }
  }

  return (
    <main className="corkboard flex min-h-screen items-center justify-center p-6">
      <div className="w-full max-w-sm">
        {!supabaseConfigured() && (
          <div className="pill mb-5 bg-tangerine/30 px-4 py-3 text-sm">
            <span className="font-semibold">Heads up: </span>Supabase isn&apos;t
            configured yet. Add your project keys to{" "}
            <code className="font-mono text-xs">.env.local</code> — see the
            README.
          </div>
        )}

        {insecure && (
          <div className="pill mb-5 bg-coral/30 px-4 py-3 text-sm">
            <span className="font-semibold">Insecure connection.</span> Sign-in
            needs <code className="font-mono text-xs">https://</code> (or
            localhost). On a phone, open the app over HTTPS — see the note below.
          </div>
        )}

        <div className="frame rotate-[-1.5deg] p-8">
          <div className="mb-1 text-center text-5xl">📌</div>
          <h1 className="text-center font-display text-4xl font-extrabold">
            Nooked
          </h1>
          <p className="mt-1 mb-6 text-center text-sm text-ink/70">
            a cozy mood board for you &amp; your friends
          </p>

          {/* primary: jump right in */}
          <label className="mb-1 block font-display text-sm font-bold">
            what should we call you?
          </label>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={suggestedName ? `${suggestedName} (optional)` : "your name (optional)"}
            maxLength={40}
            onKeyDown={(e) => {
              if (e.key === "Enter") startAnonymously();
            }}
            className="pill mb-3 w-full bg-white px-5 py-3 text-sm outline-none focus:border-sky"
          />
          <button
            onClick={startAnonymously}
            disabled={starting}
            className="btn-pill w-full bg-coral px-5 py-3 text-white disabled:opacity-60"
          >
            {starting ? "Setting up…" : "Start tacking up ✨"}
          </button>

          {errorMsg && !showEmail && (
            <p className="mt-3 text-center text-sm text-coral">{errorMsg}</p>
          )}

          {/* secondary: email, for cross-device sync */}
          <div className="mt-5 border-t-2 border-dashed border-ink/15 pt-4">
            {!showEmail ? (
              <button
                onClick={() => setShowEmail(true)}
                className="w-full text-center text-xs text-ink/60 underline decoration-dotted underline-offset-2 hover:text-ink"
              >
                or sign in with email to sync across devices
              </button>
            ) : status === "sent" ? (
              <div className="text-center">
                <div className="text-3xl">💌</div>
                <p className="mt-2 font-display text-lg font-bold">
                  Check your inbox!
                </p>
                <p className="mt-1 text-sm text-ink/70">
                  Magic link sent to <b>{email}</b>
                </p>
              </div>
            ) : (
              <form onSubmit={sendLink} className="flex flex-col gap-2">
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="pill w-full bg-white px-5 py-2.5 text-sm outline-none focus:border-sky"
                />
                <button
                  type="submit"
                  disabled={status === "sending"}
                  className="btn-pill bg-sky px-5 py-2.5 text-white disabled:opacity-60"
                >
                  {status === "sending" ? "Sending…" : "Email me a magic link"}
                </button>
                {(status === "error" || authError) && (
                  <p className="text-center text-sm text-coral">
                    {errorMsg || "That link didn't work — try again!"}
                  </p>
                )}
              </form>
            )}
          </div>
        </div>

        <p className="stat-pill mt-6 text-center text-ink/50">
          NO SIGNUP · JUST VIBES
        </p>
      </div>
    </main>
  );
}

export default function LoginPage() {
  return (
    <Suspense>
      <LoginForm />
    </Suspense>
  );
}

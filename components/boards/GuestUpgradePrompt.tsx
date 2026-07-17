"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";

/**
 * Shown only to anonymous guests. Converting a guest to a permanent account is
 * `updateUser({ email })` — Supabase emails a confirmation link and, once
 * confirmed, attaches the email to the SAME user id, so all of the guest's
 * boards / reactions / comments carry over untouched.
 */
export default function GuestUpgradePrompt() {
  const [open, setOpen] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState<"idle" | "sending" | "sent" | "error">(
    "idle"
  );
  const [errorMsg, setErrorMsg] = useState("");

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setStatus("sending");
    setErrorMsg("");
    const supabase = createClient();
    const { error } = await supabase.auth.updateUser(
      { email },
      { emailRedirectTo: `${window.location.origin}/auth/callback` }
    );
    if (error) {
      setErrorMsg(error.message);
      setStatus("error");
    } else {
      setStatus("sent");
    }
  }

  if (dismissed) return null;

  return (
    <div className="pill mb-6 flex flex-col gap-3 bg-sage/25 px-4 py-3 sm:flex-row sm:items-center">
      {status === "sent" ? (
        <p className="flex-1 text-sm">
          <span className="mr-1">💌</span>
          <span className="font-display font-bold">Almost there!</span> Check{" "}
          <b>{email}</b> and click the link to lock in your boards.
        </p>
      ) : (
        <>
          <p className="flex-1 text-sm">
            <span className="mr-1">👋</span>
            <span className="font-display font-bold">You&apos;re a guest.</span>{" "}
            Add an email so your boards are safe if you switch devices or clear
            your browser.
          </p>

          {!open ? (
            <div className="flex shrink-0 items-center gap-2">
              <button
                onClick={() => setOpen(true)}
                className="btn-pill bg-sage px-4 py-1.5 text-sm text-white"
              >
                Save my boards
              </button>
              <button
                onClick={() => setDismissed(true)}
                title="Maybe later"
                className="flex h-7 w-7 items-center justify-center rounded-full text-sm hover:bg-ink/10"
              >
                ✕
              </button>
            </div>
          ) : (
            <form onSubmit={save} className="flex shrink-0 items-center gap-2">
              <input
                type="email"
                required
                autoFocus
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="pill w-48 bg-white px-4 py-1.5 text-sm outline-none focus:border-sky"
              />
              <button
                type="submit"
                disabled={status === "sending"}
                className="btn-pill bg-sage px-4 py-1.5 text-sm text-white disabled:opacity-60"
              >
                {status === "sending" ? "Sending…" : "Send link"}
              </button>
            </form>
          )}
        </>
      )}

      {status === "error" && (
        <p className="w-full text-sm text-coral sm:w-auto">{errorMsg}</p>
      )}
    </div>
  );
}

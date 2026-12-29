"use client";

import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { safeClientRedirectPath } from "@/lib/safe-redirect";

type LoginFormProps = {
  className?: string;
};

export default function LoginForm({ className = "" }: LoginFormProps) {
  const searchParams = useSearchParams();
  const next = safeClientRedirectPath(searchParams.get("next"), "/admin");
  const [code, setCode] = useState("");
  const [otp, setOtp] = useState("");
  const [mfaRequired, setMfaRequired] = useState(false);
  const [status, setStatus] = useState<"idle" | "submitting" | "error">("idle");
  const [error, setError] = useState("");

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (status === "submitting") return;
    setStatus("submitting");
    setError("");

    try {
      const res = await fetch("/api/admin/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(mfaRequired ? { code, otp } : { code }),
      });
      let data: { ok?: boolean; error?: string; mfaRequired?: boolean };
      try {
        data = (await res.json()) as typeof data;
      } catch {
        throw new Error(`Login failed (${res.status}). Try again later.`);
      }

      if (!res.ok || !data.ok) {
        if (data.mfaRequired) setMfaRequired(true);
        throw new Error(data.error ?? "Invalid code.");
      }

      window.location.assign(next);
    } catch (err) {
      setStatus("error");
      setError(err instanceof Error ? err.message : "Something went wrong.");
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className={`space-y-4 ${className}`}
      aria-describedby={error ? "login-error" : undefined}
    >
      <label className="block text-xs uppercase tracking-widest text-white/70" htmlFor="code">
        Access code
      </label>
      <input
        id="code"
        name="code"
        type="password"
        autoComplete="one-time-code"
        value={code}
        onChange={(e) => setCode(e.target.value)}
        placeholder="Enter access code"
        required
        disabled={status === "submitting"}
        className="w-full rounded-lg border border-white/20 bg-black/40 px-4 py-3 text-white placeholder:text-white/40 focus:border-white/40 focus:outline-none focus:ring-2 focus:ring-white/20 disabled:opacity-60"
        aria-invalid={status === "error"}
        aria-describedby={error ? "login-error" : undefined}
      />
      {mfaRequired && (
        <>
          <label className="block text-xs uppercase tracking-widest text-white/70" htmlFor="otp">
            Authenticator or recovery code
          </label>
          <input
            id="otp"
            name="otp"
            type="text"
            inputMode="text"
            autoComplete="one-time-code"
            value={otp}
            onChange={(e) => setOtp(e.target.value)}
            placeholder="123456"
            required
            disabled={status === "submitting"}
            className="w-full rounded-lg border border-white/20 bg-black/40 px-4 py-3 text-white placeholder:text-white/40 focus:border-white/40 focus:outline-none focus:ring-2 focus:ring-white/20 disabled:opacity-60"
          />
        </>
      )}
      {error && (
        <p id="login-error" className="text-sm text-red-400" role="alert">
          {error}
        </p>
      )}
      <button
        type="submit"
        disabled={status === "submitting"}
        className="btn btn-primary w-full disabled:opacity-60"
      >
        {status === "submitting" ? "Signing in…" : "Sign in"}
      </button>
    </form>
  );
}

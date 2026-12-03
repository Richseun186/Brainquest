"use client";

import { useMemo, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { cn } from "@/lib/utils";
import { adminResetUserPassword } from "@/server/actions/admin";

export type AdminUserRow = {
  id: string;
  username: string | null;
  nickname: string | null;
  role: string;
  hasPassword: boolean;
};

const fieldClass =
  "focus-ring w-full rounded-2xl bg-[rgb(var(--surface-2))] px-3 py-3 text-base ring-1 ring-black/10 dark:ring-white/15";

/** Readable temporary password — no ambiguous characters. */
function generatePassword(): string {
  const chars = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789";
  const bytes = new Uint8Array(10);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => chars[b % chars.length]).join("");
}

export function AdminUsersClient({ users }: { users: AdminUserRow[] }) {
  const router = useRouter();
  const formRef = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState("");
  const [username, setUsername] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ kind: "ok" | "err"; text: string } | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return users;
    return users.filter(
      (u) =>
        (u.username ?? "").toLowerCase().includes(q) ||
        (u.nickname ?? "").toLowerCase().includes(q),
    );
  }, [users, query]);

  function pick(row: AdminUserRow) {
    if (!row.username) {
      setMessage({
        kind: "err",
        text: `${row.nickname ?? "This student"} hasn't set a username yet — they signed in with Google. Ask them to open the app first.`,
      });
      return;
    }
    setMessage(null);
    setUsername(row.username);
    formRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setMessage(null);
    setBusy(true);
    try {
      const res = await adminResetUserPassword({ username, newPassword });
      if (res.ok) {
        setMessage({ kind: "ok", text: `Password reset for “${res.data.username}”. Give them the new password to sign in.` });
        setNewPassword("");
        router.refresh();
      } else {
        setMessage({ kind: "err", text: res.error });
      }
    } catch {
      setMessage({ kind: "err", text: "Something went wrong. Please try again." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-5">
      {message ? (
        <div
          role={message.kind === "err" ? "alert" : "status"}
          className={cn(
            "rounded-2xl px-4 py-3 text-sm font-bold ring-1",
            message.kind === "ok"
              ? "bg-mint/15 text-emerald-700 ring-mint/40 dark:text-mint"
              : "bg-coral/15 text-coral ring-coral/40",
          )}
        >
          {message.text}
        </div>
      ) : null}

      <section ref={formRef} className="card p-4 sm:p-5">
        <h2 className="text-lg font-extrabold">Reset a password</h2>
        <form onSubmit={handleSubmit} className="mt-4 flex flex-col gap-3">
          <div>
            <label htmlFor="reset-username" className="mb-1 block text-sm font-bold">
              Username
            </label>
            <input
              id="reset-username"
              className={fieldClass}
              value={username}
              onChange={(event) => setUsername(event.target.value)}
              placeholder="e.g. brainy_ada"
              required
              minLength={3}
              maxLength={20}
            />
          </div>

          <div>
            <label htmlFor="reset-password" className="mb-1 block text-sm font-bold">
              New password
            </label>
            <div className="flex gap-2">
              <input
                id="reset-password"
                className={cn(fieldClass, "flex-1")}
                value={newPassword}
                onChange={(event) => setNewPassword(event.target.value)}
                placeholder="At least 8 characters"
                required
                minLength={8}
                maxLength={128}
              />
              <button
                type="button"
                onClick={() => setNewPassword(generatePassword())}
                className="btn-ghost focus-ring shrink-0"
              >
                🎲 Generate
              </button>
            </div>
            <p className="muted mt-1 text-xs">
              Copy the password and share it with the student — it won&apos;t be shown again.
            </p>
          </div>

          <button type="submit" disabled={busy} className="btn-primary focus-ring">
            {busy ? "Resetting…" : "Reset password"}
          </button>
        </form>
      </section>

      <section className="card p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-extrabold">Students ({filtered.length})</h2>
          <input
            className={cn(fieldClass, "w-full sm:w-56")}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search username or nickname"
            aria-label="Search students"
          />
        </div>

        {filtered.length === 0 ? (
          <p className="muted mt-4 text-sm">No students match this search.</p>
        ) : (
          <ul className="mt-4 flex flex-col gap-2">
            {filtered.map((row) => (
              <li
                key={row.id}
                className="card-soft flex flex-wrap items-center justify-between gap-3 p-3"
              >
                <div className="min-w-0">
                  <p className="truncate font-bold">
                    {row.nickname ?? "Unnamed"}{" "}
                    {row.role === "admin" ? (
                      <span className="chip bg-grape/15 text-grape">admin</span>
                    ) : null}
                  </p>
                  <p className="muted truncate text-sm">
                    {row.username ? `@${row.username}` : "Google sign-in only"}
                    {!row.hasPassword ? " · no password set" : ""}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => pick(row)}
                  disabled={busy || !row.username}
                  className="btn-ghost focus-ring !min-h-[44px] !px-4 !py-2 !text-sm disabled:cursor-not-allowed disabled:opacity-40"
                  aria-label={`Reset password for ${row.username ?? row.nickname ?? "student"}`}
                >
                  🔑 Reset
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

"use client";

import { useState, type InputHTMLAttributes } from "react";

interface PasswordFieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "type"> {
  label: string;
  hint?: string;
  error?: string | null;
  showStrength?: boolean;
  hideLabel?: boolean;
}

export function passwordScore(password: string): { score: number; label: string } {
  if (!password) return { score: 0, label: "Enter a password" };
  let score = 0;
  if (password.length >= 12) score += 1;
  if (password.length >= 16) score += 1;
  if (/[A-Z]/.test(password) && /[a-z]/.test(password)) score += 1;
  if (/\d/.test(password)) score += 1;
  if (/[^A-Za-z0-9]/.test(password)) score += 1;
  if (score <= 2) return { score, label: score <= 1 ? "Weak" : "Fair" };
  if (score === 3) return { score, label: "Good" };
  return { score, label: "Strong" };
}

export default function PasswordField({ label, hint, error, id, showStrength = false, hideLabel = false, value, ...rest }: PasswordFieldProps) {
  const [visible, setVisible] = useState(false);
  const inputId = id ?? `field-${label.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
  const strength = showStrength && typeof value === "string" ? passwordScore(value) : null;

  return (
    <div className="block">
      {hideLabel ? (
        <label htmlFor={inputId} className="sr-only">{label}</label>
      ) : (
      <label htmlFor={inputId} className="mb-1.5 block text-sm font-bold text-foreground">
        {label}
      </label>
      )}
      <div className="relative">
        <input
          id={inputId}
          type={visible ? "text" : "password"}
          aria-invalid={Boolean(error)}
          value={value}
          className={`w-full rounded-lg border bg-input px-3.5 py-2.5 pr-16 text-sm text-foreground transition placeholder:text-muted-foreground/80 ${
            error
              ? "border-destructive focus:border-destructive"
              : "border-border focus:border-ring"
          }`}
          {...rest}
        />
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          aria-pressed={visible}
          aria-label={visible ? "Hide password" : "Show password"}
          className="absolute inset-y-0 right-0 rounded-r-lg px-3.5 text-xs font-semibold text-muted-foreground transition hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
        >
          {visible ? "Hide" : "Show"}
        </button>
      </div>
      {strength && typeof value === "string" && value.length > 0 && (
        <div className="mt-2" aria-live="polite">
          <div className="flex gap-1" aria-hidden="true">
            {[1, 2, 3, 4].map((bar) => {
              const filled = strength.score >= bar + 1 || (strength.score >= 3 && bar <= 2);
              const color =
                strength.score <= 2 ? "bg-red-400" : strength.score === 3 ? "bg-amber-400" : "bg-emerald-500";
              return (
                <div key={bar} className={`h-1 flex-1 rounded-full ${filled ? color : "bg-muted bg-muted"}`} />
              );
            })}
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            Strength: <span className="font-medium">{strength.label}</span>
            {typeof value === "string" && value.length < 12 ? " — use at least 12 characters" : ""}
          </p>
        </div>
      )}
      {error ? (
        <p role="alert" className="mt-1.5 text-xs text-destructive">
          {error}
        </p>
      ) : hint && !(strength && typeof value === "string" && value.length > 0) ? (
        <p className="mt-1.5 text-xs text-muted-foreground">{hint}</p>
      ) : null}
    </div>
  );
}

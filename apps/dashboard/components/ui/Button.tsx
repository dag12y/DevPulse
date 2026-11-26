"use client";

import type { ButtonHTMLAttributes } from "react";

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?:
    | "default"
    | "primary"
    | "secondary"
    | "outline"
    | "danger"
    | "ghost";
  size?: "default" | "sm" | "lg" | "icon";
  loading?: boolean;
  fullWidth?: boolean;
}

const baseClasses =
  "inline-flex items-center justify-center gap-2 rounded-md transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 active:scale-[0.99]";

const buttonVariants = {
  default:
    "bg-primary text-primary-foreground hover:bg-primary/90 disabled:bg-primary/40",
  primary:
    "bg-primary text-primary-foreground hover:bg-primary/90 disabled:bg-primary/40",
  secondary:
    "bg-secondary text-secondary-foreground hover:bg-secondary/80 disabled:bg-secondary/40",
  outline:
    "border border-border text-foreground hover:bg-accent hover:text-accent-foreground disabled:border-transparent",
  danger:
    "bg-destructive text-destructive-foreground hover:bg-destructive/90 disabled:bg-destructive/40",
  ghost:
    "hover:bg-accent hover:text-accent-foreground disabled:opacity-50",
} as const;

export default function Button({
  variant = "primary",
  size = "default",
  loading = false,
  fullWidth = true,
  disabled,
  className = "",
  children,
  ...rest
}: ButtonProps) {
  const sizeClasses = {
    default: "py-2.5 px-4 text-sm",
    sm: "py-2 px-3 text-sm",
    lg: "py-3 px-6 text-base",
    icon: "h-10 w-10 p-0",
  }[size];

  const variantClasses = {
    default: "shadow-sm shadow-primary/20",
    primary: "shadow-sm shadow-primary/20",
    secondary: "shadow-sm shadow-secondary/20",
    outline: "shadow-sm",
    danger: "shadow-sm shadow-destructive/20",
    ghost: "shadow-sm",
  }[variant];

  return (
    <button
      type="submit"
      disabled={disabled || loading}
      className={`${baseClasses} ${buttonVariants[variant]} ${variantClasses} ${fullWidth ? "w-full" : ""} ${sizeClasses} rounded-md ${className}`}
      {...rest}
    >
      {loading && <Spinner />}
      {children}
    </button>
  );
}

export function Spinner({ className = "h-4 w-4 shrink-0" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={`animate-spin ${className}`}
    >
      <circle cx="12" cy="12" r="10" stroke="currentColor" strokeOpacity="0.25" strokeWidth="4" />
      <path d="M22 12a10 10 0 0 0-10-10" stroke="currentColor" strokeWidth="4" strokeLinecap="round" />
    </svg>
  );
}

import type { ElementType, HTMLAttributes, ReactNode } from "react";

interface CardProps extends HTMLAttributes<HTMLElement> {
  children: ReactNode;
  className?: string;
  as?: ElementType;
  shadow?: "sm" | "md" | "lg" | "none";
  border?: "default" | "thin" | "thick";
}

const shadowStyles = {
  sm: "shadow-sm",
  md: "shadow-md",
  lg: "shadow-lg",
  none: "shadow-none",
};

const borderStyles = {
  default: "border",
  thin: "border-t",
  thick: "border-b",
} as const;

export default function Card({
  children,
  className = "",
  as = "div",
  shadow = "none",
  border = "default",
  ...rest
}: CardProps) {
  const Tag = as ?? "div";
  const shadowClass = shadowStyles[shadow];
  const borderClass = borderStyles[border];

  return (
    <Tag
      className={`${borderClass} min-w-0 rounded-2xl border-border bg-card p-4 sm:p-5 ${shadowClass} ${className}`}
      {...rest}
    >
      {children}
    </Tag>
  );
}

import Link from "next/link";

export function BrandMark({ size = 32 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      aria-hidden="true"
      className="brand-mark"
    >
      <rect width="32" height="32" rx="10" fill="currentColor" />
      <path
        d="M11 23V12.2C11 9.9 12.6 8.2 14.9 8.2H22.5"
        stroke="var(--mark-paper, #f8f3e8)"
        strokeWidth="3.1"
        strokeLinecap="round"
      />
      <path
        d="M11 16.4H19.2"
        stroke="var(--mark-paper, #f8f3e8)"
        strokeWidth="3.1"
        strokeLinecap="round"
      />
      <circle cx="22.6" cy="22.7" r="3.4" fill="var(--mark-accent, #ff6a45)" />
    </svg>
  );
}

export function Brand({
  href = "/",
  className = "",
}: {
  href?: string;
  className?: string;
}) {
  return (
    <Link href={href} className={`brand ${className}`} aria-label="Forma 首页">
      <BrandMark />
      <span className="brand-word">forma</span>
      <span className="brand-tag">studio</span>
    </Link>
  );
}

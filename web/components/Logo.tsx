import Link from "next/link";

export default function Logo({ href = "/" }: { href?: string }) {
  return (
    <Link href={href} className="group flex items-center gap-2.5">
      <svg width="26" height="26" viewBox="-20 -20 40 40" fill="none" className="transition-transform duration-700 group-hover:rotate-[60deg]">
        <circle r="18" stroke="#ffb454" strokeWidth="1.4" />
        {Array.from({ length: 6 }).map((_, i) => (
          <path key={i} transform={`rotate(${i * 60})`} d="M0 -17 L9 -9 L3 -1" stroke="#ffb454" strokeWidth="1.2" strokeLinejoin="round" />
        ))}
        <circle r="3" fill="#ffd9a0" />
      </svg>
      <span className="display text-[22px] text-white">
        Viral<span className="text-lens-gradient">Lens</span>
      </span>
    </Link>
  );
}

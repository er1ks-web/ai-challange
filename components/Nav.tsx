"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export default function Nav({ players }: { players: { id: number; name: string }[] }) {
  const path = usePathname();
  const links = [
    { href: "/", label: "Leaderboard" },
    ...players.map((p) => ({ href: `/p/${p.id}`, label: p.name })),
    { href: "/setup", label: "My setup" },
    { href: "/admin", label: "Admin" },
  ];
  return (
    <nav className="nav" aria-label="Main">
      {links.map((l) => (
        <Link key={l.href} href={l.href} className={path === l.href ? "active" : undefined}>
          {l.label}
        </Link>
      ))}
    </nav>
  );
}

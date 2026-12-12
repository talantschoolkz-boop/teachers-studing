"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

export default function NavLinks({ links }) {
  const path = usePathname();
  return (
    <nav className="nav">
      {links.map((l) => {
        const active = l.href === "/admin" ? path === "/admin" : path.startsWith(l.href);
        return (
          <Link key={l.href} href={l.href} className={active ? "active" : ""}>
            {l.label}
            {l.count ? <span className="count">{l.count}</span> : null}
          </Link>
        );
      })}
    </nav>
  );
}

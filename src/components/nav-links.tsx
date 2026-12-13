"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { navigation } from "@/lib/navigation";

export function NavLinks() {
  const pathname = usePathname();
  const panel = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    const menu = panel.current;
    if (!menu) return;
    menu.open = false;
    const dismiss = (event: Event) => {
      if (menu.open && !menu.contains(event.target as Node)) menu.open = false;
    };
    const escape = (event: KeyboardEvent) => {
      if (menu.open && event.key === "Escape") {
        menu.open = false;
        menu.querySelector("summary")?.focus();
      }
    };
    document.addEventListener("pointerdown", dismiss);
    document.addEventListener("focusin", dismiss);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", dismiss);
      document.removeEventListener("focusin", dismiss);
      document.removeEventListener("keydown", escape);
    };
  }, [pathname]);

  return (
    <nav aria-label="Primary" className="hidden items-center gap-9 text-[15px] font-semibold text-mute lg:flex">
      {navigation.map(({ href, label, children }) => children ? (
        <details key={href} ref={panel} className="service-menu relative">
          <summary className={children.some(item => item.href === pathname) ? "text-accentInk" : ""}>
            {label}
            <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true">
              <path d="m3 6 5 5 5-5" fill="none" stroke="currentColor" strokeWidth="1.6" />
            </svg>
          </summary>
          <div className="absolute -left-5 top-full w-60 rounded-2xl border border-line bg-surface p-2 shadow-lift">
            {children.map(item => (
              <Link key={item.href} href={item.href} aria-current={item.href === pathname ? "page" : undefined}
                onClick={() => { if (panel.current) panel.current.open = false; }}
                className="block rounded-xl px-4 py-3 hover:bg-bg focus-visible:bg-bg">
                {item.label}
              </Link>
            ))}
          </div>
        </details>
      ) : (
        <Link key={href} href={href} aria-current={href === pathname ? "page" : undefined}
          className="py-3 transition-colors hover:text-accentInk aria-[current=page]:text-accentInk">
          {label}
        </Link>
      ))}
    </nav>
  );
}

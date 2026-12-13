"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";

/** Enhance visible content only. Reconnect when navigating between pages. */
export function Motion() {
  const pathname = usePathname();

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const cleanups: Array<() => void> = [];

    const reveals = Array.from(document.querySelectorAll<HTMLElement>(".reveal"));
    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            entry.target.classList.add("in");
            io.unobserve(entry.target);
          }
        }
      },
      { threshold: 0.01, rootMargin: "0px 0px 32px 0px" },
    );
    reveals.forEach((el) => io.observe(el));
    cleanups.push(() => io.disconnect());

    if (window.matchMedia("(hover: hover) and (pointer: fine)").matches) {
      for (const el of Array.from(document.querySelectorAll<HTMLElement>(".magnetic"))) {
        const move = (event: MouseEvent) => {
          const r = el.getBoundingClientRect();
          const x = event.clientX - r.left - r.width / 2;
          const y = event.clientY - r.top - r.height / 2;
          el.style.transform = `translate(${x * 0.18}px, ${y * 0.22}px)`;
        };
        const leave = () => {
          el.style.transform = "";
        };
        el.addEventListener("mousemove", move);
        el.addEventListener("mouseleave", leave);
        cleanups.push(() => {
          el.removeEventListener("mousemove", move);
          el.removeEventListener("mouseleave", leave);
        });
      }

      const tilt = document.querySelector<HTMLElement>(".tilt");
      const scene = tilt?.parentElement;
      if (tilt && scene) {
        const move = (event: MouseEvent) => {
          const r = scene.getBoundingClientRect();
          const px = (event.clientX - r.left) / r.width - 0.5;
          const py = (event.clientY - r.top) / r.height - 0.5;
          tilt.style.transform = `rotateY(${(px * 7).toFixed(2)}deg) rotateX(${(-py * 7).toFixed(2)}deg)`;
        };
        const leave = () => {
          tilt.style.transform = "";
        };
        scene.addEventListener("mousemove", move);
        scene.addEventListener("mouseleave", leave);
        cleanups.push(() => {
          scene.removeEventListener("mousemove", move);
          scene.removeEventListener("mouseleave", leave);
        });
      }
    }

    return () => cleanups.forEach((fn) => fn());
  }, [pathname]);

  return null;
}

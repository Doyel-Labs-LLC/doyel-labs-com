"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";

// Only prepare entrances below the fold. Deep links and restored scroll positions
// should be readable immediately, including when JavaScript is unavailable.
function entrances() {
  if (!("IntersectionObserver" in window)) return;
  const elements = Array.from(document.querySelectorAll<HTMLElement>("main .reveal"));
  const inset = Math.min(165, Math.round(window.innerHeight * .18));
  const pending = elements.filter(el => el.getBoundingClientRect().top >= window.innerHeight - Math.min(75, inset));
  const observer = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      entry.target.classList.replace("waiting", "arrived");
      observer.unobserve(entry.target);
    }
  }, { rootMargin: `0px 0px -${inset}px 0px` });

  for (const el of pending) {
    el.classList.add("waiting");
    observer.observe(el);
  }
  return () => {
    observer.disconnect();
    for (const el of pending) el.classList.remove("waiting", "arrived");
  };
}

// The hero moves at a slightly different speed from its text. Stop scheduling
// frames as soon as it leaves the screen.
function landscape() {
  const view = document.querySelector<HTMLElement>(".studio-view");
  if (!view || !("IntersectionObserver" in window)) return;
  let frame = 0;
  const paint = () => {
    frame = 0;
    const { top, height } = view.getBoundingClientRect();
    if (!height) return;
    const progress = Math.min(1, Math.max(0, -top / height));
    view.style.setProperty("--drift", (progress * 4).toFixed(2) + "%");
  };
  const schedule = () => { if (!frame) frame = requestAnimationFrame(paint); };
  const stop = () => {
    window.removeEventListener("scroll", schedule);
    window.removeEventListener("resize", schedule);
    cancelAnimationFrame(frame);
    frame = 0;
  };
  const observer = new IntersectionObserver(([entry]) => {
    if (!entry.isIntersecting) return stop();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    schedule();
  });
  observer.observe(view);
  return () => {
    stop();
    observer.disconnect();
    view.style.removeProperty("--drift");
  };
}

// Measure the stationary frame, never the moving device inside it.
function pointerDepth(scene: HTMLElement) {
  let frame = 0;
  const reset = () => {
    cancelAnimationFrame(frame);
    frame = 0;
    scene.style.removeProperty("--aim-x");
    scene.style.removeProperty("--aim-y");
    scene.classList.remove("tracking");
  };
  const move = (event: PointerEvent) => {
    if (event.pointerType === "touch") return;
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => {
      frame = 0;
      const { left, top, width, height } = scene.getBoundingClientRect();
      if (!width || !height) return;
      const x = (event.clientX - left) / width * 2 - 1;
      const y = (event.clientY - top) / height * 2 - 1;
      if (Math.abs(x) > 1 || Math.abs(y) > 1) return reset();
      scene.style.setProperty("--aim-x", x.toFixed(3));
      scene.style.setProperty("--aim-y", y.toFixed(3));
      scene.classList.add("tracking");
    });
  };
  scene.addEventListener("pointermove", move);
  scene.addEventListener("pointerleave", reset);
  scene.addEventListener("pointercancel", reset);
  return () => {
    scene.removeEventListener("pointermove", move);
    scene.removeEventListener("pointerleave", reset);
    scene.removeEventListener("pointercancel", reset);
    reset();
  };
}

export function Motion() {
  const pathname = usePathname();

  useEffect(() => {
    const motion = window.matchMedia("(prefers-reduced-motion: no-preference)");
    const pointer = window.matchMedia("(hover: hover) and (pointer: fine)");
    let dispose: (() => void) | undefined;
    const connect = () => {
      dispose?.();
      if (!motion.matches) return;
      const cleanups = [entrances(), landscape()];
      if (pointer.matches) {
        document.querySelectorAll<HTMLElement>("main .prod-shot, main .tilt-scene").forEach(scene => {
          cleanups.push(pointerDepth(scene));
        });
      }
      dispose = () => cleanups.forEach(clean => clean?.());
    };

    connect();
    motion.addEventListener("change", connect);
    pointer.addEventListener("change", connect);
    return () => {
      motion.removeEventListener("change", connect);
      pointer.removeEventListener("change", connect);
      dispose?.();
    };
  }, [pathname]);

  return null;
}

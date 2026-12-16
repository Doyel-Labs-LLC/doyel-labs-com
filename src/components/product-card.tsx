import { ReplayChoice } from "./replay-choice";
import { products, type Product } from "@/lib/products";

export function ExternalArrow() {
  return (
    <svg aria-hidden="true" width="18" height="18" viewBox="0 0 20 20" fill="none">
      <path d="M4 16 16 4M5 4h11v11" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function ProductArt({ product }: { product: Product }) {
  const { img, alt, w, h, screens } = product;
  if (screens) {
    return (
      <div className="phone-fan" role="img" aria-label={alt}>
        {[screens[0], img, screens[1]].map((src) => (
          <div key={src} className="phone-shell">
            <img src={src} alt="" width={w} height={h} decoding="async" />
          </div>
        ))}
      </div>
    );
  }
  const desktop = product.key === "bai";
  return (
    <div className={desktop ? "device device--desktop" : "device device--laptop"} role="img" aria-label={alt}>
      <div className="device-display">
        <img src={img} alt="" width={w} height={h} decoding="async" />
      </div>
      <div className="device-base" />
      {desktop && (
        <div className="device-phone">
          <img src="/media/home/bai-practice.png" alt="" width={780} height={1688} decoding="async" />
        </div>
      )}
    </div>
  );
}

export function ProductCatalog() {
  return (
    <>
      <ReplayChoice />
      <div className="grid gap-y-12 md:grid-cols-2 md:gap-x-9 md:gap-y-16">
        {products.map((product) => <ProductCard key={product.key} p={product} />)}
      </div>
    </>
  );
}

function ProductCard({ p }: { p: Product }) {
  return (
    <a href={p.url} target="_blank" rel="noopener noreferrer" className="reveal product-entry group flex flex-col rounded-xl" aria-label={`Visit ${p.name} at ${new URL(p.url).hostname} (opens in a new tab)`}>
      <div className={`prod-shot prod-shot--${p.key}`}>
        <div className="device-stage">
          <ProductArt product={p} />
        </div>
      </div>
      <div className="mt-5 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <h3 className="font-display text-[clamp(26px,3vw,34px)] font-medium leading-tight tracking-tight group-hover:text-accentInk">{p.name}</h3>
        <span className="flex items-center gap-2 text-[14px] font-semibold text-accentInk">
          <span aria-hidden="true" className={`h-1.5 w-1.5 rounded-full ${p.status === "Early access" ? "bg-rise" : "bg-[#ac7325]"}`} />
          {p.status}
        </span>
      </div>
      <p className="mt-3 max-w-[52ch] text-[17px] leading-relaxed text-mute">{p.tagline}</p>
      <div className="mt-auto pt-5">
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-4">
          <span className="flex items-center gap-2 font-semibold text-accentInk group-hover:underline group-hover:underline-offset-4">
            {new URL(p.url).hostname}<ExternalArrow />
          </span>
          <span className="text-[14px] text-muted">{p.meta}</span>
        </div>
      </div>
    </a>
  );
}

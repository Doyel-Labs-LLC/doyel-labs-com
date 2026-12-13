import { Eyebrow, H2, Section } from "@/components/chrome";
import { ExternalArrow } from "@/components/product-card";
import { products, type Product } from "@/lib/products";

const updates: { key: Product["key"]; path: string; title: string }[] = [
  { key: "routewage", path: "/contact", title: "Request early access for your USPS routes" },
  { key: "doxiedrop", path: "/#levels", title: "Explore 50 levels across 14 destinations" },
  { key: "connectionloop", path: "/", title: "See the whole family’s week on one calendar" },
  { key: "bai", path: "/#inside", title: "Preview the trading chart and journal" },
];

export function LabUpdates() {
  return (
    <Section id="updates" className="reveal grid gap-8 border-y border-line2 py-12 md:grid-cols-[2fr_3fr] md:py-16">
      <div>
        <Eyebrow>Product updates</Eyebrow>
        <H2>From <em>the Lab.</em></H2>
      </div>
      <ul className="divide-y divide-line2">
        {updates.map(({ key, title, path }) => {
          const product = products.find(p => p.key === key)!;
          return (
            <li key={key} className="py-6 first:pt-0 last:pb-0">
              <a href={product.url + path} target="_blank" rel="noopener noreferrer"
                className="group flex items-center justify-between gap-5 hover:text-accentInk">
                <span>
                  <span className="mb-1 block text-sm font-semibold text-accentInk">{product.name}</span>
                  <span className="font-display text-[clamp(21px,2vw,26px)] leading-tight">{title}</span>
                  <span className="sr-only"> (opens in a new tab)</span>
                </span>
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-line2 text-accentInk transition-colors group-hover:bg-accentInk group-hover:text-white">
                  <ExternalArrow />
                </span>
              </a>
            </li>
          );
        })}
      </ul>
    </Section>
  );
}

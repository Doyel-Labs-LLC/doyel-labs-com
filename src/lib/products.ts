/** Product details and artwork for the homepage and client work page. */
export type Product = {
  key: "routewage" | "connectionloop" | "doxiedrop" | "bai";
  name: string;
  screens?: [string, string];
  status: "Early access" | "In testing";
  tagline: string;
  meta: string;
  url: string;
  img: string;
  w: number;
  h: number;
  alt: string;
};

export const products: Product[] = [
  {
    key: "doxiedrop",
    name: "Doxie Drop",
    screens: ["/media/home/willow-river.jpg", "/media/home/mavis.jpg"],
    status: "In testing",
    tagline: "Guide a dachshund through gaps in rising ledges. Collect bones, dodge cats and race the ceiling across 50 levels.",
    meta: "iPhone · Android",
    url: "https://doxiedrop.app",
    img: "/media/home/oak-park.jpg",
    w: 720,
    h: 1440,
    alt: "Doxie Drop gameplay in a riverside forest, a sunny park and a neighborhood at dusk",
  },
  {
    key: "routewage",
    name: "RouteWage",
    status: "Early access",
    tagline: "Check Service Contract Act wages, prepare pay runs and keep employee records for USPS routes. Payments stay with your bank.",
    meta: "Web · All 50 states",
    url: "https://routewage.com",
    img: "/media/home/routewage-payrun.webp",
    w: 1440,
    h: 900,
    alt: "RouteWage reviewing a sample pay run with separate holiday, overtime and benefit calculations",
  },
  {
    key: "connectionloop",
    name: "ConnectionLoop",
    screens: [
      "/media/captures/connectionloop/connectionloop-calendar-phone.png",
      "/media/captures/connectionloop/connectionloop-event-talk-phone.png",
    ],
    status: "In testing",
    tagline: "Share a calendar, grocery lists, photos and chats with your family or group. Only the people you invite can join.",
    meta: "iPhone · Android",
    url: "https://connectionloop.app",
    img: "/media/home/connectionloop.png",
    w: 780,
    h: 1688,
    alt: "ConnectionLoop family calendar, welcome screen and event chat",
  },
  {
    key: "bai",
    name: "BAI Desk",
    status: "In testing",
    tagline: "Automate trades through your broker using rules you set on your PC. Trading involves risk. BAI Desk does not provide investment advice.",
    meta: "Windows · U.S. only at launch",
    url: "https://baidesk.app",
    img: "/media/home/bai-desktop.png",
    w: 2880,
    h: 1800,
    alt: "BAI Desk home screen and a phone showing simulated holdings in practice mode",
  },
];

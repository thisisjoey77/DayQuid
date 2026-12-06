import type { Tag } from "./store";

const merchants = [
  {
    name: "Best Buy",
    palette: { color: "#FFEB35", bg: "#123981" },
    aliases: ["bestbuy"],
    description: /^best\s*buy(?:$|\.com(?=\s|$)|\s+[\s#-]*\d+\b)/,
  },
  {
    name: "Target",
    palette: { color: "#FFFFFF", bg: "#B3182B" },
    aliases: ["target.com"],
    description: /^target(?:$|\.com(?=\s|$)|\s+(?:t\s*[-#]?\s*|#\s*)?\d+\b)/,
  },
  {
    name: "Micro Center",
    palette: { color: "#FFFFFF", bg: "#24548A" },
    aliases: ["microcenter", "micro electronic", "micro electronics"],
    description: /^(?:micro\s*center(?:$|\.com(?=\s|$)|\s+#?\d+\b)|micro electronics?\s+\d{4,}\b)/,
  },
  {
    name: "Lime",
    palette: { color: "#1B2B00", bg: "#B8E838" },
    aliases: ["lime scooter", "lime scooters"],
    description: /^lime(?:$|\s*\*\s*(?:\d+\s+)?rides?\b|\s*\*.*\bli\.me\b)/,
  },
  {
    name: "MARTA",
    palette: { color: "#291700", bg: "#FFB74D" },
    aliases: ["metropolitan atlanta rapid transit authority"],
    description: /^(?:marta(?:$|[\s*]+(?:tap|breeze|mobile|transit|rail|bus|ticket|tvm)\b)|metropolitan atlanta rapid transit authority$)/,
  },
  {
    name: "Kura Revolving Sushi",
    palette: { color: "#FFFFFF", bg: "#84274C" },
    aliases: ["kura sushi", "kura revolving sushi bar"],
    description: /^(?:sq\s*\*\s*)?kura revolving sushi?(?=\s|$)/,
  },
];

const key = (value: string) => value.trim().toLowerCase().replace(/\s+/g, " ");

export function suggestImportPayee(description: string, payees: Tag[]) {
  const descriptor = key(description);
  const merchant = merchants.find((entry) => entry.description.test(descriptor));
  const canonical = merchant ? key(merchant.name) : "";
  const names = new Set(merchant ? [canonical, ...merchant.aliases] : [descriptor]);
  const matches = payees.filter((tag) => names.has(key(tag.name)));
  const activeMatches = matches.filter((tag) => !tag.archived);
  const group = canonical ? `merchant:${canonical}` : `description:${descriptor}`;

  if (activeMatches.length === 1) {
    return { group, payee: { id: activeMatches[0].id, text: "" } };
  }

  const canCreate = merchant && !matches.length && payees.length < 500;
  return { group, payee: canCreate ? { id: "", text: merchant.name } : { id: "", text: "" } };
}

export function merchantPalette(name: string) {
  const label = key(name);
  return merchants.find((merchant) => key(merchant.name) === label || merchant.aliases.includes(label))?.palette;
}

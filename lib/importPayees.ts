import type { Tag } from "./store";

const techDiningPanda = /^tech dining\s*[-:]\s*panda(?:$|\s+exp(?:r(?:e(?:ss?)?)?)?\b)/;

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
    description: /^target(?:$|\.com(?=$|[\s*#])|\s*(?:[*#]\s*|\s+t\s*[-#]?\s*|\s+)\d+\b)/,
  },
  {
    name: "CVS",
    palette: { color: "#FFFFFF", bg: "#B31A28" },
    aliases: ["cvs/pharmacy", "cvs pharmacy", "cvs.com"],
    description: /^cvs(?:$|\s*\/\s*pharmacy\b|\s+pharmacy\b|\.com(?=$|[\s*#])|\s*#?\s*\d+\b)/,
  },
  {
    name: "Trip.com",
    palette: { color: "#FFFFFF", bg: "#2356B5" },
    aliases: ["trip com", "tripcom"],
    description: /^trip\.com(?=$|[\s*#/-])/,
  },
  {
    name: "Amazon",
    palette: { color: "#FFCC81", bg: "#232F3E" },
    aliases: ["amazon.com", "amazon prime", "amazon marketplace", "amzn"],
    description: /^(?:amazon(?:$|\.com(?=$|[\s*#/])|\s+(?:prime|marketplace|mktpl|mktp|digital)\b)|amzn(?:\.com(?=$|[\s*#/])|\s+(?:mktp|mktpl|digital)\b))/,
  },
  {
    name: "Starbucks",
    palette: { color: "#FFFFFF", bg: "#006241" },
    aliases: ["starbucks coffee"],
    description: /^starbucks(?:$|\s*\*|\s*(?:#\s*)?\d+\b|\s+(?:store|coffee)\b|\.com(?=$|[\s*#]))/,
  },
  {
    name: "Chick-fil-A",
    palette: { color: "#FFFFFF", bg: "#A6192E" },
    aliases: ["chick fil a", "chick fila", "chickfila"],
    description: /^chick[ -]*fil[ -]*a(?=$|[\s*#])/,
  },
  {
    name: "Panda Express",
    palette: { color: "#FFFFFF", bg: "#AB2529" },
    aliases: ["panda express at georgia tech"],
    description: /^panda express(?=$|[\s*#-])/,
  },
  {
    name: "Blue Donkey",
    palette: { color: "#FFFFFF", bg: "#205991" },
    aliases: ["blue donkey coffee", "sideways cafe", "sideways café", "sideways cafe by blue donkey", "sideways cafe -by blue donkey", "gt blue donkey"],
    description: /^(?:(?:gt\s+|tech dining\s*[-:]\s*)?blue donkey|sideways caf[eé])(?=$|[\s*#-])/,
  },
  {
    name: "Tin Drum",
    palette: { color: "#231500", bg: "#FFC14F" },
    aliases: ["tin drum asian kitchen", "tin drum asia cafe", "tin drum ga tech"],
    description: /^tin drum(?=$|[\s*#-])/,
  },
  {
    name: "Vending",
    palette: { color: "#FFFFFF", bg: "#374B59" },
    aliases: ["campus vending", "gt vending", "georgia tech vending"],
    description: /^(?:vending|(?:gt|ga tech|georgia tech|campus) vending|coca[ -]cola south metro a atlanta ga(?: \d{1,2}\/\d{1,2}(?:\/\d{2,4})?)?)$/,
  },
  // Georgia Tech dining locations: https://dining.gatech.edu/dining-locations/
  {
    name: "Kaldi’s Coffee",
    palette: { color: "#FFFFFF", bg: "#5A392D" },
    aliases: ["kaldi's coffee", "kaldis coffee", "kaldi's coffee @ tech square"],
    description: /^kaldi['’]?s coffee(?=$|[\s*#-])/,
  },
  {
    name: "Dancing Goats",
    palette: { color: "#FFFFFF", bg: "#385E53" },
    aliases: ["dancing goats coffee"],
    description: /^dancing goats(?=$|[\s*#-])/,
  },
  {
    name: "Dunkin’",
    palette: { color: "#FFFFFF", bg: "#A42B62" },
    aliases: ["dunkin'", "dunkin", "dunkin donuts", "dunkin' donuts"],
    description: /^dunkin['’]?(?=$|[\s*#-])/,
  },
  {
    name: "Jimmy John’s",
    palette: { color: "#FFFFFF", bg: "#313131" },
    aliases: ["jimmy john's", "jimmy johns"],
    description: /^jimmy john['’]?s(?=$|[\s*#-])/,
  },
  {
    name: "Twisted Taco",
    palette: { color: "#FFFFFF", bg: "#415926" },
    aliases: [],
    description: /^twisted taco(?=$|[\s*#-])/,
  },
  {
    name: "Moe’s Southwest Grill",
    palette: { color: "#FFFFFF", bg: "#67366D" },
    aliases: ["moe's southwest grill", "moes southwest grill", "moe's midtown", "moe's midtown at georgia tech"],
    description: /^moe['’]?s (?:southwest grill|midtown)(?=$|[\s*#-])/,
  },
  {
    name: "Ray’s Pizza",
    palette: { color: "#FFFFFF", bg: "#9A3023" },
    aliases: ["ray's pizza", "rays pizza"],
    description: /^ray['’]?s pizza(?=$|[\s*#-])/,
  },
  {
    name: "Tech Square Tavern",
    palette: { color: "#FFFFFF", bg: "#3F4D65" },
    aliases: [],
    description: /^tech square tavern(?=$|[\s*#-])/,
  },
  {
    name: "Boho Taco",
    palette: { color: "#FFFFFF", bg: "#586133" },
    aliases: [],
    description: /^boho taco(?=$|[\s*#-])/,
  },
  {
    name: "Sankranti",
    palette: { color: "#FFFFFF", bg: "#8B421F" },
    aliases: [],
    description: /^sankranti(?=$|[\s*#-])/,
  },
  // Campus services: https://campusservices.gatech.edu/
  {
    name: "BuzzCard",
    palette: { color: "#202C42", bg: "#E2CB95" },
    aliases: ["gt buzzcard", "ga tech buzzcard", "georgia tech buzzcard", "buzz card"],
    description: /^(?:(?:gt|ga tech|georgia tech)\s+)?buzz\s*card(?=$|[\s*#-])/,
  },
  {
    name: "Georgia Tech Parking",
    palette: { color: "#FFFFFF", bg: "#335B68" },
    aliases: ["gt parking", "ga tech parking", "georgia tech parking and transportation", "georgia tech pts"],
    description: /^(?:gt|ga tech|georgia tech)\s+(?:parking|pts)(?=$|[\s*#-])/,
  },
  {
    name: "Georgia Tech Bookstore",
    palette: { color: "#FFFFFF", bg: "#3C604F" },
    aliases: ["gt bookstore", "ga tech bookstore", "barnes & noble at georgia tech", "barnes and noble at georgia tech"],
    description: /^(?:(?:gt|ga tech|georgia tech)\s+bookstore|barnes\s*(?:&|and)\s*noble\s+(?:at\s+)?(?:ga tech|georgia tech))(?=$|[\s*#-])/,
  },
  {
    name: "Georgia Tech Bursar",
    palette: { color: "#FFFFFF", bg: "#384565" },
    aliases: ["gt bursar", "ga tech bursar"],
    description: /^(?:gt|ga tech|georgia tech)\s+bursar(?=$|[\s*#'-])/,
  },
  {
    name: "Burdell’s",
    palette: { color: "#262015", bg: "#E2CB95" },
    aliases: ["burdell's", "burdells", "burdell's at georgia tech"],
    description: /^burdell['’]?s(?=$|[\s*#-])/,
  },
  {
    name: "Georgia Tech Hotel",
    palette: { color: "#FFFFFF", bg: "#40536C" },
    aliases: ["gt hotel", "ga tech hotel", "georgia tech hotel & conference center"],
    description: /^(?:gt|ga tech|georgia tech)\s+hotel(?=$|[\s*#-])/,
  },
  {
    name: "Georgia Tech Stadium",
    palette: { color: "#231E12", bg: "#D8BC80" },
    aliases: ["gt stadium", "ga tech stadium"],
    description: /^(?:gt|ga tech|georgia tech)\s+stadiu(?:m)?(?=$|[\s*#-])/,
  },
  {
    name: "Georgia Tech Concessions",
    palette: { color: "#FFFFFF", bg: "#66502D" },
    aliases: ["gt concessions", "ga tech concessions"],
    description: /^(?:gt|ga tech|georgia tech)\s+concessions?(?=$|[\s*#-])/,
  },
  {
    name: "Tech Dining",
    palette: { color: "#202C42", bg: "#D9BF83" },
    aliases: ["georgia tech dining", "ga tech dining", "gt dining"],
    description: /^(?:tech dining|(?:gt|ga tech|georgia tech) dining)(?=$|[\s*#-])/,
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
    description: /^lime(?:$|\s*\*\s*(?:(?:\d+\s+)?rides?\b|\d+[a-z]{4}\b)|\s*\*.*\bli\.me\b)/,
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

function withoutProcessor(descriptor: string) {
  return descriptor.replace(/^(?:(?:sq|tst|sp)\s*\*\s*|pos debit\s+|debit card purchase\s+)+/, "");
}

// Chase can classify this specific debit-card purchase as MISC_DEBIT.
export function isTechDiningPandaPurchase(description: string) {
  return techDiningPanda.test(withoutProcessor(key(description)));
}

function findMerchant(descriptor: string) {
  const merchantDescriptor = withoutProcessor(descriptor);
  const diningVenue = techDiningPanda.test(merchantDescriptor) ? "panda express" :
    /^tech dining\s*[-:]\s*(.+)$/.exec(merchantDescriptor)?.[1];
  return merchants.find((entry) => entry.description.test(merchantDescriptor) ||
    (diningVenue && entry.description.test(diningVenue)));
}

export function suggestImportPayee(description: string, payees: Tag[]) {
  const descriptor = key(description);
  const merchant = findMerchant(descriptor);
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

export function cleanupPayeeTarget(name: string, payees: Tag[]) {
  const descriptor = key(name);
  const merchant = findMerchant(descriptor);
  if (!merchant || descriptor === key(merchant.name) || merchant.aliases.includes(descriptor)) return null;
  // A similar name alone is not enough to merge an existing label.
  if (withoutProcessor(descriptor) === descriptor && !/[*#/]|\b\d{2,}\b/.test(descriptor)) return null;

  const names = new Set([key(merchant.name), ...merchant.aliases]);
  const existing = payees.filter((payee) => names.has(key(payee.name)));
  const active = existing.filter((payee) => !payee.archived);
  if (active.length > 1 || (!active.length && existing.length)) return null;
  return { name: merchant.name, payee: active[0] };
}

export function merchantPalette(name: string) {
  const label = key(name);
  return merchants.find((merchant) => key(merchant.name) === label || merchant.aliases.includes(label))?.palette;
}

import { createHash, randomInt } from "node:crypto";
import dns from "node:dns";

// api.pcrdfans.com は IPv6 経由だと code 601 を返すため IPv4 を優先する
dns.setDefaultResultOrder("ipv4first");

const ENDPOINT = "https://api.pcrdfans.com/x/v1/search";
const REGIONS = { all: 1, cn: 2, tw: 3, jp: 4, global: 5 } as const;
type RegionName = keyof typeof REGIONS;

const hex = (s: string) => Buffer.from(s, "hex");
const H1 = hex(
  "010404770502040e00010f707770000e72770774740e77077570037275730e72" +
    "36".repeat(32),
);
const H2 = hex(
  "6b6e6e1d6f686e646a6b651a1d1a6a64181d6d1e1e641d6d1f1a69181f196418" +
    "5c".repeat(32),
);
const T1 = Buffer.from("12566690671543B46BC9F74D39582E54");
const T2 = Buffer.from("5D60EFA990727AE5500CAB2CF9BB5F6F");
const TABLES = [
  "巴噼叮噜啰铃拉唎啵切咧啪嘭哔卟蹦",
  "啪巴拉铃切噜哔啵啰卟唎嘭叮噼蹦咧",
  "唎啪噼嘭蹦哔拉咧啵卟啰噜巴铃切叮",
  "拉卟噼咧唎叮噜巴切嘭啪哔蹦铃啵啰",
];

export function sign(text: string, nonce: string): string {
  const toHash = Buffer.from(text + nonce, "utf8");
  let d = createHash("sha256")
    .update(Buffer.concat([H1, toHash, T1]))
    .digest();
  d = createHash("sha256").update(Buffer.concat([H2, d])).digest();
  const b64 = Buffer.concat([Buffer.from(d.toString("base64")), T2]);

  const s = [0x6295c58d, 0x62b82175, 0x07bb0142, 0x6c62272e];
  for (const bs of b64) {
    const t = bs ^ s[0];
    const t2 = s[1];
    s[0] = Math.imul(315, t) >>> 0;
    s[1] = (Math.imul(315, t2) + (s[0] >>> 16)) >>> 0;
    s[2] = (Math.imul(315, s[2]) + (s[1] >>> 16) + (t << 24)) >>> 0;
    s[3] = (Math.imul(315, s[3]) + (s[2] >>> 16) + (t2 << 24)) >>> 0;
  }

  const t =
    (s[2] & 1 ? s[0] | (s[1] << 8) : s[2] | (s[3] << 8)) >>> 0;
  const offset = t >>> 2;
  const table = TABLES[offset % 3];

  let tb = 0;
  let i = 0;
  const idxs: number[] = [];
  for (const x of Buffer.concat([toHash, T1])) {
    if (i === 0) tb = 0;
    tb = (tb << 1) | (x & 1);
    const idx = (x & 0xfe) - 1;
    if (++i === 4) {
      i = 0;
      idxs.push(((tb || idx) + offset) % 16);
    } else {
      idxs.push((idx + offset) % 16);
    }
  }

  const n = idxs.length;
  const step = Math.floor(n / 29);
  const res: string[] = Array(29);
  for (let k = 0; k < 15; k++) {
    res[k] = table[idxs[(step * k) % n]];
    res[28 - k] = table[idxs[(n - 1 - step * k) % n]];
  }
  return "切噜~" + res.join("");
}

export type SearchResponse = {
  code: number;
  message: string;
  data?: { result: unknown[] };
};

export async function search(
  def: number[],
  region: RegionName = "all",
  page = 1,
): Promise<SearchResponse> {
  const nonce = Array.from(
    { length: 16 },
    () => "0123456789abcdefghijklmnopqrstuvwxyz"[randomInt(36)],
  ).join("");
  const payload = {
    def,
    language: 1,
    nonce,
    page,
    region: REGIONS[region],
    sort: 1,
    ts: Math.floor(Date.now() / 1000),
  };
  const body = JSON.stringify({
    _sign: sign(JSON.stringify(payload), nonce),
    ...payload,
  });
  const res = await fetch(ENDPOINT, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: "" },
    body,
  });
  return (await res.json()) as SearchResponse;
}

function parseArgs(argv: string[]): Record<string, string> {
  const args: Record<string, string> = {};
  for (let i = 0; i < argv.length; i += 2) {
    args[argv[i].replace(/^--/, "")] = argv[i + 1] ?? "";
  }
  return args;
}

const args = parseArgs(process.argv.slice(2).filter((a) => a !== "--"));
const def = (args.def ?? "")
  .split(",")
  .filter(Boolean)
  .map(Number);
const region = (args.region ?? "all") as RegionName;

if (
  def.length === 0 ||
  def.some(Number.isNaN) ||
  !(region in REGIONS)
) {
  console.error(
    "usage: pnpm query -- --def 112601,100201 [--region all|cn|tw|jp|global] [--page 1]",
  );
  process.exit(1);
}

const res = await search(def, region, Number(args.page ?? 1));
if (res.code !== 0) {
  console.error(`API error: code ${res.code} ${res.message}`);
  process.exit(1);
}
console.log(JSON.stringify(res.data?.result ?? [], null, 2));

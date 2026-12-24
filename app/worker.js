const hex = (s) => Uint8Array.from(s.match(/../g).map((h) => parseInt(h, 16)));
const ascii = (s) => new TextEncoder().encode(s);
const H1 = hex(
  "010404770502040e00010f707770000e72770774740e77077570037275730e72" +
    "36".repeat(32),
);
const H2 = hex(
  "6b6e6e1d6f686e646a6b651a1d1a6a64181d6d1e1e641d6d1f1a69181f196418" +
    "5c".repeat(32),
);
const T1 = ascii("12566690671543B46BC9F74D39582E54");
const T2 = ascii("5D60EFA990727AE5500CAB2CF9BB5F6F");
const TABLES = [
  "巴噼叮噜啰铃拉唎啵切咧啪嘭哔卟蹦",
  "啪巴拉铃切噜哔啵啰卟唎嘭叮噼蹦咧",
  "唎啪噼嘭蹦哔拉咧啵卟啰噜巴铃切叮",
  "拉卟噼咧唎叮噜巴切嘭啪哔蹦铃啵啰",
];

function concat(...arrays) {
  const out = new Uint8Array(arrays.reduce((a, b) => a + b.length, 0));
  let off = 0;
  for (const a of arrays) {
    out.set(a, off);
    off += a.length;
  }
  return out;
}

async function sha256(data) {
  return new Uint8Array(await crypto.subtle.digest("SHA-256", data));
}

async function sign(text, nonce) {
  const toHash = ascii(text + nonce);
  const d = await sha256(concat(H2, await sha256(concat(H1, toHash, T1))));
  const b64 = concat(ascii(btoa(String.fromCharCode(...d))), T2);
  const s = [0x6295c58d, 0x62b82175, 0x07bb0142, 0x6c62272e];
  for (const bs of b64) {
    const t = bs ^ s[0];
    const t2 = s[1];
    s[0] = Math.imul(315, t) >>> 0;
    s[1] = (Math.imul(315, t2) + (s[0] >>> 16)) >>> 0;
    s[2] = (Math.imul(315, s[2]) + (s[1] >>> 16) + (t << 24)) >>> 0;
    s[3] = (Math.imul(315, s[3]) + (s[2] >>> 16) + (t2 << 24)) >>> 0;
  }
  const t = (s[2] & 1 ? s[0] | (s[1] << 8) : s[2] | (s[3] << 8)) >>> 0;
  const offset = t >>> 2;
  const table = TABLES[offset % 3];
  let tb = 0;
  let i = 0;
  const idxs = [];
  for (const x of concat(toHash, T1)) {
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
  const res = Array(29);
  for (let k = 0; k < 15; k++) {
    res[k] = table[idxs[(step * k) % n]];
    res[28 - k] = table[idxs[(n - 1 - step * k) % n]];
  }
  return "切噜~" + res.join("");
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/api/search") {
      const def = (url.searchParams.get("def") ?? "")
        .split(",")
        .filter(Boolean)
        .map(Number);
      if (def.length === 0) {
        return Response.json({ error: "def required" }, { status: 400 });
      }
      const nonce = Array.from(
        { length: 16 },
        () => "0123456789abcdefghijklmnopqrstuvwxyz"[Math.floor(Math.random() * 36)],
      ).join("");
      const payload = {
        def,
        language: 1,
        nonce,
        page: 1,
        region: 1,
        sort: 1,
        ts: Math.floor(Date.now() / 1000),
      };
      const body = JSON.stringify({
        _sign: await sign(JSON.stringify(payload), nonce),
        ...payload,
      });
      const res = await fetch("https://api.pcrdfans.com/x/v1/search", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: "" },
        body,
      });
      const text = await res.text();
      return new Response(text, {
        status: res.status,
        headers: { "Content-Type": "application/json" },
      });
    }
    return env.ASSETS.fetch(request);
  },
};

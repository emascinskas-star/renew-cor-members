// Weekly job: downloads the Renew Europe list from the CoR members portal and maintains
//   members.json  – people (names, country, role, title, commissions; no contact details),
//                   quarterly history, change log, optional party names
//   parties.json  – optional, filled in by hand: who belongs to which party (new members are added as empty lines)
import { readFile, writeFile } from "node:fs/promises";

const SOURCE = process.env.SOURCE_URL || "https://memberspage.cor.europa.eu/api/vademecums/2022426";
const NOW = process.env.FAKE_NOW ? new Date(process.env.FAKE_NOW) : new Date();
const today = NOW.toISOString().slice(0, 10);
const quarter = "Q" + (Math.floor(NOW.getUTCMonth() / 3) + 1) + " " + NOW.getUTCFullYear();

async function readJSON(file, fallback) { try { return JSON.parse(await readFile(file, "utf8")); } catch { return fallback; } }

/* ---------- 1. download ---------- */
const res = await fetch(SOURCE, { headers: { accept: "application/json" } });
if (!res.ok) throw new Error("CoR portal answered HTTP " + res.status);
const j = await res.json();
if (!j.bodyFunctions || !/renew|^RE$/i.test((j.name || "") + " " + (j.abbreviation || ""))) throw new Error("Unexpected data format");

const members = [];
for (const sec of j.bodyFunctions) {
  const label = String(sec.label || "");
  const role = /alternate/i.test(label) ? "A" : /president|chair/i.test(label) ? "P" : "M";
  for (const p of sec.data || []) {
    const c = p.country && p.country.code; if (!c) continue;
    if (p.group && p.group.toDate && Date.parse(p.group.toDate) < NOW) continue;
    const cms = (p.bodies || []).map(b => String(b.abbreviation || "")).filter(a => /^[A-Z]+-[IVX]+$/.test(a)).map(a => a.replace(/-[IVX]+$/, ""));
    members.push([p.personId, p.lastName, p.firstName, c, role, String(p.mandate?.data?.from?.data || "").slice(0, 10), p.title || "", cms]);
  }
}
if (members.length < 20) throw new Error("Only " + members.length + " people found – keeping the previous file");

/* ---------- 2. compare with the previous file ---------- */
const old = await readJSON("members.json", {});
const oldRows = Array.isArray(old.members) ? old.members : [];
if (oldRows.length >= 20 && members.length < oldRows.length * 0.7)
  throw new Error("List shrank from " + oldRows.length + " to " + members.length + " people – looks like a bad read, keeping the previous file");

const same = JSON.stringify(old.members) === JSON.stringify(members);
let history = Array.isArray(old.history) ? old.history : [];
let changes = Array.isArray(old.changes) ? old.changes : [];

// change log (skipped on the very first run, which only sets the baseline)
if (oldRows.length && history.length) {
  const oldById = new Map(oldRows.map(r => [r[0], r]));
  const newById = new Map(members.map(r => [r[0], r]));
  const fresh = [];
  for (const r of members) if (!oldById.has(r[0])) fresh.push({ d: today, t: "in", id: r[0], n: r[2] + " " + r[1], c: r[3], r: r[4] });
  for (const r of oldRows) if (!newById.has(r[0])) fresh.push({ d: today, t: "out", id: r[0], n: r[2] + " " + r[1], c: r[3], r: r[4] });
  changes = fresh.concat(changes).slice(0, 300);
}

/* ---------- 3. quarterly history ---------- */
const count = rows => ({ m: rows.filter(r => r[4] !== "A").length, a: rows.filter(r => r[4] === "A").length });
const byCountry = rows => { const o = {}; for (const r of rows) { (o[r[3]] = o[r[3]] || [0, 0])[r[4] === "A" ? 1 : 0]++; } return o; };
if (!history.some(h => h.q === quarter)) {
  history.push({ d: today, q: quarter, ...count(members), bc: byCountry(members) });
}

/* ---------- 4. optional party names (filled in by hand in parties.json) ---------- */
const parties = await readJSON("parties.json", {});
let partiesChanged = false;
for (const r of members) {
  const k = String(r[0]);
  if (!parties[k]) { parties[k] = { name: r[2] + " " + r[1], party: "" }; partiesChanged = true; }
}
const partyMap = {};
for (const [k, v] of Object.entries(parties)) if (v && v.party && String(v.party).trim()) partyMap[k] = String(v.party).trim();

/* ---------- 5. write ---------- */
const out = { updated: same && old.updated ? old.updated : NOW.toISOString(), checked: NOW.toISOString(), members, history, changes, parties: partyMap };
await writeFile("members.json", JSON.stringify(out) + "\n");
if (partiesChanged) await writeFile("parties.json", JSON.stringify(parties, null, 1) + "\n");
console.log((same ? "No change" : "Updated") + " (" + members.length + " people) · history points: " + history.length + " · changes logged: " + changes.length);

// Downloads the Renew Europe list from the CoR members portal and writes members.json
// (names, country, role, title, commissions only – no contact details).
import { readFile, writeFile } from "node:fs/promises";
const SOURCE = process.env.SOURCE_URL || "https://memberspage.cor.europa.eu/api/vademecums/2022426";
const res = await fetch(SOURCE, { headers: { accept: "application/json" } });
if (!res.ok) throw new Error("CoR portal answered HTTP " + res.status);
const j = await res.json();
if (!j.bodyFunctions || !/renew|^RE$/i.test((j.name || "") + " " + (j.abbreviation || ""))) throw new Error("Unexpected data format");
const now = Date.now(), members = [];
for (const sec of j.bodyFunctions) {
  const label = String(sec.label || "");
  const role = /alternate/i.test(label) ? "A" : /president|chair/i.test(label) ? "P" : "M";
  for (const p of sec.data || []) {
    const c = p.country && p.country.code; if (!c) continue;
    if (p.group && p.group.toDate && Date.parse(p.group.toDate) < now) continue;
    const cms = (p.bodies || []).map(b => String(b.abbreviation || "")).filter(a => /^[A-Z]+-[IVX]+$/.test(a)).map(a => a.replace(/-[IVX]+$/, ""));
    members.push([p.personId, p.lastName, p.firstName, c, role, String(p.mandate?.data?.from?.data || "").slice(0, 10), p.title || "", cms]);
  }
}
if (members.length < 20) throw new Error("Only " + members.length + " people found – keeping the previous file");
let old = {}; try { old = JSON.parse(await readFile("members.json", "utf8")); } catch {}
if (JSON.stringify(old.members) === JSON.stringify(members)) { console.log("No change (" + members.length + " people)"); process.exit(0); }
await writeFile("members.json", JSON.stringify({ updated: new Date().toISOString(), members }) + "\n");
console.log("Wrote " + members.length + " people");

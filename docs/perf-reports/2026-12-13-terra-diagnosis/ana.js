// Summarise a .cpuprofile: busy stretches over N ms and the functions inside. node ana.js <file.cpuprofile> [minMs]
const prof = JSON.parse(require("fs").readFileSync(process.argv[2])); const minMs = +(process.argv[3] || 300);
const nodes = new Map(); for (const n of prof.nodes) nodes.set(n.id, n);
const parent = new Map(); for (const n of prof.nodes) for (const c of (n.children || [])) parent.set(c, n.id);
const label = (n) => `${n.callFrame.functionName || '(anon)'}:${n.callFrame.lineNumber + 1}`;
const stack = (id) => { const s = []; while (id) { const n = nodes.get(id); s.push(label(n)); id = parent.get(id); } return s; };
let t = prof.startTime; const samples = prof.samples.map((id, i) => { t += prof.timeDeltas[i]; return { id, t }; });
const isIdle = (id) => /^\((idle|program|garbage collector)\)/.test(nodes.get(id).callFrame.functionName) && nodes.get(id).callFrame.functionName !== '(garbage collector)';
// find busy runs (consecutive non-idle samples, gaps < 5ms)
const runs = []; let cur = null;
for (const s of samples) { const idle = nodes.get(s.id).callFrame.functionName === '(idle)';
  if (!idle) { if (cur && s.t - cur.end < 5000) { cur.end = s.t; cur.s.push(s); } else { cur = { start: s.t, end: s.t, s: [s] }; runs.push(cur); } } }
const big = runs.filter(r => (r.end - r.start) / 1000 > minMs);
for (const r of big) { const self = {}, incl = {};
  for (const s of r.s) { const st = stack(s.id); self[st[0]] = (self[st[0]] || 0) + 1; for (const f of new Set(st)) incl[f] = (incl[f] || 0) + 1; }
  const n = r.s.length; console.log(`\n=== busy ${((r.end - r.start) / 1000).toFixed(0)} ms at +${((r.start - prof.startTime) / 1000).toFixed(0)} ms, ${n} samples`);
  console.log(' self:', Object.entries(self).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([k, v]) => `${k} ${(100 * v / n).toFixed(0)}%`).join(' | '));
  console.log(' incl:', Object.entries(incl).sort((a, b) => b[1] - a[1]).slice(0, 14).map(([k, v]) => `${k} ${(100 * v / n).toFixed(0)}%`).join(' | '));
}

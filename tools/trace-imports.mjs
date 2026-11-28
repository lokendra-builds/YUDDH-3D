// Prints every JS module reachable from js/boot.js (follows static + dynamic imports and the importmap).
import fs from 'fs'; import path from 'path';
const root=process.argv[2]; const map={'three':'vendor/three.module.js'}; const pref={'three/addons/':'vendor/addons/'};
const seen=new Set(); const q=['js/boot.js'];
const res=(from,s)=>{ if(map[s]) return map[s]; for(const p in pref) if(s.startsWith(p)) return pref[p]+s.slice(p.length); if(s.startsWith('.')) return path.normalize(path.join(path.dirname(from),s)); return null; };
while(q.length){ const f=q.pop(); if(seen.has(f)) continue; seen.add(f);
  const src=fs.readFileSync(path.join(root,f),'utf8');
  for(const m of src.matchAll(/(?:import|export)\s[^'"]*?from\s*['"]([^'"]+)['"]|import\s*\(\s*['"]([^'"]+)['"]\s*\)|import\s+['"]([^'"]+)['"]/g)){ const r=res(f,m[1]||m[2]||m[3]); if(r) q.push(r); } }
console.log([...seen].sort().join('\n'));

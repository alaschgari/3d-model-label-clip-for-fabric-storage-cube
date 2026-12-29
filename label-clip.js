// Probestück: 3 Klemmen für 3 / 4 / 5 mm Wandstärke. Aufruf: node probe.js
const fs = require('fs'), zlib = require('zlib');
const T = 1.6, H = 22, W = 8, NOSE = 1.0;

function profile(g, n) {
  const G = g + 0.2; // Innenmaß; Öffnung an der Rastnase = g - 0.8
  const p = [[0,0],[T,0],[T+NOSE,1],[T+NOSE,3.5],[T,4.5],[T,H-T-0.6],[T+0.6,H-T],[T+G-0.6,H-T],
    [T+G,H-T-0.6],[T+G,0.8],[T+G+0.8,0],[2*T+G,0],[2*T+G,H-1.2],[2*T+G-1.2,H],[1.2,H],[0,H-1.2]];
  for (let i = n - 1; i >= 0; i--) { const y = 6 + i*3; p.push([0,y+1.5],[-0.8,y+0.75],[0,y]); }
  return p;
}
const cross = (a,b,c) => (b[0]-a[0])*(c[1]-a[1]) - (b[1]-a[1])*(c[0]-a[0]);
const area = p => p.reduce((s,a,i) => { const b = p[(i+1)%p.length]; return s + a[0]*b[1] - b[0]*a[1]; }, 0) / 2;
function earclip(p) {
  const idx = p.map((_,i) => i), out = [];
  while (idx.length > 3) {
    let k = idx.findIndex((b,i) => {
      const a = idx[(i+idx.length-1)%idx.length], c = idx[(i+1)%idx.length];
      if (cross(p[a],p[b],p[c]) <= 1e-9) return false;
      return !idx.some(q => q!==a && q!==b && q!==c &&
        cross(p[a],p[b],p[q]) >= -1e-9 && cross(p[b],p[c],p[q]) >= -1e-9 && cross(p[c],p[a],p[q]) >= -1e-9);
    });
    if (k < 0) throw new Error('Triangulation fehlgeschlagen');
    out.push([idx[(k+idx.length-1)%idx.length], idx[k], idx[(k+1)%idx.length]]); idx.splice(k,1);
  }
  out.push(idx); return out;
}
// Label-Clip 3 mm, bündig 16 mm: Schild 1,2 mm, Zunge 1,2 mm, Rastnase 0,6 mm
const HC = 16, TB = 1.2, N = 0.6, L = 74, G = 3.2, X0 = TB+G, X1 = X0+1.2;
const A = [[X0,0.8],[X0+0.8,0],[X1,0],[X1,HC],[X0,HC],[X0,HC-T-0.6]]; // Schild
const B = [[0,0],[TB,0],[TB,1-N],[TB+N,1],[TB+N,3.5],[TB,3.5+N],[TB,HC-T-0.6],[TB+0.6,HC-T],[X0-0.6,HC-T],[X0,HC-T-0.6],[X0,HC],[1.2,HC],[0,HC-1.2]]; // Zunge
const TW = 4, U = [0,TW,L-TW,L], tongue = [true,false,true]; // je eine Zunge am linken und rechten Ende
const v = [], f = [], ids = new Map();
const id = (p,u) => { const q = [u, p[0], HC-p[1]], k = q.join(); if (!ids.has(k)) { ids.set(k, v.length); v.push(q); } return ids.get(k); };
const shared = (a,b) => (a[0]===X0 && b[0]===X0 && Math.min(a[1],b[1]) >= HC-T-0.6-1e-9) || false;
const walls = (P,u0,u1,skip) => P.forEach((a,i) => { const b = P[(i+1)%P.length]; if (skip && shared(a,b)) return;
  f.push([id(a,u0),id(b,u0),id(b,u1)], [id(a,u0),id(b,u1),id(a,u1)]); });
const cap = (P,u,front) => { for (const [a,b,c] of earclip(P)) { const t = [id(P[a],u),id(P[b],u),id(P[c],u)]; f.push(front ? t : t.reverse()); } };
tongue.forEach((on,i) => { const [u0,u1] = [U[i],U[i+1]];
  walls(A,u0,u1,on); if (on) { for (const Q of [B]) { walls(Q,u0,u1,true); cap(Q,u0,false); cap(Q,u1,true); } } });
cap(A,0,false); cap(A,L,true);
const signed = f.reduce((s,t) => { const [a,b,c] = t.map(i=>v[i]); return s + a[0]*(b[1]*c[2]-b[2]*c[1]) - a[1]*(b[0]*c[2]-b[2]*c[0]) + a[2]*(b[0]*c[1]-b[1]*c[0]); }, 0);
if (signed < 0) f.forEach(t => t.reverse());
const parts = [{ name: 'Label-Clip 3 mm', f, v: v.map(([a,b,c]) => [a+128-L/2, b+128-X1/2, c]) }];
// Prüfung: jede Kante genau einmal je Richtung, Volumen positiv
for (const m of parts) {
  const e = new Map(); let vol = 0;
  for (const t of m.f) {
    for (let i = 0; i < 3; i++) { const k = t[i]+'>'+t[(i+1)%3]; e.set(k,(e.get(k)||0)+1); }
    const [a,b,c] = t.map(i => m.v[i]);
    vol += (a[0]*(b[1]*c[2]-b[2]*c[1]) - a[1]*(b[0]*c[2]-b[2]*c[0]) + a[2]*(b[0]*c[1]-b[1]*c[0]))/6;
  }
  for (const [k,c] of e) if (c !== 1 || e.get(k.split('>').reverse().join('>')) !== 1) throw new Error('Netz nicht dicht: '+m.name);
  console.log(m.name, 'dicht, Volumen', (vol/1000).toFixed(2), 'cm³');
}

// ---- 3MF (ZIP ohne Kompression) ----
const crcT = Array.from({length:256}, (_,n) => { for (let k=0;k<8;k++) n = n&1 ? 0xedb88320 ^ (n>>>1) : n>>>1; return n>>>0; });
const crc = b => { let c = ~0; for (const x of b) c = crcT[(c^x)&255] ^ (c>>>8); return (~c)>>>0; };
function zip(files) {
  const loc = [], cen = []; let off = 0;
  for (const [name, str] of files) {
    const d = Buffer.from(str), nm = Buffer.from(name), h = Buffer.alloc(30), c = Buffer.alloc(46);
    h.writeUInt32LE(0x04034b50,0); h.writeUInt16LE(20,4); h.writeUInt16LE(0x21,12);
    h.writeUInt32LE(crc(d),14); h.writeUInt32LE(d.length,18); h.writeUInt32LE(d.length,22); h.writeUInt16LE(nm.length,26);
    c.writeUInt32LE(0x02014b50,0); c.writeUInt16LE(20,4); c.writeUInt16LE(20,6); c.writeUInt16LE(0x21,14);
    c.writeUInt32LE(crc(d),16); c.writeUInt32LE(d.length,20); c.writeUInt32LE(d.length,24); c.writeUInt16LE(nm.length,28); c.writeUInt32LE(off,42);
    loc.push(h,nm,d); cen.push(c,nm); off += 30 + nm.length + d.length;
  }
  const cd = Buffer.concat(cen), e = Buffer.alloc(22);
  e.writeUInt32LE(0x06054b50,0); e.writeUInt16LE(files.length,8); e.writeUInt16LE(files.length,10);
  e.writeUInt32LE(cd.length,12); e.writeUInt32LE(off,16);
  return Buffer.concat([...loc, cd, e]);
}
const model = `<?xml version="1.0" encoding="UTF-8"?>
<model unit="millimeter" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02"><resources>
${parts.map((m,i) => `<object id="${i+1}" type="model" name="${m.name}"><mesh><vertices>${m.v.map(p => `<vertex x="${+p[0].toFixed(3)}" y="${+p[1].toFixed(3)}" z="${+p[2].toFixed(3)}"/>`).join('')}</vertices><triangles>${m.f.map(t => `<triangle v1="${t[0]}" v2="${t[1]}" v3="${t[2]}"/>`).join('')}</triangles></mesh></object>`).join('\n')}
</resources><build>${parts.map((_,i) => `<item objectid="${i+1}"/>`).join('')}</build></model>`;
fs.writeFileSync('label-clip.3mf', zip([
  ['[Content_Types].xml','<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/></Types>'],
  ['_rels/.rels','<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rel0" Target="/3D/3dmodel.model" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/></Relationships>'],
  ['3D/3dmodel.model', model]]));

// ---- PNG (eigener Z-Buffer-Renderer) ----
const WD = 1400, HT = 1000, img = Buffer.alloc(WD*HT*3, 245), zb = new Float64Array(WD*HT).fill(-1e9);
const yaw = 0.6, pit = 0.95;
const view = ([x,y,z]) => { x -= 128; y -= 128; z -= 8;
  const x1 = x*Math.cos(yaw) - y*Math.sin(yaw), y1 = x*Math.sin(yaw) + y*Math.cos(yaw);
  return [x1, y1*Math.cos(pit) + z*Math.sin(pit), -y1*Math.sin(pit) + z*Math.cos(pit)]; };
for (const m of parts) for (const t of m.f) {
  const q = t.map(i => view(m.v[i])), s = q.map(p => [WD/2 + p[0]*16, HT/2 - p[1]*16, p[2]]);
  const u = q[1].map((v,i) => v-q[0][i]), w = q[2].map((v,i) => v-q[0][i]);
  const nr = [u[1]*w[2]-u[2]*w[1], u[2]*w[0]-u[0]*w[2], u[0]*w[1]-u[1]*w[0]], l = Math.hypot(...nr) || 1;
  if (nr[2] <= 0) continue;
  const sh = 0.35 + 0.65*Math.max(0, (-0.3*nr[0] + 0.5*nr[1] + 0.8*nr[2])/l/0.99);
  const col = [235,125,45].map(c => Math.min(255, c*sh));
  const d = cross(s[0],s[1],s[2]); if (!d) continue;
  for (let py = Math.max(0,Math.floor(Math.min(...s.map(p=>p[1])))); py <= Math.min(HT-1, Math.max(...s.map(p=>p[1]))); py++)
  for (let px = Math.max(0,Math.floor(Math.min(...s.map(p=>p[0])))); px <= Math.min(WD-1, Math.max(...s.map(p=>p[0]))); px++) {
    const P = [px+.5,py+.5], a = cross(s[1],s[2],P)/d, b = cross(s[2],s[0],P)/d, c = 1-a-b;
    if (a < 0 || b < 0 || c < 0) continue;
    const z = a*s[0][2] + b*s[1][2] + c*s[2][2], k = py*WD+px;
    if (z > zb[k]) { zb[k] = z; img.set(col, k*3); }
  }
}
const chunk = (t,d) => { const b = Buffer.concat([Buffer.from(t), d]), o = Buffer.alloc(8+b.length);
  o.writeUInt32BE(d.length,0); b.copy(o,4); o.writeUInt32BE(crc(b), 4+b.length); return o; };
const ih = Buffer.alloc(13); ih.writeUInt32BE(WD,0); ih.writeUInt32BE(HT,4); ih[8]=8; ih[9]=2;
const raw = Buffer.concat(Array.from({length:HT}, (_,y) => Buffer.concat([Buffer.from([0]), img.subarray(y*WD*3,(y+1)*WD*3)])));
fs.writeFileSync('label-clip.png', Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]), chunk('IHDR',ih), chunk('IDAT',zlib.deflateSync(raw)), chunk('IEND',Buffer.alloc(0))]));

// ---- HTML-Ansicht ohne WebGL (Canvas 2D) ----
fs.writeFileSync('label-clip.html', `<!DOCTYPE html><html lang="de"><meta charset="utf-8"><title>Label-Clip</title>
<style>body{margin:0;font:15px system-ui;background:#f5f5f5;color:#222;text-align:center}canvas{width:100%;max-width:900px;touch-action:none;cursor:grab}button{margin:4px;padding:6px 14px}</style>
<h2>Label-Clip für 3 mm Wandstärke</h2><p>Ziehen zum Drehen, Mausrad zum Zoomen. Dargestellt in Drucklage (Oberkante unten).</p>
<button onclick="one=false;yaw=0;pit=0;draw()">Draufsicht</button><button onclick="one=false;yaw=.6;pit=.95;s=15;draw()">Schräg</button><button onclick="full()">100 % Größe</button><p>Für echte 100 %: Halte eine EC-Karte an den Balken und stelle den Regler, bis er gleich breit ist.<br><input id="cal" type="range" min="250" max="650" value="420" style="width:300px" oninput="calib()"></p><div id="card" style="margin:0 auto 8px;height:14px;background:#456"></div><canvas width="1400" height="900"></canvas>
<script>const M=${JSON.stringify(parts.map(m => ({v:m.v,f:m.f})))};
let yaw=.6,pit=.95,s=15,d;const c=document.querySelector('canvas'),g=c.getContext('2d');
const cal=document.getElementById('cal');try{cal.value=localStorage.getItem('cal')||420}catch(e){}
let one=false;function calib(){document.getElementById('card').style.width=cal.value+'px';try{localStorage.setItem('cal',cal.value)}catch(e){}if(one)full()}
function full(){one=true;yaw=0;pit=-Math.PI/2;s=cal.value/85.6*c.width/c.clientWidth;draw()}
function draw(){g.clearRect(0,0,c.width,c.height);const T=[];
for(const m of M){const V=m.v.map(([x,y,z])=>{x-=128;y-=128;z-=8;const a=x*Math.cos(yaw)-y*Math.sin(yaw),b=x*Math.sin(yaw)+y*Math.cos(yaw);return[a,b*Math.cos(pit)+z*Math.sin(pit),-b*Math.sin(pit)+z*Math.cos(pit)]});
for(const f of m.f){const[p,q,r]=f.map(i=>V[i]),u=q.map((v,i)=>v-p[i]),w=r.map((v,i)=>v-p[i]),n=[u[1]*w[2]-u[2]*w[1],u[2]*w[0]-u[0]*w[2],u[0]*w[1]-u[1]*w[0]];if(n[2]<=1e-9)continue;
const h=.35+.65*Math.max(0,(-.3*n[0]+.5*n[1]+.8*n[2])/Math.hypot(...n));T.push({P:[p,q,r],z:p[2]+q[2]+r[2],h})}}
T.sort((a,b)=>a.z-b.z);for(const t of T){g.beginPath();t.P.forEach((p,i)=>g[i?'lineTo':'moveTo'](c.width/2+p[0]*s,c.height/2-p[1]*s));g.closePath();
g.fillStyle=g.strokeStyle='rgb('+[235,125,45].map(v=>Math.min(255,v*t.h)|0)+')';g.fill();g.stroke()}}
addEventListener('resize',()=>{if(one)full()});c.onpointerdown=e=>{one=false;d=[e.clientX,e.clientY];c.setPointerCapture(e.pointerId)};c.onpointerup=()=>d=null;
c.onpointermove=e=>{if(!d)return;yaw+=(e.clientX-d[0])/150;pit+=(e.clientY-d[1])/150;d=[e.clientX,e.clientY];draw()};
c.onwheel=e=>{e.preventDefault();one=false;s=Math.min(90,Math.max(8,s*(e.deltaY>0?.9:1.1)));draw()};calib();draw()</script></html>`);

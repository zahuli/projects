/* ===========================================================================
   world.js — environment rendering for Rally Combat
   Textured grass, layered trees, bushes, rocks, and a winding river with the
   track acting as a bridge where it crosses. Relies on globals from index.html
   (WORLD, ROAD_W, HALF_ROAD, VIEW_W, VIEW_H, rand, clamp, nearestIdx).
   =========================================================================== */

let worldPatches = [];   // subtle grass tone variation
let worldProps = [];     // trees / bushes / rocks
let worldRivers = [];    // { pts:[{x,y}], width }
let grassTile = null, grassPattern = null;

// ---- pre-render a tiled grass texture once ----
function makeGrassTile() {
  const S = 128;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d');
  // base
  const base = g.createLinearGradient(0, 0, S, S);
  base.addColorStop(0, '#4c7a33');
  base.addColorStop(1, '#446f2d');
  g.fillStyle = base;
  g.fillRect(0, 0, S, S);
  // speckle (darker + lighter dots)
  for (let i = 0; i < 900; i++) {
    const x = Math.random()*S, y = Math.random()*S;
    const dark = Math.random() < 0.5;
    g.fillStyle = dark ? 'rgba(40,70,26,0.35)' : 'rgba(120,160,80,0.30)';
    g.fillRect(x, y, 1.4, 1.4);
  }
  // short blades
  for (let i = 0; i < 220; i++) {
    const x = Math.random()*S, y = Math.random()*S;
    g.strokeStyle = Math.random() < 0.5 ? 'rgba(58,92,34,0.5)' : 'rgba(110,150,72,0.45)';
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + (Math.random()-0.5)*3, y - 2 - Math.random()*3);
    g.stroke();
  }
  return c;
}

function buildWorld() {
  if (!grassTile) grassTile = makeGrassTile();
  grassPattern = null; // rebuilt lazily against the live ctx

  // grass tone patches
  worldPatches = [];
  for (let i = 0; i < 70; i++) {
    worldPatches.push({
      x: rand(0, WORLD), y: rand(0, WORLD),
      rx: rand(60, 200), ry: rand(50, 160),
      light: Math.random() < 0.5,
      a: rand(0.05, 0.16)
    });
  }

  // a winding river across the map (dense sampled polyline)
  worldRivers = [];
  const r1 = { pts: [], width: 90 };
  for (let t = 0; t <= 1.0001; t += 0.02) {
    r1.pts.push({ x: t * WORLD, y: 780 + Math.sin(t * 5.2) * 240 + t * 520 });
  }
  worldRivers.push(r1);

  // scatter props off the road and out of the river
  worldProps = [];
  let tries = 0;
  while (worldProps.length < 190 && tries < 5000) {
    tries++;
    const x = rand(40, WORLD-40), y = rand(40, WORLD-40);
    if (nearestIdx(x, y, null).dist < HALF_ROAD + 46) continue;      // keep off tarmac
    if (distToRivers(x, y) < 62) continue;                            // keep out of water
    const roll = Math.random();
    const type = roll < 0.60 ? 'tree' : (roll < 0.85 ? 'bush' : 'rock');
    worldProps.push({
      x, y, type,
      r: type === 'tree' ? rand(16, 26) : (type === 'bush' ? rand(9, 15) : rand(10, 20)),
      hue: rand(-14, 14),
      seed: rand(0, Math.PI*2)
    });
  }
  // sort by y so nearer (lower) props overlap farther ones naturally
  worldProps.sort((a, b) => a.y - b.y);
}

function distToRivers(x, y) {
  let best = Infinity;
  for (const r of worldRivers) {
    for (const p of r.pts) {
      const d = (p.x-x)*(p.x-x) + (p.y-y)*(p.y-y);
      if (d < best) best = d;
    }
  }
  return Math.sqrt(best);
}

// ---- ground layer: grass + rivers (drawn under the road) ----
function drawGround(ctx, cam) {
  if (!grassPattern) grassPattern = ctx.createPattern(grassTile, 'repeat');
  ctx.save();
  ctx.translate(-cam.x, -cam.y);

  // grass fill (pattern scrolls with the translate)
  ctx.fillStyle = grassPattern;
  ctx.fillRect(cam.x, cam.y, VIEW_W, VIEW_H);
  // gentle vignette of tone patches
  for (const p of worldPatches) {
    if (p.x < cam.x-p.rx || p.x > cam.x+VIEW_W+p.rx || p.y < cam.y-p.ry || p.y > cam.y+VIEW_H+p.ry) continue;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, p.rx, p.ry, 0, 0, Math.PI*2);
    ctx.fillStyle = p.light ? `rgba(150,185,95,${p.a})` : `rgba(35,60,22,${p.a})`;
    ctx.fill();
  }

  drawRivers(ctx);
  ctx.restore();
}

function riverPath(ctx, pts) {
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length - 1; i++) {
    const mx = (pts[i].x + pts[i+1].x)/2, my = (pts[i].y + pts[i+1].y)/2;
    ctx.quadraticCurveTo(pts[i].x, pts[i].y, mx, my);
  }
  ctx.lineTo(pts[pts.length-1].x, pts[pts.length-1].y);
}

function drawRivers(ctx) {
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  for (const r of worldRivers) {
    // muddy bank
    ctx.strokeStyle = '#5c6b3a'; ctx.lineWidth = r.width + 20; riverPath(ctx, r.pts); ctx.stroke();
    ctx.strokeStyle = '#7d6b45'; ctx.lineWidth = r.width + 8;  riverPath(ctx, r.pts); ctx.stroke();
    // water body
    ctx.strokeStyle = '#245c74'; ctx.lineWidth = r.width;       riverPath(ctx, r.pts); ctx.stroke();
    ctx.strokeStyle = '#3487a5'; ctx.lineWidth = r.width*0.66;  riverPath(ctx, r.pts); ctx.stroke();
    // sunlit centre + shimmer
    ctx.strokeStyle = 'rgba(120,190,215,0.55)'; ctx.lineWidth = r.width*0.30; riverPath(ctx, r.pts); ctx.stroke();
    ctx.setLineDash([10, 26]);
    ctx.strokeStyle = 'rgba(230,245,255,0.35)'; ctx.lineWidth = 2; riverPath(ctx, r.pts); ctx.stroke();
    ctx.setLineDash([]);
  }
}

// ---- prop layer: trees / bushes / rocks (drawn over the road edges) ----
function drawProps(ctx, cam) {
  ctx.save();
  ctx.translate(-cam.x, -cam.y);
  for (const p of worldProps) {
    if (p.x < cam.x-40 || p.x > cam.x+VIEW_W+40 || p.y < cam.y-40 || p.y > cam.y+VIEW_H+40) continue;
    if (p.type === 'tree') drawTree(ctx, p);
    else if (p.type === 'bush') drawBush(ctx, p);
    else drawRock(ctx, p);
  }
  ctx.restore();
}

function greenShades(hue) {
  // returns [dark, mid, light] greens shifted by hue
  const cl = v => Math.max(0, Math.min(255, v|0));
  const mk = (r,g,b) => `rgb(${cl(r+hue)},${cl(g+hue*0.6)},${cl(b)})`;
  return [ mk(30,72,32), mk(52,110,50), mk(96,160,78) ];
}

function drawTree(ctx, p) {
  const [dark, mid, light] = greenShades(p.hue);
  // shadow
  ctx.fillStyle = 'rgba(0,0,0,0.26)';
  ctx.beginPath(); ctx.ellipse(p.x + p.r*0.35, p.y + p.r*0.5, p.r*1.05, p.r*0.7, 0, 0, Math.PI*2); ctx.fill();
  // trunk
  ctx.fillStyle = '#5a3a22';
  ctx.fillRect(p.x - 2.2, p.y - 1, 4.4, p.r*0.5);
  // canopy — layered blobs
  const g = ctx.createRadialGradient(p.x - p.r*0.3, p.y - p.r*0.3, p.r*0.2, p.x, p.y, p.r);
  g.addColorStop(0, light); g.addColorStop(0.55, mid); g.addColorStop(1, dark);
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI*2); ctx.fill();
  // clumps for a fuller, irregular canopy
  ctx.fillStyle = mid;
  for (let i = 0; i < 5; i++) {
    const a = p.seed + i * 1.257;
    ctx.beginPath(); ctx.arc(p.x + Math.cos(a)*p.r*0.6, p.y + Math.sin(a)*p.r*0.6, p.r*0.42, 0, Math.PI*2); ctx.fill();
  }
  // highlights
  ctx.fillStyle = light;
  ctx.beginPath(); ctx.arc(p.x - p.r*0.32, p.y - p.r*0.32, p.r*0.34, 0, Math.PI*2); ctx.fill();
}

function drawBush(ctx, p) {
  const [dark, mid, light] = greenShades(p.hue + 10);
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  ctx.beginPath(); ctx.ellipse(p.x + p.r*0.3, p.y + p.r*0.4, p.r, p.r*0.6, 0, 0, Math.PI*2); ctx.fill();
  ctx.fillStyle = dark;
  for (let i = 0; i < 4; i++) {
    const a = p.seed + i * 1.57;
    ctx.beginPath(); ctx.arc(p.x + Math.cos(a)*p.r*0.5, p.y + Math.sin(a)*p.r*0.5, p.r*0.6, 0, Math.PI*2); ctx.fill();
  }
  ctx.fillStyle = mid; ctx.beginPath(); ctx.arc(p.x, p.y, p.r*0.7, 0, Math.PI*2); ctx.fill();
  ctx.fillStyle = light; ctx.beginPath(); ctx.arc(p.x - p.r*0.25, p.y - p.r*0.25, p.r*0.3, 0, Math.PI*2); ctx.fill();
}

function drawRock(ctx, p) {
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.beginPath(); ctx.ellipse(p.x + p.r*0.3, p.y + p.r*0.4, p.r, p.r*0.6, 0, 0, Math.PI*2); ctx.fill();
  // faceted rock via a jagged polygon
  const n = 7;
  ctx.beginPath();
  for (let i = 0; i <= n; i++) {
    const a = p.seed + (i/n) * Math.PI*2;
    const rr = p.r * (0.72 + ((i % 2) ? 0.18 : 0.30));
    const x = p.x + Math.cos(a)*rr, y = p.y + Math.sin(a)*rr*0.85;
    i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
  }
  ctx.closePath();
  const g = ctx.createLinearGradient(p.x - p.r, p.y - p.r, p.x + p.r, p.y + p.r);
  g.addColorStop(0, '#9a9a9a'); g.addColorStop(0.5, '#7c7c7c'); g.addColorStop(1, '#565656');
  ctx.fillStyle = g; ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.3)'; ctx.lineWidth = 1; ctx.stroke();
  // top highlight facet
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  ctx.beginPath();
  ctx.moveTo(p.x, p.y - p.r*0.5);
  ctx.lineTo(p.x + p.r*0.4, p.y - p.r*0.1);
  ctx.lineTo(p.x - p.r*0.2, p.y - p.r*0.05);
  ctx.closePath(); ctx.fill();
}

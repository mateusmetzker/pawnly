/* Pip de pelúcia: cada fio é um traço, amostrado sobre sólidos 3D e pintado de trás para a frente.
   Unidades = viewBox do Pip atual (120x132, mais 24 de folga em cima). Roda no navegador. */
'use strict'
const F = { x: 0, y: -24, w: 120, h: 156 }
const TILT = 6 * Math.PI / 180, CT = Math.cos(TILT), ST = Math.sin(TILT)
const V = (x, y, z) => [x, y, z]
const add = (a, b) => [a[0]+b[0], a[1]+b[1], a[2]+b[2]]
const mul = (a, s) => [a[0]*s, a[1]*s, a[2]*s]
const dot = (a, b) => a[0]*b[0]+a[1]*b[1]+a[2]*b[2]
const norm = a => { const l = Math.hypot(...a) || 1; return mul(a, 1/l) }
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v))
const smooth = (a, b, v) => { const t = clamp((v-a)/(b-a)); return t*t*(3-2*t) }
// câmera um pouco de cima, girando em torno do pé do peão
const project = p => { const y = p[1]-118, z = p[2]; return [60+(p[0]-60), 115.5 + y*CT + z*ST, z*CT - y*ST] }
const rot = n => [n[0], n[1]*CT + n[2]*ST, n[2]*CT - n[1]*ST]

let seed = 7
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
const hash = (x, y, z) => { const s = Math.sin(x*127.1 + y*311.7 + z*74.7) * 43758.5453; return s - Math.floor(s) }
function noise(x, y, z) {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z)
  const u = smooth(0,1,x-i), v = smooth(0,1,y-j), w = smooth(0,1,z-k)
  const l = (a,b,t) => a+(b-a)*t
  const c = (a,b,d) => hash(i+a, j+b, k+d)
  return l(l(l(c(0,0,0),c(1,0,0),u), l(c(0,1,0),c(1,1,0),u), v), l(l(c(0,0,1),c(1,0,1),u), l(c(0,1,1),c(1,1,1),u), v), w)
}

/* ---------- sólidos ---------- */
// sólido de revolução: perfil [[y, r], ...] de cima para baixo
function lathe(profile, cx = 60, cz = 0) {
  const segs = []; let total = 0
  for (let i = 1; i < profile.length; i++) {
    const [y0, r0] = profile[i-1], [y1, r1] = profile[i]
    const len = Math.hypot(y1-y0, r1-r0), area = len * Math.PI * (r0 + r1) + 1e-6
    segs.push({ y0, r0, y1, r1, len, area }); total += area
  }
  const rAt = y => {
    for (const s of segs) if ((y - s.y0) * (y - s.y1) <= 0 && s.y1 !== s.y0)
      return s.r0 + (s.r1 - s.r0) * (y - s.y0) / (s.y1 - s.y0)
    return -1
  }
  return {
    area: total,
    sample() {
      let a = rnd() * total, s = segs[0]
      for (const q of segs) { s = q; if ((a -= q.area) <= 0) break }
      const t = rnd(), y = s.y0 + (s.y1 - s.y0)*t, r = s.r0 + (s.r1 - s.r0)*t, th = rnd()*Math.PI*2
      const dy = (s.y1 - s.y0)/s.len, dr = (s.r1 - s.r0)/s.len
      return { p: V(cx + r*Math.sin(th), y, cz + r*Math.cos(th)), n: norm(V(dy*Math.sin(th), -dr, dy*Math.cos(th))) }
    },
    inside: (p, m = 0) => { const r = rAt(p[1]); return r > 0 && Math.hypot(p[0]-cx, p[2]-cz) < r - m },
  }
}
function ellipsoid(c, r) {
  return {
    area: 4*Math.PI*Math.pow((Math.pow(r[0]*r[1],1.6)+Math.pow(r[0]*r[2],1.6)+Math.pow(r[1]*r[2],1.6))/3, 1/1.6),
    sample() {
      const u = rnd()*2-1, th = rnd()*Math.PI*2, s = Math.sqrt(1-u*u)
      const d = V(s*Math.cos(th), u, s*Math.sin(th))
      return { p: V(c[0]+d[0]*r[0], c[1]+d[1]*r[1], c[2]+d[2]*r[2]), n: norm(V(d[0]/r[0], d[1]/r[1], d[2]/r[2])) }
    },
    inside: (p, m = 0) => Math.hypot((p[0]-c[0])/(r[0]-m), (p[1]-c[1])/(r[1]-m), (p[2]-c[2])/(r[2]-m)) < 1,
  }
}
// tubo ao longo de uma polilinha [[x,y,z,raio], ...]
function tube(pts) {
  const segs = []; let total = 0
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i-1], b = pts[i], len = Math.hypot(b[0]-a[0], b[1]-a[1], b[2]-a[2])
    const area = len * Math.PI * (a[3]+b[3]); segs.push({ a, b, area }); total += area
  }
  return {
    area: total,
    sample() {
      let k = rnd()*total, s = segs[0]
      for (const q of segs) { s = q; if ((k -= q.area) <= 0) break }
      const t = rnd(), c = [0,1,2].map(i => s.a[i] + (s.b[i]-s.a[i])*t), r = s.a[3] + (s.b[3]-s.a[3])*t
      const ax = norm([0,1,2].map(i => s.b[i]-s.a[i]))
      const up = Math.abs(ax[1]) < .9 ? V(0,1,0) : V(1,0,0)
      const e1 = norm(V(ax[1]*up[2]-ax[2]*up[1], ax[2]*up[0]-ax[0]*up[2], ax[0]*up[1]-ax[1]*up[0]))
      const e2 = V(ax[1]*e1[2]-ax[2]*e1[1], ax[2]*e1[0]-ax[0]*e1[2], ax[0]*e1[1]-ax[1]*e1[0])
      const th = rnd()*Math.PI*2, n = add(mul(e1, Math.cos(th)), mul(e2, Math.sin(th)))
      return { p: add(c, mul(n, r)), n }
    },
    inside: () => false,
  }
}

// tubo liso: união de esferas ao longo da polilinha (sem dobras nas curvas)
function sweep(pts, step = .8) {
  const balls = []
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i-1], b = pts[i], n = Math.ceil(Math.hypot(b[0]-a[0], b[1]-a[1], b[2]-a[2])/step)
    for (let k = 0; k < n; k++) balls.push(a.map((v, j) => v + (b[j]-v)*k/n))
  }
  balls.push(pts.at(-1))
  const inside = (p, m = 0) => balls.some(b => Math.hypot(p[0]-b[0], p[1]-b[1], p[2]-b[2]) < b[3]-m)
  const total = balls.reduce((t, b) => t + b[3], 0)
  return {
    area: balls.reduce((t, b) => t + 2*Math.PI*b[3]*step, 0) * 1.15,
    inside,
    sample() {
      for (;;) {
        let k = rnd()*total, b = balls[0]
        for (const q of balls) { b = q; if ((k -= q[3]) <= 0) break }
        const u = rnd()*2-1, th = rnd()*Math.PI*2, r = Math.sqrt(1-u*u), n = V(r*Math.cos(th), u, r*Math.sin(th))
        const p = V(b[0]+n[0]*b[3], b[1]+n[1]*b[3], b[2]+n[2]*b[3])
        if (!inside(p, .5)) return { p, n }
      }
    },
  }
}

/* ---------- o peão ---------- */
const HEAD = ellipsoid(V(60, 33, 0), V(27, 25.5, 25))
const COLLAR = lathe([[55,0],[55.6,17],[57.5,25.5],[61,28.6],[64.5,26.5],[66.5,19],[67,0]])
const BODY = lathe([[62,15],[68,15.5],[76,17],[85,20],[94,24.5],[102,29],[110,33]])
const BASE = lathe([[103,0],[104,26],[106,34],[109.5,38.5],[114,40],[119,39.5],[122.5,36],[124,28],[124.3,0]])
const TUFT = tube([[60,10,0,3.6],[60.5,5,1,2.6],[63.5,1.5,1.5,1.4],[67,1,1.5,.5]])

/* a cabeça e o que vai nela crescem juntos em torno do pescoço */
let HS = 1
const K = 1.11
const grow = p => HS === 1 ? p : [60+(p[0]-60)*HS, 60+(p[1]-60)*HS, p[2]*HS]
const big = fn => (...a) => { const o = HS; HS = K; try { return fn(...a) } finally { HS = o } }

/* ---------- cores ---------- */
const hex = h => [1,3,5].map(i => parseInt(h.slice(i, i+2), 16))
const ramp = stops => { const c = stops.map(hex); return t => {
  t = clamp(t) * (c.length-1); const i = Math.min(c.length-2, Math.floor(t)), f = t-i
  return [0,1,2].map(k => c[i][k] + (c[i+1][k]-c[i][k])*f)
} }
const PLUM = ramp(['#2a1640','#4a2a70','#6d3fa0','#8d5cc4','#a77bd9','#d9c2f3'])
const BRASS = ramp(['#7a4f10','#ad7b1c','#d29b2a','#e9b23c','#f3c766','#fdebb8'])
const WHITE = ramp(['#bfae98','#dccfbb','#efe6d3','#f7f1e5','#fffdf8','#fffdf8'])
const WOOD = ramp(['#2b1408','#5d381f','#8a5a34','#a8734a','#c28d5c','#e8c39a'])
const EBONY = ramp(['#0b080d','#1e1724','#2e2336','#453650','#62506e','#9a86a8'])
const LILAC = ramp(['#8f74ac','#b9a0d3','#d8c6ec','#eadcf6','#f6eefc','#fffdf8'])

const LIGHT = norm(V(-.5, -.72, .6))

/* rosto: máscara de pelo branco na frente da cabeça (oval larga, sem recorte em M) */
function faceMask(p, jitter) {
  if (p[2] < 6) return false
  const u = (p[0]-60)/21, v = (p[1]-37)/(p[1] < 37 ? 17.5 : 18)
  return Math.pow(Math.abs(u), 2.5) + Math.pow(Math.abs(v), 2.3) < 1 + jitter
}

/* ---------- fios ---------- */
/* spec: { solid, color, len, dens, width, gravity, clump, hide(p), face, ao(p), back } */
function strands(list, spec) {
  const n = Math.round(spec.solid.area * (spec.dens || 7))
  for (let i = 0; i < n; i++) {
    const s = spec.solid.sample()
    if (spec.filter && !spec.filter(s)) continue
    const rn = rot(s.n)
    if (rn[2] < (spec.minNz ?? -.3)) continue
    if (spec.hide && spec.hide(s.p)) continue
    const p = s.p
    const white = spec.face && faceMask(p, (noise(p[0]*.55, p[1]*.55, 0)-.5)*.3 + (rnd()-.5)*.18)
    const clumpV = V(noise(p[0]*.2, p[1]*.2, p[2]*.2)-.5, noise(p[1]*.2+9, p[2]*.2, p[0]*.2)-.5, noise(p[2]*.2+4, p[0]*.2, p[1]*.2)-.5)
    const jitter = V(rnd()-.5, rnd()-.5, rnd()-.5)
    const stray = rnd() < (spec.stray ?? .07)
    const len = (spec.len || 4) * (stray ? 1.65 : 1) * (.65 + rnd()*.7) * (white ? .6 : 1) * (spec.lenAt ? spec.lenAt(p) : 1) * (.8 + .5*noise(p[0]*.3, p[1]*.3, p[2]*.3))
    let dir = add(add(mul(s.n, .55), V(0, spec.gravity ?? .55, 0)), add(mul(clumpV, spec.clump ?? 1.5), mul(jitter, stray ? 1.5 : .38)))
    dir = norm(dir)
    const root = add(p, mul(s.n, -len*.34))
    const mid = add(p, add(mul(s.n, len*.26), mul(dir, len*.24)))
    const tip = add(p, mul(dir, len*.82))
    // luz: difusa envolvente, oclusão nas juntas, borda clara de contraluz
    const diff = clamp((dot(rn, LIGHT) + .55) / 1.55)
    const ao = spec.ao ? spec.ao(p) : 1
    const rim = Math.pow(1 - clamp(rn[2]), 2.2) * clamp(.5 - rn[1]*.6)
    const tone = (noise(p[0]*.42, p[1]*.42, p[2]*.42) - .5) * .2
    let t = (.06 + .72*Math.pow(diff, 1.3) + rim*.22 + tone + (rnd()-.5)*.13) * ao
    const ramp_ = white ? WHITE : spec.color
    if (white) t = .2 + .75*diff + rim*.1 + tone*.5 + (rnd()-.5)*.12
    const a = project(grow(root)), b = project(grow(mid)), c = project(grow(tip))
    list.push({ z: b[2] + (white ? 1.6 : 0) + (stray ? 2 : 0), a, b, c, w: (spec.width || .5) * (stray ? .6 : 1) * (.7 + rnd()*.6),
      c0: ramp_(t - .13), c1: ramp_(t + .02), c2: ramp_(t + .2 + (rnd() < .06 ? .2 : 0)) })
  }
}
const rgb = (c, a = 1) => `rgba(${c[0]|0},${c[1]|0},${c[2]|0},${a})`
function paint(ctx, list) {
  list.sort((p, q) => p.z - q.z)
  ctx.lineCap = 'round'
  for (const s of list) {
    const mx = s.b[0], my = s.b[1]
    ctx.strokeStyle = rgb(s.c0); ctx.lineWidth = s.w*1.9
    ctx.beginPath(); ctx.moveTo(s.a[0], s.a[1]); ctx.lineTo(mx, my); ctx.stroke()
    ctx.strokeStyle = rgb(s.c1); ctx.lineWidth = s.w
    ctx.beginPath(); ctx.moveTo(s.a[0]*.3+mx*.7, s.a[1]*.3+my*.7); ctx.quadraticCurveTo(mx, my, (mx+s.c[0])/2, (my+s.c[1])/2); ctx.stroke()
    ctx.strokeStyle = rgb(s.c2, .85); ctx.lineWidth = s.w*.55
    ctx.beginPath(); ctx.moveTo((mx+s.c[0])/2, (my+s.c[1])/2); ctx.lineTo(s.c[0], s.c[1]); ctx.stroke()
  }
}

/* ---------- partes do corpo ---------- */
const aoHead = p => .5 + .5*smooth(50, 37, p[1]) + (p[1] < 37 ? 0 : .0)
const aoCollar = p => .9 + .1*smooth(65, 58, p[1])
const aoBody = p => .42 + .58*smooth(65, 82, p[1]) * (.75 + .25*smooth(108, 98, p[1]))
const aoBase = p => (.7 + .3*smooth(124, 115, p[1])) * (p[1] < 112 ? .62 + .38*smooth(30, 39, Math.hypot(p[0]-60, p[2])) : 1)
const head = big(list => {
  strands(list, { solid: HEAD, color: PLUM, face: true, len: 7.4, dens: 12, width: .34, clump: 1.15, ao: aoHead, hide: p => COLLAR.inside(p, 2.5) })
  strands(list, { solid: TUFT, color: PLUM, len: 6.6, dens: 15, width: .34, gravity: -.12, clump: .7 })
})
function collar(list, front) {
  strands(list, { filter: front === true ? s => s.p[2] > 10 || Math.abs(s.p[0]-60) > 21 : null, solid: COLLAR, color: BRASS, stray: .02, len: 4.4, dens: 14, width: .33, gravity: .4, clump: .85, ao: aoCollar, hide: p => HEAD.inside(p, 3.5) })
}
function body(list) {
  strands(list, { solid: BODY, color: PLUM, len: 7.4, dens: 11, width: .34, gravity: .8, clump: 1.05, ao: aoBody, hide: p => COLLAR.inside(p, 1) || BASE.inside(p, 2) })
  strands(list, { solid: BASE, color: PLUM, lenAt: p => 1 - .62*smooth(112, 121, p[1]), len: 6.2, dens: 11, width: .34, gravity: .5, clump: 1.05, ao: aoBase, hide: p => BODY.inside(p, 2.5) })
}

/* ---------- acessórios ---------- */
const BODYSOLIDS = [HEAD, COLLAR, BODY, BASE]
// escondido atrás do corpo visto pela câmera
const behindPip = p => { const d = V(0, -ST, CT); for (let k = 0; k < 60; k += 1.5) { const q = add(p, mul(d, k)); if (BODYSOLIDS.some(s => s.inside(q))) return true } return false }
const felt = (list, solid, color, o = {}) => strands(list, { solid, color, len: 1.7, dens: 14, width: .36, gravity: .15, clump: .8, stray: .02, hide: behindPip, ...o })

const SCARF = ramp(['#1e1024','#3a2158','#4a2a70','#5d3588','#7d4bb4','#b394d8'])
function cachecol(list) {
  const ring = []
  for (let i = 0; i <= 36; i++) { const a = i/36*Math.PI*2; ring.push([60+24*Math.sin(a), 61 + 3.2*Math.cos(a), 23.5*Math.cos(a), 6.6]) }
  const tail = [[68,63,26,5.6],[73,72,27,5.4],[75,83,29,5.8],[76,93,32,6]]
  const stripe = (solid, key, odd, o) => felt(list, solid, odd ? SCARF : WHITE, { len: 2.4, ...o, filter: s => (Math.floor(key(s.p)) & 1) === odd })
  for (const odd of [0, 1]) {
    stripe(tube(ring), p => (Math.atan2(p[0]-60, p[2]) + Math.PI)*3.2, odd, { ao: p => .82 + .18*smooth(68, 58, p[1]) })
    stripe(tube(tail), p => (p[1] - 60)/6, odd)
  }
  felt(list, tube([[70.5,94,33,2.6],[82,93,33,2.6]]), BRASS, { len: 3 })
}
function capa(list) {
  const cloth = { area: 7600, sample() {
    const t = rnd(), u = rnd()*2-1
    const w = 30 + 30*Math.pow(t, .7), y = 58 + 63*t + Math.cos(u*11)*3.6*t - 5*Math.pow(Math.abs(u),4)*t
    const z = -16 - 6*t + Math.cos(u*11)*6*t
    return { p: V(60 + u*w, y, z), n: norm(V(Math.sin(u*11)*1.3*t + u*.2, -.1, 1)) }
  }, inside: () => false }
  felt(list, cloth, WOOD, { len: 2, dens: 13, hide: null, ao: p => .7 + .3*smooth(62, 88, p[1]) })
  felt(list, tube([[36,61,-4,3.2],[30,64,-10,3.2]]), BRASS, { hide: null }); felt(list, tube([[84,61,-4,3.2],[90,64,-10,3.2]]), BRASS, { hide: null })
}
const chapeu = big(list => {
  const brim = lathe([[11.2,0],[11.4,19],[12.6,22.5],[14.6,22],[15.4,17],[15.6,0]], 60, 2)
  const top = lathe([[-13,0],[-12.4,12],[-10,14.6],[2,13.4],[13,14]], 60, 2)
  felt(list, brim, EBONY, { dens: 16 }); felt(list, top, EBONY, { dens: 16, hide: p => behindPip(p) || brim.inside(p) })
  felt(list, lathe([[3,14.2],[5,15.2],[9,15.2],[11,14.4]], 60, 2), BRASS, { len: 1.4, dens: 24 })
})
function crown(list, { y, r, h, points, base = 6, cz = 2, balls, ballColor }) {
  const side = { area: 2*Math.PI*r*(base + h*.55)*1.25, sample() {
    const th = rnd()*Math.PI*2, k = (th/(Math.PI*2)*points + .5) % 1
    const tip = base + h*(1 - Math.abs(k-.5)*2)
    const v = rnd()*tip, rr = r*(1 + .16*v/(base+h))
    return { p: V(60 + rr*Math.sin(th), y - v, cz + rr*Math.cos(th)), n: norm(V(Math.sin(th), -.12, Math.cos(th))) }
  }, inside: () => false }
  // parede de trás aparece por dentro, mais escura
  strands(list, { solid: side, color: BRASS, len: 1.2, dens: 17, width: .4, gravity: .1, clump: .4, minNz: -2,
    hide: behindPip, ao: p => p[2] < cz ? .45 : 1 })
  felt(list, tube(Array.from({length: 33}, (_, i) => { const a = i/32*Math.PI*2; return [60+r*Math.sin(a), y, cz+r*Math.cos(a), 2.4] })), BRASS, { len: 1.2 })
  for (let i = 0; i < points; i++) {
    const th = i/points*Math.PI*2, rr = r*(1 + .16)
    const c = V(60 + rr*Math.sin(th), y - base - h - 1, cz + rr*Math.cos(th))
    if (balls) felt(list, ellipsoid(c, V(balls, balls, balls)), ballColor, { len: 1.3, dens: 16 })
  }
}
const coroa = big(list => crown(list, { y: 13, r: 14.5, h: 9, points: 5, base: 5, balls: 2.4, ballColor: BRASS }))
const dama = big(list => {
  crown(list, { y: 14, r: 17, h: 14, points: 6, base: 6, balls: 3.2, ballColor: WHITE })
  felt(list, ellipsoid(V(60, 8, 19.5), V(3.6, 4.4, 2)), PLUM, { len: 1, dens: 22, hide: null })
})
const touca = big(list => {
  const cone = sweep([[60,13,0,20],[60,6,0,15],[64,1,2,10],[72,-2,4,7],[82,-1,7,5],[90,5,10,3.8],[93,14,12,2.8]])
  felt(list, cone, LILAC, { len: 1.4, dens: 20, gravity: .5, stray: 0, hide: p => HEAD.inside(p, 1) || behindPip(p) })
  felt(list, tube(Array.from({length: 33}, (_, i) => { const a = i/32*Math.PI*2; return [60+21*Math.sin(a), 14+1.2*Math.cos(a), 21*Math.cos(a), 3.4] })), BRASS, { len: 3 })
  felt(list, ellipsoid(V(94, 19, 13), V(5.2, 5.2, 5.2)), BRASS, { len: 3.4, dens: 16, hide: null })
})

/* ---------- traços lisos (olhos, boca, enfeites) ---------- */
// ponto da superfície da frente da cabeça, já projetado
function onHead(x, y, lift = 3.2) {
  const u = (x-60)/27, v = (y-33)/25.5
  const z = 25*Math.sqrt(Math.max(0, 1-u*u-v*v)) + lift
  return project(grow(V(x, y, z)))
}
const INKC = '#241a2b'
function glossy(ctx, x, y, r) { const g = ctx.createRadialGradient(x - r*.4, y - r*.6, 0, x, y, r*1.3); g.addColorStop(0, '#54485a'); g.addColorStop(.55, INKC); g.addColorStop(1, '#0b080d'); return g }
function soft(ctx, fn) { ctx.save(); ctx.shadowColor = 'rgba(36,26,43,.32)'; ctx.shadowBlur = 2.2*ctx.getTransform().a; ctx.shadowOffsetY = .8*ctx.getTransform().a; fn(); ctx.restore() }
function pill(ctx, x, y, w, h, tilt = 0) {
  const [px, py] = onHead(x, y)
  soft(ctx, () => { ctx.translate(px, py); ctx.rotate(tilt); ctx.fillStyle = glossy(ctx, 0, 0, h/2); ctx.beginPath(); ctx.roundRect(-w/2, -h/2, w, h, w/2); ctx.fill() })
  ctx.fillStyle = 'rgba(255,255,255,.9)'; ctx.beginPath(); ctx.ellipse(px - w*.14, py - h*.27, w*.13, w*.19, .4, 0, 7); ctx.fill()
}
function stroke(ctx, pts, width = 3, color = INKC, lift) {
  const q = pts.map(p => onHead(p[0], p[1], lift))
  soft(ctx, () => { ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.beginPath(); ctx.moveTo(q[0][0], q[0][1])
    if (q.length === 3) ctx.quadraticCurveTo(q[1][0], q[1][1], q[2][0], q[2][1]); else q.slice(1).forEach(p => ctx.lineTo(p[0], p[1]))
    ctx.stroke() })
}
function mouthOpen(ctx, x, y, w, h) {
  const [px, py] = onHead(x, y)
  const path = () => { ctx.beginPath(); ctx.moveTo(px - w/2, py); ctx.quadraticCurveTo(px, py - h*.12, px + w/2, py); ctx.bezierCurveTo(px + w*.42, py + h*1.25, px - w*.42, py + h*1.25, px - w/2, py); ctx.closePath() }
  soft(ctx, () => { path(); ctx.fillStyle = INKC; ctx.fill() })
  ctx.save(); path(); ctx.clip(); ctx.fillStyle = '#a77bd9'; ctx.beginPath(); ctx.ellipse(px, py + h*.95, w*.3, h*.38, 0, 0, 7); ctx.fill(); ctx.restore()
}
const EX = 9.6, EY = 35.5
const smile = ctx => stroke(ctx, [[56.2,45.4],[60,48.6],[63.8,45.4]], 2.1)
const arcUp = (ctx, x, y) => stroke(ctx, [[x-4.8,y+2],[x,y-5.4],[x+4.8,y+2]], 3.5)
const arcDown = (ctx, x, y) => stroke(ctx, [[x-4.8,y],[x,y+5],[x+4.8,y]], 3.2)
function sparkle(ctx, x, y, s, color) {
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s); ctx.fillStyle = color; ctx.beginPath()
  ctx.moveTo(0,-8); ctx.quadraticCurveTo(1,-1,8,0); ctx.quadraticCurveTo(1,1,0,8); ctx.quadraticCurveTo(-1,1,-8,0); ctx.quadraticCurveTo(-1,-1,0,-8); ctx.fill(); ctx.restore()
}
function zed(ctx, x, y, s) {
  ctx.lineCap = 'round'; ctx.lineJoin = 'round'
  for (const [color, w] of [['#241a2b', s*.3 + 2.4], ['#e9b23c', s*.3]]) {
    ctx.strokeStyle = color; ctx.lineWidth = w
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x+s, y); ctx.lineTo(x, y+s); ctx.lineTo(x+s, y+s); ctx.stroke()
  }
}
// olhos: camada que pisca. rosto: boca, sobrancelhas e enfeites
const EYES = {
  feliz:    c => { pill(c, 60-EX, EY, 8.8, 14); pill(c, 60+EX, EY, 8.8, 14) },
  pensando: c => { pill(c, 62-EX, EY-2.4, 8.4, 12.8); pill(c, 62+EX, EY-2.4, 8.4, 12.8) },
  errou:    c => { pill(c, 60-EX, EY+1.5, 8.4, 11.6); pill(c, 60+EX, EY+1.5, 8.4, 11.6) },
  vitoria:  null,
  sono:     null,
  piscando: null,
}
const FACE = {
  feliz: smile,
  pensando: c => { stroke(c, [[46,27],[50,24.6],[55,26]], 2.3); stroke(c, [[66,21.8],[71,19.6],[76,22.6]], 2.3); stroke(c, [[58,47],[64,45.8]], 2.2) },
  errou: c => { stroke(c, [[45,28.6],[54,24.8]], 2.3); stroke(c, [[66,24.8],[75,28.6]], 2.3); stroke(c, [[55.5,48.6],[60,45],[64.5,48.6]], 2.2) },
  vitoria: c => { arcUp(c, 60-EX, EY); arcUp(c, 60+EX, EY); mouthOpen(c, 60, 43, 12, 8) },
  sono: c => { arcDown(c, 60-EX, EY); arcDown(c, 60+EX, EY); const [x,y] = onHead(60,47.5); c.fillStyle = INKC; c.beginPath(); c.ellipse(x, y, 2, 2.4, 0, 0, 7); c.fill() },
  piscando: c => { pill(c, 60-EX, EY, 8.8, 14); arcUp(c, 60+EX, EY); mouthOpen(c, 60, 44.5, 9, 5) },
}
const EXTRA = {
  pensando: c => { // balão do Pip: cartão, contorno de 2px e bico
    c.lineWidth = 1.8; c.lineJoin = 'round'; c.fillStyle = '#fffdf8'; c.strokeStyle = '#241a2b'
    c.beginPath(); c.moveTo(93, -1); c.arcTo(116, -1, 116, 20, 9); c.arcTo(116, 20, 83, 20, 9); c.lineTo(97, 20); c.lineTo(85, 27); c.lineTo(88, 19)
    c.arcTo(83, 17, 83, -1, 6); c.arcTo(83, -1, 116, -1, 9); c.closePath(); c.fill(); c.stroke()
    c.fillStyle = '#241a2b'; for (const x of [91.5, 99.5, 107.5]) { c.beginPath(); c.arc(x, 9.5, 2.5, 0, 7); c.fill() } },
  errou: c => { const [x,y] = big(onHead)(45.5, 17.5, 4.5); soft(c, () => { c.translate(x, y); c.rotate(-.55); c.fillStyle = '#f3e3c3'; c.beginPath(); c.roundRect(-10, -4.2, 20, 8.4, 4.2); c.fill() })
    c.save(); c.translate(x, y); c.rotate(-.55); c.fillStyle = '#c28d5c'; c.beginPath(); c.roundRect(-4, -3.6, 8, 7.2, 1.6); c.fill(); c.fillStyle = '#8a5a34'; for (const [a,b] of [[-1.6,-1.4],[1.6,-1.4],[-1.6,1.4],[1.6,1.4]]) { c.beginPath(); c.arc(a,b,.55,0,7); c.fill() } c.restore() },
  vitoria: c => { sparkle(c, 17, 42, 1.05, '#e9b23c'); sparkle(c, 104, 25, .85, '#a77bd9'); sparkle(c, 101, 56, .55, '#e9b23c'); sparkle(c, 22, 14, .6, '#a77bd9') },
  sono: c => { zed(c, 101, 41, 7); zed(c, 107, 27, 9) },
}
const oculos = big(c => {
  const eyes = [onHead(60-EX, EY, 5), onHead(60+EX, EY, 5)]
  soft(c, () => { c.strokeStyle = '#241a2b'; c.lineWidth = 2.1; c.lineCap = 'round'
    for (const [x,y] of eyes) { c.beginPath(); c.arc(x, y, 9.4, 0, 7); c.stroke() }
    c.beginPath(); c.moveTo(eyes[0][0]+9.2, eyes[0][1]-1); c.quadraticCurveTo(60, eyes[0][1]-4.6, eyes[1][0]-9.2, eyes[1][1]-1); c.stroke()
    c.beginPath(); c.moveTo(eyes[0][0]-9.4, eyes[0][1]); c.lineTo(33, eyes[0][1]-4); c.moveTo(eyes[1][0]+9.4, eyes[1][1]); c.lineTo(87, eyes[1][1]-4); c.stroke() })
  c.strokeStyle = 'rgba(255,255,255,.75)'; c.lineWidth = .9
  for (const [x,y] of eyes) { c.beginPath(); c.arc(x, y, 7.2, 3.7, 4.5); c.stroke() }
})
function shadow(c) {
  const blob = (rx, ry, a) => { c.save(); c.translate(60, 124.5); c.scale(rx, ry); const g = c.createRadialGradient(0,0,0,0,0,1)
    g.addColorStop(0, `rgba(36,20,40,${a})`); g.addColorStop(.55, `rgba(36,20,40,${a*.55})`); g.addColorStop(1, 'rgba(36,20,40,0)'); c.fillStyle = g; c.beginPath(); c.arc(0,0,1,0,7); c.fill(); c.restore() }
  blob(58, 8, .28); blob(40, 4.5, .42)
}

/* ---------- camadas e saída ---------- */
// desenha em supersample e reduz; frame em unidades, px = pixels por unidade na saída
function layer(draw, frame = F, px = 3.2, ss = 3) {
  const big = document.createElement('canvas'); big.width = Math.round(frame.w*px*ss); big.height = Math.round(frame.h*px*ss)
  const c = big.getContext('2d'); const k = big.width/frame.w
  c.setTransform(k, 0, 0, k, -frame.x*k, -frame.y*k); draw(c)
  const out = document.createElement('canvas'); out.width = Math.round(frame.w*px); out.height = Math.round(frame.h*px)
  const o = out.getContext('2d'); o.imageSmoothingQuality = 'high'; o.drawImage(big, 0, 0, out.width, out.height)
  return out
}
const fur = (...parts) => c => { seed = 7; for (const part of parts) { const list = []; part(list); paint(c, list) } }
// partes pintadas juntas, ordenadas em profundidade
const together = (...parts) => c => { seed = 7; const list = []; for (const part of parts) part(list); paint(c, list) }

const ARM = { x: -8, y: -16, w: 64, h: 32 }
function braco(list) {
  const flat = { gravity: .25, hide: null, ao: null }
  strands(list, { solid: tube([[0,0,0,5.6],[12,-2.5,0,5],[24,-2.5,0,5],[34,0,0,5.4]]), color: PLUM, len: 4, dens: 11, width: .42, ...flat })
  strands(list, { solid: ellipsoid(V(40,0,0), V(9,8.6,8)), color: WHITE, len: 2.6, dens: 14, width: .4, ...flat })
  strands(list, { solid: ellipsoid(V(40,-8,3), V(3.4,4,3.4)), color: WHITE, len: 2, dens: 14, width: .36, ...flat })
}
// o braço não usa a câmera inclinada do corpo
function armLayer() {
  return layer(c => { seed = 7; const list = []; braco(list); c.translate(0, 0)
    const dy = -project(V(0,0,0))[1]; c.translate(0, dy); paint(c, list) }, ARM, 3.2)
}

window.LAYERS = {
  sombra: () => layer(shadow),
  base: () => layer(together(body, head, collar)),
  ...Object.fromEntries(Object.keys(EYES).filter(m => EYES[m]).map(m => ['olhos-'+m, () => layer(big(c => EYES[m](c)))])),
  ...Object.fromEntries(Object.keys(FACE).map(m => ['rosto-'+m, () => layer(c => { if (m === 'vitoria') together(coroa)(c); if (m === 'sono') together(touca)(c); big(FACE[m])(c); EXTRA[m]?.(c) })])),
  'fase-cachecol': () => layer(together(cachecol)),
  'fase-oculos': () => layer(oculos),
  'fase-chapeu': () => layer(together(chapeu)),
  'fase-capa-atras': () => layer(together(capa)),
  'fase-dama': () => layer(together(dama)),
  'aula-corpo': () => layer(together(body)),
  'aula-cabeca': () => layer(together(head)),
  'aula-gola': () => layer(together(list => collar(list, true))),
  'aula-coroa': () => layer(together(coroa)),
  'aula-olhos': () => layer(big(c => EYES.feliz(c))),
  'aula-braco': armLayer,
}
const at = big(onHead)
window.META = { frame: F, arm: ARM, eyes: at(60, EY), eyesPensando: at(62, EY-2.4), eyesErrou: at(60, EY+1.5), mouth: at(60, 46), browL: at(50, 25), browR: at(70, 24) }

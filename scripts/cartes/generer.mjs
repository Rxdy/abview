// Génère les fonds de cartes des jours fériés d'AbView (967x270, thèmes clair et sombre).
// Usage : node scripts/cartes/generer.mjs [scène…]   (sans argument : toutes les scènes)
// Sortie : client/src/assets/card/<clair|sombre>/<scène>.webp (rendu x2). Rendu par Chromium (Playwright de abatelier/e2e)
// puis converti en WebP par ImageMagick (`convert`). Les scènes sont des SVG écrits à la main : décor sur les côtés,
// centre dégagé pour le texte de la carte.
import { chromium } from '../../../abatelier/e2e/node_modules/@playwright/test/index.mjs'
import { execFileSync } from 'node:child_process'
import { mkdirSync, writeFileSync, rmSync, mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const W = 967, H = 270
const SORTIE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../client/src/assets/card')

const alea = (graine) => () => { graine |= 0; graine = (graine + 0x6D2B79F5) | 0; let t = Math.imul(graine ^ (graine >>> 15), 1 | graine); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
const f = (n) => Math.round(n * 10) / 10

function etincelles(rnd, n, zones, couleur, rmax = 3) {
  let s = ''
  for (let i = 0; i < n; i++) {
    const [x0, x1] = zones[Math.floor(rnd() * zones.length)]
    const x = x0 + rnd() * (x1 - x0), y = rnd() * H, r = 0.8 + rnd() * rmax
    s += `<circle cx="${f(x)}" cy="${f(y)}" r="${f(r)}" fill="${couleur}" opacity="${f(0.3 + rnd() * 0.6)}"/>`
  }
  return s
}
const etoile = (cx, cy, R, r, n = 5, rot = -90) => {
  const pts = []
  for (let i = 0; i < n * 2; i++) {
    const a = ((rot + (i * 180) / n) * Math.PI) / 180, rr = i % 2 ? r : R
    pts.push(`${f(cx + rr * Math.cos(a))},${f(cy + rr * Math.sin(a))}`)
  }
  return pts.join(' ')
}
const bez = (p0, p1, p2, p3, t) => {
  const u = 1 - t
  return [0, 1].map((k) => u ** 3 * p0[k] + 3 * u * u * t * p1[k] + 3 * u * t * t * p2[k] + t ** 3 * p3[k])
}

// ---------- éléments ----------
function sapin(x, y, s, P) {
  const boules = [[-18, -30, P.rouge], [16, -44, P.or], [-8, -62, P.bleu], [14, -80, P.rouge], [-4, -100, P.or], [-22, -22, P.or], [24, -26, P.bleu]]
  return `<g transform="translate(${x},${y}) scale(${s})">
    <ellipse cx="0" cy="0" rx="46" ry="7" fill="${P.neige}" opacity=".9"/>
    <rect x="-6" y="-16" width="12" height="16" fill="#7a4b2a"/>
    <polygon points="-50,-14 50,-14 0,-72" fill="${P.vert}"/><polygon points="-40,-48 40,-48 0,-104" fill="${P.vert2}"/><polygon points="-30,-82 30,-82 0,-132" fill="${P.vert}"/>
    <path d="M-44,-18 Q-10,-34 40,-30 M-34,-52 Q-6,-66 32,-62 M-24,-86 Q-4,-96 22,-94" stroke="#fff" stroke-opacity=".55" stroke-width="3" fill="none"/>
    ${boules.map(([bx, by, c]) => `<circle cx="${bx}" cy="${by}" r="5" fill="${c}"/><circle cx="${bx - 1.5}" cy="${by - 1.5}" r="1.4" fill="#fff" opacity=".8"/>`).join('')}
    <polygon points="${etoile(0, -138, 11, 4.6)}" fill="${P.or}" filter="url(#lueur)"/></g>`
}
function cadeau(x, y, w, h, c, ruban) {
  return `<g transform="translate(${x},${y})"><rect width="${w}" height="${h}" rx="3" fill="${c}"/><rect x="${w / 2 - 4}" width="8" height="${h}" fill="${ruban}"/><rect y="${h / 2 - 4}" width="${w}" height="8" fill="${ruban}"/>
    <path d="M${w / 2},0 q-16,-16 -8,-18 q10,0 8,18 q-2,-18 8,-18 q8,2 -8,18" fill="none" stroke="${ruban}" stroke-width="3"/></g>`
}
function muguet(x, y, s, rot, P, miroir = false) {
  const p0 = [0, 0], p1 = [14, -70], p2 = [70, -110], p3 = [120, -84]
  let clochettes = ''
  for (let i = 0; i < 7; i++) {
    const t = 0.38 + i * 0.1, [cx, cy] = bez(p0, p1, p2, p3, t)
    const dx = 3, dy = 9 + i * 0.4
    clochettes += `<path d="M${f(cx)},${f(cy)} q${dx},4 ${dx},${dy}" stroke="${P.tige}" stroke-width="1.6" fill="none"/>
      <path d="M${f(cx + dx - 6)},${f(cy + dy)} q6,-8 12,0 q1,9 -6,10 q-7,-1 -6,-10z" fill="${P.cloche}" stroke="${P.contour}" stroke-width=".8"/>`
  }
  return `<g transform="translate(${x},${y}) scale(${miroir ? -1 : 1},1) rotate(${rot}) scale(${s})">
    <path d="M0,0 C22,-60 70,-100 122,-82 C80,-78 40,-46 0,0Z" fill="${P.feuille}"/><path d="M0,0 C-8,-52 10,-96 52,-118 C34,-80 24,-40 0,0Z" fill="${P.feuille2}"/>
    <path d="M${p0}C${p1} ${p2} ${p3}" stroke="${P.tige}" stroke-width="3" fill="none" stroke-linecap="round"/>${clochettes}</g>`
}
function flamme(x, y, s, P) {
  return `<g transform="translate(${x},${y}) scale(${s})"><path d="M0,0 C-16,-16 -10,-34 0,-58 C4,-44 18,-34 14,-14 C12,-6 6,-2 0,0Z" fill="url(#flamme)" filter="url(#lueur)"/>
    <path d="M1,-4 C-6,-12 -3,-22 2,-32 C6,-24 10,-16 7,-9 C5,-5 3,-4 1,-4Z" fill="${P.coeurFlamme}"/></g>`
}
function colombe(x, y, s, P, miroir = false) {
  return `<g transform="translate(${x},${y}) scale(${miroir ? -s : s},${s})" filter="url(#ombre)">
    <path d="M6,40 C22,18 54,16 76,32 C86,38 96,34 104,24 C100,42 86,54 66,52 C44,60 20,54 6,40Z" fill="${P.colombe}"/>
    <path d="M44,30 C48,2 74,-10 98,-8 C82,0 72,16 66,36Z" fill="${P.aile}"/><path d="M36,34 C34,10 52,-6 74,-12 C60,0 54,16 54,34Z" fill="${P.colombe}" opacity=".9"/>
    <path d="M10,36 l-14,-2 l12,-8z" fill="#f2a33a"/><circle cx="20" cy="30" r="2.2" fill="#2a2a2a"/>
    <path d="M100,28 C112,24 120,30 128,40 C116,40 108,38 100,34Z" fill="${P.colombe}"/></g>`
}
function citrouille(x, y, s, P) {
  return `<g transform="translate(${x},${y}) scale(${s})">
    <ellipse cx="0" cy="2" rx="58" ry="9" fill="#000" opacity=".18"/>
    <ellipse cx="-30" cy="-34" rx="30" ry="36" fill="${P.citrouille2}"/><ellipse cx="30" cy="-34" rx="30" ry="36" fill="${P.citrouille2}"/><ellipse cx="0" cy="-36" rx="38" ry="40" fill="${P.citrouille}"/>
    <path d="M-14,-72 q-4,36 0,70 M14,-72 q4,36 0,70" stroke="${P.citrouille2}" stroke-width="2.5" fill="none"/>
    <path d="M-3,-78 q-2,-14 8,-20 q-2,8 4,10 q-2,6 -6,10z" fill="${P.tigeC}"/>
    <polygon points="-22,-48 -10,-48 -16,-60" fill="${P.visage}"/><polygon points="10,-48 22,-48 16,-60" fill="${P.visage}"/>
    <path d="M-24,-30 L-14,-22 L-8,-30 L0,-20 L8,-30 L14,-22 L24,-30 L22,-16 L12,-12 L4,-18 L-4,-18 L-12,-12 L-22,-16Z" fill="${P.visage}"/></g>`
}
function chauveSouris(x, y, s, c, rot = 0) {
  return `<g transform="translate(${x},${y}) rotate(${rot}) scale(${s})" fill="${c}"><path d="M0,0 C-10,-14 -30,-12 -44,4 C-34,0 -28,6 -24,13 C-17,5 -8,8 0,14 C8,8 17,5 24,13 C28,6 34,0 44,4 C30,-12 10,-14 0,0Z"/><polygon points="-5,-4 -3,-13 0,-5 3,-13 5,-4"/></g>`
}
function drapeau(x, y, s, rot = 0, miroir = false) {
  const bande = (i, c) => {
    const pts = []
    for (let k = 0; k <= 10; k++) { const px = i * 38 + (k / 10) * 38; pts.push(`${f(px)},${f(Math.sin(px / 24) * 5)}`) }
    for (let k = 10; k >= 0; k--) { const px = i * 38 + (k / 10) * 38; pts.push(`${f(px)},${f(70 + Math.sin(px / 24) * 5)}`) }
    return `<polygon points="${pts.join(' ')}" fill="${c}"/>`
  }
  return `<g transform="translate(${x},${y}) scale(${miroir ? -1 : 1},1) rotate(${rot}) scale(${s})"><rect x="-4" y="-8" width="5" height="120" rx="2.5" fill="#8a6a43"/><circle cx="-1.5" cy="-11" r="5" fill="#d9a93b"/>
    ${bande(0, '#1d4fa8')}${bande(1, '#f6f6f6')}${bande(2, '#d52b32')}</g>`
}
function feuDartifice(x, y, R, couleurs, rnd) {
  let s = ''
  const n = 18
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2, c = couleurs[i % couleurs.length]
    const r1 = R * 0.25, r2 = R * (0.8 + rnd() * 0.2)
    s += `<line x1="${f(x + r1 * Math.cos(a))}" y1="${f(y + r1 * Math.sin(a))}" x2="${f(x + r2 * Math.cos(a))}" y2="${f(y + r2 * Math.sin(a))}" stroke="${c}" stroke-width="2.2" stroke-linecap="round"/>
      <circle cx="${f(x + (r2 + 6) * Math.cos(a))}" cy="${f(y + (r2 + 6) * Math.sin(a))}" r="2.4" fill="${c}"/>`
  }
  return `<g filter="url(#lueur)">${s}<circle cx="${x}" cy="${y}" r="4" fill="#fff"/></g>`
}
function coquelicot(x, y, s, P) {
  return `<g transform="translate(${x},${y}) scale(${s})"><path d="M0,0 C-6,30 4,60 0,86" stroke="${P.tige}" stroke-width="3" fill="none"/>
    <circle cx="-9" cy="-4" r="13" fill="${P.coquelicot}"/><circle cx="9" cy="-4" r="13" fill="${P.coquelicot}"/><circle cx="0" cy="-14" r="13" fill="${P.coquelicot2}"/><circle cx="0" cy="6" r="13" fill="${P.coquelicot2}"/>
    <circle cx="0" cy="-4" r="5" fill="#2a1a1a"/></g>`
}
function bleuet(x, y, s, P) {
  return `<g transform="translate(${x},${y}) scale(${s})"><path d="M0,0 C4,30 -4,60 0,86" stroke="${P.tige}" stroke-width="3" fill="none"/>
    <polygon points="${etoile(0, 0, 17, 7, 9, -90)}" fill="${P.bleuet}"/><circle cx="0" cy="0" r="4" fill="#26225a"/></g>`
}
const herbe = (x0, x1, y, c, rnd) => {
  let s = ''
  for (let x = x0; x < x1; x += 5 + rnd() * 5) { const h = 14 + rnd() * 26; s += `<path d="M${f(x)},${y} q${f(rnd() * 8 - 4)},${-h / 2} ${f(rnd() * 12 - 6)},${-h}" stroke="${c}" stroke-width="2.2" fill="none" stroke-linecap="round"/>` }
  return s
}

// ---------- scènes : { clair, sombre } → { fond: [haut, bas], draw(P, rnd) } ----------
const SCENES = {
  christmas: {
    clair: { fond: ['#e6f1ff', '#fdfcff'], P: { vert: '#2f8f5b', vert2: '#267a4c', rouge: '#d93a3a', or: '#f2b632', bleu: '#3b7bd6', neige: '#ffffff', flocon: '#9ec3ea', etincelle: '#9ec3ea' } },
    sombre: { fond: ['#0a1a38', '#1d3159'], P: { vert: '#2a9a62', vert2: '#1f8052', rouge: '#f0505a', or: '#ffd35a', bleu: '#5aa0ff', neige: '#dfe9ff', flocon: '#cfe0ff', etincelle: '#ffe8a0' } },
    draw(P, rnd) {
      return etincelles(rnd, 70, [[0, 300], [670, 967]], P.etincelle, 2.6) +
        sapin(70, 262, 1.25, P) + sapin(150, 266, 0.85, P) + sapin(905, 262, 1.25, P) + sapin(822, 266, 0.85, P) +
        cadeau(196, 238, 34, 26, P.rouge, P.or) + cadeau(226, 246, 26, 18, P.bleu, '#fff') + cadeau(740, 238, 34, 26, P.bleu, '#fff') + cadeau(706, 246, 26, 18, P.rouge, P.or) +
        `<g fill="${P.flocon}" opacity=".85">${Array.from({ length: 14 }, (_, i) => { const x = (i % 2 ? 250 + rnd() * 50 : 670 + rnd() * 40); return `<polygon points="${etoile(f(x), f(20 + rnd() * 200), 6, 2, 6, 0)}"/>` }).join('')}</g>` +
        `<ellipse cx="483" cy="276" rx="520" ry="22" fill="${P.neige}" opacity=".7" filter="url(#flou)"/>`
    },
  },
  labor: {
    clair: { fond: ['#eaf7e4', '#fbfff8'], P: { tige: '#3d8a43', feuille: '#5fb36a', feuille2: '#79c883', cloche: '#ffffff', contour: '#b9d8bd', herbe: '#6fbf76', etincelle: '#ffffff' } },
    sombre: { fond: ['#0d2a1d', '#17432d'], P: { tige: '#6fcf7a', feuille: '#2f8a4d', feuille2: '#3ea15e', cloche: '#f4fff4', contour: '#a6dcb0', herbe: '#2f8a4d', etincelle: '#d6ffd9' } },
    draw(P, rnd) {
      return etincelles(rnd, 60, [[0, 300], [670, 967]], P.etincelle, 2.4) + herbe(0, 280, 270, P.herbe, rnd) + herbe(690, 967, 270, P.herbe, rnd) +
        muguet(30, 268, 1.35, -8, P) + muguet(120, 270, 1.0, 10, P) + muguet(937, 268, 1.35, -8, P, true) +
        muguet(847, 270, 1.0, 10, P, true)
    },
  },
  pentecote: {
    clair: { fond: ['#fff0e2', '#ffe3d6'], P: { colombe: '#ffffff', aile: '#f1e9e4', coeurFlamme: '#ffe27a', rayon: '#ffb36b', etincelle: '#ff9a5a' } },
    sombre: { fond: ['#2a0c12', '#4d1a1c'], P: { colombe: '#fffaf4', aile: '#e8dccf', coeurFlamme: '#fff0a0', rayon: '#ff9a4a', etincelle: '#ffb36b' } },
    draw(P, rnd) {
      let rayons = ''
      for (let i = 0; i < 14; i++) { const a = (-70 + i * 10) * Math.PI / 180; rayons += `<line x1="150" y1="170" x2="${f(150 + 260 * Math.cos(a))}" y2="${f(170 - 260 * Math.sin(-a) * -1)}" stroke="${P.rayon}" stroke-width="2" opacity=".18"/>` }
      return etincelles(rnd, 60, [[0, 300], [670, 967]], P.etincelle, 2.4) +
        `<circle cx="120" cy="120" r="120" fill="url(#halo)"/><circle cx="850" cy="120" r="120" fill="url(#halo)"/>` +
        colombe(36, 84, 1.45, P) + colombe(930, 90, 1.1, P, true) +
        flamme(40, 230, 0.9, P) + flamme(86, 252, 1.2, P) + flamme(150, 236, 1.0, P) + flamme(210, 256, 0.8, P) +
        flamme(930, 238, 0.9, P) + flamme(878, 256, 1.2, P) + flamme(808, 240, 1.0, P) + flamme(748, 258, 0.8, P)
    },
  },
  halloween: {
    clair: { fond: ['#fff0d8', '#ffd7a3'], P: { citrouille: '#f58a1f', citrouille2: '#e06f10', tigeC: '#5b7a2e', visage: '#6b2e0a', chauve: '#3a2a4a', toile: '#6b4a2a', lune: '#fff3c4', etincelle: '#e8a24a' } },
    sombre: { fond: ['#160d2a', '#2f1a4d'], P: { citrouille: '#ff9a2e', citrouille2: '#e8780f', tigeC: '#7aa63a', visage: '#ffe27a', chauve: '#7a68b0', toile: '#b8a8e8', lune: '#fff3c4', etincelle: '#ffd37a' } },
    draw(P, rnd) {
      return etincelles(rnd, 50, [[0, 300], [670, 967]], P.etincelle, 2.2) +
        `<circle cx="868" cy="66" r="92" fill="url(#halo)"/><circle cx="868" cy="66" r="38" fill="${P.lune}"/><circle cx="856" cy="56" r="6" fill="#000" opacity=".08"/><circle cx="880" cy="78" r="9" fill="#000" opacity=".07"/>` +
        citrouille(70, 264, 1.15, P) + citrouille(168, 268, 0.72, P) + citrouille(880, 266, 0.95, P) + citrouille(792, 268, 0.62, P) +
        chauveSouris(210, 60, 0.9, P.chauve, -10) + chauveSouris(120, 28, 0.6, P.chauve, 8) + chauveSouris(740, 40, 0.8, P.chauve, 6) + chauveSouris(690, 96, 0.55, P.chauve, -8) +
        `<path d="M0,0 L120,0 Q60,20 0,120Z" fill="none" stroke="${P.toile}" stroke-opacity=".4" stroke-width="1.5"/><path d="M0,0 Q40,40 0,120 M0,0 Q70,50 40,100 M0,0 L90,60" stroke="${P.toile}" stroke-opacity=".4" stroke-width="1.5" fill="none"/>`
    },
  },
  bastille: {
    clair: { fond: ['#e4eeff', '#fdfdff'], P: { feu: ['#1d4fa8', '#d52b32', '#8fb2e8'], conf: ['#1d4fa8', '#d52b32', '#c9d3e6'] } },
    sombre: { fond: ['#080e2c', '#18204a'], P: { feu: ['#5a8cff', '#ff5a64', '#ffffff'], conf: ['#5a8cff', '#ff5a64', '#ffffff'] } },
    draw(P, rnd) {
      let confettis = ''
      for (let i = 0; i < 46; i++) { const zone = i % 2 ? [670, 967] : [0, 300]; const x = zone[0] + rnd() * (zone[1] - zone[0]); confettis += `<rect x="${f(x)}" y="${f(rnd() * H)}" width="${f(4 + rnd() * 5)}" height="${f(2 + rnd() * 3)}" fill="${P.conf[i % 3]}" opacity=".75" transform="rotate(${f(rnd() * 180)} ${f(x)} 100)"/>` }
      return confettis + feuDartifice(120, 70, 52, P.feu, rnd) + feuDartifice(230, 120, 34, P.feu, rnd) + feuDartifice(850, 80, 50, P.feu, rnd) + feuDartifice(740, 130, 30, P.feu, rnd) +
        drapeau(28, 138, 1.0, -4) + drapeau(939, 138, 1.0, 4, true)
    },
  },
  memorial: {
    clair: { fond: ['#edf1f8', '#f9f9f7'], P: { tige: '#6a9a58', coquelicot: '#d8312f', coquelicot2: '#c42524', bleuet: '#4a6fd0', herbe: '#79a666', etincelle: '#c8d0e0' } },
    sombre: { fond: ['#10161f', '#1f2937'], P: { tige: '#6fae62', coquelicot: '#ef4a47', coquelicot2: '#d93a38', bleuet: '#6f8ff0', herbe: '#3f7a4a', etincelle: '#8fa0c0' } },
    draw(P, rnd) {
      return etincelles(rnd, 40, [[0, 300], [670, 967]], P.etincelle, 2) + herbe(0, 290, 270, P.herbe, rnd) + herbe(680, 967, 270, P.herbe, rnd) +
        coquelicot(40, 190, 1.2, P) + bleuet(96, 200, 1.0, P) + coquelicot(150, 206, 0.9, P) + bleuet(206, 214, 0.8, P) +
        coquelicot(930, 190, 1.2, P) + bleuet(874, 200, 1.0, P) + coquelicot(818, 206, 0.9, P) + bleuet(762, 214, 0.8, P)
    },
  },
}

function svg(nom, theme) {
  const sc = SCENES[nom], t = sc[theme]
  const rnd = alea([...nom].reduce((a, c) => a + c.charCodeAt(0), 0) * (theme === 'clair' ? 3 : 7))
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <defs>
    <linearGradient id="fond" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${t.fond[0]}"/><stop offset="1" stop-color="${t.fond[1]}"/></linearGradient>
    <radialGradient id="halo"><stop offset="0" stop-color="${theme === 'sombre' ? '#ffd9a0' : '#fff'}" stop-opacity="${theme === 'sombre' ? '.35' : '.9'}"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>
    <linearGradient id="flamme" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#e3342f"/><stop offset=".6" stop-color="#ff8a2a"/><stop offset="1" stop-color="#ffd23f"/></linearGradient>
    <filter id="lueur" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="2.2" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
    <filter id="flou" x="-10%" y="-100%" width="120%" height="300%"><feGaussianBlur stdDeviation="8"/></filter>
    <filter id="ombre" x="-20%" y="-20%" width="150%" height="150%"><feDropShadow dx="0" dy="3" stdDeviation="3" flood-opacity=".25"/></filter>
  </defs>
  <rect width="${W}" height="${H}" rx="10" fill="url(#fond)"/>
  ${sc.draw(t.P, rnd)}
</svg>`
}

const voulues = process.argv.slice(2).filter((a) => SCENES[a])
const scenes = voulues.length ? voulues : Object.keys(SCENES)
const tmp = mkdtempSync(path.join(tmpdir(), 'cartes-'))
const nav = await chromium.launch({ executablePath: process.env.CHROMIUM || undefined })
const page = await nav.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 2 })
for (const theme of ['clair', 'sombre']) {
  mkdirSync(path.join(SORTIE, theme === 'clair' ? 'light' : 'dark'), { recursive: true })
  for (const nom of scenes) {
    const dossier = theme === 'clair' ? 'light' : 'dark'
    await page.setContent(`<body style="margin:0;background:transparent">${svg(nom, theme)}</body>`)
    const png = path.join(tmp, `${dossier}-${nom}.png`)
    await page.screenshot({ path: png, omitBackground: true, clip: { x: 0, y: 0, width: W, height: H } })
    const cible = path.join(SORTIE, dossier, `${nom}.webp`)
    execFileSync('convert', [png, '-quality', '88', '-define', 'webp:method=6', cible])
    console.log(`${dossier}/${nom}.webp`)
  }
}
await nav.close()
rmSync(tmp, { recursive: true, force: true })

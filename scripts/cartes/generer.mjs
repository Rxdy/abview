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


let compteur = 0
function flute(x, y, s, rot, P) {
  return `<g transform="translate(${x},${y}) rotate(${rot}) scale(${s})">
    <path d="M-13,-84 L13,-84 L9,-34 Q0,-22 -9,-34Z" fill="${P.verre}" stroke="${P.contourVerre}" stroke-width="1.8"/>
    <path d="M-11.4,-62 L11.4,-62 L9,-34 Q0,-22 -9,-34Z" fill="${P.champagne}"/>
    <rect x="-2" y="-26" width="4" height="19" fill="${P.contourVerre}"/><ellipse cx="0" cy="-6" rx="15" ry="3.6" fill="${P.contourVerre}"/>
    ${[[-4, -54, 1.8], [4, -46, 1.3], [-1, -40, 1.1], [3, -58, 1.4]].map(([bx, by, r]) => `<circle cx="${bx}" cy="${by}" r="${r}" fill="#fff" opacity=".85"/>`).join('')}
    <path d="M-9,-80 L-8,-48" stroke="#fff" stroke-opacity=".55" stroke-width="2.4" stroke-linecap="round"/></g>`
}
function ballon(x, y, s, c, rot = 0) {
  return `<g transform="translate(${x},${y}) rotate(${rot}) scale(${s})">
    <path d="M0,30 C-8,60 8,80 0,110" stroke="#8a8f99" stroke-width="1.4" fill="none" opacity=".8"/>
    <ellipse cx="0" cy="0" rx="24" ry="30" fill="${c}"/><path d="M-4,30 L4,30 L0,37Z" fill="${c}"/>
    <ellipse cx="-9" cy="-12" rx="5" ry="9" fill="#fff" opacity=".45" transform="rotate(20 -9 -12)"/></g>`
}
function oeuf(x, y, s, base, motif, accent, rot = 0) {
  const id = `oe${compteur++}`
  const deco = {
    bandes: `<rect x="-30" y="-12" width="60" height="7" fill="${accent}"/><rect x="-30" y="2" width="60" height="7" fill="${accent}" opacity=".85"/>`,
    pois: [[-8, -14], [8, -6], [-4, 6], [10, 14], [-12, 4], [2, -22]].map(([a, b]) => `<circle cx="${a}" cy="${b}" r="3.6" fill="${accent}"/>`).join(''),
    zigzag: `<polyline points="-24,0 -16,-8 -8,0 0,-8 8,0 16,-8 24,0" fill="none" stroke="${accent}" stroke-width="5"/><polyline points="-24,14 -16,6 -8,14 0,6 8,14 16,6 24,14" fill="none" stroke="${accent}" stroke-width="3.5"/>`,
  }[motif]
  return `<g transform="translate(${x},${y}) rotate(${rot}) scale(${s})"><clipPath id="${id}"><ellipse cx="0" cy="0" rx="22" ry="28"/></clipPath>
    <ellipse cx="0" cy="0" rx="22" ry="28" fill="${base}"/><g clip-path="url(#${id})">${deco}</g><ellipse cx="-8" cy="-14" rx="4" ry="8" fill="#fff" opacity=".35" transform="rotate(25 -8 -14)"/></g>`
}
function lapin(x, y, s, P, miroir = false) {
  return `<g transform="translate(${x},${y}) scale(${miroir ? -s : s},${s})">
    <ellipse cx="0" cy="2" rx="46" ry="7" fill="#000" opacity=".12"/>
    <circle cx="-30" cy="-26" r="10" fill="#fff"/><ellipse cx="0" cy="-30" rx="32" ry="28" fill="${P.lapin}"/><ellipse cx="0" cy="-22" rx="20" ry="18" fill="${P.ventre}"/>
    <ellipse cx="-12" cy="-112" rx="9" ry="28" fill="${P.lapin}" transform="rotate(-8 -12 -112)"/><ellipse cx="12" cy="-112" rx="9" ry="28" fill="${P.lapin}" transform="rotate(10 12 -112)"/>
    <ellipse cx="-12" cy="-110" rx="4.5" ry="20" fill="${P.rose}" transform="rotate(-8 -12 -110)"/><ellipse cx="12" cy="-110" rx="4.5" ry="20" fill="${P.rose}" transform="rotate(10 12 -110)"/>
    <circle cx="0" cy="-70" r="26" fill="${P.lapin}"/><circle cx="-9" cy="-74" r="3" fill="#2a2230"/><circle cx="9" cy="-74" r="3" fill="#2a2230"/>
    <circle cx="-8.2" cy="-75" r="1" fill="#fff"/><circle cx="9.8" cy="-75" r="1" fill="#fff"/>
    <path d="M-3.5,-66 L3.5,-66 L0,-61Z" fill="${P.rose}"/><path d="M0,-61 q-4,5 -8,2 M0,-61 q4,5 8,2" stroke="#8a6a5a" stroke-width="1.4" fill="none"/>
    <circle cx="-17" cy="-64" r="5" fill="${P.rose}" opacity=".5"/><circle cx="17" cy="-64" r="5" fill="${P.rose}" opacity=".5"/>
    <ellipse cx="-12" cy="-4" rx="9" ry="5" fill="${P.lapin}"/><ellipse cx="12" cy="-4" rx="9" ry="5" fill="${P.lapin}"/></g>`
}
function marguerite(x, y, s, P, tige = true) {
  return `<g transform="translate(${x},${y}) scale(${s})">${tige ? `<path d="M0,0 C3,22 -3,40 0,60" stroke="${P.tigeFleur}" stroke-width="2.6" fill="none"/>` : ''}
    ${Array.from({ length: 9 }, (_, i) => `<ellipse cx="0" cy="-13" rx="4.6" ry="9" fill="${P.petale}" transform="rotate(${i * 40})"/>`).join('')}<circle cx="0" cy="0" r="5.4" fill="${P.coeur}"/></g>`
}
function fanions(x0, y0, x1, y1, creux, couleurs, n = 7) {
  let s = `<path d="M${x0},${y0} Q${(x0 + x1) / 2},${(y0 + y1) / 2 + creux} ${x1},${y1}" stroke="#8a8f99" stroke-width="1.4" fill="none"/>`
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n, u = 1 - t, px = u * u * x0 + 2 * u * t * ((x0 + x1) / 2) + t * t * x1, py = u * u * y0 + 2 * u * t * ((y0 + y1) / 2 + creux) + t * t * y1
    s += `<polygon points="${f(px - 9)},${f(py)} ${f(px + 9)},${f(py)} ${f(px)},${f(py + 22)}" fill="${couleurs[i % couleurs.length]}"/>`
  }
  return s
}


function croissant(x, y, R, c, rot = 0) {
  const r = R * 1.25 // rayon de l'arc intérieur : plus grand que R, sinon l'arc se confond avec l'extérieur et le croissant est vide
  return `<g transform="translate(${x},${y}) rotate(${rot})" filter="url(#lueur)"><path d="M0,${-R} A${R},${R} 0 1 0 0,${R} A${r},${r} 0 0 1 0,${-R}Z" fill="${c}"/></g>`
}
function fanous(x, haut, y, s, P) {
  return `<g transform="translate(${x},0)"><line x1="0" y1="${haut}" x2="0" y2="${y}" stroke="${P.cadre}" stroke-width="1.6"/>
    <g transform="translate(0,${y}) scale(${s})"><circle cx="0" cy="40" r="46" fill="url(#halo)"/>
    <path d="M-8,0 L8,0 L14,14 L-14,14Z" fill="${P.cadre}"/><circle cx="0" cy="-3" r="3.4" fill="${P.cadre}"/>
    <path d="M-14,14 L14,14 C26,30 26,52 14,68 L-14,68 C-26,52 -26,30 -14,14Z" fill="${P.verre}" stroke="${P.cadre}" stroke-width="2.4"/>
    <path d="M-5,16 C-12,32 -12,52 -5,66 M5,16 C12,32 12,52 5,66 M0,14 L0,68" stroke="${P.cadre}" stroke-width="1.6" fill="none"/>
    <path d="M-14,68 L14,68 L8,78 L-8,78Z" fill="${P.cadre}"/><path d="M0,78 L0,88 M-4,78 L-6,86 M4,78 L6,86" stroke="${P.cadre}" stroke-width="1.8"/>
    <circle cx="0" cy="40" r="6" fill="#fff" opacity=".7"/></g></g>`
}
function mosquee(x, y, s, c, miroir = false) {
  return `<g transform="translate(${x},${y}) scale(${miroir ? -s : s},${s})" fill="${c}">
    <rect x="-70" y="-30" width="140" height="30"/><path d="M-44,-30 C-44,-78 44,-78 44,-30Z"/><rect x="-2" y="-96" width="4" height="22"/>
    <path d="M-2,-96 a5,5 0 1 0 4,0" fill="none" stroke="${c}" stroke-width="2"/>
    <rect x="60" y="-110" width="14" height="110"/><path d="M58,-110 L76,-110 L67,-132Z"/><rect x="-74" y="-90" width="14" height="90"/><path d="M-76,-90 L-58,-90 L-67,-112Z"/></g>`
}
function brancheOlivier(x, y, s, rot, P, miroir = false) {
  let feuilles = ''
  for (let i = 0; i < 8; i++) {
    const t = 0.12 + i * 0.11, [cx, cy] = bez([0, 0], [20, -50], [70, -80], [124, -70], t)
    feuilles += `<ellipse cx="${f(cx)}" cy="${f(cy - 9)}" rx="4.4" ry="12" fill="${P.olive}" transform="rotate(${-24 - i * 3} ${f(cx)} ${f(cy)})"/><ellipse cx="${f(cx)}" cy="${f(cy + 9)}" rx="4.4" ry="12" fill="${P.olive2}" transform="rotate(${24 + i * 3} ${f(cx)} ${f(cy)})"/>`
  }
  feuilles += `<ellipse cx="128" cy="-72" rx="5" ry="13" fill="${P.olive}" transform="rotate(70 128 -72)"/>`
  return `<g transform="translate(${x},${y}) scale(${miroir ? -1 : 1},1) rotate(${rot}) scale(${s})"><path d="M0,0 C20,-50 70,-80 124,-70" stroke="${P.tigeO}" stroke-width="2.6" fill="none"/>${feuilles}</g>`
}
function croix(x, y, s, c) {
  return `<g transform="translate(${x},${y}) scale(${s})" filter="url(#lueur)"><rect x="-5" y="-48" width="10" height="96" rx="2" fill="${c}"/><rect x="-24" y="-26" width="48" height="10" rx="2" fill="${c}"/></g>`
}
function bougie(x, y, s, P) {
  return `<g transform="translate(${x},${y}) scale(${s})"><circle cx="0" cy="-52" r="40" fill="url(#halo)"/>
    <rect x="-9" y="-40" width="18" height="40" rx="2" fill="${P.cire}"/><rect x="-9" y="-40" width="18" height="6" rx="2" fill="#fff" opacity=".4"/><path d="M-9,-34 q4,10 0,18" stroke="${P.cire2}" stroke-width="2" fill="none"/>
    <line x1="0" y1="-40" x2="0" y2="-46" stroke="#4a3a2a" stroke-width="1.6"/>
    <path d="M0,-46 C-9,-56 -6,-66 0,-80 C4,-68 10,-58 0,-46Z" fill="url(#flamme)" filter="url(#lueur)"/></g>`
}
function lys(x, y, s, rot, P) {
  const petale = (a) => `<path d="M0,0 C-9,-16 -7,-34 0,-48 C7,-34 9,-16 0,0Z" fill="${P.lys}" stroke="${P.contourLys}" stroke-width="1" transform="rotate(${a})"/>`
  return `<g transform="translate(${x},${y}) rotate(${rot}) scale(${s})"><path d="M0,0 C4,30 -4,60 0,92" stroke="${P.feuilleLys}" stroke-width="3.4" fill="none"/>
    <path d="M0,70 C-24,64 -34,44 -30,28 C-16,40 -6,54 0,70Z" fill="${P.feuilleLys}"/><path d="M0,60 C22,56 30,40 28,26 C16,36 6,46 0,60Z" fill="${P.feuilleLys}" opacity=".85"/>
    ${petale(-38)}${petale(38)}${petale(-14)}${petale(14)}${petale(0)}
    <g stroke="#e0a82e" stroke-width="1.6"><line x1="0" y1="-8" x2="-6" y2="-28"/><line x1="0" y1="-8" x2="6" y2="-28"/><line x1="0" y1="-8" x2="0" y2="-32"/></g></g>`
}

// ---------- scènes : { clair, sombre } → { fond: [haut, bas], draw(P, rnd) } ----------
function coeur(x, y, s, c, rot = 0, reflet = true) {
  return `<g transform="translate(${x},${y}) rotate(${rot}) scale(${s})"><path d="M0,26 C-46,-4 -26,-40 0,-16 C26,-40 46,-4 0,26Z" fill="${c}"/>${reflet ? '<ellipse cx="-15" cy="-14" rx="6" ry="10" fill="#fff" opacity=".4" transform="rotate(35 -15 -14)"/>' : ''}</g>`
}
function masque(x, y, s, P, rot = 0, miroir = false) {
  return `<g transform="translate(${x},${y}) rotate(${rot}) scale(${miroir ? -s : s},${s})">
    <path d="M12,10 C30,30 54,44 76,70" stroke="#8a6a3a" stroke-width="3" fill="none" stroke-linecap="round"/>
    <path d="M-34,0 C-34,-18 -12,-24 0,-10 C12,-24 34,-18 34,0 C34,14 16,20 9,6 L-9,6 C-16,20 -34,14 -34,0Z" fill="${P.masque}"/>
    <ellipse cx="-19" cy="-1" rx="9" ry="6.5" fill="${P.fond}"/><ellipse cx="19" cy="-1" rx="9" ry="6.5" fill="${P.fond}"/>
    <path d="M-34,-6 L-28,-9 M34,-6 L28,-9 M0,-12 L0,-6" stroke="${P.or}" stroke-width="3"/>
    <circle cx="-30" cy="-12" r="3" fill="${P.or}"/><circle cx="30" cy="-12" r="3" fill="${P.or}"/><circle cx="0" cy="-10" r="3" fill="${P.or}"/>
    <path d="M30,-8 C46,-44 62,-46 70,-70 C56,-56 48,-52 40,-34 M34,-14 C58,-30 72,-26 86,-44 C70,-40 58,-38 38,-22" fill="${P.plume}" stroke="${P.plume}" stroke-width="2"/></g>`
}
function chapeauPointu(x, y, s, c1, c2, rot = 0) {
  return `<g transform="translate(${x},${y}) rotate(${rot}) scale(${s})"><polygon points="-26,0 26,0 0,-72" fill="${c1}"/>
    <polygon points="-17,-20 17,-20 12,-34 -12,-34" fill="${c2}" opacity=".9"/><polygon points="-9,-42 9,-42 5,-56 -5,-56" fill="${c2}" opacity=".9"/>
    <circle cx="0" cy="-74" r="7" fill="${c2}"/><ellipse cx="0" cy="1" rx="26" ry="5" fill="${c2}"/></g>`
}
function serpentin(x0, y0, x1, y1, amp, c, n = 6, ep = 4) {
  let d = `M${x0},${y0}`
  for (let i = 1; i <= n; i++) { const t = i / n, xm = x0 + (x1 - x0) * (t - 0.5 / n), xe = x0 + (x1 - x0) * t, ym = y0 + (y1 - y0) * (t - 0.5 / n) + (i % 2 ? -amp : amp), ye = y0 + (y1 - y0) * t; d += ` Q${f(xm)},${f(ym)} ${f(xe)},${f(ye)}` }
  return `<path d="${d}" stroke="${c}" stroke-width="${ep}" fill="none" stroke-linecap="round"/>`
}
function rose(x, y, s, P, rot = 0, tige = true) {
  return `<g transform="translate(${x},${y}) rotate(${rot}) scale(${s})">${tige ? `<path d="M0,0 C4,26 -4,46 0,72" stroke="${P.tige}" stroke-width="3" fill="none"/><path d="M1,40 C14,30 24,34 28,24 C20,40 12,42 1,40Z" fill="${P.tige}"/>` : ''}
    <circle r="17" fill="${P.rose2}"/><path d="M-14,-4 C-14,-18 14,-18 14,-4 C14,10 -14,10 -14,-4Z" fill="${P.rose}"/>
    <path d="M-9,-3 C-9,-12 9,-12 9,-3 C9,5 -9,5 -9,-3Z" fill="${P.rose2}"/><path d="M-4,-2 C-4,-7 4,-7 4,-2 C4,2 -4,2 -4,-2Z" fill="${P.rose}"/></g>`
}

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

  newyear: {
    clair: { fond: ['#fdf3e0', '#e9efff'], P: { verre: '#ffffff55', contourVerre: '#b9a36a', champagne: '#f2c24a', feu: ['#d9a21b', '#3b6fd6', '#e0568a'], conf: ['#d9a21b', '#3b6fd6', '#e0568a'], etincelle: '#d9a21b' } },
    sombre: { fond: ['#090d2a', '#1f2656'], P: { verre: '#ffffff22', contourVerre: '#e9dcae', champagne: '#ffcf4a', feu: ['#ffcf4a', '#5aa0ff', '#ff6fa8'], conf: ['#ffcf4a', '#5aa0ff', '#ff6fa8'], etincelle: '#ffe9a0' } },
    draw(P, rnd) {
      let confettis = ''
      for (let i = 0; i < 50; i++) { const zone = i % 2 ? [670, 967] : [0, 300]; const x = zone[0] + rnd() * (zone[1] - zone[0]); confettis += `<rect x="${f(x)}" y="${f(rnd() * H)}" width="${f(4 + rnd() * 5)}" height="${f(2 + rnd() * 3)}" fill="${P.conf[i % 3]}" opacity=".8" transform="rotate(${f(rnd() * 180)} ${f(x)} 100)"/>` }
      return etincelles(rnd, 50, [[0, 300], [670, 967]], P.etincelle, 2.4) + confettis +
        feuDartifice(110, 66, 50, P.feu, rnd) + feuDartifice(215, 108, 32, P.feu, rnd) + feuDartifice(858, 74, 48, P.feu, rnd) + feuDartifice(752, 120, 30, P.feu, rnd) +
        flute(66, 264, 1.5, 9, P) + flute(116, 264, 1.5, -9, P) + flute(901, 264, 1.5, -9, P) + flute(851, 264, 1.5, 9, P) +
        `<g filter="url(#lueur)" fill="${P.champagne}"><polygon points="${etoile(150, 168, 8, 3.4)}"/><polygon points="${etoile(820, 176, 8, 3.4)}"/></g>`
    },
  },
  paques: {
    clair: { fond: ['#fde9f3', '#f0f8e6'], P: { lapin: '#d6b79a', ventre: '#f3e4d4', rose: '#f0a8b8', herbe: '#7cc66f', petale: '#ffffff', coeur: '#f6c445', tigeFleur: '#5fae58', etincelle: '#ffffff', oeufs: ['#f7a8c4', '#8fc7f2', '#ffd36a', '#b9a4ea', '#9fdcb0'] } },
    sombre: { fond: ['#1b1740', '#2c2c58'], P: { lapin: '#c9a98c', ventre: '#e8d5c2', rose: '#f09ab0', herbe: '#2f8a4d', petale: '#f7f3ff', coeur: '#ffd155', tigeFleur: '#3f9a5a', etincelle: '#d8d0ff', oeufs: ['#f48fb6', '#6fb4f0', '#ffcc55', '#a690e8', '#7ed3a0'] } },
    draw(P, rnd) {
      const O = P.oeufs
      return etincelles(rnd, 45, [[0, 300], [670, 967]], P.etincelle, 2.4) + herbe(0, 300, 270, P.herbe, rnd) + herbe(670, 967, 270, P.herbe, rnd) +
        lapin(72, 262, 1.05, P) + oeuf(150, 244, 0.95, O[0], 'bandes', '#fff', 6) + oeuf(196, 252, 0.75, O[1], 'pois', '#fff', -8) + oeuf(236, 256, 0.6, O[2], 'zigzag', '#fff', 10) +
        oeuf(735, 256, 0.6, O[3], 'zigzag', '#fff', -10) + oeuf(774, 252, 0.75, O[4], 'pois', '#fff', 8) + oeuf(822, 244, 0.95, O[1], 'bandes', '#fff', -6) + lapin(896, 262, 1.05, P, true) +
        marguerite(30, 170, 1.0, P) + marguerite(272, 190, 0.8, P) + marguerite(700, 190, 0.8, P) + marguerite(940, 170, 1.0, P)
    },
  },
  anniversaire: {
    clair: { fond: ['#fff0f6', '#fffbe8'], P: { fanions: ['#f26a8d', '#ffc93c', '#4cc3d9', '#8e7cf0'], ballons: ['#f26a8d', '#ffc93c', '#4cc3d9', '#8e7cf0', '#6bd18a'], rouge: '#f26a8d', or: '#ffc93c', bleu: '#4cc3d9', etincelle: '#f0a0c0', conf: ['#f26a8d', '#ffc93c', '#4cc3d9', '#8e7cf0'] } },
    sombre: { fond: ['#1c1434', '#3a2150'], P: { fanions: ['#ff7aa0', '#ffd24a', '#5fd6ec', '#a690ff'], ballons: ['#ff7aa0', '#ffd24a', '#5fd6ec', '#a690ff', '#7ee59d'], rouge: '#ff7aa0', or: '#ffd24a', bleu: '#5fd6ec', etincelle: '#ffd0e4', conf: ['#ff7aa0', '#ffd24a', '#5fd6ec', '#a690ff'] } },
    draw(P, rnd) {
      let confettis = ''
      for (let i = 0; i < 60; i++) { const zone = i % 2 ? [670, 967] : [0, 300]; const x = zone[0] + rnd() * (zone[1] - zone[0]); confettis += `<rect x="${f(x)}" y="${f(rnd() * H)}" width="${f(4 + rnd() * 6)}" height="${f(2 + rnd() * 3)}" fill="${P.conf[i % 4]}" opacity=".8" transform="rotate(${f(rnd() * 180)} ${f(x)} 100)"/>` }
      const B = P.ballons
      return etincelles(rnd, 30, [[0, 300], [670, 967]], P.etincelle, 2) + confettis +
        fanions(0, 6, 330, 14, 34, P.fanions, 8) + fanions(637, 14, 967, 6, 34, P.fanions, 8) +
        ballon(46, 118, 1.15, B[0], -6) + ballon(104, 96, 1.0, B[1], 4) + ballon(158, 132, 0.9, B[2], -4) + ballon(214, 104, 0.8, B[3], 6) +
        ballon(921, 118, 1.15, B[3], 6) + ballon(863, 96, 1.0, B[4], -4) + ballon(809, 132, 0.9, B[0], 4) + ballon(753, 104, 0.8, B[1], -6) +
        cadeau(40, 232, 44, 36, P.rouge, P.or) + cadeau(92, 244, 32, 24, P.bleu, '#fff') + cadeau(138, 250, 24, 18, P.or, P.rouge) +
        cadeau(883, 232, 44, 36, P.bleu, '#fff') + cadeau(843, 244, 32, 24, P.rouge, P.or) + cadeau(805, 250, 24, 18, P.or, P.bleu)
    },
  },

  ramadan: {
    clair: { fond: ['#e4f5f0', '#fff6dc'], P: { lune: '#e8b22e', etoile: '#e8b22e', cadre: '#b9892a', verre: '#ffd980', ville: '#8fc7bb', etincelle: '#e8b22e' } },
    sombre: { fond: ['#061a2e', '#13384e'], P: { lune: '#ffe08a', etoile: '#ffe9a8', cadre: '#d6a43a', verre: '#ffcf6a', ville: '#0a2236', etincelle: '#ffe9a8' } },
    draw(P, rnd) {
      const etoiles = [[190, 40, 8], [250, 86, 5], [40, 36, 6], [790, 36, 6], [720, 90, 5], [930, 70, 8]].map(([a, b, r]) => `<polygon points="${etoile(a, b, r, r * 0.45, 8, -90)}" fill="${P.etoile}" filter="url(#lueur)"/>`).join('')
      return etincelles(rnd, 40, [[0, 300], [670, 967]], P.etincelle, 2) + etoiles +
        croissant(112, 74, 40, P.lune, 24) + `<polygon points="${etoile(138, 62, 9, 4, 5, -90)}" fill="${P.lune}" filter="url(#lueur)"/>` +
        fanous(206, 0, 40, 1.0, P) + fanous(268, 0, 96, 0.8, P) + fanous(756, 0, 96, 0.8, P) + fanous(818, 0, 40, 1.0, P) +
        mosquee(70, 270, 0.9, P.ville) + mosquee(897, 270, 0.9, P.ville, true) +
        `<rect y="262" width="${W}" height="8" fill="${P.ville}" opacity=".6"/>`
    },
  },
  mardigras: {
    clair: { fond: ['#fff3da', '#ffe9f3'], P: { fond: '#fff3da', masque: '#7b3fe4', plume: '#2fb36b', or: '#ffc93c', rose: '#f26a8d', vert: '#2fb36b', conf: ['#f26a8d', '#ffc93c', '#7b3fe4', '#2fb36b', '#4cc3d9'], etincelle: '#e0a040' } },
    sombre: { fond: ['#1d1236', '#34204f'], P: { fond: '#241448', masque: '#a47cff', plume: '#4fd68f', or: '#ffd24a', rose: '#ff7aa0', vert: '#4fd68f', conf: ['#ff7aa0', '#ffd24a', '#a47cff', '#4fd68f', '#5fd6ec'], etincelle: '#ffd0a0' } },
    draw(P, rnd) {
      let confettis = ''
      for (let i = 0; i < 70; i++) { const zone = i % 2 ? [670, 967] : [0, 300]; const x = zone[0] + rnd() * (zone[1] - zone[0]); confettis += `<rect x="${f(x)}" y="${f(rnd() * H)}" width="${f(4 + rnd() * 6)}" height="${f(2 + rnd() * 3)}" fill="${P.conf[i % P.conf.length]}" transform="rotate(${f(rnd() * 180)} ${f(x)} 0)"/>` }
      return etincelles(rnd, 24, [[0, 300], [670, 967]], P.etincelle, 2) + confettis +
        serpentin(0, 18, 300, 40, 12, P.rose, 9) + serpentin(0, 40, 250, 64, 10, P.or, 8, 3) + serpentin(967, 18, 667, 40, 12, P.vert, 9) + serpentin(967, 40, 717, 64, 10, P.masque, 8, 3) +
        masque(60, 150, 1.0, P, -8) + chapeauPointu(190, 262, 1.0, P.rose, P.or, -6) + chapeauPointu(130, 266, 0.7, P.vert, P.or, 10) +
        masque(907, 150, 1.0, P, 8, true) + chapeauPointu(777, 262, 1.0, P.masque, P.or, 6) + chapeauPointu(837, 266, 0.7, P.or, P.rose, -10)
    },
  },
  valentin: {
    clair: { fond: ['#ffe6ee', '#fff6f8'], P: { rouge: '#e8355a', rose: '#ff8fab', rose2: '#f8b4c8', or: '#ffc93c', etincelle: '#f08aa8', tige: '#5f9d6a' } },
    sombre: { fond: ['#2a0a1c', '#4d1230'], P: { rouge: '#ff5a7e', rose: '#ff8fb0', rose2: '#d8648a', or: '#ffd24a', etincelle: '#ffc0d4', tige: '#6fb87c' } },
    draw(P, rnd) {
      let petits = ''
      for (let i = 0; i < 16; i++) { const zone = i % 2 ? [690, 950] : [20, 280]; const x = zone[0] + rnd() * (zone[1] - zone[0]); petits += coeur(f(x), f(20 + rnd() * 230), f(0.14 + rnd() * 0.22), i % 3 ? P.rose : P.rouge, f(rnd() * 40 - 20), false).replace('<g ', '<g opacity=".7" ') }
      return etincelles(rnd, 30, [[0, 300], [670, 967]], P.etincelle, 2) + petits +
        `<circle cx="140" cy="120" r="120" fill="url(#halo)"/><circle cx="827" cy="120" r="120" fill="url(#halo)"/>` +
        coeur(70, 120, 1.7, P.rouge, -10) + coeur(176, 80, 1.0, P.rose, 12) + coeur(150, 196, 0.8, P.rouge, -8) +
        coeur(897, 120, 1.7, P.rouge, 10) + coeur(791, 80, 1.0, P.rose, -12) + coeur(817, 196, 0.8, P.rouge, 8) +
        rose(238, 198, 0.9, P, -14) + rose(729, 198, 0.9, P, 14)
    },
  },
  fetemeres: {
    clair: { fond: ['#fff0f5', '#fff8e8'], P: { rose: '#f2688c', rose2: '#f9a9be', tige: '#5f9d6a', petale: '#ffffff', coeur: '#ffc93c', rouge: '#e8355a', ruban: '#8e7cf0', etincelle: '#f0a0c0' } },
    sombre: { fond: ['#241030', '#3f1a45'], P: { rose: '#ff7aa0', rose2: '#d8648a', tige: '#6fb87c', petale: '#fff4f8', coeur: '#ffd24a', rouge: '#ff5a7e', ruban: '#b09aff', etincelle: '#ffd0e4' } },
    draw(P, rnd) {
      const bouquet = (x, miroir) => {
        const m = miroir ? -1 : 1
        return rose(x - 30 * m, 150, 1.0, P, -14 * m) + marguerite(x + 4 * m, 120, 1.3, P) + rose(x + 40 * m, 160, 0.9, P, 12 * m) + marguerite(x - 6 * m, 196, 1.0, P) +
          `<path d="M${x - 30 * m},248 L${x + 40 * m},248 L${x + 6 * m},268Z" fill="${P.ruban}"/><circle cx="${x + 5 * m}" cy="252" r="6" fill="${P.coeur}"/>`
      }
      return etincelles(rnd, 36, [[0, 300], [670, 967]], P.etincelle, 2.4) +
        `<circle cx="140" cy="120" r="120" fill="url(#halo)"/><circle cx="827" cy="120" r="120" fill="url(#halo)"/>` +
        bouquet(86, false) + coeur(196, 70, 1.0, P.rouge, 10) + coeur(238, 150, 0.6, P.rose, -8) +
        bouquet(881, true) + coeur(771, 70, 1.0, P.rouge, -10) + coeur(729, 150, 0.6, P.rose, 8)
    },
  },
  careme: {
    clair: { fond: ['#efe6f8', '#faf6fd'], P: { olive: '#7d9a55', olive2: '#6a8847', tigeO: '#6a5a3a', croix: '#7a5aa8', etincelle: '#b9a0dc' } },
    sombre: { fond: ['#180f30', '#2f2052'], P: { olive: '#9dbd70', olive2: '#85a65a', tigeO: '#8a7a56', croix: '#d6c2f6', etincelle: '#b9a0f0' } },
    draw(P, rnd) {
      return etincelles(rnd, 36, [[0, 300], [670, 967]], P.etincelle, 2) +
        `<circle cx="140" cy="130" r="120" fill="url(#halo)"/><circle cx="827" cy="130" r="120" fill="url(#halo)"/>` +
        croix(232, 84, 1.0, P.croix) + croix(735, 84, 1.0, P.croix) +
        brancheOlivier(20, 262, 1.55, -10, P) + brancheOlivier(947, 262, 1.55, -10, P, true) +
        brancheOlivier(110, 266, 1.0, 12, P) + brancheOlivier(857, 266, 1.0, 12, P, true)
    },
  },
  catholique: {
    clair: { fond: ['#fff4d8', '#fffdf3'], P: { cire: '#f6ecd2', cire2: '#e0d2a8', lys: '#ffffff', contourLys: '#d9cfa8', feuilleLys: '#6fae6a', etincelle: '#e0b54a' } },
    sombre: { fond: ['#0c0f2e', '#272058'], P: { cire: '#f3e8cc', cire2: '#cdbf94', lys: '#fffdf0', contourLys: '#cfc49a', feuilleLys: '#4e9a6a', etincelle: '#ffe2a0' } },
    draw(P, rnd) {
      let rayons = ''
      for (const cx of [130, 837]) for (let i = 0; i < 9; i++) { const a = (-150 + i * 15) * Math.PI / 180; rayons += `<line x1="${cx}" y1="-10" x2="${f(cx + 300 * Math.cos(a + Math.PI / 2))}" y2="${f(300 * Math.sin(a + Math.PI / 2))}" stroke="${P.etincelle}" stroke-width="3" opacity=".12"/>` }
      return rayons + etincelles(rnd, 44, [[0, 300], [670, 967]], P.etincelle, 2.4) +
        `<circle cx="130" cy="60" r="110" fill="url(#halo)"/><circle cx="837" cy="60" r="110" fill="url(#halo)"/>` +
        lys(40, 180, 1.0, -6, P) + lys(214, 190, 0.85, 8, P) + bougie(100, 268, 1.1, P) + bougie(158, 268, 0.8, P) +
        lys(927, 180, 1.0, 6, P) + lys(753, 190, 0.85, -8, P) + bougie(867, 268, 1.1, P) + bougie(809, 268, 0.8, P)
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

// Dibujos nuestros (SVG) para las fichas que no tienen uno bueno en RepDB. Son figuras
// sencillas de lado; los ids empiezan por «own-». `node scripts/dibujos.mjs` los pasa a .webp.
const SKIN = '#e8a57c', SKIN2 = '#d18d64', SHIRT = '#2fa4d6', PANTS = '#22406b', SHOE = '#ffffff', HAIR = '#3b2a22';
const METAL = '#8f9ba8', DARK = '#5f6b78', PAD = '#2d3640', PLATE = '#46525f';

const line = (pts, color, w, cap = 'round') => `<polyline points="${pts.map(p => p.map(n => n.toFixed(1)).join()).join(' ')}" fill="none" stroke="${color}" stroke-width="${w}" stroke-linecap="${cap}" stroke-linejoin="round"/>`;
const dot = ([x, y], r, color) => `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r}" fill="${color}"/>`;
const mix = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
const polar = ([x, y], r, deg) => [x + r * Math.cos(deg * Math.PI / 180), y + r * Math.sin(deg * Math.PI / 180)];
const svg = (...parts) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400" width="400" height="400"><rect width="400" height="400" fill="#dcf0fa"/>${parts.flat(9).join('')}</svg>`;
const shadow = (x, rx) => `<ellipse cx="${x}" cy="366" rx="${rx}" ry="9" fill="#bcd9e8"/>`;

/** Codo de un brazo que va de `a` a `b`; `side` elige hacia dónde se dobla. */
function elbow(a, b, side = 1, l1 = 64, l2 = 68) {
  const dx = b[0] - a[0], dy = b[1] - a[1], d = Math.min(Math.hypot(dx, dy), l1 + l2 - 0.1);
  const t = Math.atan2(dy, dx) + side * Math.acos((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d));
  return [a[0] + l1 * Math.cos(t), a[1] + l1 * Math.sin(t)];
}
const arm = (sh, el, hand) => [line([sh, el], SKIN, 27), line([el, hand], SKIN, 21), line([sh, mix(sh, el, 0.45)], SHIRT, 33), dot(hand, 12, SKIN2)];
const shoe = ([x, y]) => [line([[x - 2, y + 6], [x + 30, y + 8]], SHOE, 17), line([[x - 8, y + 16], [x + 38, y + 16]], DARK, 3)];
const leg = (hip, knee, ankle, cut = 0.72) => [line([hip, knee], SKIN, 40), line([knee, ankle], SKIN, 27), line([hip, mix(hip, knee, cut)], PANTS, 44)];
const torso = (sh, hip) => [line([[sh[0] + 4, sh[1] + 6], mix(sh, hip, 0.86)], SHIRT, 54), line([mix(sh, hip, 0.93), hip], PANTS, 46)];
function head(sh, dx = -8) {
  const [x, y] = [sh[0] + dx, sh[1] - 58];
  return [line([[sh[0] - 1, sh[1] - 18], [x + 2, y + 18]], SKIN2, 20), dot([x, y], 25, SKIN),
    `<path d="M${x - 26},${y + 6} a26,26 0 0 1 46,-22 q-12,8 -26,6 q-2,12 -10,20 z" fill="${HAIR}"/>`, dot([x + 16, y - 2], 2.4, '#222'), line([[x + 14, y + 12], [x + 20, y + 11]], '#a9603f', 2.4)];
}
const disc = (p) => [dot(p, 27, PAD), dot(p, 18, PLATE), dot(p, 6, METAL)];
const stack = (x, y, up) => [line([[x, 80], [x, 352]], METAL, 4), Array.from({ length: 7 }, (_, i) => line([[x - 17, y + i * 13 - (i < 4 ? up : 0)], [x + 17, y + i * 13 - (i < 4 ? up : 0)]], i % 2 ? PLATE : PAD, 11, 'butt'))];

/** Sentado con la espalda apoyada, empujando una palanca con discos que cuelga de `pivot`. */
function press({ sh, hip, pivot, hand, post }) {
  const [vx, vy] = [hand[0] - pivot[0], hand[1] - pivot[1]], r = Math.hypot(vx, vy);
  const bend = [pivot[0] + vx * 0.62 + vy / r * 26, pivot[1] + vy * 0.62 - vx / r * 26];
  const [ux, uy] = [(hip[0] - sh[0]) / Math.hypot(hip[0] - sh[0], hip[1] - sh[1]), (hip[1] - sh[1]) / Math.hypot(hip[0] - sh[0], hip[1] - sh[1])];
  const back = ([x, y], k) => [x + ux * k - uy * 30, y + uy * k + ux * 30];
  const knee = [256, 262], ankle = [262, 344];
  return svg(shadow(195, 150), line([[70, 360], [300, 360]], DARK, 10), line([[post, 360], [post, pivot[1]], pivot], METAL, 12), line([[172, 302], [172, 360]], METAL, 12), line([[post, 250], [140, 285]], METAL, 9),
    line([back(sh, -48), back(hip, -2)], PAD, 18), line([[158, 304], [228, 296]], PAD, 18),
    leg(hip, knee, ankle), shoe(ankle), torso(sh, hip), head(sh, -14),
    line([pivot, bend, hand], METAL, 11), disc(bend), dot(pivot, 10, DARK),
    line([[hand[0], hand[1] - 15], [hand[0], hand[1] + 15]], DARK, 9), arm(sh, elbow(sh, hand), hand));
}
const incline = (deg) => press({ sh: [136, 176], hip: [172, 272], pivot: [112, 62], post: 92, hand: polar([112, 62], 158, deg) });
const chest = (deg) => press({ sh: [148, 176], hip: [168, 272], pivot: [226, 40], post: 92, hand: polar([226, 40], 168, deg) });

/** Remo sentado con el pecho apoyado. */
function row(deg) {
  const sh = [150, 172], hip = [150, 272], knee = [232, 276], ankle = [226, 344], pivot = [262, 44], hand = polar(pivot, 172, deg);
  return svg(shadow(205, 160), line([[80, 360], [350, 360]], DARK, 10), line([[330, 360], [330, 44], pivot], METAL, 12), line([[330, 238], [214, 238]], METAL, 9), line([[150, 304], [150, 360]], METAL, 12),
    line([[112, 304], [192, 304]], PAD, 18), leg(hip, knee, ankle), shoe(ankle), torso(sh, hip), head(sh, -2),
    line([[204, 168], [204, 244]], PAD, 20), line([pivot, mix(pivot, hand, 0.6), hand], METAL, 11), dot(pivot, 10, DARK),
    line([[hand[0], hand[1] - 15], [hand[0], hand[1] + 15]], DARK, 9), arm(sh, elbow(sh, hand), hand));
}

/** Pájaros en máquina, desde arriba: de cara al respaldo, los brazos van de delante a los lados. */
function reverseFly(deg) {
  const c = [200, 232];
  const side = (s) => {
    const sh = [c[0] + s * 52, c[1]], el = polar(sh, 60, -90 + s * deg), hand = polar(el, 62, -90 + s * (deg - 14)), pivot = [c[0] + s * 26, 92];
    return { machine: [line([pivot, [hand[0] + s * 16, hand[1] - 12], hand], METAL, 10), dot(pivot, 9, DARK)], arm: [line([sh, el], SKIN, 27), line([el, hand], SKIN, 21), line([sh, mix(sh, el, 0.45)], SHIRT, 34), dot(hand, 13, SKIN2)] };
  };
  const [l, r] = [side(-1), side(1)];
  return svg(line([[200, 60], [200, 176]], METAL, 14), line([[150, 60], [250, 60]], PAD, 34, 'butt'), line([[174, 92], [226, 92]], METAL, 12),
    `<rect x="160" y="172" width="80" height="22" rx="10" fill="${PAD}"/>`, `<ellipse cx="200" cy="262" rx="34" ry="44" fill="${PAD}"/>`,
    line([[178, 250], [140, 176]], PANTS, 34), line([[222, 250], [260, 176]], PANTS, 34),
    l.machine, r.machine, l.arm, r.arm, `<ellipse cx="200" cy="236" rx="66" ry="32" fill="${SHIRT}"/>`, dot([200, 226], 27, SKIN), dot([200, 230], 26, HAIR), line([[196, 199], [204, 199]], SKIN2, 7),
    `<text x="200" y="366" text-anchor="middle" font-family="sans-serif" font-size="24" fill="#3d4f5f">Visto desde arriba</text>`);
}

/** De pie, mirando a la derecha. */
const standing = (sh, hip) => [
  [line([hip, [hip[0] - 22, 306]], '#1a3254', 40), line([[hip[0] - 22, 306], [hip[0] - 40, 340]], SKIN2, 25), shoe([hip[0] - 42, 342])],
  [line([hip, [hip[0] + 24, 300], [hip[0] + 22, 342]], SKIN, 27), line([hip, [hip[0] + 21, 292]], PANTS, 42), shoe([hip[0] + 20, 342])]];

/** Curl Bayesian: de espaldas a la polea baja; el brazo se queda por detrás del cuerpo. */
function bayesian(forearm) {
  const sh = [222, 138], hip = [214, 236], pulley = [78, 318], el = polar(sh, 64, 118), hand = polar(el, 66, forearm);
  return svg(shadow(190, 160), line([[34, 360], [120, 360]], DARK, 10), line([[52, 360], [52, 34]], METAL, 16), stack(34, 236, forearm < 0 ? 40 : 0), line([[52, 318], pulley], DARK, 9),
    standing(sh, hip), torso(sh, hip), head(sh, 4),
    line([[pulley[0], pulley[1] - 8], hand], '#3a4550', 3.5), dot(pulley, 12, PAD), dot(pulley, 5, METAL),
    arm(sh, el, hand), line([polar(hand, 14, forearm + 90), polar(hand, 14, forearm - 90)], DARK, 8), dot(hand, 9, SKIN2));
}

/** Extensión de tríceps con la barra en V: los codos no se mueven. */
function pushdown(forearm) {
  const sh = [158, 140], hip = [150, 238], pulley = [238, 52], el = polar(sh, 64, 86), hand = polar(el, 68, forearm);
  const top = [hand[0] + 6, hand[1] - 26];
  return svg(shadow(200, 165), line([[260, 360], [362, 360]], DARK, 10), line([[314, 360], [314, 34], [238, 34]], METAL, 14), stack(338, 236, forearm > 0 ? 40 : 0),
    standing(sh, hip), torso(sh, hip), head(sh, 2),
    line([pulley, top], '#3a4550', 3.5), dot(pulley, 13, PAD), dot(pulley, 5, METAL),
    line([[hand[0] - 12, hand[1] + 6], top, [hand[0] + 18, hand[1] + 6]], DARK, 9), arm(sh, el, hand));
}

/** Gemelo en la prensa sentado: rodillas quietas; solo se mueve el tobillo. */
function calfPress(foot) {
  const sh = [92, 178], hip = [134, 268], knee = [208, 244], ankle = [282, 236], toe = polar(ankle, 50, foot), sole = [toe[0] + 13, toe[1]];
  return svg(shadow(200, 170), line([[50, 360], [360, 360]], DARK, 10), line([[130, 306], [130, 360]], METAL, 12), line([[46, 356], [66, 250]], METAL, 10),
    line([[46, 142], [100, 288]], PAD, 18), line([[112, 302], [186, 296]], PAD, 18),
    line([[250, 330], [366, 330]], METAL, 9), line([[262, 330], [262, 360]], METAL, 9), line([[354, 330], [354, 360]], METAL, 9),
    line([[sole[0] + 4, 150], [sole[0] + 40, 200], [sole[0] + 40, 322]], METAL, 11), line([[sole[0] + 22, 324], [sole[0] + 56, 324]], DARK, 13),
    line([[sole[0], 122], [sole[0], toe[1] + 12]], PAD, 13),
    leg(hip, knee, ankle, 0.8), line([polar(ankle, 14, foot + 180), toe], SHOE, 24), line([polar(polar(ankle, 14, foot + 180), 12, foot + 90), polar(toe, 12, foot + 90)], DARK, 3),
    torso(sh, hip), head(sh, -8), arm(sh, elbow(sh, [168, 276], 1, 58, 62), [168, 276]), line([[160, 282], [182, 282]], DARK, 9));
}

/** id → [una posición, la otra] */
export const OWN_DRAWINGS = {
  'own-machine-incline-press': [incline(50), incline(17)],
  'own-machine-chest-press': [chest(99), chest(66)],
  'own-chest-supported-row': [row(86), row(115)],
  'own-machine-reverse-fly': [reverseFly(8), reverseFly(92)],
  'own-bayesian-curl': [bayesian(112), bayesian(-52)],
  'own-v-bar-pushdown': [pushdown(-38), pushdown(76)],
  'own-calf-press': [calfPress(-112), calfPress(-52)],
};

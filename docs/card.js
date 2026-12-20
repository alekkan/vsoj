// The QR has four clear modules on every side, including on the four-up print sheet.
export const demoCodes = Array.from({ length: 4 }, (_, i) => 'VSOJ-DEMO-0' + (i + 1));
export const cardSite = 'https://alekkan.github.io/vsoj-club/';
export function readQR(input) {
  const value = input.trim();
  const found = [cardSite, 'https://naparok.ru/', 'https://www.naparok.ru/'].find((base) =>
    value.startsWith(base + '#card='),
  );
  const code = (found ? value.slice(found.length + 6) : value).toUpperCase();
  return /^VS[148]-[0-9A-F]{32}$/.test(code) || demoCodes.includes(code) ? code : null;
}
const ink = '#10281f',
  lime = '#c1fb54',
  ivory = '#f6f7ec';
const mark = new Path2D('M0 37 19 3h10L10 37zm15 0L34 3h5l17 34H45L36 18 25 37zm15 0 6-11 5 11z');
let photo;
function forest() {
  if (!photo) {
    photo = new Image();
    photo.src = 'assets/card-forest.webp';
  }
  return photo.decode().then(() => photo);
}
export function makeQR(code) {
  const qr = window.qrcode(5, 'M');
  qr.addData(cardSite + '#card=' + code, 'Byte');
  qr.make();
  const n = qr.getModuleCount();
  const tile = document.createElement('canvas');
  tile.width = tile.height = (n + 8) * 16;
  const c = tile.getContext('2d');
  c.fillStyle = 'white';
  c.fillRect(0, 0, tile.width, tile.height);
  c.fillStyle = 'black';
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      if (qr.isDark(y, x)) c.fillRect((x + 4) * 16, (y + 4) * 16, 16, 16);
    }
  return tile;
}
function type(c, str, x, y, size, color, weight = 700, font = 'Manrope', tracking = 0) {
  c.save();
  c.font = weight + ' ' + size + 'px ' + font + ', Arial, sans-serif';
  c.fillStyle = color;
  if ('letterSpacing' in c) c.letterSpacing = tracking + 'px';
  c.fillText(str, x, y);
  c.restore();
}
function brand(c, x, y, scale, fg, accent) {
  c.save();
  c.translate(x, y);
  c.scale(scale, scale);
  c.transform(1, 0, -0.12, 1, 5, 0);
  c.fillStyle = accent;
  c.fill(mark);
  type(c, 'ВСОЖ', 63, 34, 41, fg, 1000, 'Arial', -2);
  c.restore();
}
function panel(c, x, y, w, h, r, color) {
  c.fillStyle = color;
  c.beginPath();
  c.roundRect(x, y, w, h, r);
  c.fill();
}
function rule(c, x, y, x2, y2, color, width = 1.5) {
  c.beginPath();
  c.moveTo(x, y);
  c.lineTo(x2, y2);
  c.strokeStyle = color;
  c.lineWidth = width;
  c.stroke();
}
function codeBox(c, tile, x, y) {
  panel(c, x - 4, y - 4, 323, 323, 22, '#fff');
  c.save();
  c.clip();
  c.drawImage(tile, x, y, 315, 315);
  c.restore();
}
function woods(c, tile, num, demo, img, pack) {
  c.fillStyle = ivory;
  c.fillRect(0, 0, 856, 580);
  c.save();
  c.beginPath();
  c.rect(0, 0, 464, 580);
  c.clip();
  c.drawImage(img, -180, 0, 870, 580);
  const g = c.createLinearGradient(0, 0, 0, 580);
  g.addColorStop(0, '#061b10da');
  g.addColorStop(0.31, '#07180e0d');
  g.addColorStop(0.76, '#061b10cd');
  g.addColorStop(1, '#061b10fa');
  c.fillStyle = g;
  c.fillRect(0, 0, 464, 580);
  c.restore();
  brand(c, 35, 38, 1.21, '#fff', lime);
  type(c, 'ВЗРОСЛЫЙ', 35, 308, 52, ivory, 650, 'Oswald', -0.8);
  type(c, 'СПОРТИВНЫЙ', 35, 366, 52, ivory, 650, 'Oswald', -0.8);
  type(c, 'ОБРАЗ ЖИЗНИ', 35, 424, 52, lime, 650, 'Oswald', -0.8);
  rule(c, 38, 460, 424, 460, '#ffffff72');
  type(c, 'Василёво, 98А', 38, 502, 22, ivory, 750, 'Manrope', 0.3);
  type(c, '+7 915 196-26-76', 38, 540, 22, ivory, 750, 'Manrope', 0.3);

  c.save();
  c.textAlign = 'center';
  type(c, 'АБОНЕМЕНТ', 660, 73, 39, ink, 650, 'Oswald', 2.2);
  const plan = pack === 1 ? '1 занятие' : pack === 4 ? '4 занятия' : '8 занятий';
  type(c, 'Приятного занятия!', 660, 113, 22, '#476143', 750, 'Manrope', 0);
  if (!demo) {
    panel(c, 277, 39, 154, 42, 21, lime);
    type(c, plan, 354, 67, 20, ink, 800);
  }
  codeBox(c, tile, 502.5, 139.5);
  rule(c, 510, 475, 810, 475, '#45664680');
  type(c, '№ ' + num.slice(0, 5) + ' ' + num.slice(5), 660, 535, 31, ink, 800, 'Manrope', 0.1);
  c.restore();
}
export async function makeCard(tile, num, pack, demo = false) {
  const fonts = ['650 52px Oswald', '750 22px Manrope', '800 31px Manrope'];
  const ready = Promise.allSettled(fonts.map((f) => document.fonts.load(f, 'ВСОЖ 123 ABC')));
  const image = await forest();
  await ready;
  const canvas = document.createElement('canvas');
  canvas.width = 1712;
  canvas.height = 1160;
  const c = canvas.getContext('2d');
  c.scale(2, 2);
  woods(c, tile, num, demo, image, pack);
  return canvas;
}

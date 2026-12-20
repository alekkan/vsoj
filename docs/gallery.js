import { demoCodes, makeCard, makeQR } from './card.js?v=links1';
const sheet = document.querySelector('.print-sheet');
const printButton = document.querySelector('#print');
try {
  for (const [i, code] of demoCodes.entries()) {
    const num = '000000000' + (i + 1);
    const card = await makeCard(makeQR(code), num, null, true);
    if (i === 0) {
      const cover = document.createElement('canvas');
      cover.width = card.width;
      cover.height = card.height;
      cover.getContext('2d').drawImage(card, 0, 0);
      document.querySelector('.sample').append(cover);
    }
    sheet.append(card);
  }
  printButton.disabled = false;
  printButton.onclick = () => window.print();
} catch {
  document.querySelector('#issue').textContent = 'Не удалось загрузить образцы. Обновите страницу.';
}

(function () {
  'use strict';

const { encodeWin1251, byteToHex, byteToBin, escapeHtml } = window.SKZI;

// Вектор коэффициентов L по таблице констант из методических указаний ПР4
// (в строке 15 используется значение 0x84, как указано в шестнадцатеричном столбце методички).
const L_VEC = [
  0x94, 0x20, 0x85, 0x10, 0xc2, 0xc0, 0x01, 0xfb,
  0x01, 0xc0, 0xc2, 0x10, 0x85, 0x20, 0x84, 0x01
];

// Неприводимый полином x^8 + x^7 + x^6 + x + 1 = 0x1C3
const MOD_POLY = 0x1c3;

function gfMulDetailed(a, b) {
  a &= 0xff;
  b &= 0xff;
  let polyProd = 0;
  for (let i = 0; i < 8; i++) {
    if ((b >>> i) & 1) {
      polyProd ^= a << i;
    }
  }
  let rem = polyProd;
  for (let deg = 14; deg >= 8; deg--) {
    if ((rem >>> deg) & 1) {
      rem ^= MOD_POLY << (deg - 8);
    }
  }
  return { polyProd, result: rem & 0xff };
}

function runLinearTransform(initialBytes, rounds) {
  let state = Array.from(initialBytes, (b) => b & 0xff);
  const steps = [];
  for (let r = 1; r <= rounds; r++) {
    const details = [];
    let aXor = 0;
    for (let i = 0; i < 16; i++) {
      const aByte = state[i];
      const cByte = L_VEC[i];
      const { polyProd, result } = gfMulDetailed(aByte, cByte);
      aXor ^= result;
      details.push({ idx: 15 - i, aByte, cByte, polyProd, prodMod: result });
    }
    const nextState = [aXor, ...state.slice(0, 15)];
    steps.push({ round: r, input: [...state], details, aXor, output: nextState });
    state = nextState;
  }
  return steps;
}

function showStatus(text, type = 'success') {
  document.getElementById('statusMsg').innerHTML = `<div class="msg ${type}">${escapeHtml(text)}</div>`;
}

function renderSteps(title, inputLabel, steps) {
  let html = `<h3>${escapeHtml(title)}</h3><p class="muted">${escapeHtml(inputLabel)}</p>`;
  for (const s of steps) {
    const rows = s.details.map((d) =>
      `<tr>
        <td>a<sub>${d.idx}</sub></td>
        <td class="mono" style="border:none;background:transparent;">${byteToHex(d.aByte)} (${byteToBin(d.aByte)})</td>
        <td class="mono" style="border:none;background:transparent;">${byteToHex(d.cByte)}</td>
        <td class="mono" style="border:none;background:transparent;">${d.polyProd.toString(16).toUpperCase()}</td>
        <td class="mono" style="border:none;background:transparent;">${byteToHex(d.prodMod)} (${byteToBin(d.prodMod)})</td>
      </tr>`
    ).join('');
    html += `
      <h3>Раунд ${s.round}</h3>
      <div class="mono">Вход V:  ${s.input.map(byteToHex).join(' ')}</div>
      <div class="table-wrap"><table><thead><tr><th>Байт</th><th>a<sub>i</sub> (HEX / BIN)</th><th>Константа c<sub>i</sub></th><th>a<sub>i</sub>·c<sub>i</sub> (без mod)</th><th>mod 1C3 (HEX / BIN)</th></tr></thead><tbody>${rows}</tbody></table></div>
      <div class="msg success" style="margin-top:10px;">
        <strong>Итог раунда ${s.round}:</strong> новый старший байт <code>a<sub>⊕</sub> = ${byteToHex(s.aXor)}₁₆</code> (${byteToBin(s.aXor)}₂)<br />
        <strong>Было V:</strong> <code>${s.input.map(byteToHex).join(' ')}</code><br />
        <strong>Стало V':</strong> <code><strong>${byteToHex(s.output[0])}</strong> ${s.output.slice(1).map(byteToHex).join(' ')}</code>
        <span class="muted"> (крайний правый байт ${byteToHex(s.input[15])} сдвинут за границу)</span>
      </div>
    `;
  }
  document.getElementById('resultContent').innerHTML = html;
  document.getElementById('resultCard').style.display = 'block';
}

document.getElementById('btnRun').addEventListener('click', () => {
  try {
    const fio = document.getElementById('fioInput').value.toUpperCase();
    const rounds = Number(document.getElementById('roundsInput').value);
    if (fio.length !== 16) {
      throw new Error(`Входной массив должен содержать ровно 16 символов (сейчас ${fio.length}).`);
    }
    if (!Number.isInteger(rounds) || rounds < 1 || rounds > 16) {
      throw new Error('Количество раундов должно быть от 1 до 16.');
    }
    const bytes = encodeWin1251(fio);
    const steps = runLinearTransform(bytes, rounds);
    renderSteps(
      `Преобразование L (${rounds} раунд(ов))`,
      `Символы: ${fio} · Windows-1251 HEX: ${[...bytes].map(byteToHex).join(' ')}`,
      steps
    );
    showStatus(`Выполнено ${rounds} раунд(ов) преобразования L для «${fio}».`);
  } catch (e) {
    showStatus(e.message, 'error');
  }
});

document.getElementById('btnTestPdf').addEventListener('click', () => {
  const sample = [0x84, 0x94, 0x01, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
  const steps = runLinearTransform(sample, 1);
  const got = byteToHex(steps[0].aXor);
  const ok = got === 'DD';
  renderSteps(
    'Проверка примера из методических указаний (4-й раунд вычисления C1)',
    ok
      ? '✓ Эталон из методички: a⊕ = DD₁₆ (11011101₂). Программа получила точное совпадение: DD₁₆.'
      : `✗ Ожидалось DD₁₆, но получено ${got}₁₆.`,
    steps
  );
  showStatus(
    ok
      ? `✓ Проверка пройдена: получено a⊕ = ${got}₁₆ (совпадает с эталоном DD₁₆ из методички).`
      : `✗ Ошибка: получено ${got}₁₆ вместо DD₁₆.`,
    ok ? 'success' : 'error'
  );
});

document.getElementById('btnGfMul').addEventListener('click', () => {
  const aStr = document.getElementById('gfA').value.trim().toUpperCase();
  const bStr = document.getElementById('gfB').value.trim().toUpperCase();
  if (!/^[0-9A-F]{1,2}$/.test(aStr) || !/^[0-9A-F]{1,2}$/.test(bStr)) {
    document.getElementById('gfResult').textContent = 'Ошибка: введите корректные байты в HEX (00..FF).';
    return;
  }
  const a = parseInt(aStr, 16);
  const b = parseInt(bStr, 16);
  const { polyProd, result } = gfMulDetailed(a, b);
  document.getElementById('gfResult').textContent =
    `${byteToHex(a)} (${byteToBin(a)}) · ${byteToHex(b)} (${byteToBin(b)})\n` +
    `Без приведения: ${polyProd.toString(16).toUpperCase()}₁₆ (${polyProd.toString(2)}₂)\n` +
    `mod 1C3:        ${byteToHex(result)}₁₆ (${byteToBin(result)}₂) = ${result}₁₀`;
});

})();

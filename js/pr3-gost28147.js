(function () {
  'use strict';

const { encodeWin1251, decodeWin1251, byteToBin, byteToHex, uint32ToHex, uint32ToBin, escapeHtml } = window.SKZI;

// Таблица замен (S-блоки S1..S8) из методических указаний ПР3
const S_BOX = [
  [12, 4, 6, 2, 10, 5, 11, 9, 14, 8, 13, 7, 0, 3, 15, 1],   // S1
  [6, 8, 2, 3, 9, 10, 5, 12, 1, 14, 4, 7, 11, 13, 0, 15],   // S2
  [11, 3, 5, 8, 2, 15, 10, 13, 14, 1, 7, 4, 12, 9, 6, 0],   // S3
  [12, 8, 2, 1, 13, 4, 15, 6, 7, 0, 10, 5, 3, 14, 9, 11],   // S4
  [7, 15, 5, 10, 8, 1, 6, 13, 0, 9, 3, 14, 11, 4, 2, 12],   // S5
  [5, 13, 15, 6, 9, 2, 12, 10, 11, 7, 8, 1, 4, 3, 14, 0],   // S6
  [8, 14, 2, 5, 6, 9, 1, 12, 15, 4, 11, 0, 13, 10, 3, 7],   // S7
  [1, 7, 14, 13, 0, 5, 8, 3, 4, 15, 10, 6, 9, 12, 11, 2]    // S8
];

// Порядок использования ключевых элементов k1..k8 (индексы 0..7) при шифровании
const ENC_KEY_SCHEDULE = [
  0, 1, 2, 3, 4, 5, 6, 7,
  0, 1, 2, 3, 4, 5, 6, 7,
  0, 1, 2, 3, 4, 5, 6, 7,
  7, 6, 5, 4, 3, 2, 1, 0
];
const DEC_KEY_SCHEDULE = [...ENC_KEY_SCHEDULE].reverse();

function bytesToUint32BE(bytes, offset) {
  return (
    ((bytes[offset] << 24) |
      (bytes[offset + 1] << 16) |
      (bytes[offset + 2] << 8) |
      bytes[offset + 3]) >>> 0
  );
}

function uint32ToBytesBE(val) {
  return [
    (val >>> 24) & 0xff,
    (val >>> 16) & 0xff,
    (val >>> 8) & 0xff,
    val & 0xff
  ];
}

function rotl32(val, shift) {
  return ((val << shift) | (val >>> (32 - shift))) >>> 0;
}

function substituteSBox(x) {
  let y = 0;
  // Разбиение Xi на восемь 4-битных фрагментов: старший -> S1, младший -> S8
  for (let j = 0; j < 8; j++) {
    const shift = (7 - j) * 4;
    const nibble = (x >>> shift) & 0x0f;
    const replaced = S_BOX[j][nibble];
    y = (y | (replaced << shift)) >>> 0;
  }
  return y >>> 0;
}

function splitKey(keyBytes) {
  const keys = [];
  for (let i = 0; i < 8; i++) {
    keys.push(bytesToUint32BE(keyBytes, i * 4));
  }
  return keys;
}

function gostProcessBlock(hiInit, loInit, keys, decrypt = false) {
  const schedule = decrypt ? DEC_KEY_SCHEDULE : ENC_KEY_SCHEDULE;
  let H = hiInit >>> 0;
  let L = loInit >>> 0;
  const trace = [{ round: 0, label: 'Исходный (i=1)', keyIdx: null, H, L, X: null, Y: null, Z: null }];

  for (let r = 0; r < 32; r++) {
    const keyIdx = schedule[r];
    const k = keys[keyIdx];
    const X = (L + k) >>> 0;       // (Li + ki) mod 2^32
    const Y = substituteSBox(X);   // S-блоки
    const Z = rotl32(Y, 11);       // <<< 11
    const newH = L;
    const newL = (H ^ Z) >>> 0;
    H = newH;
    L = newL;
    trace.push({
      round: r + 1,
      label: `Раунд ${r + 1} -> H${r + 2}, L${r + 2}`,
      keyIdx: keyIdx + 1,
      H,
      L,
      X,
      Y,
      Z
    });
  }
  // Для обратимости сети Фейстеля при стандартной схеме (без отмены последнего обмена)
  // возвращаем итоговые (H33, L33), а при расшифровании подаём (L33, H33).
  return { H, L, trace };
}

function showStatus(text, type = 'success') {
  document.getElementById('statusMsg').innerHTML = `<div class="msg ${type}">${escapeHtml(text)}</div>`;
}

document.getElementById('btnEncrypt').addEventListener('click', () => {
  try {
    const msg = document.getElementById('messageInput').value;
    const keyStr = document.getElementById('keyInput').value;
    if (msg.length !== 8) {
      throw new Error(`Открытое сообщение должно содержать ровно 8 символов (сейчас ${msg.length}).`);
    }
    if (keyStr.length !== 32) {
      throw new Error(`Ключ должен содержать ровно 32 символа (сейчас ${keyStr.length}).`);
    }
    const msgBytes = encodeWin1251(msg);
    const keyBytes = encodeWin1251(keyStr);
    const H1 = bytesToUint32BE(msgBytes, 0);
    const L1 = bytesToUint32BE(msgBytes, 4);
    const keys = splitKey(keyBytes);

    const { H: H33, L: L33, trace } = gostProcessBlock(H1, L1, keys, false);
    const cipherHex = uint32ToHex(H33) + uint32ToHex(L33);
    document.getElementById('cipherHex').value = cipherHex;

    const msgHex = [...msgBytes].map(byteToHex).join(' ');
    const msgBin = [...msgBytes].map(byteToBin).join(' ');
    const keyHex = [...keyBytes].map(byteToHex).join(' ');
    const keyBin = [...keyBytes].map(byteToBin).join(' ');

    const keyRows = keys.map((k, i) =>
      `<tr><td>k${i + 1}</td><td class="mono" style="border:none;background:transparent;">${uint32ToHex(k)}</td><td class="mono" style="border:none;background:transparent;">${uint32ToBin(k)}</td></tr>`
    ).join('');

    const traceRows = trace.map((t) =>
      `<tr>
        <td>${t.round === 0 ? 'Старт (H1, L1)' : t.round}</td>
        <td>${t.keyIdx ? `k${t.keyIdx}` : '—'}</td>
        <td class="mono" style="border:none;background:transparent;">${uint32ToHex(t.H)}</td>
        <td class="mono" style="border:none;background:transparent;">${uint32ToHex(t.L)}</td>
        <td class="mono" style="border:none;background:transparent;">${t.X !== null ? uint32ToHex(t.X) : '—'}</td>
        <td class="mono" style="border:none;background:transparent;">${t.Y !== null ? uint32ToHex(t.Y) : '—'}</td>
        <td class="mono" style="border:none;background:transparent;">${t.Z !== null ? uint32ToHex(t.Z) : '—'}</td>
      </tr>`
    ).join('');

    document.getElementById('resultContent').innerHTML = `
      <h3>Открытое сообщение (Windows-1251)</h3>
      <div class="mono">Символы: ${escapeHtml(msg)}\nHEX: ${msgHex}\nBIN: ${msgBin}</div>
      <h3>Ключ 256 бит (Windows-1251)</h3>
      <div class="mono">Символы: ${escapeHtml(keyStr)}\nHEX: ${keyHex}\nBIN: ${keyBin}</div>
      <h3>Ключевые элементы k1..k8</h3>
      <div class="table-wrap"><table><thead><tr><th>Ключ</th><th>HEX (32 бит)</th><th>BIN (32 бит)</th></tr></thead><tbody>${keyRows}</tbody></table></div>
      <h3>Зашифрованное сообщение (блок C = H33 || L33)</h3>
      <div class="mono">HEX: ${uint32ToHex(H33)} ${uint32ToHex(L33)}\nBIN: ${uint32ToBin(H33)} ${uint32ToBin(L33)}</div>
      <h3>Все полублоки H<sub>i</sub> и L<sub>i</sub> (32 раунда)</h3>
      <div class="table-wrap"><table><thead><tr><th>Раунд</th><th>Ключ</th><th>H<sub>i+1</sub></th><th>L<sub>i+1</sub></th><th>X<sub>i</sub></th><th>Y<sub>i</sub></th><th>Z<sub>i</sub></th></tr></thead><tbody>${traceRows}</tbody></table></div>
    `;
    document.getElementById('resultCard').style.display = 'block';
    showStatus(`Шифрование по ГОСТ 28147-89 выполнено успешно. Шифртекст: ${cipherHex}`);
  } catch (e) {
    showStatus(e.message, 'error');
  }
});

document.getElementById('btnDecrypt').addEventListener('click', () => {
  try {
    const keyStr = document.getElementById('keyInput').value;
    const hex = document.getElementById('cipherHex').value.replace(/\s+/g, '').toUpperCase();
    if (keyStr.length !== 32) {
      throw new Error('Ключ должен содержать ровно 32 символа.');
    }
    if (!/^[0-9A-F]{16}$/.test(hex)) {
      throw new Error('Зашифрованный блок должен содержать ровно 16 HEX-символов (64 бита).');
    }
    const keys = splitKey(encodeWin1251(keyStr));
    const H33 = parseInt(hex.slice(0, 8), 16) >>> 0;
    const L33 = parseInt(hex.slice(8, 16), 16) >>> 0;
    // При расшифровании меняем половины местами на входе и выходе, используя обратное расписание ключей
    const { H: L1, L: H1 } = gostProcessBlock(L33, H33, keys, true);
    const plainBytes = new Uint8Array([...uint32ToBytesBE(H1), ...uint32ToBytesBE(L1)]);
    const plain = decodeWin1251(plainBytes);
    showStatus(`Расшифрование успешно: «${plain}» (HEX: ${uint32ToHex(H1)} ${uint32ToHex(L1)}).`);
  } catch (e) {
    showStatus(e.message, 'error');
  }
});

})();

(function () {
  'use strict';

const { RUS_UPPER, RUS_LOWER, escapeHtml } = window.SKZI;

const PUNCT = ' .,;:?!-—';
const ALLOWED_SET = new Set([...RUS_UPPER, ...RUS_LOWER, ...PUNCT]);

function showStatus(text, type = 'success') {
  document.getElementById('statusMsg').innerHTML = `<div class="msg ${type}">${escapeHtml(text)}</div>`;
}

function getBlockSize() {
  const roster = Number(document.getElementById('rosterNumber').value);
  if (!Number.isInteger(roster) || roster < 1) {
    throw new Error('Номер студента по списку должен быть положительным целым числом.');
  }
  const size = roster + 3;
  document.getElementById('blockSize').value = String(size);
  return size;
}

/**
 * Проверка корректности таблицы перестановок: должна быть перестановкой чисел 1..blockSize без повторов.
 */
function parseAndValidatePerm(raw, blockSize) {
  const parts = raw.trim().split(/[\s,;]+/).filter(Boolean);
  if (parts.length !== blockSize) {
    throw new Error(`Длина таблицы перестановок (${parts.length}) должна совпадать с размером блока (${blockSize}).`);
  }
  const nums = parts.map((p) => {
    if (!/^\d+$/.test(p)) throw new Error(`Недопустимое значение «${p}» в таблице перестановок.`);
    return Number(p);
  });
  const seen = new Set();
  for (const n of nums) {
    if (n < 1 || n > blockSize) {
      throw new Error(`Элементы таблицы перестановок должны быть в диапазоне от 1 до ${blockSize} (получено ${n}).`);
    }
    if (seen.has(n)) {
      throw new Error(`Повторяющийся индекс «${n}» в таблице перестановок.`);
    }
    seen.add(n);
  }
  return nums;
}

/**
 * Автоматическая генерация обратной таблицы перестановок для расшифрования.
 * Если encPerm[j] = i (1-based), то символ с позиции i попадает на позицию j при шифровании,
 * значит при расшифровании decPerm[i-1] = j+1.
 */
function inversePerm(encPerm) {
  const dec = new Array(encPerm.length);
  for (let j = 0; j < encPerm.length; j++) {
    dec[encPerm[j] - 1] = j + 1;
  }
  return dec;
}

function validateAlphabet(text) {
  const bad = new Set();
  for (const ch of text) {
    if (!ALLOWED_SET.has(ch)) bad.add(ch);
  }
  if (bad.size > 0) {
    const list = [...bad].map((c) => `«${c}»`).join(', ');
    throw new Error(`Найдены символы вне допустимого алфавита: ${list}`);
  }
}

function applyBlockPermutation(text, perm) {
  const blockSize = perm.length;
  let padded = text;
  while (padded.length % blockSize !== 0) {
    padded += ' ';
  }
  const blocks = [];
  let result = '';
  for (let i = 0; i < padded.length; i += blockSize) {
    const srcBlock = padded.slice(i, i + blockSize);
    let dstBlock = '';
    for (let j = 0; j < blockSize; j++) {
      dstBlock += srcBlock[perm[j] - 1];
    }
    blocks.push({ src: srcBlock, dst: dstBlock });
    result += dstBlock;
  }
  return { result, blocks, paddedLength: padded.length };
}

function renderTables(encPerm, decPerm, blocks, modeLabel) {
  const idxHeaders = encPerm.map((_, i) => `<th>${i + 1}</th>`).join('');
  const encRow = encPerm.map((v) => `<td>${v}</td>`).join('');
  const decRow = decPerm.map((v) => `<td>${v}</td>`).join('');

  const blockRows = blocks.map((b, i) =>
    `<tr><td>${i + 1}</td><td class="mono" style="border:1px solid #d8e0ec;background:#f8fafc;">${escapeHtml(b.src.replaceAll(' ', '␣'))}</td><td class="mono" style="border:1px solid #d8e0ec;background:#f0f4fa;">${escapeHtml(b.dst.replaceAll(' ', '␣'))}</td></tr>`
  ).join('');

  document.getElementById('tablesContent').innerHTML = `
    <h3>Таблица перестановок для шифрования</h3>
    <div class="table-wrap"><table><thead><tr><th>Позиция выхода</th>${idxHeaders}</tr></thead><tbody><tr><th>Откуда берём</th>${encRow}</tr></tbody></table></div>
    <h3>Таблица перестановок для расшифрования (сгенерирована автоматически)</h3>
    <div class="table-wrap"><table><thead><tr><th>Позиция выхода</th>${idxHeaders}</tr></thead><tbody><tr><th>Откуда берём</th>${decRow}</tr></tbody></table></div>
    <h3>Разбиение сообщения на блоки (${modeLabel}, пробел обозначен ␣)</h3>
    <div class="table-wrap"><table><thead><tr><th>№ блока</th><th>Исходный блок</th><th>Преобразованный блок</th></tr></thead><tbody>${blockRows}</tbody></table></div>
  `;
  document.getElementById('tablesCard').style.display = 'block';
}

document.getElementById('rosterNumber').addEventListener('input', () => {
  try {
    const size = getBlockSize();
    const cur = Array.from({ length: size }, (_, i) => i + 1);
    document.getElementById('permInput').value = cur.join(' ');
  } catch {
    // ignore during typing
  }
});

document.getElementById('btnRandomPerm').addEventListener('click', () => {
  try {
    const size = getBlockSize();
    const arr = Array.from({ length: size }, (_, i) => i + 1);
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    document.getElementById('permInput').value = arr.join(' ');
    showStatus(`Сгенерирована случайная перестановка для блока размером ${size}.`);
  } catch (e) {
    showStatus(e.message, 'error');
  }
});

document.getElementById('btnEncrypt').addEventListener('click', () => {
  try {
    const size = getBlockSize();
    const encPerm = parseAndValidatePerm(document.getElementById('permInput').value, size);
    const decPerm = inversePerm(encPerm);
    const text = document.getElementById('inputText').value;
    if (!text) throw new Error('Введите открытое сообщение для шифрования.');
    validateAlphabet(text);
    const { result, blocks } = applyBlockPermutation(text, encPerm);
    document.getElementById('outputText').value = result;
    renderTables(encPerm, decPerm, blocks, 'шифрование');
    showStatus(`Шифрование выполнено (${blocks.length} блок(ов) по ${size} симв.). Чтобы расшифровать, нажмите «⇄ Взять результат как вход», затем «Расшифровать».`);
  } catch (e) {
    showStatus(e.message, 'error');
  }
});

document.getElementById('btnDecrypt').addEventListener('click', () => {
  try {
    const size = getBlockSize();
    const encPerm = parseAndValidatePerm(document.getElementById('permInput').value, size);
    const decPerm = inversePerm(encPerm);
    const text = document.getElementById('inputText').value;
    if (!text) throw new Error('Введите зашифрованное сообщение для расшифрования.');
    validateAlphabet(text);
    const { result, blocks } = applyBlockPermutation(text, decPerm);
    document.getElementById('outputText').value = result;
    renderTables(encPerm, decPerm, blocks, 'расшифрование');
    showStatus(`Расшифрование выполнено (${blocks.length} блок(ов) по ${size} симв.).`);
  } catch (e) {
    showStatus(e.message, 'error');
  }
});


document.getElementById('btnUseOutput').addEventListener('click', () => {
  const out = document.getElementById('outputText').value;
  if (!out) {
    showStatus('Поле результата пусто — переносить нечего.', 'error');
    return;
  }
  document.getElementById('inputText').value = out;
  document.getElementById('outputText').value = '';
  document.getElementById('tablesCard').style.display = 'none';
  showStatus('Зашифрованный текст перенесён в поле «Входное сообщение». Теперь нажмите «Расшифровать».');
});

document.getElementById('btnClear').addEventListener('click', () => {
  document.getElementById('inputText').value = '';
  document.getElementById('outputText').value = '';
  document.getElementById('tablesCard').style.display = 'none';
  document.getElementById('statusMsg').innerHTML = '';
});

})();

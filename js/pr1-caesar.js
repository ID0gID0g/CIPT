(function () {
  'use strict';

const { RUS_UPPER, RUS_LOWER, downloadTextFile, readTextFile, escapeHtml } = window.SKZI;

const N = RUS_UPPER.length; // 33 буквы русского алфавита (А..Я включая Ё)

// Частотность русских букв из методических указаний ПР1
const RUS_FREQ = {
  'о': 0.10983, 'е': 0.08483, 'а': 0.07998, 'и': 0.07367, 'н': 0.06700,
  'т': 0.06318, 'с': 0.05473, 'р': 0.04746, 'в': 0.04533, 'л': 0.04343,
  'к': 0.03486, 'м': 0.03203, 'д': 0.02977, 'п': 0.02804, 'у': 0.02615,
  'я': 0.02001, 'ы': 0.01898, 'ь': 0.01735, 'г': 0.01687, 'з': 0.01641,
  'б': 0.01592, 'ч': 0.01450, 'й': 0.01208, 'х': 0.00966, 'ж': 0.00940,
  'ш': 0.00718, 'ю': 0.00639, 'ц': 0.00486, 'щ': 0.00361, 'э': 0.00331,
  'ф': 0.00267, 'ъ': 0.00037, 'ё': 0.00013
};

function caesarTransform(text, shift) {
  const s = ((shift % N) + N) % N;
  let result = '';
  for (const ch of text) {
    const idxU = RUS_UPPER.indexOf(ch);
    if (idxU !== -1) {
      result += RUS_UPPER[(idxU + s) % N];
      continue;
    }
    const idxL = RUS_LOWER.indexOf(ch);
    if (idxL !== -1) {
      result += RUS_LOWER[(idxL + s) % N];
      continue;
    }
    result += ch; // Пробелы, знаки препинания и прочие символы передаются без изменений
  }
  return result;
}

function chiSquaredScore(text) {
  const counts = {};
  let total = 0;
  for (const ch of text.toLowerCase()) {
    if (Object.prototype.hasOwnProperty.call(RUS_FREQ, ch)) {
      counts[ch] = (counts[ch] || 0) + 1;
      total++;
    }
  }
  if (total === 0) return Infinity;
  let chi2 = 0;
  for (const [ch, expectedP] of Object.entries(RUS_FREQ)) {
    const observed = counts[ch] || 0;
    const expected = expectedP * total;
    chi2 += ((observed - expected) ** 2) / expected;
  }
  return chi2;
}

function getKey() {
  const raw = Number(document.getElementById('keyInput').value);
  if (!Number.isInteger(raw) || raw < 1 || raw > 32) {
    throw new Error('Ключ k должен быть целым числом от 1 до 32.');
  }
  return raw;
}

function showStatus(text, type = 'success') {
  const el = document.getElementById('statusMsg');
  el.innerHTML = `<div class="msg ${type}">${escapeHtml(text)}</div>`;
}

document.getElementById('btnEncrypt').addEventListener('click', () => {
  try {
    const k = getKey();
    const input = document.getElementById('inputText').value;
    document.getElementById('outputText').value = caesarTransform(input, k);
    document.getElementById('analysisCard').style.display = 'none';
    showStatus(`Текст зашифрован с ключом k = ${k} (мощность алфавита n = ${N}). Чтобы расшифровать или проверить взлом, нажмите «⇄ Взять результат как вход».`);
  } catch (e) {
    showStatus(e.message, 'error');
  }
});

document.getElementById('btnDecryptKey').addEventListener('click', () => {
  try {
    const k = getKey();
    const input = document.getElementById('inputText').value;
    document.getElementById('outputText').value = caesarTransform(input, -k);
    document.getElementById('analysisCard').style.display = 'none';
    showStatus(`Текст расшифрован с ключом k = ${k}.`);
  } catch (e) {
    showStatus(e.message, 'error');
  }
});

document.getElementById('btnBruteForce').addEventListener('click', () => {
  const input = document.getElementById('inputText').value;
  if (!input.trim()) {
    showStatus('Введите зашифрованный текст для перебора.', 'error');
    return;
  }
  let rows = '';
  for (let k = 1; k <= 32; k++) {
    const dec = caesarTransform(input, -k);
    rows += `<tr><td>${k}</td><td class="left mono" style="border:none;background:transparent;">${escapeHtml(dec)}</td></tr>`;
  }
  document.getElementById('analysisTitle').textContent = 'Расшифровка методом перебора (все 32 ключа)';
  document.getElementById('analysisContent').innerHTML =
    `<div class="table-wrap"><table><thead><tr><th style="width:70px;">k</th><th class="left">Результат расшифрования</th></tr></thead><tbody>${rows}</tbody></table></div>`;
  document.getElementById('analysisCard').style.display = 'block';
  showStatus('Выполнен полный перебор всех ключей k = 1..32.');
});

document.getElementById('btnFreqAnalysis').addEventListener('click', () => {
  const input = document.getElementById('inputText').value;
  if (!input.trim()) {
    showStatus('Введите зашифрованный текст для частотного анализа.', 'error');
    return;
  }
  const candidates = [];
  for (let k = 1; k <= 32; k++) {
    const candidate = caesarTransform(input, -k);
    candidates.push({ k, text: candidate, score: chiSquaredScore(candidate) });
  }
  candidates.sort((a, b) => a.score - b.score);
  const best = candidates[0];
  document.getElementById('outputText').value = best.text;

  const topRows = candidates.slice(0, 8).map((c, idx) =>
    `<tr><td>${idx + 1}</td><td>${c.k}</td><td>${Number.isFinite(c.score) ? c.score.toFixed(2) : '—'}</td><td class="left">${escapeHtml(c.text)}</td></tr>`
  ).join('');

  document.getElementById('analysisTitle').textContent = `Частотный анализ (наиболее вероятный ключ: k = ${best.k})`;
  document.getElementById('analysisContent').innerHTML =
    `<p class="muted">Подбор выполнен методом хи-квадрат (χ²) относительно эталонных частот букв русского алфавита из задания. Чем меньше значение χ², тем ближе распределение символов к естественному русскому тексту.</p>
     <div class="table-wrap"><table><thead><tr><th>№</th><th>k</th><th>χ²</th><th class="left">Расшифрованный текст</th></tr></thead><tbody>${topRows}</tbody></table></div>`;
  document.getElementById('analysisCard').style.display = 'block';
  showStatus(`Наиболее вероятный ключ по частотному анализу: k = ${best.k} (χ² = ${best.score.toFixed(2)}).`);
});

document.getElementById('fileInput').addEventListener('change', async (ev) => {
  const file = ev.target.files?.[0];
  if (!file) return;
  try {
    const text = await readTextFile(file);
    document.getElementById('inputText').value = text;
    showStatus(`Загружен файл: ${file.name} (${text.length} симв.).`);
  } catch (e) {
    showStatus(e.message, 'error');
  }
});

document.getElementById('btnSave').addEventListener('click', () => {
  const out = document.getElementById('outputText').value;
  if (!out) {
    showStatus('Поле результата пусто — нечего сохранять.', 'error');
    return;
  }
  downloadTextFile('caesar_result.txt', out);
  showStatus('Результат сохранён в файл caesar_result.txt.');
});


document.getElementById('btnUseOutput').addEventListener('click', () => {
  const out = document.getElementById('outputText').value;
  if (!out) {
    showStatus('Поле результата пусто — переносить нечего.', 'error');
    return;
  }
  document.getElementById('inputText').value = out;
  document.getElementById('outputText').value = '';
  document.getElementById('analysisCard').style.display = 'none';
  showStatus('Результат перенесён в поле «Входной текст». Теперь нажмите «Расшифровать по ключу», «Перебор» или «Частотный анализ».');
});

document.getElementById('btnClear').addEventListener('click', () => {
  document.getElementById('inputText').value = '';
  document.getElementById('outputText').value = '';
  document.getElementById('fileInput').value = '';
  document.getElementById('analysisCard').style.display = 'none';
  document.getElementById('statusMsg').innerHTML = '';
});

})();

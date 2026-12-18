(function () {
  'use strict';

const { escapeHtml } = window.SKZI;

function mod(a, m) {
  return ((a % m) + m) % m;
}

/**
 * 1. Бинарное возведение в степень по модулю (схема слева направо из ПР5)
 */
function modPowDetailed(base, exp, modulus) {
  if (modulus <= 0n) throw new Error('Модуль m должен быть положительным.');
  if (exp < 0n) throw new Error('Показатель степени x должен быть неотрицательным.');
  if (modulus === 1n) return { result: 0n, steps: [] };
  if (exp === 0n) return { result: 1n, steps: [] };

  const a = mod(base, modulus);
  const bits = exp.toString(2);
  let cur = a;
  const steps = [{ bit: bits[0], value: cur }];

  for (let i = 1; i < bits.length; i++) {
    if (bits[i] === '0') {
      cur = (cur * cur) % modulus;
    } else {
      cur = (((cur * cur) % modulus) * a) % modulus;
    }
    steps.push({ bit: bits[i], value: cur });
  }
  return { result: cur, steps, bits };
}

/**
 * 2. Алгоритм Евклида (НОД)
 */
function gcdDetailed(aIn, bIn) {
  let n = aIn < 0n ? -aIn : aIn;
  let m = bIn < 0n ? -bIn : bIn;
  if (n < m) [n, m] = [m, n];
  const steps = [];
  let iter = 1;
  while (m !== 0n) {
    const r = n % m;
    steps.push({ iter: iter++, n, m, r });
    n = m;
    m = r;
  }
  return { gcd: n, steps };
}

/**
 * 3. Расширенный алгоритм Евклида и мультипликативная инверсия m^(-1) mod n
 */
function extendedGcdDetailed(nIn, mIn) {
  if (nIn <= 0n) throw new Error('Модуль n должен быть положительным.');
  let n = nIn;
  let m = mod(mIn, nIn);
  let aPrev2 = 1n, aPrev1 = 0n;
  let bPrev2 = 0n, bPrev1 = 1n;
  const steps = [];
  let iter = 1;

  while (m !== 0n) {
    const q = n / m;
    const r = n % m;
    const aCur = aPrev2 - q * aPrev1;
    const bCur = bPrev2 - q * bPrev1;
    steps.push({ iter: iter++, n, m, r, q, alpha: aCur, beta: bCur });
    n = m;
    m = r;
    aPrev2 = aPrev1;
    aPrev1 = aCur;
    bPrev2 = bPrev1;
    bPrev1 = bCur;
  }

  const gcd = n;
  const alpha = aPrev2;
  const beta = bPrev2;
  const inverse = gcd === 1n ? mod(beta, nIn) : null;
  return { gcd, alpha, beta, inverse, steps };
}

/**
 * 4a. Тест Ферма (основание a = 2)
 */
function fermatTest(n) {
  if (n < 2n) return false;
  if (n === 2n) return true;
  if (n % 2n === 0n) return false;
  return modPowDetailed(2n, n - 1n, n).result === 1n;
}

/**
 * Криптографически стойкая генерация случайного BigInt в диапазоне [min, max]
 */
function randomBigInt(min, max) {
  const range = max - min + 1n;
  const byteLen = Math.ceil(range.toString(2).length / 8);
  const buf = new Uint8Array(byteLen);
  while (true) {
    crypto.getRandomValues(buf);
    let val = 0n;
    for (const b of buf) {
      val = (val << 8n) | BigInt(b);
    }
    if (val < range) return min + val;
  }
}

/**
 * 4b. Вспомогательная процедура Witness (возвращает true, если n составное)
 */
function witness(a, n) {
  let u = n - 1n;
  let t = 0;
  while ((u & 1n) === 0n) {
    u >>= 1n;
    t++;
  }
  let xPrev = modPowDetailed(a, u, n).result;
  for (let i = 1; i <= t; i++) {
    const xCur = (xPrev * xPrev) % n;
    if (xCur === 1n && xPrev !== 1n && xPrev !== n - 1n) {
      return true; // найден нетривиальный корень из 1 -> составное
    }
    xPrev = xCur;
  }
  return xPrev !== 1n;
}

/**
 * 4c. Рандомизированный тест простоты Миллера–Рабина
 */
function millerRabinTest(n, s = 10) {
  if (n < 2n) return { probablePrime: false, witnesses: [], reason: 'число меньше 2' };
  if (n === 2n || n === 3n) return { probablePrime: true, witnesses: [], reason: 'малое простое число' };
  if (n % 2n === 0n) return { probablePrime: false, witnesses: [], reason: 'чётное число (делится на 2)' };
  const witnesses = [];
  for (let i = 0; i < s; i++) {
    const a = randomBigInt(2n, n - 2n);
    const isComposite = witness(a, n);
    witnesses.push({ a: a.toString(), isComposite });
    if (isComposite) {
      return { probablePrime: false, witnesses };
    }
  }
  return { probablePrime: true, witnesses };
}

function parseBigIntField(id) {
  const s = document.getElementById(id).value.replace(/\s+/g, '');
  if (!/^-?\d+$/.test(s)) throw new Error('Введите корректное целое число.');
  return BigInt(s);
}

// --- Обработчики событий ---

document.getElementById('btnModPow').addEventListener('click', () => {
  try {
    const a = parseBigIntField('modPowA');
    const x = parseBigIntField('modPowX');
    const m = parseBigIntField('modPowM');
    const { result, steps } = modPowDetailed(a, x, m);
    const bitCells = steps.map((s) => `<th>${s.bit}</th>`).join('');
    const valCells = steps.map((s) => `<td>${s.value}</td>`).join('');
    document.getElementById('modPowOut').innerHTML = `
      <div class="msg success"><strong>Ответ:</strong> ${a}<sup>${x}</sup> mod ${m} = <strong>${result}</strong></div>
      <div class="table-wrap"><table><tbody>
        <tr><th>b<sub>i</sub></th>${bitCells}</tr>
        <tr><th>a<sub>i</sub></th>${valCells}</tr>
      </tbody></table></div>
    `;
  } catch (e) {
    document.getElementById('modPowOut').innerHTML = `<div class="msg error">${escapeHtml(e.message)}</div>`;
  }
});

document.getElementById('btnModPowDef').addEventListener('click', () => {
  document.getElementById('modPowA').value = '3';
  document.getElementById('modPowX').value = '257';
  document.getElementById('modPowM').value = '1009';
  document.getElementById('btnModPow').click();
});

document.getElementById('btnGcd').addEventListener('click', () => {
  try {
    const a = parseBigIntField('gcdA');
    const b = parseBigIntField('gcdB');
    const { gcd, steps } = gcdDetailed(a, b);
    const rows = steps.map((s) => `<tr><td>${s.iter}</td><td>${s.n}</td><td>${s.m}</td><td>${s.r}</td></tr>`).join('');
    document.getElementById('gcdOut').innerHTML = `
      <div class="msg success">НОД(${a}, ${b}) = <strong>${gcd}</strong></div>
      <div class="table-wrap"><table><thead><tr><th>Итерация</th><th>n<sub>i</sub></th><th>m<sub>i</sub></th><th>r<sub>i</sub> = n<sub>i</sub> mod m<sub>i</sub></th></tr></thead><tbody>${rows}</tbody></table></div>
    `;
  } catch (e) {
    document.getElementById('gcdOut').innerHTML = `<div class="msg error">${escapeHtml(e.message)}</div>`;
  }
});

document.getElementById('btnInv').addEventListener('click', () => {
  try {
    const n = parseBigIntField('gcdA');
    const m = parseBigIntField('gcdB');
    const res = extendedGcdDetailed(n, m);
    const rows = res.steps.map((s) =>
      `<tr><td>${s.iter}</td><td>${s.n}</td><td>${s.m}</td><td>${s.r}</td><td>${s.q}</td><td>${s.alpha}</td><td>${s.beta}</td></tr>`
    ).join('');
    let msgHtml = '';
    if (res.inverse === null) {
      msgHtml = `<div class="msg error">Обратного элемента не существует, так как НОД(${n}, ${m}) = ${res.gcd} ≠ 1.</div>`;
    } else {
      const check = mod(m * res.inverse, n);
      msgHtml = `<div class="msg success">НОД(${n}, ${m}) = 1; β = ${res.beta}; <strong>m<sup>-1</sup> mod n = ${res.inverse}</strong>. Проверка: (${m} · ${res.inverse}) mod ${n} = <strong>${check}</strong>.</div>`;
    }
    document.getElementById('gcdOut').innerHTML = `
      ${msgHtml}
      <div class="table-wrap"><table><thead><tr><th>i</th><th>n<sub>i</sub></th><th>m<sub>i</sub></th><th>r<sub>i</sub></th><th>q<sub>i</sub></th><th>α<sub>i</sub></th><th>β<sub>i</sub></th></tr></thead><tbody>${rows}</tbody></table></div>
    `;
  } catch (e) {
    document.getElementById('gcdOut').innerHTML = `<div class="msg error">${escapeHtml(e.message)}</div>`;
  }
});

document.getElementById('btnInvDef').addEventListener('click', () => {
  document.getElementById('gcdA').value = '157';
  document.getElementById('gcdB').value = '84';
  document.getElementById('btnInv').click();
});

document.getElementById('btnCheckPrime').addEventListener('click', () => {
  try {
    const n = parseBigIntField('primeInput');
    const s = Number(document.getElementById('mrRounds').value) || 10;
    const fermat = fermatTest(n);
    const mr = millerRabinTest(n, s);
    document.getElementById('primeOut').innerHTML = `
      <div class="msg ${mr.probablePrime ? 'success' : 'error'}">
        <strong>Тест Ферма (a = 2):</strong> ${fermat ? 'вероятно простое' : 'составное'}<br />
        <strong>Тест Миллера–Рабина (s = ${s}):</strong> ${mr.probablePrime ? 'вероятно простое' : 'составное'} (${mr.reason ? mr.reason : `выполнено проверок: ${mr.witnesses.length}`})
      </div>
    `;
  } catch (e) {
    document.getElementById('primeOut').innerHTML = `<div class="msg error">${escapeHtml(e.message)}</div>`;
  }
});

document.getElementById('btnCompositeSample').addEventListener('click', () => {
  document.getElementById('primeInput').value =
    '12913356924332233347278197422044747348906424876792150589450624221332165981266259462889177379952464129325141172668517474817617218869650479238131067482631447';
  document.getElementById('btnCheckPrime').click();
});

})();

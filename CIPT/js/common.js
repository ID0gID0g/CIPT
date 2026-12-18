// Вспомогательные функции: кодировка Windows-1251, загрузка и сохранение файлов
// Классический скрипт (работает и локально по file://, и на GitHub Pages)
(function (global) {
  'use strict';

  // Вспомогательные функции: кодировка Windows-1251, загрузка и сохранение файлов

  const RUS_UPPER = 'АБВГДЕЁЖЗИЙКЛМНОПРСТУФХЦЧШЩЪЫЬЭЮЯ';
  const RUS_LOWER = 'абвгдеёжзийклмнопрстуфхцчшщъыьэюя';

  /**
   * Кодирование строки в массив байт Windows-1251 (поддержка кириллицы и ASCII).
   */
  function encodeWin1251(str) {
    const bytes = [];
    for (const ch of str) {
      const code = ch.charCodeAt(0);
      if (code <= 0x7f) {
        bytes.push(code);
      } else if (code >= 0x0410 && code <= 0x044f) {
        // А..Я (0xC0..0xDF), а..я (0xE0..0xFF)
        bytes.push(code - 0x0410 + 0xc0);
      } else if (code === 0x0401) {
        bytes.push(0xa8); // Ё
      } else if (code === 0x0451) {
        bytes.push(0xb8); // ё
      } else {
        throw new Error(`Символ «${ch}» не поддерживается в упрощённом кодировщике Windows-1251.`);
      }
    }
    return new Uint8Array(bytes);
  }

  /**
   * Декодирование массива байт Windows-1251 в строку.
   */
  function decodeWin1251(bytes) {
    let out = '';
    for (const b of bytes) {
      if (b <= 0x7f) {
        out += String.fromCharCode(b);
      } else if (b >= 0xc0 && b <= 0xff) {
        out += String.fromCharCode(b - 0xc0 + 0x0410);
      } else if (b === 0xa8) {
        out += 'Ё';
      } else if (b === 0xb8) {
        out += 'ё';
      } else {
        out += '?';
      }
    }
    return out;
  }

  function byteToBin(b) {
    return (b & 0xff).toString(2).padStart(8, '0');
  }

  function byteToHex(b) {
    return (b & 0xff).toString(16).toUpperCase().padStart(2, '0');
  }

  function uint32ToHex(x) {
    return (x >>> 0).toString(16).toUpperCase().padStart(8, '0');
  }

  function uint32ToBin(x) {
    return (x >>> 0).toString(2).padStart(32, '0');
  }

  function downloadTextFile(filename, text) {
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  function readTextFile(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result ?? ''));
      reader.onerror = () => reject(reader.error || new Error('Ошибка чтения файла'));
      reader.readAsText(file, 'utf-8');
    });
  }

  function escapeHtml(str) {
    return String(str)
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;');
  }

  global.SKZI = {
    RUS_UPPER,
    RUS_LOWER,
    encodeWin1251,
    decodeWin1251,
    byteToBin,
    byteToHex,
    uint32ToHex,
    uint32ToBin,
    downloadTextFile,
    readTextFile,
    escapeHtml
  };
})(window);

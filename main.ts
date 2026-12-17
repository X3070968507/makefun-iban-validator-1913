import * as fs from 'node:fs';

// Fast bulk IBAN checksum validator (ISO 13616 mod-97).
// Graded runs: read the only file in /input, write /output/<id>.out.
// Local fallback: stdin -> stdout when /input is absent or empty.
// One pass over the raw bytes: spaces are skipped, a-z is upper-cased
// inline, and the first four characters are held back so the mod-97
// remainder is accumulated in rearranged order (chars 5..end, then 1..4).

function solve(buf: Buffer): Buffer {
  let out = Buffer.allocUnsafe(Math.max(1024, buf.length >> 1));
  let o = 0;

  let n = 0; // non-space characters seen on this line
  let c0 = 0; // first character (upper-cased), 0 if none
  let c1 = 0; // second character (upper-cased), 0 if none
  let d2 = 0; // third character (check digit), kept for the rearrangement
  let d3 = 0; // fourth character (check digit)
  let rem = 0; // running value of characters from position 4 on,
  // reduced mod 97 whenever it passes 10^7 (see the main loop)
  let finished = false; // last line already answered via the skip path

  const emit = (valid: boolean): void => {
    if (o + 11 > out.length) {
      const bigger = Buffer.allocUnsafe(out.length * 2);
      out.copy(bigger, 0, 0, o);
      out = bigger;
    }
    if (n >= 2 && c0 >= 65 && c0 <= 90 && c1 >= 65 && c1 <= 90) {
      out[o++] = c0;
      out[o++] = c1;
    } else {
      out[o++] = 88; // X
      out[o++] = 88; // X
    }
    out[o++] = 32; // space
    if (valid) {
      out[o++] = 86; // V
      out[o++] = 65; // A
      out[o++] = 76; // L
      out[o++] = 73; // I
      out[o++] = 68; // D
    } else {
      out[o++] = 73; // I
      out[o++] = 78; // N
      out[o++] = 86; // V
      out[o++] = 65; // A
      out[o++] = 76; // L
      out[o++] = 73; // I
      out[o++] = 68; // D
    }
    out[o++] = 10; // LF
  };

  const finishLine = (): void => {
    let valid = false;
    if (n >= 15 && n <= 34) {
      // Every character was pattern-checked as it streamed past (a
      // violation answers INVALID immediately), so only the checksum
      // is left: append the held-back first four characters, two
      // letters (each expands to two digits) then the check digits.
      let r = rem % 97;
      r = (r * 100 + (c0 - 55)) % 97;
      r = (r * 100 + (c1 - 55)) % 97;
      r = (r * 10 + (d2 - 48)) % 97;
      r = (r * 10 + (d3 - 48)) % 97;
      valid = r === 1;
    }
    emit(valid);
    n = 0;
    c0 = 0;
    c1 = 0;
    d2 = 0;
    d3 = 0;
    rem = 0;
  };

  const len = buf.length;
  let i = 0;
  while (i < len) {
    let b = buf[i++];
    if (b === 10) {
      finishLine();
      continue;
    }
    if (b === 32) continue; // strip spaces (U+0020 only)
    if (b >= 97 && b <= 122) b -= 32; // upper-case a-z inline

    if (n === 0) {
      c0 = b;
      if (b >= 65 && b <= 90) {
        n = 1;
        continue;
      }
    } else if (n === 1) {
      c1 = b;
      if (b >= 65 && b <= 90) {
        n = 2;
        continue;
      }
    } else if (n === 2) {
      d2 = b;
      if (b >= 48 && b <= 57) {
        n = 3;
        continue;
      }
    } else if (n === 3) {
      d3 = b;
      if (b >= 48 && b <= 57) {
        n = 4;
        continue;
      }
    } else if (n < 34) {
      if (b >= 48 && b <= 57) {
        rem = rem * 10 + (b - 48);
        if (rem > 10000000) rem %= 97;
        n++;
        continue;
      }
      if (b >= 65 && b <= 90) {
        rem = rem * 100 + (b - 55);
        if (rem > 10000000) rem %= 97;
        n++;
        continue;
      }
    }

    // The answer is already decided: fewer than two leading letters
    // (XX), a letter among the check digits, punctuation or a
    // non-ASCII byte inside, or a 35th character. Answer INVALID now
    // and jump straight to the next line instead of scanning the rest
    // of this one byte by byte. emit() derives XX vs CC from n/c0/c1.
    emit(false);
    n = 0;
    c0 = 0;
    c1 = 0;
    d2 = 0;
    d3 = 0;
    rem = 0;
    const nl = buf.indexOf(10, i);
    if (nl === -1) {
      finished = true;
      break;
    }
    i = nl + 1;
  }

  // Graded input ends every line with LF (and that LF starts no further
  // line), but a final unterminated line still gets its answer; empty
  // input has no lines at all.
  if (!finished && len > 0 && buf[len - 1] !== 10) finishLine();

  return out.subarray(0, o);
}

let inputName: string | undefined;
try {
  const names = fs.readdirSync('/input');
  if (names.length > 0) inputName = names[0];
} catch {
  inputName = undefined;
}

if (inputName !== undefined) {
  const data = fs.readFileSync('/input/' + inputName);
  const outName = inputName.endsWith('.in')
    ? inputName.slice(0, -3) + '.out'
    : inputName + '.out';
  fs.mkdirSync('/output', { recursive: true });
  fs.writeFileSync('/output/' + outName, solve(data));
} else {
  fs.writeSync(1, solve(fs.readFileSync(0)));
}

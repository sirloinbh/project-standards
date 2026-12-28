// Tests the shared upload and CSV helper templates/app/backend/src/standard/files.ts (sirloinbh/shared-security#35, ASVS V12).
import assert from 'node:assert/strict';
import test from 'node:test';

const { checkUpload, cleanFileName, csvCell, sniffFileKind, toCsv } = await import('../../templates/app/backend/src/standard/files.ts');

const bytes = (...values) => Uint8Array.from(values);
const text = (value) => new TextEncoder().encode(value);
const PNG = bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0);
const JPEG = bytes(0xff, 0xd8, 0xff, 0xe0, 0, 0x10);
const WEBP = Uint8Array.from([...text('RIFF'), 1, 0, 0, 0, ...text('WEBPVP8 ')]);
const HEIC = Uint8Array.from([0, 0, 0, 0x18, ...text('ftypheic'), 0, 0, 0, 0]);
const PDF = text('%PDF-1.7\n%...');
const XLS = bytes(0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1, 0, 0);
const zipWith = (name) => Uint8Array.from([0x50, 0x4b, 0x03, 0x04, ...text(`....${name}....`)]);

test('the type comes from the bytes', () => {
  assert.equal(sniffFileKind(PNG), 'png');
  assert.equal(sniffFileKind(JPEG), 'jpeg');
  assert.equal(sniffFileKind(WEBP), 'webp');
  assert.equal(sniffFileKind(text('GIF89a....')), 'gif');
  assert.equal(sniffFileKind(HEIC), 'heic');
  assert.equal(sniffFileKind(PDF), 'pdf');
  assert.equal(sniffFileKind(XLS), 'xls');
  assert.equal(sniffFileKind(zipWith('xl/workbook.xml')), 'xlsx');
  assert.equal(sniffFileKind(zipWith('docs/readme.txt')), 'zip');
  assert.equal(sniffFileKind(text('a,b\n1,2\n')), 'csv');
  assert.equal(sniffFileKind(text('\uFEFFname;score\n')), 'csv');
  assert.equal(sniffFileKind(text('{"a":1}')), 'json');
  assert.equal(sniffFileKind(text('{not json,')), 'csv', 'broken JSON is plain text');
  assert.equal(sniffFileKind(text('hello')), 'text');
  assert.equal(sniffFileKind(bytes(0, 1, 2, 3, 4)), null, 'unknown binary');
  assert.equal(sniffFileKind(bytes(0xc3, 0x28)), null, 'invalid UTF-8');
});

test('checkUpload refuses an empty file, a big one and a type that is not allowed', () => {
  const rule = { maxBytes: 100, allow: ['png', 'jpeg'] };
  assert.deepEqual(checkUpload(new Uint8Array(0), rule), { ok: false, reason: 'empty', status: 400, message: 'The file is empty.' });
  assert.equal(checkUpload(new Uint8Array(101).fill(1), rule).status, 413);
  const pdf = checkUpload(PDF, rule);
  assert.deepEqual([pdf.ok, pdf.reason, pdf.status], [false, 'type_not_allowed', 415]);
  assert.match(pdf.message, /Allowed: png, jpeg/);
  assert.deepEqual(checkUpload(PNG, rule), { ok: true, kind: 'png', mime: 'image/png', ext: 'png' });
  // A script renamed to .png is refused: only the bytes count.
  assert.equal(checkUpload(text('<script>alert(1)</script>'), rule).reason, 'type_not_allowed');
});

test('a declared type that disagrees with the bytes is refused', () => {
  const rule = { maxBytes: 100, allow: ['png', 'jpeg', 'csv'] };
  assert.equal(checkUpload(PNG, { ...rule, declared: 'image/png' }).ok, true);
  assert.equal(checkUpload(PNG, { ...rule, declared: 'IMAGE/PNG; charset=binary' }).ok, true);
  assert.equal(checkUpload(PNG, { ...rule, declared: 'image/jpeg' }).reason, 'type_mismatch');
  assert.equal(checkUpload(PNG, { ...rule, declared: 'application/octet-stream' }).ok, true, 'octet-stream says nothing');
  assert.equal(checkUpload(JPEG, { ...rule, declared: 'image/pjpeg' }).ok, true);
  const csv = text('a,b\n1,2');
  for (const declared of ['text/csv', 'application/vnd.ms-excel', 'text/plain']) assert.equal(checkUpload(csv, { ...rule, declared }).ok, true, declared);
  assert.equal(checkUpload(csv, { ...rule, declared: 'image/png' }).reason, 'type_mismatch');
});

test('a one-column CSV is text and passes where csv is allowed', () => {
  assert.equal(checkUpload(text('amount\n10\n20\n'), { maxBytes: 100, allow: ['csv'] }).ok, true);
  assert.equal(checkUpload(text('amount\n10\n'), { maxBytes: 100, allow: ['png'] }).ok, false);
});

test('a file name loses its path, control characters and dots in front', () => {
  assert.equal(cleanFileName('report.PDF'), 'report.pdf');
  assert.equal(cleanFileName('../../etc/passwd'), 'passwd');
  assert.equal(cleanFileName('C:\\Users\\me\\photo.JPG'), 'photo.jpg');
  assert.equal(cleanFileName('.htaccess'), 'htaccess');
  assert.equal(cleanFileName('a\u0000b\nc.png'), 'abc.png');
  assert.equal(cleanFileName('x";filename=evil.exe'), 'xfilename=evil.exe');
  assert.equal(cleanFileName('photo\u202Egpj.exe'), 'photogpj.exe');
  assert.equal(cleanFileName('\u2066a\u2069\u200Fb\u061Cc.png'), 'abc.png');
  assert.equal(cleanFileName('<img src=x>.png'), 'img src=x.png');
  assert.equal(cleanFileName('   '), 'file');
  assert.equal(cleanFileName('...'), 'file');
  assert.equal(cleanFileName('한글 이름.CSV'), '한글 이름.csv');
  const long = cleanFileName(`${'a'.repeat(300)}.png`);
  assert.equal(long.length, 100);
  assert.ok(long.endsWith('.png'));
});

test('a CSV cell that a spreadsheet would run as a formula gets a leading apostrophe', () => {
  for (const cell of ['=1+1', '+SUM(A1)', '-2+3', '@cmd', '\tx', '\rx']) assert.ok(csvCell(cell).replace(/^"/, '').startsWith("'"), JSON.stringify(cell));
  assert.equal(csvCell('=HYPERLINK("http://x","y")'), `"'=HYPERLINK(""http://x"",""y"")"`);
  assert.equal(csvCell('plain'), 'plain');
  assert.equal(csvCell('a-b'), 'a-b', 'a dash inside is fine');
});

test('numbers, dates and empty values stay as they are; commas, quotes and line breaks are quoted', () => {
  assert.equal(csvCell(-5), '-5', 'a negative number is not a formula');
  assert.equal(csvCell(1.5), '1.5');
  assert.equal(csvCell(Number.NaN), '');
  assert.equal(csvCell(true), 'true');
  assert.equal(csvCell(null), '');
  assert.equal(csvCell(undefined), '');
  assert.equal(csvCell(new Date('2026-12-22T00:00:00Z')), '2026-12-22T00:00:00.000Z');
  assert.equal(csvCell('a,b'), '"a,b"');
  assert.equal(csvCell('say "hi"'), '"say ""hi"""');
  assert.equal(csvCell('two\nlines'), '"two\nlines"');
});

test('toCsv writes CRLF rows and escapes every cell', () => {
  assert.equal(toCsv([['name', 'note'], ['a', '=1+1'], ['b,c', -3]]), "name,note\r\na,'=1+1\r\n\"b,c\",-3\r\n");
  assert.equal(toCsv([]), '');
});

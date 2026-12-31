// Pruebas unitarias del parser/importador de pinceles por QR (sin navegador).
// Ejecutar:  node --test tests/brush-qr.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');

// Contexto mínimo para cargar parity-brush-qr.js fuera del navegador.
globalThis.window = globalThis;
try { Object.defineProperty(globalThis, 'navigator', { value: { userAgent: 'node-test' }, configurable: true }); } catch (e) {}
globalThis.document = { readyState: 'loading', addEventListener() {}, getElementById() { return null; }, querySelector() { return null; }, createElement() { return { style: {}, classList: { add() {}, remove() {}, toggle() {} } }; } };
globalThis.Krea = { clamp: (v, a, b) => Math.min(b, Math.max(a, Number(v))), showToast() {} };
globalThis.KreaUI = { $: () => null };
vm.runInThisContext(fs.readFileSync(path.join(root, 'parity-brush-qr.js'), 'utf8'), { filename: 'parity-brush-qr.js' });
const QR = globalThis.KreaBrushQR;
assert.ok(QR && typeof QR.parseIpbz === 'function', 'KreaBrushQR debe exponerse');

function fixtureBytes(name) {
  const fp = path.join(here, 'fixtures', name);
  if (/\.b64$/.test(name)) {
    const b64 = fs.readFileSync(fp, 'utf8').replace(/\s+/g, '');
    const bin = atob(b64);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
  return new Uint8Array(fs.readFileSync(fp));
}

// Construye un payload IPBZ sintético (cabecera + 34 floats + nombre + cola de 92 B)
// para probar curvas de velocidad/inclinación que no aparecen en las muestras públicas.
function buildIpbzPayload(fields, name) {
  const nameBytes = new TextEncoder().encode(name);
  const end = 0xc6 + nameBytes.length + 92;
  const buf = new Uint8Array(end);
  const dv = new DataView(buf.buffer);
  buf[0] = 0x01;
  fields.forEach((v, i) => dv.setFloat32(0x14 + i * 4, v, false));
  dv.setUint16(0xc4, nameBytes.length, false);
  buf.set(nameBytes, 0xc6);
  // cola base: los 4 últimos bytes llevan la firma 0xFFFFFE..
  buf[end - 4] = 0xff; buf[end - 3] = 0xff; buf[end - 2] = 0xfe; buf[end - 1] = 0xdb;
  return buf;
}

test('IPBZ real: minipen (grosor 0.3–0.5, espaciado 22 %, sin dinámicas extra)', async () => {
  const parsed = await QR.parseIpbz(fixtureBytes('minipen.ipbz.b64'));
  assert.ok(parsed, 'debe decodificar el payload real minipen');
  assert.equal(parsed.format, 'ipbz');
  const b = parsed.brush;
  assert.equal(b.name, 'minipen');
  assert.equal(b.size, 0.5);
  assert.equal(b.opacity, 1);
  assert.equal(b.flow, 100);
  assert.equal(b.hardness, 1);
  assert.equal(b.spacing, 22);
  assert.equal(b.shape, 'round');
  assert.equal(b.pressureMin, 100);
  assert.equal(b.stabilizer, 50);
  assert.equal(b.thicknessToSpeed, 0);
  assert.equal(b.opacityToSpeed, 0);
  assert.equal(b.tiltStrength, 60);
  assert.equal(b.type, 'pluma');
});

test('IPBZ real: minimumbrush (blandura mínima, presión 5 %, aerógrafo)', async () => {
  const parsed = await QR.parseIpbz(fixtureBytes('minimumbrush.ipbz.b64'));
  assert.ok(parsed);
  const b = parsed.brush;
  assert.equal(b.size, 15);
  assert.equal(b.opacity, 0.01);
  assert.equal(b.flow, 5);
  assert.equal(b.hardness, 0.01);
  assert.equal(b.spacing, 1);
  assert.equal(b.pressureMin, 5);
  assert.equal(b.stabilizer, 100);
  assert.equal(b.type, 'aerografo');
  assert.equal(b.shape, 'round');
});

test('IPBZ real: snatcher (tamaño limitado a 220, punta cuadrada, espaciado 1 %)', async () => {
  const parsed = await QR.parseIpbz(fixtureBytes('snatcher.ipbz.b64'));
  assert.ok(parsed);
  const b = parsed.brush;
  assert.match(b.name, /^I need snatcher/);
  assert.ok(b.name.length <= 40);
  assert.equal(b.size, 220); // 721 px original se normaliza al máximo de Krea
  assert.equal(parsed.meta.sizeRaw, 721);
  assert.equal(b.opacity, 1);
  assert.equal(b.flow, 100);
  assert.equal(b.hardness, 0.6);
  assert.equal(b.spacing, 1);
  assert.equal(b.shape, 'square');
  assert.equal(b.roundness, 55);
  assert.equal(b.pressureMin, 100);
  assert.equal(b.stabilizer, 30);
  assert.equal(b.type, 'pluma');
});

test('IPBZ sintético: normaliza curvas de presión, velocidad, inclinación y punta', () => {
  const f = new Array(34).fill(0);
  f[0] = 42; f[2] = 1; f[3] = 1; f[4] = 0.8; f[5] = 0.7; f[7] = 0.35; f[8] = 0.5;
  f[10] = 0.25; f[11] = -0.4; f[12] = 0.25; f[13] = 0.3; f[14] = 0.2; f[15] = 0.9;
  f[16] = 1; f[25] = -0.4; f[26] = 0.25; f[29] = 0.4; f[33] = 0.6;
  const parsed = QR.parseIpbzPayload(buildIpbzPayload(f, 'Prueba Curvas'), new Uint8Array(0));
  const b = parsed.brush;
  assert.equal(b.name, 'Prueba Curvas');
  assert.equal(b.size, 42);
  assert.equal(b.shape, 'square');
  assert.equal(b.roundness, 55);
  assert.equal(b.opacity, 0.8);
  assert.equal(b.flow, 70);
  assert.equal(b.spacing, 35);
  assert.equal(b.hardness, 0.5);
  assert.equal(b.pressureMin, 40);
  assert.equal(b.stabilizer, 60);
  assert.equal(b.thicknessToSpeed, -40);
  assert.equal(b.opacityToSpeed, -25);
  assert.equal(b.speedBlur, 0);
  assert.equal(b.pressureBlur, 0);
  assert.equal(b.pressureOpacityMin, 25);
  assert.equal(b.tiltStrength, 90);
  assert.equal(b.type, 'pluma');
});

test('IPBZ: valores no finitos o fuera de rango se saturan sin romper el pincel', () => {
  const f = new Array(34).fill(NaN);
  f[0] = 9999; f[4] = -5; f[5] = 0; f[7] = 500; f[8] = 3; f[10] = 4; f[15] = 12;
  f[25] = 99; f[26] = -99; f[29] = -1; f[33] = 4;
  const parsed = QR.parseIpbzPayload(buildIpbzPayload(f, 'Saturado'), new Uint8Array(0));
  const b = parsed.brush;
  assert.equal(b.size, 220);
  assert.equal(b.opacity, 1);
  assert.equal(b.flow, 100);
  assert.equal(b.spacing, 100);
  assert.equal(b.hardness, 1);
  assert.equal(b.pressureMin, 100);
  assert.equal(b.stabilizer, 4); // 4 %
  assert.equal(b.pressureOpacityMin, 100);
  assert.equal(b.thicknessToSpeed, 100);
  assert.equal(b.opacityToSpeed, 100);
  assert.equal(b.speedBlur, 0);
  assert.equal(b.pressureBlur, 0);
  assert.equal(b.tiltStrength, 140);
  const s = QR.sanitizeBrush(b);
  assert.ok(Number.isFinite(s.size) && s.size >= 0.3 && s.size <= 220);
  assert.ok(Number.isFinite(s.spacing) && s.spacing >= 1 && s.spacing <= 100);
});

test('IPBZ: payload demasiado corto lanza error claro', () => {
  assert.throws(() => QR.parseIpbzPayload(new Uint8Array(16), new Uint8Array(0)), /demasiado cortos/);
});

test('IPBZ real de usuario: Line Art (opacidad 2.0 satura a 100 %, curvas de velocidad)', async () => {
  const parsed = await QR.parseIpbz(fixtureBytes('lineart.ipbz.bin'));
  assert.ok(parsed);
  const b = parsed.brush;
  assert.equal(b.name, 'Line Art');
  assert.equal(b.size, 26);
  assert.equal(b.opacity, 1);
  assert.equal(b.flow, 100);
  assert.equal(b.hardness, 1);
  assert.equal(b.spacing, 20);
  assert.equal(b.shape, 'round');
  assert.equal(b.pressureMin, 100);
  assert.equal(b.pressureOpacityMin, 7);
  assert.equal(b.thicknessToSpeed, -44);
  assert.equal(b.opacityToSpeed, 46);
  assert.equal(b.speedBlur, 0);
  assert.equal(b.pressureBlur, 0);
  assert.equal(b.stabilizer, 30);
});

test('IPBZ real de usuario: turtlehare brush (punta cuadrada, espaciado 1 %, velocidad)', async () => {
  const parsed = await QR.parseIpbz(fixtureBytes('turtlehare.ipbz.bin'));
  assert.ok(parsed);
  const b = parsed.brush;
  assert.equal(b.name, 'turtlehare brush (ichigomilkii)');
  assert.equal(b.size, 9.3);
  assert.equal(b.opacity, 1);
  assert.equal(b.flow, 100);
  assert.equal(b.hardness, 0.58);
  assert.equal(b.spacing, 1);
  assert.equal(b.shape, 'square');
  assert.equal(b.roundness, 55);
  assert.equal(b.angle, 94);
  assert.equal(b.thicknessToSpeed, -76);
  assert.equal(b.opacityToSpeed, -37);
  assert.equal(b.speedBlur, 0);
  assert.equal(b.pressureBlur, 0);
  assert.equal(b.stabilizer, 30);
});

test('IPBZ real de usuario: アルコールマーカー(筆) (marcador suave, mezcla de colores)', async () => {
  const parsed = await QR.parseIpbz(fixtureBytes('alcohol-marker.ipbz.bin'));
  assert.ok(parsed);
  const b = parsed.brush;
  assert.equal(b.name, 'アルコールマーカー(筆)');
  assert.equal(b.size, 70);
  assert.equal(b.opacity, 0.4);
  assert.equal(b.flow, 40);
  assert.equal(b.hardness, 1);
  assert.equal(b.spacing, 3);
  assert.equal(b.shape, 'round');
  assert.equal(b.pressureMin, 30);
  assert.equal(b.pressureOpacityMin, 0);
  assert.equal(b.thicknessToSpeed, 0);
  assert.equal(b.opacityToSpeed, 0);
  assert.equal(b.stabilizer, 30);
});

test('KREABRUSH: conserva curvas, punta y espaciado al importar (y limita valores)', () => {
  const src = {
    name: 'Curvas Krea', size: 0.3, minSize: 0.3, maxSize: 220, opacity: 0.9, hardness: 0.7, flow: 80,
    spacing: 3, shape: 'square', roundness: 40, pressure: true, pressureMin: 12, pressureOpacityMin: 60,
    thicknessToSpeed: -35, opacityToSpeed: 40, speedBlur: 20, pressureBlur: 15, tilt: true, tiltStrength: 110,
    stabilizer: 45, type: 'pluma',
    pressureSizeCurve: [0, 0.1, 0.45, 0.8, 1], speedThicknessCurve: [0, 0.3, 0.6, 0.85, 1]
  };
  const b64 = Buffer.from(JSON.stringify({ n: src.name, b: src }), 'utf8').toString('base64');
  const parsed = QR.parseKreaPayload('KREABRUSH:' + b64);
  assert.equal(parsed.format, 'krea');
  const b = parsed.brush;
  assert.equal(b.name, 'Curvas Krea');
  assert.equal(b.size, 0.3);
  assert.equal(b.spacing, 3);
  assert.equal(b.shape, 'square');
  assert.equal(b.roundness, 40);
  assert.equal(b.pressureMin, 12);
  assert.equal(b.pressureOpacityMin, 60);
  assert.equal(b.thicknessToSpeed, -35);
  assert.equal(b.opacityToSpeed, 40);
  assert.equal(b.speedBlur, 20);
  assert.equal(b.pressureBlur, 15);
  assert.equal(b.tiltStrength, 110);
  assert.equal(b.stabilizer, 45);
  assert.equal(b.minSize, 0.3);
  assert.deepEqual(b.pressureSizeCurve, [0, 0.1, 0.45, 0.8, 1]);
  assert.deepEqual(b.speedThicknessCurve, [0, 0.3, 0.6, 0.85, 1]);
  assert.equal(b.pressureOpacityCurve, null);
});

test('KREABRUSH: valores fuera de rango y tamaño subpíxel se sanean', () => {
  const src = { name: 'Límites', size: 0.05, opacity: 2, hardness: -1, spacing: 0, thicknessToSpeed: 500, opacityToSpeed: -500, stabilizer: 999 };
  const b64 = Buffer.from(JSON.stringify(src), 'utf8').toString('base64');
  const parsed = QR.parseKreaPayload('KREABRUSH:' + b64);
  const b = parsed.brush;
  assert.equal(b.size, 0.3);
  assert.equal(b.opacity, 1);
  assert.equal(b.hardness, 0);
  assert.equal(b.spacing, 1);
  assert.equal(b.thicknessToSpeed, 100);
  assert.equal(b.opacityToSpeed, -100);
  assert.equal(b.stabilizer, 100);
});

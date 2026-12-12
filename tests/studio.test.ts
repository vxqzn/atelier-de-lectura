import assert from 'node:assert/strict';
import { buildEditorialPalette, contrastRatio, extractSwatchesFromPixels } from '../src/core/color.ts';
import { computeImagePlacement } from '../src/core/renderer.ts';
import { parseCardSpec, serializeCardSpec } from '../src/core/schema.ts';
import { createDefaultCardSpec, PALETTE_MODES } from '../src/core/templates.ts';
import { wrapText } from '../src/core/wrap.ts';

function testMedianCutQuantization(): void {
  // Synthetic 64x64 image: 60% warm cream (#F0E0C8), 25% terracotta (#B85432), 15% deep navy (#1B2E4B)
  const w = 64;
  const h = 64;
  const rgba = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    const off = i * 4;
    let rgb: [number, number, number];
    if (i < w * h * 0.6) rgb = [240, 224, 200];
    else if (i < w * h * 0.85) rgb = [184, 84, 50];
    else rgb = [27, 46, 75];
    rgba[off] = rgb[0];
    rgba[off + 1] = rgb[1];
    rgba[off + 2] = rgb[2];
    rgba[off + 3] = 255;
  }

  const swatches = extractSwatchesFromPixels(rgba, w, h, 6);
  assert.ok(swatches.length >= 3, 'Should extract at least 3 distinct color buckets');
  const hexes = new Set(swatches.map((s) => s.hex));
  assert.ok(hexes.has('#F0E0C8'), `Expected cream #F0E0C8 in ${Array.from(hexes).join(', ')}`);
  assert.ok(hexes.has('#B85432'), `Expected terracotta #B85432 in ${Array.from(hexes).join(', ')}`);
  assert.ok(hexes.has('#1B2E4B'), `Expected navy #1B2E4B in ${Array.from(hexes).join(', ')}`);
  console.log('✓ Median-cut quantization test passed.');
}

function testContrastAcross80Palettes(): void {
  const seedColors: Array<[number, number, number]> = [
    [255, 255, 255],
    [10, 10, 12],
    [245, 232, 210],
    [196, 102, 62],
    [32, 58, 44],
    [122, 40, 53],
    [25, 42, 74],
    [214, 178, 92],
    [155, 175, 162],
    [232, 198, 204],
    [98, 72, 118],
    [220, 90, 40],
    [40, 145, 138],
    [180, 180, 176],
    [64, 48, 36],
    [250, 240, 180],
    [14, 74, 112],
    [168, 78, 104],
    [118, 134, 62],
    [225, 140, 95],
  ];

  let checked = 0;
  for (let i = 0; i < seedColors.length; i++) {
    const [r, g, b] = seedColors[i];
    const swatches = [
      { hex: '#000000', r, g, b, weight: 0.7 },
      { hex: '#888888', r: 120, g: 110, b: 100, weight: 0.3 },
    ];
    for (const mode of PALETTE_MODES) {
      const pal = buildEditorialPalette(swatches, mode.id, 0);
      const inkRatio = contrastRatio(pal.paper, pal.ink);
      const mutedRatio = contrastRatio(pal.paper, pal.inkMuted);
      const accentRatio = contrastRatio(pal.paper, pal.accent);

      assert.ok(
        inkRatio >= 7.0,
        `Palette ${i}/${mode.id} failed AAA ink contrast: ${inkRatio.toFixed(2)}`,
      );
      assert.ok(
        mutedRatio >= 4.5,
        `Palette ${i}/${mode.id} failed AA muted contrast: ${mutedRatio.toFixed(2)}`,
      );
      assert.ok(
        accentRatio >= 3.5,
        `Palette ${i}/${mode.id} failed accent contrast: ${accentRatio.toFixed(2)}`,
      );
      checked++;
    }
  }
  console.log(`✓ Contrast verification passed (${checked}/${checked} palettes WCAG-compliant).`);
}

function testWrapText(): void {
  const measure = (s: string) => s.length * 10;
  const wrapped = wrapText(
    'Unele cărți îți așază o ceașcă caldă lângă fereastră și ninge liniștit afară.',
    220,
    measure,
  );
  assert.ok(wrapped.length >= 3);
  for (const line of wrapped) {
    assert.ok(measure(line) <= 220, `Line exceeded maxWidth: "${line}"`);
  }

  const truncated = wrapText('Un rând lung cu diacritice românești ăîșțâ care depășește limita', 160, measure, 2);
  assert.equal(truncated.length, 2);
  assert.ok(truncated[1].endsWith('…'));

  const multiPara = wrapText('Primul paragraf\n\nAl doilea paragraf', 300, measure);
  assert.deepEqual(multiPara, ['Primul paragraf', '', 'Al doilea paragraf']);
  console.log('✓ Text wrapping & Romanian diacritics test passed.');
}

function testSchemaRoundTrip(): void {
  const def = createDefaultCardSpec();
  def.template = 'story';
  def.paletteMode = 'catifea';
  def.rating = 5;
  def.title = 'Șoapte de decembrie';
  const json = serializeCardSpec(def);
  const parsed = parseCardSpec(json);
  assert.deepEqual(parsed, def);

  // Clamping invalid values
  const clamped = parseCardSpec(JSON.stringify({ photoZoom: 99, rating: -4, template: 'nope', photoFit: 'bad' }));
  assert.equal(clamped.photoZoom, 2.5);
  assert.equal(clamped.rating, 0);
  assert.equal(clamped.template, 'post');
  assert.equal(clamped.photoFit, 'cover');

  const clampedLow = parseCardSpec(JSON.stringify({ photoZoom: 0.1, photoFit: 'contain' }));
  assert.equal(clampedLow.photoZoom, 0.5);
  assert.equal(clampedLow.photoFit, 'contain');
  console.log('✓ CardSpec JSON schema round-trip & validation passed.');
}

function testImagePlacement(): void {
  // Wide 1920x1080 desktop screenshot inside 944x984 Postare frame
  const contain = computeImagePlacement(1920, 1080, 944, 984, 'contain', 1, 0, 0);
  assert.ok(contain.width <= 944.01 && contain.height <= 984.01, 'contain must fit entire screenshot');
  assert.ok(Math.abs(contain.width - 944) < 0.5);

  const zoomedOut = computeImagePlacement(1920, 1080, 944, 984, 'cover', 0.5, 0, 0);
  const normalCover = computeImagePlacement(1920, 1080, 944, 984, 'cover', 1, 0, 0);
  assert.ok(zoomedOut.width < normalCover.width, '0.5x zoom must zoom out relative to 1x cover');

  // Portrait 864x1152 photo at 1.0x cover: horizontal offset MUST still move x
  const centered = computeImagePlacement(864, 1152, 944, 984, 'cover', 1, 0, 0);
  const shiftedRight = computeImagePlacement(864, 1152, 944, 984, 'cover', 1, 0.5, 0);
  assert.ok(shiftedRight.x > centered.x, 'Horizontal offset must move portrait photo even at 1x zoom');
  console.log('✓ Image placement (contain, zoom-out, horizontal pan) passed.');
}

testMedianCutQuantization();
testContrastAcross80Palettes();
testWrapText();
testSchemaRoundTrip();
testImagePlacement();

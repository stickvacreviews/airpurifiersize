import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  calculatePurifierProfile,
  evaluateAirPurifiers,
  parseSizingParams,
  serializeSizingParams,
} from '../src/lib/calculator.mjs';
import { buildAmazonUrl } from '../src/lib/affiliate.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const catalog = JSON.parse(
  await fs.readFile(path.resolve(__dirname, '../data/catalog.json'), 'utf8')
);

test('Default 18x15x8 room calculates exact volume, 4.8 ACH Smoke CADR, and 1.35x quiet-mode headroom', () => {
  const profile = calculatePurifierProfile({
    lengthFt: 18,
    widthFt: 15,
    ceilingFt: 8,
    goal: 'allergies-asthma',
    noise: 'bedroom-quiet',
    odors: 'none',
  });

  assert.equal(profile.areaSqFt, 270);
  assert.equal(profile.volumeCuFt, 2160);
  assert.equal(profile.targetAch, 4.8);
  assert.equal(profile.minSmokeCadr, 173);
  assert.equal(profile.recommendedCadr, Math.ceil(173 * 1.35));
  assert.equal(profile.carbonLevel, 'standard');
});

test('Tall 12 ft vaulted ceilings scale CADR proportionally vs 8 ft ceilings', () => {
  const standard = calculatePurifierProfile({
    lengthFt: 20,
    widthFt: 15,
    ceilingFt: 8,
    goal: 'allergies-asthma',
    noise: 'living-normal',
  });
  const vaulted = calculatePurifierProfile({
    lengthFt: 20,
    widthFt: 15,
    ceilingFt: 12,
    goal: 'allergies-asthma',
    noise: 'living-normal',
  });

  assert.equal(standard.volumeCuFt, 2400);
  assert.equal(vaulted.volumeCuFt, 3600);
  assert.equal(standard.minSmokeCadr, 192);
  assert.equal(vaulted.minSmokeCadr, 288);
  assert.equal(vaulted.recommendedCadr, 288);
});

test('Compact 141 CFM Levoit Core 300S is MISMATCH for large room and BEST FIT for small quiet bedroom', () => {
  const largeLiving = calculatePurifierProfile({
    lengthFt: 24,
    widthFt: 18,
    ceilingFt: 9,
    goal: 'allergies-asthma',
    noise: 'living-normal',
  });
  const largeEval = evaluateAirPurifiers(largeLiving, catalog).evaluated;
  const core300Large = largeEval.find((x) => x.unit.id === 'levoit-core-300s');
  assert.equal(core300Large.verdict, 'mismatch');
  assert.ok(core300Large.reasons.some((r) => r.includes('Smoke CADR')));

  const smallBedroom = calculatePurifierProfile({
    lengthFt: 12,
    widthFt: 10,
    ceilingFt: 8,
    goal: 'allergies-asthma',
    noise: 'bedroom-quiet',
    odors: 'none',
  });
  const smallEval = evaluateAirPurifiers(smallBedroom, catalog).evaluated;
  const core300Small = smallEval.find((x) => x.unit.id === 'levoit-core-300s');
  assert.equal(core300Small.verdict, 'fit');
});

test('Wildfire smoke + pets escalates to 6 ACH, critical carbon priority, and flags carbon-sheet units', () => {
  const profile = calculatePurifierProfile({
    lengthFt: 18,
    widthFt: 15,
    ceilingFt: 8,
    goal: 'wildfire-smoke',
    noise: 'living-normal',
    odors: 'pets-cooking',
  });

  assert.equal(profile.targetAch, 6.0);
  assert.equal(profile.minSmokeCadr, 216);
  assert.equal(profile.carbonLevel, 'high');
  assert.match(profile.carbonPriority, /Critical/i);

  const { evaluated } = evaluateAirPurifiers(profile, catalog);
  const cowayMighty = evaluated.find((x) => x.unit.id === 'coway-ap1512hh');
  const winix5500 = evaluated.find((x) => x.unit.id === 'winix-5500-2');
  const coway400 = evaluated.find((x) => x.unit.id === 'coway-airmega-400');

  assert.equal(cowayMighty.verdict, 'warn');
  assert.ok(cowayMighty.warnings.some((w) => w.includes('carbon')));
  assert.equal(winix5500.verdict, 'fit');
  assert.equal(coway400.verdict, 'fit');
});

test('Bedroom-quiet mode triggers CHECK NOTE when a unit meets min CADR but lacks 1.35x quiet headroom', () => {
  const profile = calculatePurifierProfile({
    lengthFt: 18,
    widthFt: 15,
    ceilingFt: 8,
    goal: 'allergies-asthma',
    noise: 'bedroom-quiet',
    odors: 'none',
  });
  // minSmokeCadr = 173, recommendedCadr = 234 -> Coway AP-1512HH is 233 CFM (1 CFM below quiet target)
  const { evaluated } = evaluateAirPurifiers(profile, catalog);
  const mighty = evaluated.find((x) => x.unit.id === 'coway-ap1512hh');
  const airmega400 = evaluated.find((x) => x.unit.id === 'coway-airmega-400');

  assert.equal(mighty.verdict, 'warn');
  assert.ok(mighty.warnings.some((w) => w.includes('quiet-mode')));
  assert.equal(airmega400.verdict, 'fit');
});

test('URL query parameter serialization and parsing round-trip cleanly and reject out-of-range inputs', () => {
  const qs = serializeSizingParams({
    lengthFt: 22,
    widthFt: 16,
    ceilingFt: 10,
    goal: 'wildfire-smoke',
    noise: 'living-normal',
    odors: 'pets-cooking',
  });
  const parsed = parseSizingParams(`?${qs}`);
  assert.deepEqual(parsed, {
    lengthFt: 22,
    widthFt: 16,
    ceilingFt: 10,
    goal: 'wildfire-smoke',
    noise: 'living-normal',
    odors: 'pets-cooking',
  });

  const invalid = parseSizingParams('?l=999&w=2&h=40&g=invalid&n=nope&o=bad');
  assert.deepEqual(invalid, {
    lengthFt: null,
    widthFt: null,
    ceilingFt: null,
    goal: null,
    noise: null,
    odors: null,
  });
});

test('Catalog contains 7 editorial models with searchQuery, pros/cons, no hardcoded prices, and clean affiliate links', () => {
  assert.equal(catalog.length, 7);
  for (const item of catalog) {
    assert.ok(item.searchQuery && item.searchQuery.length > 5);
    assert.ok(item.bestFor && item.bestFor.length > 3);
    assert.ok(Array.isArray(item.pros) && item.pros.length >= 2);
    assert.ok(Array.isArray(item.cons) && item.cons.length >= 2);
    assert.equal(JSON.stringify(item).includes('$'), false);
  }

  assert.equal(
    buildAmazonUrl({ searchQuery: 'Coway Airmega 400 True HEPA Air Purifier' }, 'demo-20'),
    'https://www.amazon.com/s?k=Coway%20Airmega%20400%20True%20HEPA%20Air%20Purifier&tag=demo-20'
  );
  assert.equal(
    buildAmazonUrl({ searchQuery: 'Winix 5500-2 Air Purifier' }, ''),
    'https://www.amazon.com/s?k=Winix%205500-2%20Air%20Purifier'
  );
});

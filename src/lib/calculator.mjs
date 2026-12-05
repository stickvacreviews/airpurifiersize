/**
 * AHAM-aligned CADR, air changes per hour (ACH), and quiet-mode headroom
 * air purifier sizing engine.
 */

export const ACH_TARGETS = {
  'general-dust': { ach: 4.0, label: 'General Dust & Everyday Air (4.0 ACH)' },
  'allergies-asthma': { ach: 4.8, label: 'Allergies & Asthma — AHAM Standard (4.8 ACH)' },
  'wildfire-smoke': { ach: 6.0, label: 'Wildfire Smoke & Heavy PM2.5 (6.0 ACH)' },
};

export function clampNumber(value, min, max, fallback) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

export function serializeSizingParams({
  lengthFt,
  widthFt,
  ceilingFt,
  goal,
  noise,
  odors,
}) {
  const params = new URLSearchParams();
  params.set('l', String(lengthFt));
  params.set('w', String(widthFt));
  params.set('h', String(ceilingFt));
  params.set('g', goal);
  params.set('n', noise);
  params.set('o', odors);
  return params.toString();
}

export function parseSizingParams(searchString) {
  const params = new URLSearchParams(searchString || '');
  const l = params.has('l') ? Number(params.get('l')) : null;
  const w = params.has('w') ? Number(params.get('w')) : null;
  const h = params.has('h') ? Number(params.get('h')) : null;
  const g = params.get('g');
  const n = params.get('n');
  const o = params.get('o');

  return {
    lengthFt: l !== null && Number.isFinite(l) && l >= 6 && l <= 60 ? l : null,
    widthFt: w !== null && Number.isFinite(w) && w >= 6 && w <= 60 ? w : null,
    ceilingFt: h !== null && Number.isFinite(h) && h >= 7 && h <= 16 ? h : null,
    goal: ['general-dust', 'allergies-asthma', 'wildfire-smoke'].includes(g || '') ? g : null,
    noise: ['bedroom-quiet', 'living-normal'].includes(n || '') ? n : null,
    odors: ['none', 'pets-cooking'].includes(o || '') ? o : null,
  };
}

export function calculatePurifierProfile({
  lengthFt = 18,
  widthFt = 15,
  ceilingFt = 8,
  goal = 'allergies-asthma',
  noise = 'bedroom-quiet',
  odors = 'none',
} = {}) {
  const safeLength = clampNumber(lengthFt, 6, 60, 18);
  const safeWidth = clampNumber(widthFt, 6, 60, 15);
  const safeCeiling = clampNumber(ceilingFt, 7, 16, 8);
  const safeGoal = ACH_TARGETS[goal] ? goal : 'allergies-asthma';
  const safeNoise = noise === 'living-normal' ? 'living-normal' : 'bedroom-quiet';
  const safeOdors = odors === 'pets-cooking' ? 'pets-cooking' : 'none';

  const areaSqFt = Math.round(safeLength * safeWidth);
  const volumeCuFt = Math.round(safeLength * safeWidth * safeCeiling);
  const targetAch = ACH_TARGETS[safeGoal].ach;

  // Smoke CADR (CFM) = (Room Volume in cu ft × Target ACH) / 60 minutes
  const rawMinCadr = (volumeCuFt * targetAch) / 60;
  const minSmokeCadr = Math.ceil(rawMinCadr);

  // Quiet-mode sizing adds 35% rated headroom so the unit runs quietly on medium speed
  const quietMultiplier = safeNoise === 'bedroom-quiet' ? 1.35 : 1.0;
  const recommendedCadr =
    safeNoise === 'bedroom-quiet'
      ? Math.ceil(minSmokeCadr * quietMultiplier)
      : minSmokeCadr;

  let carbonLevel = 'standard';
  let carbonPriority = 'Standard (VOC Pre-Filter)';
  let carbonNote = 'Standard activated carbon sheet handles everyday household odors.';

  if (safeGoal === 'wildfire-smoke' && safeOdors === 'pets-cooking') {
    carbonLevel = 'high';
    carbonPriority = 'Critical (Heavy Pellet Carbon)';
    carbonNote = 'Dense wildfire VOCs plus pet/cooking odors require deep pelletized carbon beds.';
  } else if (safeGoal === 'wildfire-smoke') {
    carbonLevel = 'high';
    carbonPriority = 'High (Smoke VOC Carbon)';
    carbonNote = 'Wildfire smoke carries gaseous VOCs alongside PM2.5; prioritize heavy pellet or granular carbon.';
  } else if (safeOdors === 'pets-cooking') {
    carbonLevel = 'high';
    carbonPriority = 'High (Pelletized Carbon)';
    carbonNote = 'Pet dander and kitchen fumes saturate thin carbon sheets quickly; choose pelletized or thick granular carbon.';
  }

  return {
    lengthFt: safeLength,
    widthFt: safeWidth,
    ceilingFt: safeCeiling,
    areaSqFt,
    volumeCuFt,
    goal: safeGoal,
    goalLabel: ACH_TARGETS[safeGoal].label,
    targetAch,
    noise: safeNoise,
    odors: safeOdors,
    minSmokeCadr,
    quietMultiplier,
    recommendedCadr,
    carbonLevel,
    carbonPriority,
    carbonNote,
  };
}

export function evaluateAirPurifiers(profile, catalog) {
  const units = catalog.filter((item) => item.category !== 'accessory');
  const accessories = catalog.filter((item) => item.category === 'accessory');

  const evaluated = units.map((unit) => {
    const reasons = [];
    const warnings = [];

    const achievedAch =
      Math.round(((unit.smokeCadr * 60) / profile.volumeCuFt) * 10) / 10;

    if (unit.smokeCadr < profile.minSmokeCadr) {
      reasons.push(
        `Smoke CADR (${unit.smokeCadr} CFM) is below your ${profile.minSmokeCadr} CFM minimum for ${profile.targetAch} ACH in ${profile.volumeCuFt.toLocaleString()} cu ft — achieves only ${achievedAch} ACH on max speed.`
      );
    } else if (
      profile.noise === 'bedroom-quiet' &&
      unit.smokeCadr < profile.recommendedCadr
    ) {
      warnings.push(
        `Meets minimum ${profile.minSmokeCadr} CFM on high speed (${achievedAch} ACH), but falls short of the ${profile.recommendedCadr} CFM quiet-mode target — fan noise will be noticeable in a bedroom.`
      );
    }

    if (
      profile.noise === 'bedroom-quiet' &&
      unit.minNoiseDb > 26 &&
      reasons.length === 0
    ) {
      warnings.push(
        `Lowest rated speed is ${unit.minNoiseDb} dB; sensitive sleepers may prefer a unit rated at 24 dB or lower.`
      );
    }

    if (profile.carbonLevel === 'high' && unit.carbonGrade !== 'heavy') {
      warnings.push(
        `Uses a ${unit.carbonType} rather than a heavy pelletized carbon bed — less durable against sustained wildfire smoke VOCs or strong pet/cooking odors.`
      );
    }

    let verdict = 'fit';
    if (reasons.length > 0) verdict = 'mismatch';
    else if (warnings.length > 0) verdict = 'warn';

    return {
      unit,
      verdict,
      achievedAch,
      reasons,
      warnings,
      isAccessory: false,
    };
  });

  const verdictRank = { fit: 0, warn: 1, mismatch: 2 };
  evaluated.sort((a, b) => {
    if (verdictRank[a.verdict] !== verdictRank[b.verdict]) {
      return verdictRank[a.verdict] - verdictRank[b.verdict];
    }
    if (a.verdict === 'mismatch') {
      return b.unit.smokeCadr - a.unit.smokeCadr;
    }
    const idealTarget = profile.recommendedCadr * 1.15;
    return (
      Math.abs(a.unit.smokeCadr - idealTarget) -
      Math.abs(b.unit.smokeCadr - idealTarget)
    );
  });

  const evaluatedAccessories = accessories.map((unit) => ({
    unit,
    verdict: 'fit',
    achievedAch: null,
    reasons: [],
    warnings: [],
    isAccessory: true,
  }));

  return { evaluated, accessories: evaluatedAccessories };
}

import {
  calculatePurifierProfile,
  evaluateAirPurifiers,
  parseSizingParams,
  serializeSizingParams,
} from './lib/calculator.mjs';
import { buildAmazonUrl } from './lib/affiliate.mjs';
import { AMAZON_AFFILIATE_TAG } from './runtime-config.js';

const els = {
  length: document.getElementById('in-length'),
  width: document.getElementById('in-width'),
  ceiling: document.getElementById('in-ceiling'),
  goal: document.getElementById('in-goal'),
  noise: document.getElementById('in-noise'),
  odors: document.getElementById('in-odors'),
  outVolume: document.getElementById('out-volume'),
  outArea: document.getElementById('out-area'),
  outMinCadr: document.getElementById('out-min-cadr'),
  outAchNote: document.getElementById('out-ach-note'),
  outRecCadr: document.getElementById('out-rec-cadr'),
  outQuietNote: document.getElementById('out-quiet-note'),
  outCarbon: document.getElementById('out-carbon'),
  outCarbonNote: document.getElementById('out-carbon-note'),
  svgWrap: document.getElementById('room-svg-wrap'),
  sizingTip: document.getElementById('sizing-tip'),
  comparisonTbody: document.getElementById('comparison-tbody'),
  reviewCards: document.getElementById('review-cards'),
  printBtn: document.getElementById('print-btn'),
  copyLinkBtn: document.getElementById('copy-link-btn'),
};

let catalog = [];

function verdictMeta(verdict) {
  if (verdict === 'fit') return { cls: 'tag-fit', label: 'BEST FIT', diagCls: 'diag-fit' };
  if (verdict === 'warn') return { cls: 'tag-warn', label: 'CHECK NOTE', diagCls: 'diag-warn' };
  return { cls: 'tag-fail', label: 'MISMATCH', diagCls: 'diag-fail' };
}

function renderRoomSvg(profile) {
  const W = 520;
  const H = 315;
  const barX = 40;
  const barW = 440;
  const maxScale = Math.max(500, Math.ceil((profile.recommendedCadr + 60) / 100) * 100);
  const minFillW = Math.min(barW, Math.max(18, Math.round((profile.minSmokeCadr / maxScale) * barW)));
  const recFillW = Math.min(barW, Math.max(minFillW, Math.round((profile.recommendedCadr / maxScale) * barW)));

  return `
    <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Interactive room cubic-foot volume, ACH air turnover arrows, and Smoke CADR meter">
      <defs>
        <linearGradient id="airBg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#f2faf7"/>
          <stop offset="100%" stop-color="#e3f3ec"/>
        </linearGradient>
        <marker id="arrowPine" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
          <path d="M0,1 L9,5 L0,9 z" fill="#195c4a"/>
        </marker>
        <marker id="arrowTeal" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
          <path d="M0,1 L9,5 L0,9 z" fill="#0f766e"/>
        </marker>
      </defs>

      <!-- Architectural room cutaway box -->
      <polygon points="75,68 355,68 425,40 145,40" fill="#e6f4ef" stroke="#195c4a" stroke-width="2"/>
      <polygon points="355,68 425,40 425,180 355,208" fill="#d7ebe3" stroke="#195c4a" stroke-width="2"/>
      <rect x="75" y="68" width="280" height="140" fill="url(#airBg)" stroke="#195c4a" stroke-width="2.5" rx="3"/>

      <!-- Ceiling Height Dimension Bar -->
      <line x1="48" y1="68" x2="48" y2="208" stroke="#113b30" stroke-width="2"/>
      <line x1="41" y1="68" x2="55" y2="68" stroke="#113b30" stroke-width="2"/>
      <line x1="41" y1="208" x2="55" y2="208" stroke="#113b30" stroke-width="2"/>
      <text x="24" y="142" font-size="13" font-family="monospace" font-weight="bold" fill="#113b30" text-anchor="middle" transform="rotate(-90 24 142)">${profile.ceilingFt} ft H</text>

      <!-- Floor Length & Width Dimension Labels -->
      <text x="215" y="226" font-size="13" font-family="monospace" font-weight="bold" fill="#113b30" text-anchor="middle">LENGTH: ${profile.lengthFt} ft</text>
      <text x="415" y="210" font-size="12" font-family="monospace" font-weight="bold" fill="#0f766e" text-anchor="middle">WIDTH: ${profile.widthFt} ft</text>

      <!-- Purifier Unit Icon Inside Room -->
      <rect x="96" y="146" width="38" height="58" rx="6" fill="#195c4a" stroke="#113b30" stroke-width="2"/>
      <line x1="104" y1="158" x2="126" y2="158" stroke="#a7f3d0" stroke-width="2.5" stroke-linecap="round"/>
      <line x1="104" y1="168" x2="126" y2="168" stroke="#a7f3d0" stroke-width="2.5" stroke-linecap="round"/>
      <circle cx="115" cy="186" r="7" fill="#ecfdf5" opacity="0.9"/>

      <!-- Clean-Air Turnover Cycle Arrows (ACH) -->
      <path d="M115,140 C115,92 178,86 244,90" fill="none" stroke="#195c4a" stroke-width="3" stroke-dasharray="6 4" marker-end="url(#arrowPine)"/>
      <path d="M276,94 C330,102 336,158 292,178" fill="none" stroke="#0f766e" stroke-width="3" stroke-dasharray="6 4" marker-end="url(#arrowTeal)"/>
      <path d="M268,184 C222,190 178,186 144,176" fill="none" stroke="#195c4a" stroke-width="3" stroke-dasharray="6 4" marker-end="url(#arrowPine)"/>

      <!-- Room Volume & ACH Badges -->
      <rect x="164" y="112" width="166" height="54" rx="10" fill="#ffffff" stroke="#195c4a" stroke-width="1.8"/>
      <text x="247" y="134" font-size="17" font-family="monospace" font-weight="bold" fill="#113b30" text-anchor="middle">${profile.volumeCuFt.toLocaleString()} cu ft</text>
      <text x="247" y="155" font-size="12" font-family="monospace" font-weight="bold" fill="#0f766e" text-anchor="middle">${profile.areaSqFt.toLocaleString()} sq ft · ${profile.targetAch} ACH/hr</text>

      <!-- CADR Meter Bar Section -->
      <text x="${barX}" y="252" font-size="12" font-family="monospace" font-weight="bold" fill="#113b30">SMOKE CADR METER (0–${maxScale} CFM)</text>
      <text x="${barX + barW}" y="252" font-size="12" font-family="monospace" font-weight="bold" fill="#0f766e" text-anchor="end">MIN ${profile.minSmokeCadr} · TARGET ${profile.recommendedCadr} CFM</text>

      <rect x="${barX}" y="262" width="${barW}" height="18" rx="9" fill="#dcebe4"/>
      <rect x="${barX}" y="262" width="${recFillW}" height="18" rx="9" fill="#0f766e" opacity="0.45"/>
      <rect x="${barX}" y="262" width="${minFillW}" height="18" rx="9" fill="#195c4a"/>

      <!-- Legend under meter -->
      <rect x="${barX}" y="290" width="11" height="11" rx="3" fill="#195c4a"/>
      <text x="${barX + 16}" y="300" font-size="11" font-family="sans-serif" fill="#425e56">Min CADR (${profile.minSmokeCadr} CFM)</text>

      <rect x="${barX + 160}" y="290" width="11" height="11" rx="3" fill="#0f766e" opacity="0.55"/>
      <text x="${barX + 176}" y="300" font-size="11" font-family="sans-serif" fill="#425e56">${profile.noise === 'bedroom-quiet' ? `Quiet-Mode Rated Target (${profile.recommendedCadr} CFM)` : `Living-Mode Rated Target (${profile.recommendedCadr} CFM)`}</text>
    </svg>
  `;
}

function renderComparisonTable(rows) {
  els.comparisonTbody.innerHTML = '';

  for (const row of rows) {
    const { unit, verdict, achievedAch, isAccessory } = row;
    const vm = verdictMeta(verdict);
    const url = buildAmazonUrl(unit, AMAZON_AFFILIATE_TAG);
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td>
        <span class="table-model-name">${unit.name}</span>
        <span class="table-best-for">${unit.bestFor}</span>
      </td>
      <td><span class="verdict-tag ${vm.cls}">${vm.label}</span></td>
      <td class="mono-cell">${isAccessory ? 'Sensor' : `${unit.smokeCadr} CFM`}</td>
      <td class="mono-cell">${isAccessory ? 'Monitors PM2.5' : `${achievedAch} ACH`}</td>
      <td class="mono-cell">${isAccessory ? 'Any Room' : `${unit.ahamSqFt48} sq ft`}</td>
      <td class="mono-cell">${isAccessory ? 'Silent' : `${unit.minNoiseDb}–${unit.maxNoiseDb} dB`}</td>
      <td>${isAccessory ? 'Laser PM2.5' : unit.carbonGrade === 'heavy' ? 'Heavy Pellet / Granular' : 'Standard Sheet / Layer'}</td>
      <td class="no-print">
        <a class="btn-table" href="${url}" target="_blank" rel="sponsored noopener noreferrer">Amazon ↗</a>
      </td>
    `;
    els.comparisonTbody.appendChild(tr);
  }
}

function renderReviewCards(rows, profile) {
  els.reviewCards.innerHTML = '';

  for (const row of rows) {
    const { unit, verdict, achievedAch, reasons, warnings, isAccessory } = row;
    const vm = verdictMeta(verdict);
    const url = buildAmazonUrl(unit, AMAZON_AFFILIATE_TAG);
    const issues = [...reasons, ...warnings];

    const specLine = isAccessory
      ? `Sensor: ${unit.filterType} · Noise: Silent · Category: Independent Room Verification`
      : `Smoke CADR: ${unit.smokeCadr} CFM · Your Room: ${achievedAch} ACH · AHAM 4.8 ACH Area: ${unit.ahamSqFt48} sq ft · Noise: ${unit.minNoiseDb}–${unit.maxNoiseDb} dB · Filter: ${unit.filterType}`;

    let diagnosticHtml = '';
    if (issues.length > 0) {
      diagnosticHtml = `
        <div class="fit-diagnostic ${vm.diagCls}">
          <ul>${issues.map((item) => `<li>${item}</li>`).join('')}</ul>
        </div>
      `;
    } else if (isAccessory) {
      diagnosticHtml = `
        <div class="fit-diagnostic diag-fit">
          Pairs well with any purifier to verify breathing-zone PM2.5 across your ${profile.areaSqFt.toLocaleString()} sq ft room.
        </div>
      `;
    } else {
      diagnosticHtml = `
        <div class="fit-diagnostic diag-fit">
          Meets your ${profile.recommendedCadr} CFM target cleanly, delivering up to ${achievedAch} ACH in ${profile.volumeCuFt.toLocaleString()} cu ft${profile.noise === 'bedroom-quiet' ? ' with quiet medium-speed headroom' : ''}.
        </div>
      `;
    }

    const card = document.createElement('article');
    card.className = 'review-card';
    card.innerHTML = `
      <div class="review-card-top">
        <div class="review-title-block">
          <div class="badge-row">
            <span class="verdict-tag ${vm.cls}">${vm.label}</span>
            <span class="best-for-pill">${unit.bestFor}</span>
          </div>
          <h3 class="review-title">${unit.name}</h3>
        </div>
        <a class="btn-large" href="${url}" target="_blank" rel="sponsored noopener noreferrer">
          Check Availability on Amazon
        </a>
      </div>

      <div class="spec-line">${specLine}</div>
      <p class="review-summary">${unit.review}</p>

      <div class="pros-cons-grid">
        <div class="pros-box">
          <span class="pc-heading">Pros</span>
          <ul class="pc-list">${unit.pros.map((p) => `<li>${p}</li>`).join('')}</ul>
        </div>
        <div class="cons-box">
          <span class="pc-heading">Cons</span>
          <ul class="pc-list">${unit.cons.map((c) => `<li>${c}</li>`).join('')}</ul>
        </div>
      </div>

      ${diagnosticHtml}
    `;
    els.reviewCards.appendChild(card);
  }
}

function update() {
  const rawInputs = {
    lengthFt: Number(els.length.value) || 18,
    widthFt: Number(els.width.value) || 15,
    ceilingFt: Number(els.ceiling.value) || 8,
    goal: els.goal.value,
    noise: els.noise.value,
    odors: els.odors.value,
  };

  const profile = calculatePurifierProfile(rawInputs);

  const query = serializeSizingParams({
    lengthFt: profile.lengthFt,
    widthFt: profile.widthFt,
    ceilingFt: profile.ceilingFt,
    goal: profile.goal,
    noise: profile.noise,
    odors: profile.odors,
  });
  if (typeof window !== 'undefined' && window.history?.replaceState) {
    window.history.replaceState(null, '', `?${query}`);
  }

  els.outVolume.textContent = `${profile.volumeCuFt.toLocaleString()} cu ft`;
  els.outArea.textContent = `${profile.areaSqFt.toLocaleString()} sq ft · ${profile.lengthFt} × ${profile.widthFt} × ${profile.ceilingFt} ft`;

  els.outMinCadr.textContent = `${profile.minSmokeCadr} CFM`;
  els.outAchNote.textContent = `Minimum for ${profile.targetAch} ACH turnover`;

  els.outRecCadr.textContent = `${profile.recommendedCadr} CFM`;
  els.outQuietNote.textContent =
    profile.noise === 'bedroom-quiet'
      ? '1.35× quiet-mode headroom (runs calmly on medium)'
      : '1.0× standard living-room rated CADR';

  els.outCarbon.textContent = profile.carbonPriority;
  els.outCarbonNote.textContent = profile.carbonNote;

  els.svgWrap.innerHTML = renderRoomSvg(profile);
  els.sizingTip.textContent =
    profile.recommendedCadr > 410
      ? `Your ${profile.volumeCuFt.toLocaleString()} cu ft room calls for ${profile.recommendedCadr} CFM rated Smoke CADR — larger than most single residential towers. Consider running two mid-size purifiers (combined CADR ≥ ${profile.recommendedCadr} CFM) on opposite walls.`
      : `Target a True HEPA purifier rated at least ${profile.recommendedCadr} CFM Smoke CADR (${profile.minSmokeCadr} CFM minimum for ${profile.targetAch} ACH). ${profile.carbonNote}`;

  const { evaluated, accessories } = evaluateAirPurifiers(profile, catalog);
  const allRows = [...evaluated, ...accessories];
  renderComparisonTable(allRows);
  renderReviewCards(allRows, profile);
}

async function init() {
  const parsed = parseSizingParams(window.location.search);
  if (parsed.lengthFt !== null) els.length.value = String(parsed.lengthFt);
  if (parsed.widthFt !== null) els.width.value = String(parsed.widthFt);
  if (parsed.ceilingFt !== null) els.ceiling.value = String(parsed.ceilingFt);
  if (parsed.goal) els.goal.value = parsed.goal;
  if (parsed.noise) els.noise.value = parsed.noise;
  if (parsed.odors) els.odors.value = parsed.odors;

  const res = await fetch('./data/catalog.json');
  catalog = await res.json();

  for (const el of [els.length, els.width, els.ceiling, els.goal, els.noise, els.odors]) {
    el.addEventListener('input', update);
    el.addEventListener('change', update);
  }

  els.printBtn.addEventListener('click', () => window.print());
  els.copyLinkBtn.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      els.copyLinkBtn.textContent = 'Link Copied!';
      setTimeout(() => {
        els.copyLinkBtn.textContent = 'Copy Sizing Link';
      }, 1800);
    } catch {
      els.copyLinkBtn.textContent = 'Copy URL from Address Bar';
    }
  });

  update();
}

for (const btn of document.querySelectorAll('.yt-facade')) {
  btn.addEventListener('click', () => {
    const id = btn.dataset.ytId;
    const title = btn.dataset.ytTitle || 'YouTube Video Guide';
    if (!id) return;
    const iframe = document.createElement('iframe');
    iframe.src = `https://www.youtube-nocookie.com/embed/${encodeURIComponent(id)}?autoplay=1&rel=0`;
    iframe.title = title;
    iframe.allow = 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture';
    iframe.allowFullscreen = true;
    iframe.className = 'yt-iframe';
    btn.replaceWith(iframe);
  });
}

init();

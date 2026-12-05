# airpurifiersize

Zero-dependency interactive **CADR & ACH Air Purifier Room Sizing Calculator** and editorial buying guide built for clean indoor air, allergy relief, bedroom quietness, and wildfire smoke preparedness.

## Sizing Rules Implemented (`src/lib/calculator.mjs`)

1. **True Cubic-Foot Air Volume & Smoke CADR:**
   Calculates `volumeCuFt = lengthFt × widthFt × ceilingFt` and computes minimum Smoke CADR (`(volumeCuFt × targetACH) / 60`) instead of relying on marketing square-footage estimates that assume 8-foot ceilings.
2. **Air Changes Per Hour (ACH) Goals:**
   - `4.0 ACH` — General dust and everyday particulate reduction
   - `4.8 ACH` — AHAM AC-1 standard for allergies, pollen, and asthma
   - `6.0 ACH` — Wildfire smoke events paired with heavy pelletized activated carbon
3. **Quiet-Mode Headroom Multiplier (`1.35×`):**
   When bedroom-quiet operation is selected, scales rated CADR by `1.35×` so the purifier can deliver the target ACH on medium fan speed rather than noisy max speed.
4. **Activated Carbon Priority Screening:**
   Flags light carbon-sheet filters when wildfire smoke or pet/cooking odors require deeper pelletized or granular carbon beds.

## Local Development

```bash
npm test
npm run build
npm run dev
```

To build with an Amazon Associate tag locally:

```bash
AMAZON_AFFILIATE_TAG=yourtag-20 npm run build
```

## GitHub Pages Deployment

No affiliate tag is hardcoded in source files. `.github/workflows/deploy.yml` injects `vars.AMAZON_AFFILIATE_TAG` at build time:

1. Enable **Settings → Pages → Source: GitHub Actions**.
2. Set Repository Variable `AMAZON_AFFILIATE_TAG` under **Settings → Secrets and variables → Actions → Variables**.
3. Push to `main`.

## Disclosure & License

- **Affiliate Disclosure:** As an Amazon Associate I earn from qualifying purchases.
- **License:** [MIT](./LICENSE)

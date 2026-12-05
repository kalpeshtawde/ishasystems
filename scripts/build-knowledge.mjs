/**
 * Knowledge-base generator for the ISHA Systems AI chat assistant.
 *
 * Renders the same copy that powers the Pricing, Terms of Service, and Privacy
 * Policy pages (defined in `src/i18n.ts`) into plain markdown files the Flask
 * backend feeds to OpenAI. Keeping one source of truth means the assistant
 * can never drift from what the website actually says.
 *
 * Usage:  node scripts/build-knowledge.mjs
 * Wired into `npm run build` via the `prebuild` script.
 */

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = resolve(__dirname, '..');

/** Transpile `src/i18n.ts` to CommonJS and load the translations object. */
function loadTranslations() {
  const source = readFileSync(resolve(root, 'src', 'i18n.ts'), 'utf8');
  const js = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
    },
    fileName: 'i18n.ts',
  }).outputText;

  const cacheDir = resolve(root, 'node_modules', '.cache');
  mkdirSync(cacheDir, { recursive: true });
  const tmpPath = resolve(cacheDir, 'ishasystems-i18n.cjs');
  writeFileSync(tmpPath, js, 'utf8');

  return createRequire(import.meta.url)(tmpPath).translations;
}

/** Contact details shown on the Contact page (not part of the i18n copy). */
const COMPANY = {
  name: 'ISHA Systems LLC',
  website: 'ishasystems.com',
  email: 'support@ishasystems.com',
  phone: '+1 404-702-0806',
  registration: 'Texas File No. 805985297',
  area: 'United States and Canada',
};

function bullets(items) {
  return items.map((item) => `- ${item}`).join('\n');
}

function featureBullets(features) {
  return bullets(
    features.map((f) => (f.detail ? `${f.label} — ${f.detail}` : f.label)),
  );
}

const OWNERSHIP_REASON = {
  en: 'ISHA builds the website at $0 upfront, so the monthly subscription pays for that build over time — that is why the code transfers after 12 consecutive months, or when you pay the remaining months at $19.99/month.',
  es: 'ISHA construye el sitio web con $0 por adelantado, así que la suscripción mensual paga ese desarrollo con el tiempo; por eso el código se transfiere después de 12 meses consecutivos, o cuando pagas los meses restantes a $19.99/mes.',
};

function faqBlock(faqs, lang) {
  return faqs
    .map((f) => {
      const answer = /cancel|cancelar/i.test(f.q) ? `${f.a} ${OWNERSHIP_REASON[lang]}` : f.a;
      return `Q: ${f.q}\nA: ${answer}`;
    })
    .join('\n\n');
}

function pricingBlock(p, lang) {
  return `# Pricing

${p.title} — ${p.sub}

## Starter Website — ${p.starterPrice}

${p.starterPriceSub}

What's included:

${featureBullets(p.starterFeatures)}

CTA: ${p.starterCta}
Note: ${p.starterNote}

## Business & App Pro — ${p.monthlyAmount}

${p.monthlySub}

What's included:

${featureBullets(p.features)}

CTA: ${p.claimButton}
Note: ${p.noPayment}

## Billing facts

- Setup fee: ${p.setupAmount} (${p.setupSub})
- ${p.breakdown1}
- ${p.breakdown2}
- ${p.ownershipFeature}
- Savings calculator: ${p.calcSub}

## Common questions

${faqBlock(p.faqs, lang)}`;
}

/**
 * Generic renderer for the legal pages. Keys ending in `Title` become
 * headings (nested by depth), strings become paragraphs, and arrays become
 * bullet lists.
 */
function renderLegalPage(page, depth = 1) {
  const out = [];
  for (const [key, value] of Object.entries(page)) {
    if (typeof value === 'string') {
      if (key === 'title') out.push(`${'#'.repeat(depth)} ${value}`, '');
      else if (key.endsWith('Title')) out.push(`${'#'.repeat(Math.min(depth + 1, 6))} ${value}`, '');
      else if (key === 'subtitle' || key === 'effective') out.push(`_${value}_`, '');
      // Contact labels are rendered as a list on the site; the About section
      // above already carries the actual values.
      else if (key.endsWith('Label') || key === 'regValue') continue;
      else if (key === 'rightsContact') out.push(`${value} ${COMPANY.email}`, '');
      else out.push(value, '');
    } else if (Array.isArray(value)) {
      out.push(bullets(value), '');
    } else if (value && typeof value === 'object') {
      out.push(...renderLegalPage(value, Math.min(depth + 1, 5)));
    }
  }
  return out;
}

function companyBlock(footer) {
  return `# About ISHA Systems

${COMPANY.name} — ${footer.tagline}
${footer.managed}

- Website: ${COMPANY.website}
- Email: ${COMPANY.email}
- Phone: ${COMPANY.phone}
- Service area: ${COMPANY.area}
- Business registration: ${COMPANY.registration}

${footer.seoText}`;
}

const OWNERSHIP_NOTE = {
  en: `## Why the code is released after 12 months

ISHA Systems builds your website at $0 upfront — there is no setup fee and no charge for the design and development work. The monthly subscription is how that build is paid for over time. That is why full source-code ownership requires 12 consecutive months of payments, or paying the remaining months early at the minimum rate of $19.99/month.`,
  es: `## Por qué el código se libera después de 12 meses

ISHA Systems construye tu sitio web con $0 por adelantado: no hay costo de configuración ni cargo por el diseño y desarrollo. La suscripción mensual es la forma en que ese trabajo se paga con el tiempo. Por eso la propiedad total del código fuente requiere 12 meses consecutivos de pagos, o pagar los meses restantes por adelantado a la tarifa mínima de $19.99/mes.`,
};

function buildKnowledge(t, langLabel, lang) {
  const sections = [
    `<!-- Generated by scripts/build-knowledge.mjs — do not edit by hand. -->
# ISHA Systems — reference information (${langLabel})

This document is the only source of truth for the website assistant.`,
    companyBlock(t.footer),
    pricingBlock(t.pricing, lang),
    OWNERSHIP_NOTE[lang],
    renderLegalPage(t.termsPage).join('\n'),
    renderLegalPage(t.privacyPage).join('\n'),
  ];

  return `${sections.join('\n\n---\n\n')}\n`;
}

const translations = loadTranslations();
const outDir = resolve(root, 'backend', 'knowledge');
mkdirSync(outDir, { recursive: true });

const outputs = [
  ['en.md', buildKnowledge(translations.en, 'English', 'en')],
  ['es.md', buildKnowledge(translations.es, 'Spanish', 'es')],
];

for (const [name, content] of outputs) {
  const outPath = resolve(outDir, name);
  writeFileSync(outPath, content, 'utf8');
  console.log(`✓ ${name} generated (${content.length.toLocaleString()} chars) at ${outPath}`);
}

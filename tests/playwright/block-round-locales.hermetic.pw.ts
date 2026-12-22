import { readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { expect, test, type Page } from '@playwright/test';
import { COMPACT_LAYOUT, WIDE_LAYOUT } from '../../src/shared/lib/block-round-layout';

const CATALOGS = fileURLToPath(new URL('../../src/shared/lib/localization', import.meta.url));
const LOCALES = readdirSync(CATALOGS)
  .filter((name) => name.endsWith('.json'))
  .map((name) => name.slice(0, -'.json'.length))
  .sort();
const RTL_LOCALES = new Set(['ar', 'dv', 'he', 'ur']);
/** Steps from the first payment through the next block's first payment: every phase of a block. */
const STEPS = 12;
const VIEWPORTS = [
  { name: 'wide', width: 1280, height: 900, viewBox: WIDE_LAYOUT.viewBox.join(' ') },
  { name: 'phone', width: 390, height: 844, viewBox: COMPACT_LAYOUT.viewBox.join(' ') },
] as const;
const TORII = 'http://127.0.0.1:8080';

async function installStaticApi(page: Page, apiRequests: string[]): Promise<void> {
  // A local origin selects the generic runtime profile; the page must never reach it.
  await page.route('**/config.json', (route) => route.fulfill({ json: { toriiBaseUrl: TORII, networkPrefix: 369 } }));
  for (const pattern of [`${TORII}/**`, '**/v1/**', '**/status']) {
    await page.route(pattern, async (route) => {
      apiRequests.push(route.request().url());
      await route.abort();
    });
  }
  // Event streams and Connect use WebSockets, which HTTP routes do not see.
  await page.routeWebSocket(() => true, (socket) => {
    apiRequests.push(socket.url());
    socket.close();
  });
}

/**
 * Steps through a whole block with the Next button (paused, so each step shows its finished
 * frame) and returns every label whose ink leaves its panel or the drawing.
 */
async function overflowingLabelsThroughABlock(steps: number): Promise<string[]> {
  await document.fonts.ready;
  const svg = document.querySelector<SVGSVGElement>('[data-test="block-round-svg"]');
  const next = document.querySelector<HTMLButtonElement>('[data-test="block-round-next"]');
  if (!svg || !next) return ['missing illustration or controls'];
  const [minX, , width] = (svg.getAttribute('viewBox') ?? '').split(/[\s,]+/u).map(Number);
  const issues = new Set<string>();
  const measure = () => {
    const panels = svg.querySelectorAll<SVGGElement>(
      'g.block-round__wallet, g.block-round__card, g.block-round__peer, g.block-round__badge, g.block-round__world, g.block-round__chain > g'
    );
    for (const group of panels) {
      const box = group.querySelector<SVGRectElement>(':scope > rect:not(.block-round__badge-glow)');
      if (!box) continue;
      const bounds = box.getBBox();
      const pad = group.matches('.block-round__badge') ? 4 : 6;
      for (const label of group.querySelectorAll<SVGTextElement>('text')) {
        if (label.classList.contains('block-round__check') || !label.textContent?.trim()) continue;
        const ink = label.getBBox();
        // Horizontal only: tall scripts such as Nastaliq report a line box taller than their ink.
        if (ink.x < bounds.x + pad - 0.5 || ink.x + ink.width > bounds.x + bounds.width - pad + 0.5) {
          issues.add(`${group.getAttribute('class') ?? 'chain entry'}: "${label.textContent.trim()}" ${Math.round(ink.width)} in ${Math.round(bounds.width)}`);
        }
      }
    }
    for (const label of svg.querySelectorAll<SVGTextElement>(':scope > text')) {
      const ink = label.getBBox();
      if (ink.width && (ink.x < minX! || ink.x + ink.width > minX! + width!)) {
        issues.add(`outside the drawing: "${label.textContent?.trim()}"`);
      }
    }
  };
  for (let step = 0; step < steps; step += 1) {
    measure();
    next.click();
    // Vue patches the DOM in a microtask; a macrotask later the new step is drawn.
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
  measure();
  if (document.documentElement.scrollWidth > window.innerWidth) issues.add('page scrolls horizontally');
  return [...issues];
}

for (const viewport of VIEWPORTS) {
  for (const locale of LOCALES) {
    test(`block-round labels stay inside their panels: ${locale} ${viewport.name}`, async ({ page }, testInfo) => {
      test.setTimeout(120_000);
      const apiRequests: string[] = [];
      await installStaticApi(page, apiRequests);
      await page.setViewportSize({ width: viewport.width, height: viewport.height });
      // A fresh page per test, so this is the only initializer that sets the language.
      await page.addInitScript((language) => window.localStorage.setItem('app-language', language), locale);
      await page.goto('/how-blocks-are-made');
      await expect(page.locator('html')).toHaveAttribute('lang', locale);
      await expect(page.locator('html')).toHaveAttribute('dir', RTL_LOCALES.has(locale) ? 'rtl' : 'ltr');
      await expect(page.locator('[data-test="block-round-svg"]')).toHaveAttribute('viewBox', viewport.viewBox);
      const playback = page.locator('[data-test="block-round-pause"]');
      await expect(playback).toHaveAttribute('data-state', 'playing');
      await playback.click();
      await expect(playback).toHaveAttribute('data-state', 'paused');
      expect(await page.evaluate(overflowingLabelsThroughABlock, STEPS)).toEqual([]);
      if (locale === 'en' || locale === 'ar') {
        await page.locator('[data-test="block-round-svg"]').screenshot({ path: testInfo.outputPath(`block-round-${viewport.name}-${locale}.png`) });
      }
      // The explainer is a self-contained model: it never calls Torii.
      expect(apiRequests).toEqual([]);
    });
  }
}

test('the locale matrix covers every catalog', () => {
  expect(LOCALES).toContain('en');
  expect(LOCALES).toHaveLength(26);
});

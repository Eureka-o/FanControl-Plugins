import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import test from 'node:test';

const root = new URL('..', import.meta.url);
const classicCss = readFileSync(new URL('themes/fancontrol-classic/theme.css', root), 'utf8');
const dockTexture = readFileSync(new URL('themes/fancontrol-classic/assets/patterns/circuit-board.svg', root), 'utf8');
const classicManifest = JSON.parse(readFileSync(new URL('themes/fancontrol-classic/theme.json', root), 'utf8'));
const advancedCss = classicCss.slice(classicCss.indexOf('/* Advanced contract'));
const duneTheme = readFileSync(new URL('themes/dune/theme.css', root), 'utf8');
const mikuTheme = readFileSync(new URL('themes/miku-01/theme.css', root), 'utf8');
const shinchanTheme = readFileSync(new URL('themes/shinchan/theme.css', root), 'utf8');
const xiaobaDeluxeTheme = readFileSync(new URL('themes/xiaoba-deluxe/theme.css', root), 'utf8');
const cyberpunkTheme = readFileSync(new URL('themes/cyberpunk2077/theme.css', root), 'utf8');
const themeGuideMd = readFileSync(new URL('docs/theme-diy-guide.md', root), 'utf8');

function extractLastCssVar(cssText, varName) {
  const escaped = varName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const matches = [...cssText.matchAll(new RegExp(`${escaped}:\\s*([^;]+);`, 'g'))];
  return matches.length > 0 ? matches[matches.length - 1][1].trim() : '';
}

test('FanControl Classic uses the advanced theme contract and ships compact assets', () => {
  assert.equal(classicManifest.id, 'fancontrol-classic');
  assert.equal(classicManifest.layer, 'advanced');
  assert.equal(classicManifest.contract, 'fancontrol/v1');
  assert.equal(classicManifest.version, '2.3.0');
  assert.match(classicCss, /--classic-curtain:\s*url\("assets\/curtain\.webp"\)/);
  assert.match(classicCss, /--classic-panel-texture:\s*url\("assets\/patterns\/panel-texture\.svg"\)/);
  assert.doesNotMatch(classicCss, /assets\/(?:curtain\.svg|panel-texture\.webp)/);
  assert.match(classicCss, /classic-(?:grid|dock|signal)-texture/);
  assert.match(advancedCss, /\.glacier-shell::before \{[\s\S]*?background: var\(--classic-curtain\)/);
  assert.match(advancedCss, /\.glacier-content-panel::after \{[\s\S]*?content: none !important/);
  assert.doesNotMatch(advancedCss, /\.glacier-shell::before\s*\{[^}]*classic-grid-texture/);
  assert.doesNotMatch(classicCss, /content:\s*["'](?:AUX|DATA LOG)["']/);
  assert.match(classicCss, /\.glacier-hero-art,\s*\nhtml\[data-theme="fancontrol-classic"\] \.glacier-hero-art-label/);
  assert.match(classicCss, /data-theme-ui="sidebar-item"/);
  assert.match(classicCss, /data-slot="dialog-content"/);
  assert.match(classicCss, /data-theme-ui="switch"/);
  assert.match(classicCss, /data-theme-ui="hero-brand-mark"\]\s*\{\s*display: none !important/);
  assert.match(classicCss, /assets\/patterns\/card-ornament\.svg/);
  assert.match(classicCss, /rgba\(255, 255, 255, 0\.48\)/);
  assert.match(classicCss, /rgba\(237, 247, 255, 0\.24\)/);
  assert.match(classicCss, /--theme-card-backdrop-filter: blur\(12px\) saturate\(120%\)/);
  assert.match(advancedCss, /\.glacier-hero-card \{[\s\S]*?min-height: 0 !important/);
  assert.match(advancedCss, /\.glacier-hero-card \[data-theme-ui="hero-brand-mark"\] \{\s*display: none !important/);
  assert.match(advancedCss, /--classic-surface-background:\s*linear-gradient\(145deg, rgba\(255, 255, 255, 0\.12\), rgba\(237, 247, 255, 0\.03\)\)/);
  assert.match(advancedCss, /--classic-surface-filter: blur\(2px\) saturate\(104%\)/);
  assert.match(advancedCss, /--classic-dock-border:\s*rgba\(65, 133, 202, 0\.24\)/);
  assert.match(advancedCss, /--classic-dock-shadow:[\s\S]*?4px 0 16px -14px rgba\(47, 116, 255, 0\.28\)/);
  assert.doesNotMatch(advancedCss, /--classic-dock-shadow:[\s\S]*?0 0 0 1px/);
  assert.match(advancedCss, /\.glacier-sidebar \{[\s\S]*?border-color: transparent !important;[\s\S]*?background: transparent !important;[\s\S]*?box-shadow: none !important/);
  assert.match(advancedCss, /\.glacier-sidebar::before \{[\s\S]*?inset: 0\.55rem 0\.4rem !important;[\s\S]*?border: 1px solid var\(--classic-dock-border\) !important;[\s\S]*?background:\s*(?:var\(--classic-dock-texture\) center top \/ 152px 152px repeat,\s*)+var\(--classic-surface-background\) !important;[\s\S]*?box-shadow: var\(--classic-dock-shadow\) !important;[\s\S]*?animation: classic-dock-drift 32s ease-in-out infinite alternate/);
  assert.match(advancedCss, /\.glacier-sidebar::after \{[\s\S]*?content: none !important;[\s\S]*?display: none !important/);
  assert.match(advancedCss, /data-theme-ui="compatibility-divider"[\s\S]*?border-top: 0 !important/);
  assert.match(advancedCss, /data-theme-page="status"\] :is\([\s\S]*?\.glacier-metric-card,[\s\S]*?\.glacier-control-card,[\s\S]*?data-theme-card="fan-curve-preview"[\s\S]*?data-theme-card="temperature-history"[\s\S]*?background: var\(--classic-surface-background\) !important;[\s\S]*?backdrop-filter: var\(--classic-surface-filter\) !important/);
  assert.match(advancedCss, /glacier-control-card \.glacier-stat-tile,[\s\S]*?glacier-control-card \.backdrop-blur-xl[\s\S]*?background: var\(--classic-surface-background\) !important;[\s\S]*?backdrop-filter: var\(--classic-surface-filter\) !important/);
  assert.match(advancedCss, /glacier-control-card::before \{\s*right: 0\.72rem;\s*transform: none;/);
  assert.match(advancedCss, /--theme-chart-canvas-background:\s*var\(--classic-surface-background\)/);
  assert.match(advancedCss, /classic-dock-texture\) center top \/ 152px 152px repeat/);
  assert.match(advancedCss, /classic-dock-drift 32s ease-in-out infinite alternate/);
  assert.match(classicCss, /prefers-reduced-motion: reduce[\s\S]*?\.glacier-sidebar::before[\s\S]*?animation: none !important/);
  assert.match(dockTexture, /width="304" height="304"/);
  assert.match(dockTexture, /<title>Artboard 3 Copy 2<\/title>/);
  assert.match(dockTexture, /fill="#7da7df"/);
  assert.match(dockTexture, /fill-opacity="0\.04"/);
  assert.match(advancedCss, /\.glacier-hero-actions \{[\s\S]*?background: transparent !important/);
  assert.match(advancedCss, /width: 5\.25rem;\s*height: 1\.4rem/);
  assert.doesNotMatch(classicCss, /\.glacier-shell\s*>\s*\*\s*\{/);
  assert.match(classicCss, /\.glacier-sidebar,\s*\nhtml\[data-theme="fancontrol-classic"\] \.glacier-shell > section\s*\{\s*\n\s*position: relative;/);

  const curtain = statSync(new URL('themes/fancontrol-classic/assets/curtain.webp', root));
  const texture = statSync(new URL('themes/fancontrol-classic/assets/patterns/panel-texture.svg', root));
  const ornament = statSync(new URL('themes/fancontrol-classic/assets/patterns/card-ornament.svg', root));
  assert.ok(curtain.size < 40_000);
  assert.ok(texture.size < 5_000);
  assert.ok(ornament.size < 5_000);
});

test('removes :has() selectors and sets data-state rules on dune theme', () => {
  assert.equal(duneTheme.includes(':has('), false);
  assert.match(duneTheme, /\[data-control-mode="auto"\]/);
  assert.match(duneTheme, /\[data-has-switch="true"\]/);
  assert.match(duneTheme, /\.glacier-sidebar::before[\s\S]*?var\(--dune-sidebar-pattern\)/);
});

test('keeps illustration curtains on the full window shell', () => {
  assert.match(duneTheme, /\.glacier-sidebar\s*\{[\s\S]*?background:/);
  assert.match(mikuTheme, /\.glacier-sidebar\s*\{[\s\S]*?background:/);
  assert.match(shinchanTheme, /\.glacier-sidebar\s*\{[\s\S]*?background:/);
  assert.match(xiaobaDeluxeTheme, /\.glacier-sidebar\s*\{[\s\S]*?background:/);
  const xiaobaSidebarFrame = xiaobaDeluxeTheme.match(/\.glacier-sidebar::before\s*\{[\s\S]*?\n\}/)?.[0];
  assert.ok(xiaobaSidebarFrame);
  assert.doesNotMatch(xiaobaSidebarFrame, /--xiaoba-deluxe-star/);
  assert.match(
    duneTheme,
    /One continuous window curtain[\s\S]*?\.glacier-shell::before[\s\S]*?var\(--dune-poster-image\)[\s\S]*?\.glacier-content-panel::before,[\s\S]*?content:\s*none\s*!important/,
  );

  for (const [themeCss, imageVariable] of [
    [mikuTheme, '--miku-01-curtain-image'],
    [shinchanTheme, '--shinchan-curtain-image'],
    [xiaobaDeluxeTheme, '--xiaoba-deluxe-curtain-image'],
  ]) {
    const curtainOverride = themeCss.lastIndexOf('Keep the illustration on the window curtain');
    assert.ok(curtainOverride >= 0);
    const finalCss = themeCss.slice(curtainOverride);
    assert.match(finalCss, /\.glacier-shell::before[\s\S]*?inset:\s*0\s*!important/);
    assert.ok(finalCss.includes(`var(${imageVariable})`));
    assert.match(finalCss, /\.glacier-content-panel::before[\s\S]*?content:\s*none\s*!important/);
  }
  assert.match(mikuTheme, /\.glacier-sidebar::before\s*\{[\s\S]*?0 16px 34px -18px[\s\S]*?4px 0 18px -14px/);
  assert.match(mikuTheme, /data-theme-ui="compatibility-divider"[\s\S]*?border-top: 0 !important/);
});

test('keeps the Miku hero brand mark across page navigation', () => {
  assert.doesNotMatch(mikuTheme, /data-theme-page="status"\]\s*\[data-theme-ui="hero-brand-mark"\]/);
  assert.match(mikuTheme, /\.glacier-shell \[data-theme-ui="hero-brand-mark"\] > svg[\s\S]*?opacity: 0 !important/);
  assert.match(mikuTheme, /\.glacier-shell \[data-theme-ui="hero-brand-mark"\]::after[\s\S]*?mask: var\(--miku-01-icon-music\)/);
});

test('keeps the cyberpunk compact dock hover inside the icon slot', () => {
  assert.ok(
    cyberpunkTheme.lastIndexOf('Keep compact dock feedback') > cyberpunkTheme.lastIndexOf('.glacier-shell button,'),
  );
  assert.match(
    cyberpunkTheme,
    /data-dock-expanded="false"\][\s\S]*?button\[data-theme-ui="sidebar-item"\][\s\S]*?background:\s*transparent\s*!important[\s\S]*?clip-path:\s*none\s*!important/,
  );
  assert.match(
    cyberpunkTheme,
    /button\[data-theme-ui="sidebar-item"\]:not\(\[aria-selected="true"\]\):hover\s*>\s*i:first-of-type[\s\S]*?border:[\s\S]*?var\(--cyberpunk-cyan\)[\s\S]*?background:/,
  );
  assert.match(
    cyberpunkTheme,
    /data-dock-expanded="false"\]::after[\s\S]*?bottom:\s*11\.75rem\s*!important[\s\S]*?width:\s*7\.25rem/,
  );
});

test('all marketplace themes and templates separate CPU temperature and power colors and guard power tiles', () => {
  const themeDirs = readdirSync(new URL('themes/', root), { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => ({
      name: `themes/${entry.name}`,
      path: new URL(`themes/${entry.name}/theme.css`, root),
    }))
    .filter((item) => existsSync(item.path));

  assert.ok(themeDirs.length >= 9, `expected >= 9 themes, got ${themeDirs.length}`);

  const targets = [
    ...themeDirs,
    { name: 'docs/theme-template/basic', path: new URL('docs/theme-template/basic/theme.css', root) },
    { name: 'docs/theme-template/advanced', path: new URL('docs/theme-template/advanced/theme.css', root) },
  ];

  const staleCpuPowerValues = new Set(['#f2d278', '#79bde0', '#8ac8e7', '#5b9fe0']);

  for (const target of targets) {
    const cssText = readFileSync(target.path, 'utf8');
    const cpuTemp = extractLastCssVar(cssText, '--chart-cpu-temperature');
    const cpuPower = extractLastCssVar(cssText, '--chart-cpu-power');

    assert.ok(cpuTemp, `${target.name} missing --chart-cpu-temperature`);
    assert.ok(cpuPower, `${target.name} missing --chart-cpu-power`);
    assert.notEqual(cpuTemp, cpuPower, `${target.name} CPU temperature and CPU power must stay visually distinct`);
    assert.equal(staleCpuPowerValues.has(cpuPower), false, `${target.name} still uses colliding --chart-cpu-power: ${cpuPower}`);
    assert.doesNotMatch(cssText, /--chart-cpu-power:[^;]*#0891b2/, `${target.name} still uses legacy cyan #0891b2 for CPU power`);

    if (target.name !== 'docs/theme-template/basic') {
      assert.match(cssText, /cpu-power[\s\S]*?gpu-power[\s\S]*?content:\s*none\s*!important/, `${target.name} must disable ::before stickers over power tiles`);
    } else {
      assert.match(cssText, /--theme-card-inner-radius:/, `${target.name} must define --theme-card-inner-radius`);
      assert.match(cssText, /\.glacier-metric-card \.glacier-stat-tile:hover\s*\{\s*transform:\s*none;/, `${target.name} must keep embedded metric tiles calm on hover`);
    }
  }

  assert.match(
    classicCss,
    /html\[data-theme="fancontrol-classic"\]\s+\.glacier-shell\[data-theme-page="status"\]\s+\.glacier-metric-card\s+\.glacier-stat-tile\s*\{/,
  );
});

test('theme DIY guide documents v3.0 Bento hooks, font tools, and drops removed selectors', () => {
  for (const needle of [
    '--theme-card-inner-radius',
    '--chart-cpu-power',
    'home-bento-layout',
    'titlebar-home-heading',
    'advanced-gate',
    'tools/extract_ui_corpus.py',
  ]) {
    assert.ok(themeGuideMd.includes(needle), `docs/theme-diy-guide.md missing ${needle}`);
  }

  assert.doesNotMatch(themeGuideMd, /\bwork-mode\b/);
  assert.doesNotMatch(themeGuideMd, /subset_theme_font\.py/);
  assert.doesNotMatch(themeGuideMd, /glacier-operator-art/);
});

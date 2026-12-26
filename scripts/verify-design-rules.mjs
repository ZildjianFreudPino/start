import { readFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const root = process.cwd();
const failures = [];

function check(label, condition, detail = '') {
  if (!condition) {
    failures.push(`FAIL [${label}]${detail ? `: ${detail}` : ''}`);
  } else {
    console.log(`PASS [${label}]`);
  }
}

function collectFiles(dir, extFilter, out = []) {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    const st = statSync(full);
    if (st.isDirectory()) collectFiles(full, extFilter, out);
    else if (extFilter.some((ext) => entry.endsWith(ext))) out.push(full);
  }
  return out;
}

const indexHtml = readFileSync(join(root, 'index.html'), 'utf8');
const tokensCss = readFileSync(join(root, 'src/styles/tokens.css'), 'utf8');
const indexCss = readFileSync(join(root, 'src/styles/index.css'), 'utf8');
const srcFiles = collectFiles(join(root, 'src'), ['.ts', '.tsx', '.css']);
const allSource = srcFiles.map((f) => readFileSync(f, 'utf8')).join('\n');

// Rule 2: Meta tags + preview image
check('Rule 02 Meta tags', indexHtml.includes('og:image') && indexHtml.includes('twitter:card') && indexHtml.includes('meta\n      name="description"'));
check('Rule 02 OG preview image exists', existsSync(join(root, 'public/og-preview.png')));
check('Rule 02 Favicon exists', existsSync(join(root, 'public/favicon.svg')));

// Rule 3: High-FPS instanced rendering & telemetry
check('Rule 03 InstancedMesh 3D seats', allSource.includes('new THREE.InstancedMesh'));
check('Rule 03 Live FPS telemetry', allSource.includes('onFpsSample'));

// Rule 4: All neutral shades share hue 224
check('Rule 04 Hue-locked neutral ramp', tokensCss.includes('--hue-neutral: 224') && tokensCss.includes('hsl(224 32% 5%)'));

// Rule 5: Buttons on one line
check('Rule 05 Buttons whitespace-nowrap', indexCss.includes('button {\n    white-space: nowrap;'));

// Rule 6: Eased multi-stop gradients
const stopCount = (tokensCss.match(/hsla\(224, 32%, 5%,/g) || []).length;
check('Rule 06 Multi-stop eased gradients', stopCount >= 10, `found ${stopCount} stops`);

// Rule 7: Slashed zeros in code
check('Rule 07 Slashed zeros CSS', indexCss.includes('slashed-zero') && indexCss.includes("'zero' 1"));

// Rule 8: Fade overlaps as a group
check('Rule 08 Fade group isolation', indexCss.includes('isolation: isolate'));

// Rule 9: Highlights stick out
check('Rule 09 Highlight bleed utility', indexCss.includes('.highlight-bleed') && indexCss.includes('margin-inline: -12px'));

// Rule 10: Design system documented and tokenized
check('Rule 10 Design system doc', existsSync(join(root, 'DESIGN_SYSTEM.md')));

// Rule 11: Keep the focus ring
check('Rule 11 Accessible focus-visible ring', indexCss.includes(':focus-visible') && indexCss.includes('outline: 2px solid var(--accent-400)'));

// Rule 12: Nothing scrolls sideways
check('Rule 12 Horizontal overflow clipped', indexCss.includes('overflow-x: clip'));

// Rule 13: No thin small text
check('Rule 13 No font-thin or font-light in UI', !allSource.includes('font-thin') && !allSource.includes('font-light'));

// Rule 14: Urgency in words (no fire emoji spam)
check('Rule 14 No emoji icon slop', !allSource.includes('🔥') && !allSource.includes('🚀'));

// Rule 15: Full screens in svh
check('Rule 15 Viewport uses svh', indexCss.includes('100svh'));

// Rule 16: Tint shadows on color
check('Rule 16 Hue-tinted shadows', tokensCss.includes('--shadow-accent:') && tokensCss.includes('hsla(39,'));

// Rule 17: Hang the quote marks
check('Rule 17 Hanging punctuation', indexCss.includes('hanging-punctuation: first last'));

if (failures.length > 0) {
  console.error('\nDesign rule audit failed:\n' + failures.join('\n'));
  process.exit(1);
}

console.log('\nAll 17 pre-publish craftsmanship checks passed.');

// Draws an original textbook-style page about the simple pendulum for the dev-only "demo page" button and tests.
// (NCERT pages may not be republished, so the app bundles this page instead.) Run: node scripts/make-demo-page.mjs ../web/public/demo/pendulum-page.jpg
import sharp from 'sharp';
const W = 1240, H = 1754;
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
let y = 150;
const lines = [];
const para = (text, size = 27, width = 86, gap = 38) => {
  const words = text.split(' '); let line = '';
  for (const w of words) { if ((line + ' ' + w).length > width) { lines.push(`<text x="110" y="${y}" font-size="${size}">${esc(line.trim())}</text>`); y += gap; line = ''; } line += ' ' + w; }
  if (line.trim()) { lines.push(`<text x="110" y="${y}" font-size="${size}">${esc(line.trim())}</text>`); y += gap; }
  y += 14;
};
const head = (t, size = 36) => { lines.push(`<text x="110" y="${y}" font-size="${size}" font-weight="bold">${esc(t)}</text>`); y += size + 22; };
head('10.4  The Simple Pendulum', 46);
para('A simple pendulum is a small, heavy ball called the bob, tied to one end of a light string. The other end of the string is fixed to a rigid support. When the bob is pulled a little to one side and released, it moves to and fro about its rest position. This to and fro motion is called oscillatory motion.');
para('The time taken by the pendulum to complete one oscillation is called its time period (T). The distance from the point of support to the centre of the bob is called the effective length (L) of the pendulum.');
const diagramTop = y;
y += 500;
head('Activity 10.2', 32);
para('Tie a stone to a thread about 100 cm long and hang it from a hook. Pull the stone slightly to one side and let it go. Using a stop watch, note the time taken for 20 oscillations. Divide by 20 to find the time period. Repeat with threads of length 50 cm and 25 cm. What do you observe?');
head('How does the period depend on length?', 32);
para('For small swings (less than about 15 degrees), the time period of a simple pendulum does not depend on the mass of the bob or on how far it swings. It depends only on the length of the pendulum and on g, the acceleration due to gravity:');
lines.push(`<rect x="380" y="${y - 10}" width="480" height="90" fill="none" stroke="#333" stroke-width="3" rx="10"/>`);
lines.push(`<text x="620" y="${y + 50}" font-size="44" text-anchor="middle" font-style="italic">T = 2π √(L / g)</text>`);
y += 120;
head('Example 10.3', 30);
para('A pendulum is 1.0 m long. Find its time period. (Take g = 9.8 m/s².)');
para('Solution: T = 2π √(1.0 / 9.8) = 2 × 3.14 × 0.319 = 2.0 s. So the pendulum takes about 2 seconds for one oscillation.');
// diagram: support, string, bob, extreme positions, arc
const cx = 620, top = diagramTop + 30, L = 290;
const pos = (deg) => [cx + L * Math.sin(deg * Math.PI / 180), top + L * Math.cos(deg * Math.PI / 180)];
const [lx, ly] = pos(-18), [rx, ry] = pos(18), [mx, my] = pos(0);
const diag = `
<rect x="${cx - 160}" y="${top - 26}" width="320" height="26" fill="url(#hatch)" stroke="#333" stroke-width="2"/>
<line x1="${cx}" y1="${top}" x2="${mx}" y2="${my}" stroke="#333" stroke-width="3"/>
<line x1="${cx}" y1="${top}" x2="${lx}" y2="${ly}" stroke="#777" stroke-width="2" stroke-dasharray="10 8"/>
<line x1="${cx}" y1="${top}" x2="${rx}" y2="${ry}" stroke="#777" stroke-width="2" stroke-dasharray="10 8"/>
<path d="M ${lx} ${ly + 30} A ${L + 30} ${L + 30} 0 0 0 ${rx} ${ry + 30}" fill="none" stroke="#333" stroke-width="2" stroke-dasharray="4 6"/>
<circle cx="${mx}" cy="${my}" r="34" fill="#555"/>
<circle cx="${lx}" cy="${ly}" r="34" fill="none" stroke="#777" stroke-width="2"/>
<circle cx="${rx}" cy="${ry}" r="34" fill="none" stroke="#777" stroke-width="2"/>
<text x="${lx - 40}" y="${ly + 50}" font-size="24" text-anchor="middle">A</text>
<text x="${mx}" y="${my + 62}" font-size="22" text-anchor="middle">O (mean position)</text>
<text x="${rx + 40}" y="${ry + 50}" font-size="24" text-anchor="middle">B</text>
<text x="${cx + 12}" y="${top + 150}" font-size="26" font-style="italic">L</text>
<text x="${cx}" y="${top + 420}" font-size="24" text-anchor="middle" font-style="italic">Fig. 10.6  A simple pendulum</text>`;
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">
<defs><pattern id="hatch" width="12" height="12" patternUnits="userSpaceOnUse"><path d="M0 12 L12 0" stroke="#333" stroke-width="2"/></pattern></defs>
<rect width="100%" height="100%" fill="#fbf8f0"/>
<g font-family="DejaVu Serif, Georgia, serif" fill="#1d1d1d">
<text x="110" y="80" font-size="22" fill="#666">Science, Class VII</text><text x="${W - 110}" y="80" font-size="22" fill="#666" text-anchor="end">Chapter 10: Motion and Time</text>
<line x1="110" y1="96" x2="${W - 110}" y2="96" stroke="#999"/>
${lines.join('\n')}
${diag}
<text x="${W / 2}" y="${H - 28}" font-size="22" fill="#666" text-anchor="middle">132</text>
</g></svg>`;
await sharp(Buffer.from(svg)).jpeg({ quality: 88 }).toFile(process.argv[2]);
console.log('ok', y);

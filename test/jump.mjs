import { createRequire } from 'node:module';
const { chromium } = createRequire(process.env.PW_PATH || import.meta.url)('playwright');
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
for (const who of ['bento', 'lila', 'tico', 'faisca']) {
  const p = await b.newPage({ viewport: { width: 844, height: 390 } }); p.setDefaultTimeout(90000);
  await p.goto(new URL('../www/index.html', import.meta.url).href); await p.waitForSelector('#soloBtn');
  await p.click('#soloBtn'); await p.click('[data-night="1"]'); await p.waitForTimeout(1500);
  await p.evaluate(w => { const g = BF.game; g.over = 'dead'; g.killer = w; g.events.push({ n: ++g.seq, type: 'jumpscare', who: w }); }, who);
  await p.waitForTimeout(700); await p.screenshot({ path: `/tmp/s2/${who}.png` }); await p.close();
}
await b.close();

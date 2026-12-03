import { chromium } from 'playwright';
import fs from 'fs';
const scan = fs.readFileSync('/tmp/scan.js','utf8');
const b = await chromium.launch({executablePath:'/opt/pw-browsers/chromium-1243/chrome-linux64/chrome'});
const all = [];
const go = async (p, name) => { const r = await p.evaluate(scan); for (const x of r) all.push({ ...x, view: name }); };
const c = await b.newPage({viewport:{width:1440,height:1000}});
await c.clock.install({time:new Date('2026-12-03T08:48:00Z')});
const V = ['/start','/overview','/overview?station=SRC-ANR-010','/overview?station=SRC-ANR-006','/stations','/stations/SRC-ANR-006','/interventions','/interventions?tab=orders','/interventions/WO-1001','/interventions/WO-0998','/interventions/WO-1002','/analytics','/about','/nope'];
for (const v of V) { await c.goto('http://localhost:4173/#'+v); await c.waitForTimeout(1600); await go(c, 'C '+v); }
// states
await c.goto('http://localhost:4173/#/overview'); await c.waitForTimeout(900);
await c.getByRole('button',{name:/Test events/}).first().click(); await c.waitForTimeout(300); await go(c,'C test events');
await c.getByRole('button',{name:'Reset data'}).click().catch(()=>{}); await c.waitForTimeout(200); await go(c,'C reset confirm');
await c.keyboard.press('Escape');
await c.goto('http://localhost:4173/#/overview'); await c.waitForTimeout(700);
await c.locator('button[aria-haspopup=menu]').first().click(); await c.waitForTimeout(300); await go(c,'C user menu');
await c.goto('http://localhost:4173/#/interventions?tab=orders'); await c.waitForTimeout(800);
await c.locator('main button:visible', {hasText:/^(Status|Filters)/}).first().click().catch(()=>{}); await c.waitForTimeout(300); await go(c,'C filter menu');
await c.keyboard.press('Escape');
await c.goto('http://localhost:4173/#/interventions'); await c.waitForTimeout(800);
await c.getByRole('button',{name:/Create intervention/}).first().click().catch(()=>{}); await c.waitForTimeout(500); await go(c,'C create dialog');
const dt = c.locator('dialog button[aria-haspopup], dialog [role=combobox]').first(); if (await dt.count()) { await dt.click(); await c.waitForTimeout(300); await go(c,'C create dialog picker'); }
await c.keyboard.press('Escape'); await c.keyboard.press('Escape');
await c.goto('http://localhost:4173/#/interventions/WO-1002'); await c.waitForTimeout(800);
await c.getByRole('button',{name:'Cancel work order'}).click().catch(()=>{}); await c.waitForTimeout(300); await go(c,'C cancel form');
await c.goto('http://localhost:4173/#/interventions/WO-0924'); await c.waitForTimeout(800);
const ph = c.getByRole('button',{name:/Open photo 1/}); if (await ph.count()) { await ph.click(); await c.waitForTimeout(500); await go(c,'C photo viewer'); }
// mobile console
const mc = await b.newPage({viewport:{width:390,height:844}});
await mc.clock.install({time:new Date('2026-12-03T08:48:00Z')});
for (const v of ['/overview','/stations','/stations/SRC-ANR-006','/interventions','/interventions?tab=orders','/interventions/WO-1001','/analytics']) { await mc.goto('http://localhost:4173/#'+v); await mc.waitForTimeout(1500); await go(mc,'Cm '+v); }
// field app
const m = await b.newPage({viewport:{width:390,height:844}});
await m.clock.install({time:new Date('2026-12-03T08:48:00Z')});
await m.goto('http://localhost:4173/#/field'); await m.waitForTimeout(800); await go(m,'F signin');
await m.getByRole('button',{name:/Sign in/}).click(); await m.waitForTimeout(1500); await go(m,'F tasks');
await m.getByRole('radio',{name:/Completed/}).click(); await m.waitForTimeout(300); await go(m,'F completed');
for (const v of ['/field/map','/field/profile','/field/WO-1001','/field/WO-1002','/field/WO-0924','/field/WO-0998']) { await m.goto('http://localhost:4173/#'+v); await m.waitForTimeout(1500); await go(m,'F '+v); }
await m.goto('http://localhost:4173/#/field/WO-1001'); await m.waitForTimeout(700);
await m.getByRole('button',{name:/^Complete$/}).click().catch(()=>{}); await m.waitForTimeout(400); await go(m,'F complete form');
// field on desktop frame
const fd = await b.newPage({viewport:{width:1440,height:900}});
await fd.goto('http://localhost:4173/#/field'); await fd.waitForTimeout(1000); await go(fd,'F desktop');
fs.writeFileSync('/tmp/pairs.json', JSON.stringify(all));
await b.close();
console.log('pairs', all.length);

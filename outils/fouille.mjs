import { AGENT } from './lecture.mjs';
for (const u of process.argv.slice(2)) {
  const h = await (await fetch(u, { headers: { 'User-Agent': AGENT, 'Accept-Language': 'fr-FR' } })).text();
  console.log('#### ' + u + ' ' + h.length);
  for (const m of h.matchAll(/<script[^>]*ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) console.log('LD>> ' + m[1].replace(/\s+/g, ' ').slice(0, 1500));
  for (const m of h.matchAll(/<meta[^>]*(price|currency)[^>]*>/gi)) console.log("MT>> " + m[0]);
  let n = 0;
  for (const m of h.matchAll(/(itemprop=.price|price:amount|"price"|"finalPrice"|"currentPrice"|data-price|class="[^"]*[pP]rice)/g)) { if (n++ > 1) break; console.log('PX>> ' + h.slice(Math.max(0, m.index - 80), m.index + 160).replace(/\s+/g, ' ')); }
}

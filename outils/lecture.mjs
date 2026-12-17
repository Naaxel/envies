// Lit le nom, la photo et le prix d'une page produit, à partir des données
// que le marchand publie pour les moteurs de recherche (JSON-LD, OpenGraph, microdonnées).
export const AGENT = 'Mozilla/5.0 (compatible; EnviesBot/1.0; +https://github.com/Naaxel/envies)';

const entites = s => String(s ?? '')
  .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
  .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(+d))
  .replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&nbsp;/g, ' ')
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')
  .replace(/\s+/g, ' ').trim();

export function nombre(v) {
  if (typeof v === 'number') return v > 0 && v < 1e6 ? Math.round(v * 100) / 100 : null;
  let s = String(v ?? '').replace(/[^\d.,]/g, '');
  if (!s) return null;
  const c = s.lastIndexOf(','), p = s.lastIndexOf('.');
  if (c > p) s = s.replace(/\./g, '').replace(',', '.');
  else s = s.replace(/,/g, '');
  const n = parseFloat(s);
  return n > 0 && n < 1e6 ? Math.round(n * 100) / 100 : null;
}

const liste = x => x == null ? [] : Array.isArray(x) ? x : [x];
const aType = (o, t) => liste(o?.['@type']).some(x => String(x).replace(/^.*[/#]/, '').toLowerCase() === t.toLowerCase());

function produits(o, sortie, prof = 0) {
  if (!o || typeof o !== 'object' || prof > 6) return sortie;
  if (Array.isArray(o)) { o.forEach(x => produits(x, sortie, prof + 1)); return sortie; }
  if (aType(o, 'Product') || aType(o, 'ProductGroup') || aType(o, 'Book')) sortie.push(o);
  for (const k of ['@graph', 'mainEntity', 'hasVariant', 'itemOffered']) if (o[k]) produits(o[k], sortie, prof + 1);
  return sortie;
}

function prixOffre(offres) {
  const eur = liste(offres).filter(f => f && (!f.priceCurrency || f.priceCurrency === 'EUR'));
  for (const f of eur) {
    const spec = liste(f.priceSpecification)[0];
    const n = nombre(f.price ?? f.lowPrice ?? spec?.price) ?? prixOffre(f.offers);
    if (n) return n;
  }
  return null;
}

const image = i => { const x = liste(i)[0]; return typeof x === 'string' ? x : x?.url || x?.contentUrl || ''; };

function meta(html, ...noms) {
  for (const n of noms) {
    const balise = html.match(new RegExp(`<meta[^>]+(?:property|name|itemprop)=["']${n}["'][^>]*>`, 'i'))?.[0];
    const c = balise?.match(/content=(?:"([^"]*)"|'([^']*)')/i);
    if (c) return entites(c[1] ?? c[2]);
  }
  return '';
}

export function lire(html, base) {
  const r = { nom: '', image: '', prix: null, dispo: true };
  const trouves = [];
  for (const m of html.matchAll(/<script[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) {
    try { produits(JSON.parse(m[1].trim().replace(/[\u0000-\u001f]+/g, ' ')), trouves); } catch { /* bloc illisible */ }
  }
  for (const p of trouves) {
    r.nom ||= entites(p.name);
    r.image ||= image(p.image);
    r.prix ??= prixOffre(p.offers);
    if (/OutOfStock|SoldOut|Discontinued/i.test(JSON.stringify(p.offers ?? '')) && !/InStock|LimitedAvailability|PreOrder|BackOrder|InStoreOnly/i.test(JSON.stringify(p.offers))) r.dispo = false;
  }
  if (!r.prix) {
    const devise = meta(html, 'product:price:currency', 'og:price:currency', 'priceCurrency');
    if (!devise || devise === 'EUR') r.prix = nombre(meta(html, 'product:price:amount', 'og:price:amount', 'price'));
  }
  r.nom ||= meta(html, 'og:title') || entites(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1]);
  r.image ||= meta(html, 'og:image', 'og:image:secure_url');
  try { r.image = r.image ? new URL(entites(r.image), base).href.replace(/^http:/, 'https:') : ''; } catch { r.image = ''; }
  r.nom = r.nom.slice(0, 160);
  return r;
}

export async function visiter(url) {
  const rep = await fetch(url, {
    headers: { 'User-Agent': AGENT, 'Accept': 'text/html,application/xhtml+xml', 'Accept-Language': 'fr-FR,fr;q=0.9' },
    redirect: 'follow', signal: AbortSignal.timeout(25000),
  });
  const html = rep.ok ? await rep.text() : '';
  return { statut: rep.status, final: rep.url, taille: html.length, ...(rep.ok ? lire(html, rep.url) : { nom: '', image: '', prix: null }) };
}

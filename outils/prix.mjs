// Robot des prix, lancé par GitHub Actions.
// Lit les adresses de produits (anonymes) dans Firestore, visite les fiches, écrit prix.json.
// Chaque produit est relu une fois par jour ; un nouveau produit est lu au passage suivant.
import { readFile, writeFile } from 'node:fs/promises';
import { PROJET, marchand, nettoie, empreinte } from '../commun.js';
import { visiter } from './lecture.mjs';

const [, , entree, sortie] = process.argv;
const HEURE = 3600e3, maintenant = Date.now(), MAX = 400;
const iso = new Date(maintenant).toISOString();

let ancien = { produits: {} };
try { ancien = JSON.parse(await readFile(entree, 'utf8')); } catch { console.log('Premier passage'); }

async function produits() {
  const liste = []; let page = '';
  do {
    const r = await fetch(`https://firestore.googleapis.com/v1/projects/${PROJET}/databases/(default)/documents/produits?pageSize=300${page && '&pageToken=' + encodeURIComponent(page)}`);
    if (!r.ok) throw new Error('Firestore ' + r.status + ' ' + (await r.text()).slice(0, 200));
    const j = await r.json();
    for (const d of j.documents || []) liste.push({ id: d.name.split('/').pop(), url: d.fields?.url?.stringValue || '', vu: Date.parse(d.fields?.vu?.timestampValue || 0) });
    page = j.nextPageToken || '';
  } while (page && liste.length < 5000);
  return liste;
}

const valides = [];
for (const p of await produits()) {
  if (maintenant - p.vu > 120 * 24 * HEURE) continue;             // plus consulté depuis 4 mois
  if (!marchand(p.url)?.auto || nettoie(p.url) !== p.url || await empreinte(p.url) !== p.id) continue;
  valides.push(p);
}

const nouveau = {};
for (const p of valides) if (ancien.produits[p.id]) nouveau[p.id] = ancien.produits[p.id];
const aLire = valides.filter(p => maintenant - Date.parse(nouveau[p.id]?.essai || 0) > 20 * HEURE)
  .sort((a, b) => Date.parse(nouveau[a.id]?.essai || 0) - Date.parse(nouveau[b.id]?.essai || 0)).slice(0, MAX);
console.log(`${valides.length} produits suivis, ${aLire.length} à lire`);

async function lireUn(p) {
  const a = nouveau[p.id] || {}, m = marchand(p.url);
  const f = { ...a, essai: iso };
  try {
    const r = await visiter(p.url);
    if (r.statut !== 200 || marchand(r.final)?.d !== m.d) throw new Error('réponse ' + r.statut);
    f.nom = r.nom || a.nom || ''; f.image = r.image || a.image || ''; f.dispo = r.dispo;
    delete f.erreur;
    if (r.prix) {
      const jour = iso.slice(0, 10), h = (a.hist || []).slice(-59);
      if (!h.length || h.at(-1)[1] !== r.prix) { if (h.at(-1)?.[0] === jour) h.pop(); h.push([jour, r.prix]); }
      Object.assign(f, { prix: r.prix, date: iso, min: Math.min(r.prix, a.min || Infinity), hist: h });
    } else f.erreur = r.dispo ? 'prix introuvable' : 'indisponible';
  } catch (e) { f.erreur = String(e.cause?.code || e.message).slice(0, 80); }
  nouveau[p.id] = f;
  console.log(m.nom, f.prix ?? '-', f.erreur || 'ok');
}

// Une seule visite à la fois par marchand, avec une pause.
const parSite = Map.groupBy(aLire, p => marchand(p.url).d);
await Promise.all([...parSite.values()].map(async l => { for (const p of l) { await lireUn(p); await new Promise(r => setTimeout(r, 2500)); } }));

const avant = JSON.stringify(ancien.produits), apres = JSON.stringify(nouveau);
if (avant === apres && ancien.maj) console.log('Rien de neuf');
else await writeFile(sortie, JSON.stringify({ maj: iso, produits: nouveau }));

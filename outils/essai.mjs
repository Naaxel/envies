// Essai à la main : quels marchands acceptent d'être lus ?
import { visiter } from './lecture.mjs';
for (const u of process.argv.slice(2)) {
  try { const r = await visiter(u); console.log(r.statut, '|', new URL(u).host, '|', r.prix, '|', r.nom.slice(0, 50), '|', r.image ? 'photo' : '-', '|', r.taille); }
  catch (e) { console.log('ERR', new URL(u).host, e.cause?.code || e.message); }
}

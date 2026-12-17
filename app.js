import { initializeApp } from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js';
import { getAuth, GoogleAuthProvider, signInWithPopup, signInWithCredential, signOut, onAuthStateChanged, deleteUser, reauthenticateWithPopup, connectAuthEmulator } from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js';
import { initializeFirestore, persistentLocalCache, persistentMultipleTabManager, connectFirestoreEmulator, collection, doc, query, where, onSnapshot, getDoc, getDocs, setDoc, addDoc, updateDoc, deleteDoc, writeBatch, arrayUnion, arrayRemove, deleteField, serverTimestamp } from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js';
import { MARCHANDS, PROJET, marchand, nettoie, empreinte, nomDepuisUrl } from './commun.js';

const app = initializeApp({
  apiKey: 'AIzaSyC3Wl4T3tDTXPsn6AMeIBi3yInkeRe3rfk', authDomain: `${PROJET}.firebaseapp.com`, projectId: PROJET,
  storageBucket: `${PROJET}.firebasestorage.app`, messagingSenderId: '468633536223', appId: '1:468633536223:web:f6576d260b3f7c305e4b6a',
});
const auth = getAuth(app);
auth.languageCode = 'fr';
const ESSAI = ['localhost', '127.0.0.1'].includes(location.hostname) && new URLSearchParams(location.search).has('essai');
const db = initializeFirestore(app, ESSAI ? {} : { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) });
if (ESSAI) {
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  connectFirestoreEmulator(db, '127.0.0.1', 8080);
  window.essaiConnexion = (id, nom) => signInWithCredential(auth, GoogleAuthProvider.credential(JSON.stringify({ sub: id, email: id + '@exemple.fr', email_verified: true, name: nom })));
}
const PRIX_URL = ESSAI ? 'prix-essai.json' : 'https://raw.githubusercontent.com/Naaxel/envies/prix/prix.json';

/* ---------- Petits outils ---------- */
const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const eur = n => n.toLocaleString('fr-FR', { style: 'currency', currency: 'EUR', minimumFractionDigits: Number.isInteger(n) ? 0 : 2 });
const jma = d => new Date(d).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' });
const jour = () => new Date().toLocaleDateString('sv');
const prenom = () => (S.u.displayName || S.u.email || 'Moi').split(' ')[0].slice(0, 60);
const monNom = () => (S.u.displayName || S.u.email || 'Moi').slice(0, 60);
const photoOk = p => /^https:\/\//.test(p || '') && p.length <= 400 ? p : '';
const hasard = () => [...crypto.getRandomValues(new Uint8Array(12))].map(x => x.toString(16).padStart(2, '0')).join('');
const portrait = (nom, photo) => photoOk(photo) ? `<img src="${esc(photo)}" alt="" referrerpolicy="no-referrer">` : esc((nom || '?')[0].toUpperCase());

let minuterie;
function avis(texte) {
  const a = $('#avis'); a.textContent = texte;
  a.hidePopover?.(); a.showPopover?.();
  clearTimeout(minuterie); minuterie = setTimeout(() => a.hidePopover?.(), 4000);
}
const MESSAGES = {
  'permission-denied': 'Tu n’as pas accès à ça. La liste a peut-être été modifiée ou supprimée.',
  unavailable: 'Pas de réseau. Réessaie dans un instant.',
  'auth/popup-blocked': 'Ton navigateur a bloqué la fenêtre de Google. Autorise les fenêtres pour ce site, puis réessaie.',
  'auth/network-request-failed': 'Pas de réseau. Réessaie dans un instant.',
};
function rate(e) { console.error(e); avis(MESSAGES[e.code] || 'Ça n’a pas marché. Réessaie dans un instant.'); }

const PAPIERS = { rayures: 'Rayures rouges', pois: 'Pois verts', vichy: 'Vichy rose', nuit: 'Nuit étoilée', triangles: 'Triangles', vagues: 'Vagues', confettis: 'Confettis', carreaux: 'Carreaux' };
const papier = p => 'papier p-' + (PAPIERS[p] ? p : 'rayures');
const PRIO = { 1: 'Gros coup de cœur', 2: 'Ça me plairait', 3: 'Si l’occasion se présente' };

/* ---------- État ---------- */
const S = { u: null, miennes: new Map(), rejointes: new Map(), moi: {}, pret: false, ouverte: null, tri: 'prio', prix: {} };
let arrets = [], arretsListe = [], ecoutes = new Map();
const liste = id => S.miennes.get(id) || S.rejointes.get(id);

async function chargePrix() {
  try { const r = await fetch(PRIX_URL + '?h=' + Math.floor(Date.now() / 6e5)); if (r.ok) { S.prix = (await r.json()).produits || {}; dessine(); } } catch { /* hors ligne */ }
}

// Prix à afficher pour un lien : suivi automatique si possible, sinon saisi à la main
function prixLien(l) {
  const p = S.prix[l.id];
  if (p?.prix) return { prix: p.prix, date: p.date, auto: true, hist: p.hist || [], min: p.min, dispo: p.dispo !== false, nom: p.nom, image: p.image, vieux: Date.now() - Date.parse(p.date) > 3 * 864e5 };
  return { prix: l.prix ?? null, date: l.date, auto: false, dispo: p?.dispo !== false, nom: p?.nom, image: p?.image, attente: !!marchand(l.url)?.auto && !p, erreur: p?.erreur };
}
function resume(e) {
  const liens = (e.liens || []).filter(l => l.url && nettoie(l.url) === l.url).map(l => ({ ...l, m: marchand(l.url), p: prixLien(l) }))
    .sort((a, b) => (b.p.dispo - a.p.dispo) || ((a.p.prix ?? 1e9) - (b.p.prix ?? 1e9)));
  const meilleur = liens.find(l => l.p.prix) || null;
  const libre = (e.liens || []).find(l => !l.url && l.prix);
  return { liens, meilleur, prix: meilleur?.p.prix ?? libre?.prix ?? null,
    nom: e.nom || liens.find(l => l.p.nom)?.p.nom || nomDepuisUrl(liens[0]?.url) || 'Envie sans nom',
    image: [e.image, ...liens.map(l => l.p.image)].find(i => /^https:\/\//.test(i || '')) || '' };
}

/* ---------- Connexion ---------- */
let enAttente = null; // lien d'invitation ou partage reçu avant la connexion
function litAdresse() {
  const q = new URLSearchParams(location.search);
  if (q.has('p_titre') || q.has('p_texte') || q.has('p_url')) {
    const brut = [q.get('p_url'), q.get('p_texte'), q.get('p_titre')].filter(Boolean).join(' ');
    enAttente = { partage: { url: nettoie(brut), nom: (q.get('p_titre') || (q.get('p_texte') || '').replace(/https?:\S+/g, '')).trim().slice(0, 160) } };
    history.replaceState(null, '', location.pathname);
  }
  const m = location.hash.match(/^#rejoindre\/([\w-]{10,40})\/([\w-]{16,40})$/);
  if (m) { enAttente = { rejoindre: { id: m[1], code: m[2] } }; }
}

onAuthStateChanged(auth, u => {
  for (const f of [...arrets, ...arretsListe, ...ecoutes.values()]) f();
  arrets = []; arretsListe = []; ecoutes = new Map(); recentes.clear();
  Object.assign(S, { u, pret: false, moiPret: false, ouverte: null, moi: {} }); S.miennes.clear(); S.rejointes.clear();
  if (!u) return dessine();
  arrets.push(onSnapshot(query(collection(db, 'listes'), where('proprio', '==', u.uid)), s => {
    S.miennes = new Map(s.docs.map(d => [d.id, { id: d.id, ...d.data() }])); S.pret = true; suis(); dessine(); traiteAttente();
  }, rate));
  arrets.push(onSnapshot(doc(db, 'users', u.uid), s => {
    S.moi = s.data() || {}; suisRejointes();
    S.moiPret = true; dessine(); traiteAttente();
  }, rate));
});

// Écoute les listes rejointes (celles de cette session comprises, sans attendre le retour du serveur)
const recentes = new Set();
function suisRejointes() {
  const ids = new Set([...(S.moi.listes || []), ...recentes]);
  for (const [id, stop] of ecoutes) if (!ids.has(id)) { stop(); ecoutes.delete(id); S.rejointes.delete(id); }
  for (const id of ids) if (!ecoutes.has(id)) ecoutes.set(id, onSnapshot(doc(db, 'listes', id), d => {
    if (d.exists()) S.rejointes.set(id, { id, ...d.data() }); else S.rejointes.delete(id);
    suis(); dessine();
  }, () => { S.rejointes.delete(id); recentes.delete(id); ecoutes.delete(id); dessine(); }));
}

async function connexion() {
  try { await signInWithPopup(auth, new GoogleAuthProvider()); }
  catch (e) { if (!/popup-closed|cancelled-popup/.test(e.code)) rate(e); }
}

async function traiteAttente() {
  const a = enAttente; if (!a || !S.pret || !S.moiPret) return; enAttente = null;
  if (a.partage) return feuillePartage(a.partage);
  const { id, code } = a.rejoindre;
  if (S.miennes.has(id)) { location.hash = 'liste/' + id; return avis('C’est ta propre liste. Envoie ce lien à tes proches.'); }
  try {
    const dedans = await getDoc(doc(db, 'listes', id, 'membres', S.u.uid)).catch(() => null);
    if (!dedans?.exists()) await setDoc(doc(db, 'listes', id, 'membres', S.u.uid), { nom: monNom(), photo: photoOk(S.u.photoURL), code });
    await setDoc(doc(db, 'users', S.u.uid), { listes: arrayUnion(id) }, { merge: true });
    recentes.add(id); suisRejointes();
    location.hash = 'liste/' + id;
  } catch (e) { location.hash = ''; if (e.code === 'permission-denied') avis('Ce lien d’invitation n’est plus valable. Demande-en un nouveau.'); else rate(e); }
}

/* ---------- Navigation et écoute de la liste ouverte ---------- */
const route = () => location.hash.match(/^#liste\/([\w-]+)$/)?.[1] || null;
function suis() {
  const id = route(), l = id && liste(id);
  if (!l) { if (S.ouverte && S.ouverte.id !== id) { arretsListe.forEach(f => f()); arretsListe = []; S.ouverte = null; } return; }
  if (S.ouverte?.id === id) return;
  arretsListe.forEach(f => f()); arretsListe = [];
  const o = S.ouverte = { id, envies: null, resa: new Map(), membres: [] };
  const maj = f => s => { if (S.ouverte === o) { f(s); dessine(); } };
  arretsListe.push(onSnapshot(collection(db, 'listes', id, 'envies'), maj(s => { o.envies = s.docs.map(d => ({ id: d.id, ...d.data() })); signale(o.envies); }), rate));
  arretsListe.push(onSnapshot(collection(db, 'listes', id, 'membres'), maj(s => { o.membres = s.docs.map(d => ({ id: d.id, ...d.data() })); }), () => {}));
  if (!(l.proprio === S.u.uid && l.surprise))
    arretsListe.push(onSnapshot(collection(db, 'listes', id, 'reservations'), maj(s => { o.resa = new Map(s.docs.map(d => [d.id, d.data()])); }), () => {}));
}
addEventListener('hashchange', () => { litAdresse(); if (S.u) suis(); dessine(); scrollTo(0, 0); if (S.u) traiteAttente(); });

// Dit au robot quels produits sont encore regardés (une fois par semaine et par appareil)
async function signale(envies) {
  for (const l of envies.flatMap(e => e.liens || [])) {
    if (!l.id || !marchand(l.url)?.auto) continue;
    const cle = 'vu.' + l.id; let vu = 0;
    try { vu = +localStorage.getItem(cle) || 0; } catch { /* stockage coupé */ }
    if (Date.now() - vu < 7 * 864e5) continue;
    try { localStorage.setItem(cle, Date.now()); } catch { /* stockage coupé */ }
    setDoc(doc(db, 'produits', l.id), { vu: serverTimestamp() }, { merge: true }).catch(() => suivre(l));
  }
}
const suivre = l => marchand(l.url)?.auto && l.id ? setDoc(doc(db, 'produits', l.id), { url: l.url, vu: serverTimestamp() }).catch(() => {}) : null;

/* ---------- Affichage ---------- */
function dessine() {
  const v = $('#vue');
  if (!S.u) return void (v.innerHTML = vueSeuil());
  if (!S.pret) return void (v.innerHTML = '<p class="attente">Ouverture de tes listes…</p>');
  const id = route();
  v.innerHTML = id ? (liste(id) ? vueListe(liste(id)) : vueAbsente(id)) : vueAccueil();
  for (const i of v.querySelectorAll('.photo img')) i.onerror = () => { i.outerHTML = `<span class="rien" aria-hidden="true">${esc(i.dataset.i)}</span>`; };
}

const vueSeuil = () => `<div class="seuil">
  <div class="pile" aria-hidden="true"><div class="paquet ruban papier p-rayures"></div><div class="paquet ruban papier p-nuit"></div><div class="paquet ruban papier p-pois"></div></div>
  <div class="texte"><h1>Envies</h1>
  <p>${enAttente?.rejoindre ? 'Quelqu’un a partagé sa liste de souhaits avec toi. Connecte-toi pour la voir et réserver un cadeau sans gâcher la surprise.' : 'Note ce qui te ferait plaisir, partage ta liste, et laisse tes proches se répartir les cadeaux sans gâcher la surprise.'}</p></div>
  <button class="b plein" data-a="connexion">Continuer avec Google</button>
  <p class="petit doux">Ton compte Google sert uniquement à te reconnaître. Ton nom et ta photo sont visibles par les personnes avec qui tu partages une liste.</p></div>`;

function echeance(l) {
  if (!l.date) return '';
  const j = Math.round((Date.parse(l.date) - Date.parse(jour())) / 864e5);
  return j < 0 ? jma(l.date) : j === 0 ? 'Aujourd’hui' : j === 1 ? 'Demain' : j <= 60 ? `Dans ${j} jours` : jma(l.date);
}
const cadeau = l => `<a class="cadeau ruban ${papier(l.papier)}" href="#liste/${esc(l.id)}"><span class="etiquette"><strong>${esc(l.titre)}</strong><span>${[l.proprio !== S.u.uid && 'De ' + esc(l.proprioNom), esc(l.occasion), echeance(l)].filter(Boolean).join('<br>') || 'Sans date'}</span></span></a>`;
const parDate = (a, b) => { const f = l => !l.date ? '8' : l.date < jour() ? '9' + l.date : l.date; return f(a).localeCompare(f(b)) || a.titre.localeCompare(b.titre); };

function vueAccueil() {
  const m = [...S.miennes.values()].sort(parDate), r = [...S.rejointes.values()].sort(parDate), offres = Object.entries(S.moi.offres || {});
  const total = offres.reduce((t, [, o]) => t + (o.prix || 0), 0);
  return `<header class="haut"><h1>Envies</h1><button class="portrait" data-a="compte" aria-label="Mon compte">${portrait(monNom(), S.u.photoURL)}</button></header>
  <section><h2>Mes listes</h2>${m.length ? `<div class="paquets">${m.map(cadeau).join('')}</div>` : `<div class="vide"><p>Commence par une liste : Noël, ton anniversaire, la chambre du petit… Tu choisis ensuite qui peut la voir.</p></div>`}</section>
  <section><h2>Les listes de mes proches</h2>${r.length ? `<div class="paquets">${r.map(cadeau).join('')}</div>` : `<p class="doux">Quand quelqu’un t’envoie le lien de sa liste, elle s’affiche ici.</p>`}</section>
  ${offres.length ? `<section><h2>Ce que j’offre</h2><ul class="offrir">${offres.map(([id, o]) => `<li class="${o.achete ? 'fait' : ''}"><div><strong>${esc(o.nom)}</strong><br><a class="petit doux" href="#liste/${esc(o.liste)}">${esc(o.pour)}</a></div>${o.prix ? `<span>${eur(o.prix)}</span>` : ''}<button class="b" data-a="achete" data-id="${esc(id)}">${o.achete ? 'Acheté ✓' : 'Acheté ?'}</button></li>`).join('')}</ul>${total ? `<p class="petit doux" style="margin-top:.7rem">Total prévu : ${eur(total)}</p>` : ''}</section>` : ''}
  <button class="b plein flottant" data-a="liste-neuve">Nouvelle liste</button>`;
}

const vueAbsente = id => ecoutes.has(id) ? '<p class="attente">Ouverture de la liste…</p>' : `<header class="haut"><h1>Liste introuvable</h1></header><div class="vide"><p>Elle a été supprimée, ou tu n’y as plus accès. Demande un nouveau lien à la personne qui l’a créée.</p><a class="b plein" href="#">Revenir à l’accueil</a></div>`;

const jeGere = l => l.proprio === S.u.uid || !!S.ouverte?.membres.find(m => m.id === S.u.uid)?.gere;

function vueListe(l) {
  const o = S.ouverte, mienne = l.proprio === S.u.uid, gere = jeGere(l), cache = mienne && l.surprise;
  const envies = (o?.envies || []).map(e => ({ ...e, r: resume(e) }));
  const t = e => e.cree?.toMillis?.() ?? Date.now();
  envies.sort((a, b) => S.tri === 'prix' ? (a.r.prix ?? 1e9) - (b.r.prix ?? 1e9) : S.tri === 'recent' ? t(b) - t(a) : a.prio - b.prio || t(b) - t(a));
  const gens = o?.membres.length || 0;
  const orphelines = cache ? [] : [...(o?.resa || [])].filter(([id, r]) => r.par === S.u.uid && o.envies && !o.envies.some(e => e.id === id));
  return `<div class="bandeau ${papier(l.papier)}"><a class="b" href="#">Accueil</a>${mienne ? `<button class="b" data-a="reglages">Réglages</button>` : `<button class="b" data-a="quitter">Quitter</button>`}</div>
  <div class="carton"><h1>${esc(l.titre)}</h1><p class="doux">${[!mienne && 'Liste de ' + esc(l.proprioNom), esc(l.occasion), echeance(l).replace(/^[ADH]/, c => c.toLowerCase())].filter(Boolean).join(', ')}</p>
    ${cache ? `<p class="petit doux">Les cadeaux réservés te sont cachés, pour garder la surprise.</p>` : ''}
    <div class="rangee"><button class="b ${mienne ? 'plein' : ''}" data-a="partager">Partager</button>${gens ? `<button class="b" data-a="gens">${gens} ${gens > 1 ? 'personnes' : 'personne'}</button>` : ''}</div></div>
  ${orphelines.map(([id, r]) => `<div class="vide" style="margin-bottom:1rem"><p>« ${esc(r.envie)} », que tu avais réservé, n’est plus dans la liste.</p><button class="b" data-a="lacher" data-id="${esc(id)}">D’accord, libérer</button></div>`).join('')}
  ${!o?.envies ? '<p class="doux">Chargement…</p>' : !envies.length ? `<div class="vide"><p>${gere ? 'Rien pour l’instant. Colle le lien d’un produit, ou écris simplement ce qui ferait plaisir.' : 'Cette liste est encore vide. Reviens un peu plus tard.'}</p></div>` :
    `<div class="filtre"><span class="doux">${envies.length} ${envies.length > 1 ? 'envies' : 'envie'}</span><select data-a="tri" aria-label="Trier les envies">${[['prio', 'Coups de cœur d’abord'], ['prix', 'Prix croissant'], ['recent', 'Ajouts récents']].map(([k, n]) => `<option value="${k}" ${S.tri === k ? 'selected' : ''}>${n}</option>`).join('')}</select></div>
     <ul class="envies">${envies.map(e => carte(e, l, gere, cache)).join('')}</ul>`}
  ${gere ? `<button class="b plein flottant" data-a="envie-neuve">Ajouter une envie</button>` : ''}`;
}

function carte(e, l, gere, cache) {
  const { r } = e, res = cache ? null : S.ouverte.resa.get(e.id), p = r.meilleur?.p, amoi = res?.par === S.u.uid;
  const emballe = !!res && !amoi;
  const debut = p?.hist?.[0]?.[1], baisse = p?.auto && debut > p.prix ? debut : null;
  const initiale = r.nom.replace(/[^\p{L}\p{N}]/gu, '')[0]?.toUpperCase() || '?';
  const infoPrix = !r.meilleur ? (r.liens.some(x => x.p.attente) ? 'Le prix arrive dans l’heure.' : r.prix ? 'Prix indicatif' : '')
    : p.auto ? `${p.prix === p.min && p.hist.length > 1 ? '<span class="bas">Au plus bas</span>, v' : 'V'}érifié le ${jma(p.date)}` : `Prix noté le ${jma(p.date || Date.now())}`;
  return `<li class="envie">
    <div class="photo ${emballe ? papier(l.papier) + ' ruban' : ''}">${emballe ? '' : r.image ? `<img src="${esc(r.image)}" alt="" loading="lazy" referrerpolicy="no-referrer" data-i="${esc(initiale)}">` : `<span class="rien" aria-hidden="true">${esc(initiale)}</span>`}</div>
    <div class="corps"><h3>${esc(r.nom)}</h3>
      ${e.prio === 1 ? `<span class="coeur">♥ ${PRIO[1]}</span>` : e.prio === 3 ? `<span class="petit doux">${PRIO[3]}</span>` : ''}
      ${r.prix ? `<span class="prix">${eur(r.prix)}${baisse ? ` <s>${eur(baisse)}</s>` : ''}</span>` : ''}
      ${infoPrix ? `<span class="petit doux">${infoPrix}${p?.auto && p.hist.length > 1 ? ` <button class="b nu petit" style="min-height:0;padding:0;text-decoration:underline" data-a="courbe" data-id="${esc(e.id)}">Voir l’évolution</button>` : ''}</span>` : ''}
      ${e.note ? `<p class="petit">${esc(e.note)}</p>` : ''}</div>
    ${r.liens.length ? `<div class="marchands">${r.liens.map(x => `<a class="b" href="${esc(x.url)}" target="_blank" rel="noopener noreferrer"><span>${esc(x.m?.nom || new URL(x.url).hostname.replace(/^www\./, ''))}${x.p.dispo ? '' : ' <small>(épuisé)</small>'}</span>${x.p.prix ? `<b>${eur(x.p.prix)}</b>` : '<span class="petit doux">Voir le prix</span>'}</a>`).join('')}</div>` : ''}
    <div class="pied">${cache ? '' : amoi ? `<span><strong>C’est toi qui l’offres</strong></span><button class="b" data-a="lacher" data-id="${esc(e.id)}">Annuler</button>` : res ? `<span class="doux">Réservé par ${esc(res.nom)}</span>` : `<button class="b plein" data-a="reserver" data-id="${esc(e.id)}">Je l’offre</button>`}${gere ? `<button class="b" data-a="envie" data-id="${esc(e.id)}">Modifier</button>` : ''}</div>
  </li>`;
}

/* ---------- Feuilles ---------- */
const F = $('#feuille');
let surEnvoi = null;
function feuille(html, envoi) { surEnvoi = envoi || null; F.innerHTML = html; if (!F.open) F.showModal(); F.scrollTop = 0; }
const ferme = () => F.open && F.close();
F.addEventListener('click', e => { if (e.target === F) { const r = F.getBoundingClientRect(); if (e.clientY < r.top || e.clientY > r.bottom || e.clientX < r.left || e.clientX > r.right) ferme(); } });
F.addEventListener('submit', async e => {
  e.preventDefault(); const b = $('button[type=submit]', F), f = surEnvoi; if (!f || b?.disabled) return;
  if (b) b.disabled = true;
  try { await f(new FormData(e.target)); } catch (x) { rate(x); } finally { if (b) b.disabled = false; }
});
function confirme(titre, texte, bouton, f) {
  feuille(`<form><h2>${titre}</h2><p>${texte}</p><div class="fin"><button type="button" class="b" data-a="fermer">Annuler</button><button type="submit" class="b danger">${bouton}</button></div></form>`, async () => { await f(); ferme(); });
}

function feuilleListe(l) {
  const neuve = !l; l ||= { titre: '', occasion: 'Noël', date: '', papier: Object.keys(PAPIERS)[S.miennes.size % 8], surprise: true };
  const occ = ['Noël', 'Anniversaire', 'Naissance', 'Mariage', 'Crémaillère', 'Fête des mères', 'Fête des pères', 'Juste comme ça'];
  feuille(`<form><h2>${neuve ? 'Nouvelle liste' : 'Réglages de la liste'}</h2>
    <label>Nom de la liste<input name="titre" required maxlength="80" value="${esc(l.titre)}" placeholder="Mon Noël"></label>
    <div class="deux"><label>Occasion<select name="occasion">${occ.map(o => `<option ${o === l.occasion ? 'selected' : ''}>${o}</option>`).join('')}</select></label>
    <label>Date <input type="date" name="date" value="${esc(l.date)}"></label></div>
    ${neuve ? `<fieldset class="choix"><legend>C’est une liste pour…</legend>
      <label><input type="radio" name="surprise" value="1" checked><span>Moi<small>Je ne verrai pas ce qui est réservé, pour garder la surprise.</small></span></label>
      <label><input type="radio" name="surprise" value="0"><span>Quelqu’un d’autre, un enfant par exemple<small>Je verrai qui offre quoi.</small></span></label></fieldset><p class="petit doux">Ce choix ne pourra plus être changé ensuite.</p>` : ''}
    <fieldset><legend>Papier cadeau</legend><div class="papiers">${Object.entries(PAPIERS).map(([k, n]) => `<label class="papier p-${k}"><input type="radio" name="papier" value="${k}" aria-label="${n}" ${k === l.papier ? 'checked' : ''}></label>`).join('')}</div></fieldset>
    <div class="fin">${neuve ? '<button type="button" class="b" data-a="fermer">Annuler</button>' : '<button type="button" class="b danger" data-a="supprime-liste">Supprimer la liste</button>'}<button type="submit" class="b plein">${neuve ? 'Créer la liste' : 'Enregistrer'}</button></div></form>`,
  async f => {
    const d = { titre: f.get('titre').trim(), occasion: f.get('occasion'), date: f.get('date') || '', papier: f.get('papier') || 'rayures' };
    if (!d.titre) return avis('Donne un nom à ta liste.');
    if (neuve) {
      const r = doc(collection(db, 'listes'));
      await setDoc(r, { ...d, surprise: f.get('surprise') === '1', proprio: S.u.uid, proprioNom: monNom(), code: hasard(), cree: serverTimestamp() });
      ferme();
      if (S.partage) { const p = S.partage; S.partage = null; location.hash = 'liste/' + r.id; return feuilleEnvie(null, r.id, p); }
      location.hash = 'liste/' + r.id;
    } else { await updateDoc(doc(db, 'listes', l.id), d); ferme(); avis('Liste enregistrée'); }
  });
}

const ligneLien = (l = {}) => `<div class="lien"><label>Lien du produit<input name="url" type="url" inputmode="url" value="${esc(l.url || '')}" placeholder="https://www.fnac.com/…"></label>
  <div class="deux"><small class="petit doux" data-info></small><label class="petit" style="width:7.5rem">Prix en €<input name="prix" inputmode="decimal" value="${l.prix != null ? String(l.prix).replace('.', ',') : ''}"></label></div></div>`;
function infoLien(bloc) {
  const u = nettoie($('[name=url]', bloc).value), m = u && marchand(u), i = $('[data-info]', bloc), p = $('[name=prix]', bloc).closest('label');
  p.hidden = !!m?.auto;
  i.textContent = !u ? 'Sans lien, tu peux noter un prix approximatif.' : m?.auto ? `${m.nom} : le prix sera suivi chaque jour, rien à saisir.` : m ? `${m.nom} ne permet pas le suivi automatique. Note le prix affiché sur leur site.` : 'Site non reconnu. Vérifie que le lien est bien le bon, et note le prix.';
}

function feuilleEnvie(e, idListe, pre) {
  const neuve = !e; e ||= { nom: pre?.nom || '', note: '', image: '', prio: 2, liens: pre?.url ? [{ url: pre.url }] : [{}] };
  const avant = e.liens || [];
  feuille(`<form><h2>${neuve ? 'Ajouter une envie' : 'Modifier l’envie'}</h2>
    <div class="formulaire" data-liens>${(avant.length ? avant : [{}]).map(ligneLien).join('')}</div>
    <button type="button" class="b" data-a="lien-plus">Comparer avec un autre magasin</button>
    <label>Nom<input name="nom" maxlength="160" value="${esc(e.nom)}" placeholder="Rempli tout seul si le site le permet"></label>
    <div class="champ">Chercher ce produit<small>Trouve-le sur un site, puis copie son lien ici.</small><div class="chercher">${MARCHANDS.filter(m => m.cherche).map(m => `<button type="button" class="b" data-a="cherche" data-d="${m.d}">${esc(m.nom)}</button>`).join('')}</div></div>
    <label>Précisions<small>Taille, couleur, modèle…</small><textarea name="note" maxlength="600">${esc(e.note)}</textarea></label>
    <fieldset class="choix"><legend>À quel point ?</legend>${[1, 2, 3].map(n => `<label><input type="radio" name="prio" value="${n}" ${e.prio === n ? 'checked' : ''}><span>${PRIO[n]}</span></label>`).join('')}</fieldset>
    <label>Photo<small>Facultatif : l’adresse web d’une image.</small><input name="image" type="url" maxlength="1000" value="${esc(e.image)}"></label>
    <div class="fin">${neuve ? '<button type="button" class="b" data-a="fermer">Annuler</button>' : `<button type="button" class="b danger" data-a="supprime-envie" data-id="${esc(e.id)}">Supprimer</button>`}<button type="submit" class="b plein">${neuve ? 'Ajouter' : 'Enregistrer'}</button></div></form>`,
  async f => {
    const liens = [], urls = f.getAll('url'), prix = f.getAll('prix');
    for (let i = 0; i < urls.length; i++) {
      const url = nettoie(urls[i]), n = parseFloat(prix[i].replace(/\s/g, '').replace(',', '.')), p = n > 0 && n < 1e6 ? Math.round(n * 100) / 100 : null;
      if (urls[i].trim() && !url) return avis('Ce lien n’est pas valable. Copie l’adresse complète de la page du produit.');
      if (!url && !p) continue;
      if (url && liens.some(l => l.url === url)) continue;
      const vieux = avant.find(l => (l.url || '') === url), l = {};
      if (url) { l.url = url; l.id = await empreinte(url); }
      if (p && !(url && marchand(url)?.auto)) { l.prix = p; l.date = vieux?.prix === p && vieux.date ? vieux.date : jour(); }
      liens.push(l);
    }
    const image = f.get('image').trim(), nom = f.get('nom').trim();
    if (!nom && !liens.some(l => l.url)) return avis('Écris un nom ou colle un lien.');
    const premier = liens.find(l => l.url);
    const d = { nom: nom || (premier && !marchand(premier.url)?.auto ? nomDepuisUrl(premier.url) : ''), note: f.get('note').trim(), image: /^https:\/\//.test(image) ? image : '', prio: +f.get('prio') || 2, liens: liens.slice(0, 5) };
    if (neuve) await addDoc(collection(db, 'listes', idListe, 'envies'), { ...d, cree: serverTimestamp() });
    else await updateDoc(doc(db, 'listes', idListe, 'envies', e.id), d);
    liens.forEach(suivre);
    ferme(); avis(neuve ? 'Envie ajoutée' : 'Envie enregistrée');
    if (neuve && route() !== idListe) location.hash = 'liste/' + idListe;
  });
  F.querySelectorAll('.lien').forEach(infoLien);
}
F.addEventListener('input', e => {
  if (e.target.name !== 'url') return;
  infoLien(e.target.closest('.lien'));
  const n = $('[name=nom]', F), u = nettoie(e.target.value);
  if (u && e.target.closest('.lien') === $('.lien', F) && (!n.value || n.dataset.devine === n.value) && !marchand(u)?.auto) n.value = n.dataset.devine = nomDepuisUrl(u);
});

function feuillePartage(p) {
  const l = [...S.miennes.values()].sort(parDate);
  if (!l.length) { S.partage = p; avis('Crée d’abord une liste pour y ranger ce produit.'); return feuilleListe(); }
  if (l.length === 1) return feuilleEnvie(null, l[0].id, p);
  S.partage = p;
  feuille(`<div class="formulaire"><h2>Dans quelle liste ?</h2>${l.map(x => `<button class="b" data-a="partage-vers" data-id="${esc(x.id)}">${esc(x.titre)}</button>`).join('')}</div>`);
}

async function partager(l) {
  const url = `${location.origin}${location.pathname}#rejoindre/${l.id}/${l.code}`;
  const d = { title: 'Envies', text: `Voici la liste « ${l.titre} » :`, url };
  if (navigator.share) { try { return await navigator.share(d); } catch (e) { if (e.name === 'AbortError') return; } }
  try { await navigator.clipboard.writeText(url); avis('Lien copié. Envoie-le à tes proches.'); }
  catch { feuille(`<div class="formulaire"><h2>Partager la liste</h2><label>Copie ce lien et envoie-le à tes proches<input readonly value="${esc(url)}"></label><button class="b" data-a="fermer">Fermer</button></div>`); }
}

function feuilleGens(l) {
  const mienne = l.proprio === S.u.uid;
  feuille(`<div class="formulaire"><h2>Qui voit cette liste</h2><ul class="gens">${S.ouverte.membres.map(m => `<li><span class="portrait">${portrait(m.nom, m.photo)}</span><span>${esc(m.nom)}</span>${mienne ? `<label><input type="checkbox" data-a="gere" data-id="${esc(m.id)}" ${m.gere ? 'checked' : ''}> Peut modifier</label><button class="b danger" data-a="retirer" data-id="${esc(m.id)}">Retirer</button>` : m.gere ? '<span class="petit doux">Peut modifier</span>' : ''}</li>`).join('')}</ul>
    ${mienne ? `<p class="petit doux">« Peut modifier » permet d’ajouter et de changer des envies, pratique à deux pour la liste d’un enfant. Retirer quelqu’un rend aussi l’ancien lien d’invitation inutilisable.</p>` : ''}<button class="b" data-a="fermer">Fermer</button></div>`);
}

function feuilleCourbe(e) {
  const r = resume(e), suivis = r.liens.filter(l => l.p.hist?.length > 1);
  feuille(`<div class="formulaire"><h2>Évolution du prix</h2>${suivis.map(l => {
    const h = l.p.hist, t0 = Date.parse(h[0][0]), t1 = Math.max(Date.now(), t0 + 1), v = h.map(x => x[1]), a = Math.min(...v), b = Math.max(...v), x = t => ((Date.parse(t) - t0) / (t1 - t0) * 300).toFixed(1), y = p => (6 + (b - p) / ((b - a) || 1) * 48).toFixed(1);
    return `<div><h3>${esc(l.m?.nom || '')}</h3><svg class="courbe" viewBox="0 0 300 60" preserveAspectRatio="none" role="img" aria-label="Prix entre ${eur(a)} et ${eur(b)}"><path d="M0 ${y(v[0])}${h.slice(1).map(p => `H${x(p[0])}V${y(p[1])}`).join('')}H300"/></svg><p class="petit doux">Depuis le ${jma(h[0][0])} : au plus bas ${eur(a)}, au plus haut ${eur(b)}, aujourd’hui ${eur(l.p.prix)}.</p></div>`; }).join('')}<button class="b" data-a="fermer">Fermer</button></div>`);
}

function feuilleCompte() {
  feuille(`<div class="formulaire"><h2>${esc(monNom())}</h2><p class="doux">${esc(S.u.email)}</p>
    <p class="petit">Tes listes sont visibles seulement par les personnes que tu invites. Les adresses des produits suivis, elles, sont publiques, mais sans aucun nom : personne ne peut savoir qui les souhaite.</p>
    <button class="b" data-a="deconnexion">Se déconnecter</button><button class="b danger" data-a="supprime-compte">Supprimer mon compte et mes listes</button><button class="b nu" data-a="fermer">Fermer</button></div>`);
}

async function effaceListe(id) {
  const [env, mem] = await Promise.all([getDocs(collection(db, 'listes', id, 'envies')), getDocs(collection(db, 'listes', id, 'membres'))]);
  const refs = [...env.docs.flatMap(d => [doc(db, 'listes', id, 'reservations', d.id), d.ref]), ...mem.docs.map(d => d.ref)];
  // Par petits lots : chaque suppression est vérifiée par les règles de la base
  for (let i = 0; i < refs.length; i += 8) { const b = writeBatch(db); refs.slice(i, i + 8).forEach(r => b.delete(r)); await b.commit(); }
  await deleteDoc(doc(db, 'listes', id));
}
async function quitte(id) {
  recentes.delete(id);
  const mes = Object.entries(S.moi.offres || {}).filter(([, o]) => o.liste === id).map(([k]) => k);
  for (const e of mes) await deleteDoc(doc(db, 'listes', id, 'reservations', e)).catch(() => {});
  await deleteDoc(doc(db, 'listes', id, 'membres', S.u.uid));
  await updateDoc(doc(db, 'users', S.u.uid), { listes: arrayRemove(id), ...Object.fromEntries(mes.map(e => ['offres.' + e, deleteField()])) });
}

/* ---------- Actions ---------- */
const ACTIONS = {
  connexion, fermer: ferme,
  compte: feuilleCompte,
  deconnexion: () => { ferme(); location.hash = ''; signOut(auth); },
  'supprime-compte': () => confirme('Supprimer ton compte ?', 'Tes listes, leurs envies et tes réservations chez tes proches seront effacées. Impossible de revenir en arrière.', 'Tout supprimer', async () => {
    await reauthenticateWithPopup(S.u, new GoogleAuthProvider());
    for (const id of [...S.miennes.keys()]) await effaceListe(id);
    for (const id of [...S.rejointes.keys()]) await quitte(id);
    await deleteDoc(doc(db, 'users', S.u.uid)); location.hash = ''; await deleteUser(S.u);
  }),
  'liste-neuve': () => feuilleListe(),
  reglages: () => feuilleListe(liste(route())),
  'supprime-liste': () => { const l = liste(route()); confirme('Supprimer la liste ?', `« ${esc(l.titre)} » et toutes ses envies disparaîtront, pour toi et pour tes proches.`, 'Supprimer la liste', async () => { location.hash = ''; await effaceListe(l.id); avis('Liste supprimée'); }); },
  quitter: () => { const l = liste(route()); confirme('Quitter cette liste ?', `Tu ne verras plus « ${esc(l.titre)} », et les cadeaux que tu y as réservés seront libérés.`, 'Quitter la liste', async () => { await quitte(l.id); location.hash = ''; }); },
  partager: () => partager(liste(route())),
  gens: () => feuilleGens(liste(route())),
  retirer: async b => {
    const l = liste(route()), lot = writeBatch(db);
    lot.delete(doc(db, 'listes', l.id, 'membres', b.dataset.id)); lot.update(doc(db, 'listes', l.id), { code: hasard() });
    await lot.commit(); ferme(); avis('Personne retirée de la liste');
  },
  'envie-neuve': () => feuilleEnvie(null, route()),
  envie: b => feuilleEnvie(S.ouverte.envies.find(e => e.id === b.dataset.id), route()),
  'supprime-envie': b => { const id = b.dataset.id, l = route(); confirme('Supprimer cette envie ?', 'Si quelqu’un l’avait déjà réservée, il en sera prévenu dans la liste.', 'Supprimer l’envie', () => deleteDoc(doc(db, 'listes', l, 'envies', id))); },
  'lien-plus': () => { const z = $('[data-liens]', F); if (z.children.length >= 5) return avis('Cinq magasins au maximum.'); z.insertAdjacentHTML('beforeend', ligneLien()); infoLien(z.lastElementChild); z.lastElementChild.querySelector('input').focus(); },
  cherche: b => { const n = $('[name=nom]', F).value.trim(); if (!n) { $('[name=nom]', F).focus(); return avis('Écris d’abord le nom du produit.'); } const m = MARCHANDS.find(x => x.d === b.dataset.d); open(m.cherche + encodeURIComponent(n), '_blank', 'noopener'); },
  'partage-vers': b => { const p = S.partage; S.partage = null; feuilleEnvie(null, b.dataset.id, p); },
  courbe: b => feuilleCourbe(S.ouverte.envies.find(e => e.id === b.dataset.id)),
  reserver: async b => {
    const l = liste(route()), e = S.ouverte.envies.find(x => x.id === b.dataset.id), r = resume(e); b.disabled = true;
    try {
      await setDoc(doc(db, 'listes', l.id, 'reservations', e.id), { par: S.u.uid, nom: prenom(), envie: r.nom.slice(0, 160), achete: false });
      await setDoc(doc(db, 'users', S.u.uid), { offres: { [e.id]: { liste: l.id, nom: r.nom, pour: l.proprio === S.u.uid ? l.titre : `${l.titre}, liste de ${l.proprioNom}`, prix: r.prix, achete: false } } }, { merge: true });
      avis('C’est noté, tu l’offres');
    } catch (x) { if (x.code === 'permission-denied') avis('Quelqu’un vient de le réserver.'); else rate(x); dessine(); }
  },
  lacher: async b => {
    await deleteDoc(doc(db, 'listes', route(), 'reservations', b.dataset.id));
    await updateDoc(doc(db, 'users', S.u.uid), { ['offres.' + b.dataset.id]: deleteField() }); avis('Réservation annulée');
  },
  achete: async b => {
    const o = S.moi.offres[b.dataset.id];
    await updateDoc(doc(db, 'users', S.u.uid), { [`offres.${b.dataset.id}.achete`]: !o.achete });
    updateDoc(doc(db, 'listes', o.liste, 'reservations', b.dataset.id), { achete: !o.achete }).catch(() => {});
  },
};
document.addEventListener('click', e => {
  const b = e.target.closest('button[data-a]'); if (!b) return;
  Promise.resolve(ACTIONS[b.dataset.a]?.(b)).catch(rate);
});
document.addEventListener('change', e => {
  const t = e.target;
  if (t.dataset.a === 'tri') { S.tri = t.value; dessine(); }
  if (t.dataset.a === 'gere') updateDoc(doc(db, 'listes', route(), 'membres', t.dataset.id), { gere: t.checked }).then(() => avis(t.checked ? 'Cette personne peut modifier la liste' : 'Cette personne ne peut plus modifier la liste'), x => { t.checked = !t.checked; rate(x); });
});

litAdresse(); dessine(); chargePrix();
setInterval(chargePrix, 30 * 6e4);
if ('serviceWorker' in navigator && !ESSAI) navigator.serviceWorker.register('sw.js').catch(() => {});

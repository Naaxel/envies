// Partagé entre le site et le robot des prix : marchands reconnus et nettoyage des liens.
export const PROJET = 'mes-envies-30e7d';

// auto : le marchand laisse lire ses fiches produit, le prix est donc suivi chaque jour.
// Les autres refusent les robots : on respecte leur choix, le prix se saisit à la main.
export const MARCHANDS = [
  { d: 'fnac.com', nom: 'Fnac', cherche: 'https://www.fnac.com/SearchResult/ResultList.aspx?Search=' },
  { d: 'darty.com', nom: 'Darty', cherche: 'https://www.darty.com/nav/recherche?text=' },
  { d: 'e.leclerc', nom: 'E.Leclerc', auto: true, cherche: 'https://www.e.leclerc/recherche?q=' },
  { d: 'boulanger.com', nom: 'Boulanger', cherche: 'https://www.boulanger.com/resultats?tr=' },
  { d: 'amazon.fr', nom: 'Amazon', cherche: 'https://www.amazon.fr/s?k=' },
  { d: 'amzn.eu', nom: 'Amazon' },
  { d: 'cdiscount.com', nom: 'Cdiscount', auto: true },
  { d: 'auchan.fr', nom: 'Auchan', auto: true, cherche: 'https://www.auchan.fr/recherche?text=' },
  { d: 'thomann.fr', nom: 'Thomann', auto: true, cherche: 'https://www.thomann.fr/search_dir.html?sw=' },
  { d: 'cultura.com', nom: 'Cultura', cherche: 'https://www.cultura.com/search/results?search_query=' },
  { d: 'ldlc.com', nom: 'LDLC', auto: true, cherche: 'https://www.ldlc.com/recherche/' },
  { d: 'natureetdecouvertes.com', nom: 'Nature & Découvertes', auto: true },
  { d: 'king-jouet.com', nom: 'King Jouet', auto: true },
  { d: 'joueclub.fr', nom: 'JouéClub', auto: true },
  { d: 'lagranderecre.fr', nom: 'La Grande Récré', auto: true },
  { d: 'woodbrass.com', nom: 'Woodbrass', auto: true },
  { d: 'sonovente.com', nom: 'Sonovente', auto: true },
  { d: 'ikea.com', nom: 'IKEA', auto: true },
  { d: 'rueducommerce.fr', nom: 'Rue du Commerce', auto: true },
  { d: 'materiel.net', nom: 'Materiel.net', auto: true },
  { d: 'backmarket.fr', nom: 'Back Market', auto: true },
  { d: 'electrodepot.fr', nom: 'Electro Dépôt', auto: true },
  { d: 'castorama.fr', nom: 'Castorama', auto: true },
  { d: 'aubert.com', nom: 'Aubert', auto: true },
  { d: 'philibertnet.com', nom: 'Philibert', auto: true },
  { d: 'lego.com', nom: 'LEGO' },
  { d: 'decathlon.fr', nom: 'Decathlon' },
  { d: 'smythstoys.com', nom: 'Smyths Toys' },
  { d: 'sephora.fr', nom: 'Sephora' },
  { d: 'leroymerlin.fr', nom: 'Leroy Merlin' },
  { d: 'maisonsdumonde.com', nom: 'Maisons du Monde' },
  { d: 'vertbaudet.fr', nom: 'Vertbaudet' },
  { d: 'zalando.fr', nom: 'Zalando' },
  { d: 'micromania.fr', nom: 'Micromania' },
];

export function marchand(url) {
  let h; try { h = new URL(url).hostname; } catch { return null; }
  return MARCHANDS.find(m => h === m.d || h.endsWith('.' + m.d)) || null;
}

// Garde le lien du produit sans les marqueurs publicitaires. Renvoie '' si ce n'est pas un lien https.
export function nettoie(texte) {
  const brut = String(texte || '').match(/https?:\/\/[^\s<>"']+/i)?.[0];
  if (!brut) return '';
  let u; try { u = new URL(brut); } catch { return ''; }
  if (u.username || u.password || !u.hostname.includes('.')) return '';
  u.protocol = 'https:'; u.hash = '';
  for (const k of [...u.searchParams.keys()])
    if (/^(utm_|at_|mtm_|pk_|awc|gclid|gad_|gbraid|wbraid|fbclid|msclkid|dclid|xtor|cm_|ref_?$|ref_|tag$|psc$|pd_rd|pf_rd|qid$|sr$|keywords$|crid$|sprefix$|dib|th$|smid$|origin$|partnerid|esl-k)/i.test(k)) u.searchParams.delete(k);
  return u.href.length <= 600 ? u.href : '';
}

export async function empreinte(url) {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(url));
  return [...new Uint8Array(b)].slice(0, 12).map(x => x.toString(16).padStart(2, '0')).join('');
}

// Devine un nom lisible dans l'adresse (« Casque-audio-Sony » → « Casque audio Sony »)
export function nomDepuisUrl(url) {
  try {
    const bouts = new URL(url).pathname.split('/').map(s => decodeURIComponent(s).replace(/\.(html?|aspx)$/i, '').replace(/[-_+]+/g, ' ').trim());
    const b = bouts.filter(s => (s.match(/[a-zà-ÿ]{3,}/gi) || []).length >= 2).sort((a, c) => c.length - a.length)[0];
    return b ? (b[0].toUpperCase() + b.slice(1)).slice(0, 120) : '';
  } catch { return ''; }
}

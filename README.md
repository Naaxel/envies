# Envies

Listes de souhaits à partager avec ses proches : https://naaxel.github.io/envies/

- **Site** : fichiers statiques servis par GitHub Pages (`index.html`, `app.js`, `style.css`).
- **Comptes et listes** : Firebase (`mes-envies-30e7d`), connexion Google, base en Europe. Les droits d'accès sont dans `firestore.rules`. Après une modification, les publier dans la console Firebase (Firestore > Règles).
- **Prix** : `.github/workflows/prix.yml` passe toutes les heures. Il lit les nouveaux produits et relit les autres une fois par jour, puis publie `prix.json` sur la branche `prix`.
- **Marchands** : la liste est dans `commun.js`. `auto: true` signifie que le site accepte la lecture de ses fiches. Les autres refusent les robots : leur prix se saisit à la main.

La collection `produits` (adresses des produits suivis) et `prix.json` sont publics, sans aucun lien avec une personne ou une liste.

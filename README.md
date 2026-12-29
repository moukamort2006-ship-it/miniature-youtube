# MiniaTube — Téléchargeur de miniatures YouTube

Site web simple, rapide, mobile-first et sans clé API pour afficher et télécharger les miniatures officielles d'une vidéo YouTube (`1280×720`, `640×480`, `480×360`, `320×180`).

## Fichiers du projet

- `index.html` : structure de la page en français (barre de lien, aperçu, qualités, comment ça marche, FAQ, pied de page).
- `styles.css` : design moderne mobile-first avec accent rouge et animations fluides.
- `extract.js` : extraction et validation des identifiants YouTube (`watch?v=`, `youtu.be/`, `/shorts/`, `/live/`, `/embed/`).
- `script.js` : détection réelle des qualités disponibles (filtre l'image grise 120×90), sélection et téléchargement.
- `api/download.js` : fonction serveur Vercel limitée uniquement à `https://img.youtube.com/vi/<ID>/<qualite>.jpg`.
- `vercel.json` : configuration et en-têtes de sécurité Vercel.
- `favicon.svg` : icône du site.
- `test/verify.js` : script de tests automatisés.

## Lancer les tests localement

```bash
node test/verify.js
```

## Mettre le site en ligne gratuitement sur Vercel (pas à pas)

1. Créez un compte gratuit sur [github.com](https://github.com) puis un compte gratuit sur [vercel.com](https://vercel.com) (vous pouvez vous connecter avec GitHub).
2. Sur GitHub, créez un nouveau dépôt (ex. `miniature-youtube`) et importez tous les fichiers du dossier (en gardant le sous-dossier `api/` avec `download.js`).
3. Sur Vercel, cliquez sur **Add New… → Project**, sélectionnez votre dépôt GitHub et cliquez sur **Import**.
4. Laissez tous les réglages par défaut (aucune variable d'environnement, aucune commande de build nécessaire) puis cliquez sur **Deploy**.
5. Après quelques secondes, Vercel vous donne votre lien public `https://votre-projet.vercel.app`. Le bouton **Télécharger** fonctionne alors automatiquement via `/api/download`.

## Mention légale

Ce site n'est ni affilié, ni sponsorisé, ni approuvé par YouTube ou Google. Toutes les miniatures appartiennent à leurs créateurs et ayants droit respectifs.

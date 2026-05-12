# Guide de Déploiement Cloud Run 🚀

Pour que votre application fonctionne sur Cloud Run, voici les points clés à vérifier :

## 1. Scripts de démarrage
Dans votre fichier `package.json`, vous devez avoir ces scripts :
- `"build": "vite build"` : Pour compiler l'interface (React).
- `"start": "node server.ts"` : Pour lancer le serveur Express qui sert l'application.

## 2. Configuration du Serveur (server.ts)
Le serveur doit écouter sur le port **3000** et l'adresse **0.0.0.0**.
Votre fichier `server.ts` est déjà configuré correctement :
```typescript
const PORT = 3000;
app.listen(PORT, "0.0.0.0", () => { ... });
```

## 3. Variables d'Environnement
Si votre application utilise Firebase ou d'autres services, assurez-vous de configurer les variables d'environnement dans la console Cloud Run :
- `NODE_ENV=production`
- Toute autre clé API nécessaire.

## 4. Étapes de Déploiement dans AI Studio
1. Cliquez sur le bouton **"Deploy"** (Déployer) en haut à droite de l'interface AI Studio.
2. Choisissez **Cloud Run**.
3. Suivez les instructions pour lier votre compte Google Cloud.
4. AI Studio s'occupera de créer le conteneur et de le déployer.

## 5. Coûts
Cloud Run a un **"Free Tier"** (niveau gratuit) généreux. Tant que votre trafic est faible, cela devrait coûter **0 euro**.
- Les premières 180 000 vCPU-secondes par mois sont gratuites.
- Les premières 360 000 Gio-secondes par mois sont gratuites.
- Les premiers 2 millions de requêtes par mois sont gratuites.

Si vous avez des erreurs lors du build, vérifiez les "Logs" dans la console Cloud Run.

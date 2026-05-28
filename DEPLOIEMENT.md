# 🚀 Guide de Déploiement — Magnet Technology CRM
## Hébergement CyberPanel (Ubuntu 24.04)

---

## 📋 Prérequis

- Serveur VPS avec CyberPanel installé
- Domaine configuré (ex: `smt.magnet-techci.com`)
- Accès SSH en `root`
- Compte Firebase (projet existant)
- Compte GitHub avec le repo `Magnet-tech`

---

## ÉTAPE 1 — Créer le site dans CyberPanel

1. Connectez-vous à CyberPanel : `https://VOTRE_IP:8090`
2. **Websites → Create Website**
3. Remplissez :
   - **Package** : Default
   - **Owner** : admin
   - **Domain Name** : `smt.magnet-techci.com`
   - **PHP** : 8.1 (peu importe, Next.js n'utilise pas PHP)
4. Cliquez **Create Website**

---

## ÉTAPE 2 — Installer Node.js sur le serveur

Connectez-vous en SSH :
```bash
ssh root@VOTRE_IP
```

Installez Node.js 20 LTS :
```bash
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
apt-get install -y nodejs
```

Vérifiez :
```bash
node --version   # v20.x.x
npm --version    # 10.x.x
```

Installez PM2 (gestionnaire de processus) :
```bash
npm install -g pm2
```

---

## ÉTAPE 3 — Configurer SSH pour GitHub

```bash
ssh-keygen -t rsa -b 4096
# Appuyez 3 fois sur Entrée

cat ~/.ssh/id_rsa.pub
```

Copiez la clé et ajoutez-la sur :
**GitHub → Settings → SSH and GPG keys → New SSH key**

Testez :
```bash
ssh -T git@github.com
# Doit afficher : Hi jcherche225-debug! You've successfully authenticated
```

---

## ÉTAPE 4 — Cloner le projet

```bash
# Vider le dossier public_html
rm -rf /home/smt.magnet-techci.com/public_html/*
rm -rf /home/smt.magnet-techci.com/public_html/.*  2>/dev/null || true

# Cloner le repo
git clone git@github.com:jcherche225-debug/Magnet-tech.git /home/smt.magnet-techci.com/public_html

# Aller dans le dossier
cd /home/smt.magnet-techci.com/public_html
```

---

## ÉTAPE 5 — Configurer les variables d'environnement

```bash
cd /home/smt.magnet-techci.com/public_html
cp .env.local.example .env.local
nano .env.local
```

Remplissez TOUTES les valeurs :

```env
NEXT_PUBLIC_APP_URL=https://smt.magnet-techci.com

NEXT_PUBLIC_FIREBASE_API_KEY=AIzaSy...
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=votre-projet.firebaseapp.com
NEXT_PUBLIC_FIREBASE_PROJECT_ID=votre-projet
NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET=votre-projet.appspot.com
NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=123456789
NEXT_PUBLIC_FIREBASE_APP_ID=1:123456789:web:abc123

FIREBASE_ADMIN_PROJECT_ID=votre-projet
FIREBASE_ADMIN_CLIENT_EMAIL=firebase-adminsdk@votre-projet.iam.gserviceaccount.com
FIREBASE_ADMIN_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\nVOTRE_CLÉ\n-----END PRIVATE KEY-----\n"

CRON_SECRET=votre_secret_ici
NODE_ENV=production
```

Sauvegardez : `CTRL+X` → `Y` → `Entrée`

---

## ÉTAPE 6 — Installer les dépendances et builder

```bash
cd /home/smt.magnet-techci.com/public_html

# Installer les dépendances
npm install

# Builder le projet
npm run build
```

> ⏳ Le build prend 2-5 minutes. Normal.

---

## ÉTAPE 7 — Lancer l'application avec PM2

```bash
cd /home/smt.magnet-techci.com/public_html

# Démarrer l'application
pm2 start npm --name "magnet-crm" -- start

# Vérifier que ça tourne
pm2 status

# Voir les logs
pm2 logs magnet-crm

# Démarrage automatique au reboot
pm2 startup
pm2 save
```

> Par défaut Next.js tourne sur le **port 3000**

---

## ÉTAPE 8 — Configurer le Reverse Proxy dans CyberPanel

Dans CyberPanel :
1. **Websites → List Websites → smt.magnet-techci.com**
2. Cliquez **Manage**
3. **Rewrite Rules** (ou **Proxy Settings**)
4. Ajoutez une règle proxy vers `http://127.0.0.1:3000`

**OU** via SSH, créez un fichier de config LiteSpeed :

```bash
nano /usr/local/lsws/conf/vhosts/smt.magnet-techci.com/vhconf.conf
```

Ajoutez :
```
extprocessor node_app {
  type                    proxy
  address                 127.0.0.1:3000
  maxConns                100
  initTimeout             60
  retryTimeout            0
  respBuffer              0
}

context / {
  type                    proxy
  handler                 node_app
  addDefaultCharset       off
}
```

Puis redémarrez LiteSpeed :
```bash
/usr/local/lsws/bin/lswsctrl restart
```

---

## ÉTAPE 9 — Configurer le SSL (HTTPS)

Dans CyberPanel :
1. **SSL → Manage SSL**
2. Sélectionnez votre domaine `smt.magnet-techci.com`
3. Cliquez **Issue SSL** (Let's Encrypt gratuit)
4. Attendez 1-2 minutes

---

## ÉTAPE 10 — Configurer Firebase

### Domaines autorisés
Dans **Firebase Console → Authentication → Settings → Authorized domains** :
Ajoutez : `smt.magnet-techci.com`

### Règles Firestore
Dans **Firebase Console → Firestore → Rules** :
Copiez-collez le contenu de `firestore.rules`

### Règles Storage
Dans **Firebase Console → Storage → Rules** :
Copiez-collez le contenu de `storage.rules`

---

## ÉTAPE 11 — Vérifications finales

```bash
# L'app tourne ?
pm2 status

# Logs d'erreurs ?
pm2 logs magnet-crm --lines 50

# Port 3000 ouvert ?
netstat -tlnp | grep 3000

# Test direct
curl http://localhost:3000
```

Vérifiez dans le navigateur : `https://smt.magnet-techci.com`

---

## 🔄 Mise à jour du site (déploiement futur)

```bash
cd /home/smt.magnet-techci.com/public_html

# Récupérer les nouvelles modifications
git pull origin main

# Réinstaller si nouvelles dépendances
npm install

# Rebuilder
npm run build

# Redémarrer l'app
pm2 restart magnet-crm
```

---

## 🆘 Commandes utiles PM2

```bash
pm2 status              # État des processus
pm2 logs magnet-crm     # Voir les logs en temps réel
pm2 restart magnet-crm  # Redémarrer
pm2 stop magnet-crm     # Arrêter
pm2 delete magnet-crm   # Supprimer
```

---

## ⚠️ Problèmes fréquents

| Problème | Solution |
|---|---|
| Port 3000 déjà utilisé | `pm2 delete all && pm2 start npm --name "magnet-crm" -- start -- -p 3001` |
| Build échoue | Vérifiez `.env.local` — toutes les variables doivent être remplies |
| Page blanche | Vérifiez `pm2 logs magnet-crm` pour les erreurs |
| Firebase erreur 401 | Vérifiez `FIREBASE_ADMIN_PRIVATE_KEY` — les `\n` doivent être présents |
| SSL ne fonctionne pas | Le domaine DNS doit pointer vers l'IP du serveur avant d'émettre le SSL |

---

## 📞 Support

- Firebase Console : https://console.firebase.google.com
- CyberPanel Docs : https://cyberpanel.net/docs
- PM2 Docs : https://pm2.keymetrics.io/docs

# AgencyHub — Plateforme de gestion d'agence

Plateforme centralisée pour agences de communication : tâches, calendriers éditoriaux/production, bloc-note collaboratif temps réel, gestion d'équipe et système d'alarmes.

## Fonctionnalités

- **Tableau de bord** — Vue globale des tâches, statistiques, publications à venir
- **Gestion des tâches** — Kanban + liste, priorités, assignation, deadlines, alarmes
- **Calendrier global** — Captations, livraisons, publications, réunions (FullCalendar)
- **Bloc-note collaboratif** — Temps réel (Supabase Realtime), détection auto de tâches/deadlines dans les notes
- **Clients** — Calendrier éditorial et de production par client (images, vidéos, carrousels, stories, reels...)
- **Équipe** — Annuaire des membres
- **Notifications/Alarmes** — Alertes automatiques pour tâches en retard et livraisons imminentes
- **Admin (CEO)** — Création de comptes, changement de rôles, activation/désactivation

## Niveaux d'accès

| Rôle | Droits |
|------|--------|
| **CEO** | Accès total + administration (créer/désactiver des comptes) |
| **Manager** | Toutes les fonctionnalités sauf admin |
| **Employé** | Voir tout, modifier uniquement ses propres tâches |

---

## Déploiement — Guide pas à pas (Firebase)

### Étape 1 : Créer un projet Firebase

1. Allez sur [console.firebase.google.com](https://console.firebase.google.com) (compte Google gratuit)
2. Cliquez **Ajouter un projet** → donnez un nom → désactivez Google Analytics (facultatif)
3. Dans le menu gauche, activez ces services :
   - **Authentication** → Connexion par email/mot de passe → Activer
   - **Firestore Database** → Créer une base de données → Mode production → Choisissez une région proche (europe-west1)

### Étape 2 : Récupérer les clés client (publiques)

1. Roues dentées ⚙️ → **Paramètres du projet** → onglet **Vos applications**
2. Cliquez l'icône `</>` (Web) → donnez un nom → **Enregistrer l'application**
3. Copiez les valeurs `firebaseConfig` affichées

### Étape 3 : Récupérer les clés Admin (secrètes)

1. Toujours dans **Paramètres du projet** → onglet **Comptes de service**
2. Cliquez **Générer une nouvelle clé privée** → téléchargez le fichier JSON
3. Dans ce fichier, récupérez `project_id`, `client_email`, `private_key`

### Étape 4 : Configurer les variables d'environnement

```bash
cp .env.local.example .env.local
```

Remplissez `.env.local` avec vos vraies valeurs (voir `.env.local.example` pour le détail).

### Étape 5 : Créer le premier compte CEO

Lancez l'application en dev, puis via l'API (curl ou Postman) :

```bash
npm run dev

# Dans un autre terminal :
curl -X POST http://localhost:3000/api/admin/create-user \
  -H "Content-Type: application/json" \
  -d '{"email":"ceo@agence.com","full_name":"Votre Nom","role":"ceo","password":"MotDePasseTemp123!"}'
```

Puis connectez-vous sur [http://localhost:3000/auth/login](http://localhost:3000/auth/login).

### Étape 6 : Configurer les règles Firestore

Dans Firebase Console → **Firestore** → **Règles** → collez :

```
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    // Users: lecture par tous les auth, écriture admin via SDK serveur
    match /users/{userId} {
      allow read: if request.auth != null;
      allow write: if request.auth != null && request.auth.uid == userId;
    }
    // Tout le reste : accès complet aux utilisateurs connectés
    match /{document=**} {
      allow read, write: if request.auth != null;
    }
  }
}
```

### Étape 7 : Déployer sur Vercel (gratuit)

```bash
npx vercel
```

Ajoutez toutes les variables d'environnement dans **Vercel > Settings > Environment Variables**.

Le `vercel.json` active le **CRON quotidien à 8h** pour :
- Détecter les tâches en retard → alarmes automatiques
- Rappeler les livraisons du lendemain

---

## Utilisation du bloc-note intelligent

Lors d'une réunion, tapez des notes normalement. Pour créer automatiquement une tâche avec deadline dans le calendrier, utilisez l'un de ces formats :

```
- Refaire la maquette logo : 15/06/2025
- Envoyer devis client : 20/06/2025
• Réunion de validation - 25/06/2025
[ACTION] Brief photographe : 10/06/2025
```

AgencyHub détecte automatiquement ces lignes et propose de les convertir en tâches + événements calendrier en 1 clic.

---

## Stack technique

- **Next.js 16** (App Router)
- **Firebase** (Auth + Firestore + Realtime avec `onSnapshot`)
- **Firebase Admin SDK** (création d'utilisateurs côté serveur)
- **Tailwind CSS** + Radix UI
- **FullCalendar** (vues calendrier)
- **Zustand** (état global)
- **Sonner** (notifications toast)

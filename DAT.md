# Document d’Architecture Technique (DAT)

## Projet : Monetix  

---

## 1. Objectif du document

Ce document décrit l’architecture technique du projet **Monetix**, un jeu de stratégie économique en temps réel. Il détaille les choix technologiques, les composants logiciels, les problèmes rencontrés et les perspectives d’évolution. 
Le projet repose actuellement sur une base **SQLite** en local, avec un test de migration vers **Supabase** (PostgreSQL). (explication dévelopée dans le README.md)

---

## 2. Architecture fonctionnelle

### Description générale

- Le joueur crée un empire industriel en achetant usines, entrepôts.
- Il doit adapter sa production à la demande du marché.
- Le système suit en temps réel les bénéfices, stocks et demandes via WebSocket.
- Un administrateur peut ajouter ou supprimer des produits et gérer les utilisateurs.

---

## 3. Architecture technique


| Composant        | Technologie            |
|------------------|------------------------|
| Backend          | Deno                   |
| Base de données  | SQLite                 |
| Frontend         | HTML, CSS, JavaScript |
| Temps réel       | WebSocket              |
| Authentification | Cookie HttpOnly        |



---

## 4. Composants logiciels

### Frontend (Client Web)

- Langages : HTML, CSS, JavaScript
- Rôle : Interface utilisateur, affichage temps réel, interaction
- Fonctionnalités :
  - Affichage des usines, entrepôts, produits, profits
  - Actions utilisateur (acheter, produire, vendre)
  - WebSocket pour updates en temps réel

### Backend (Deno)

- Langage : TypeScript (via Deno)
- Rôle : Serveur applicatif + gestion des connexions WebSocket
- Fonctionnalités :
  - Authentification via cookie sécurisé
  - API REST pour création d’utilisateur, ajout de produit
  - Calculs liés à l’économie (production, profit)
  - Broadcast des changements via WebSocket

### Base de données

#### En local :
- **SQLite**
- Simple, rapide, adaptée aux tests en solo

#### En test :
- **Supabase** (PostgreSQL)


- Tables :
  - `users`
  - `user_tokens`
  - `products`
  - `user_products`
  - `factories`
  - `storage`

---

## 5. Communication et synchronisation

- **WebSocket** : utilisée pour la logique temps réel (profit, demande, stock).
- Chaque client reçoit les mises à jour en direct.

---

## 6. Sécurité

- Authentification par cookie `HttpOnly` sécurisé
- Pas d’interface admin publique
- Données sensibles non exposées côté client

---

## 7. Déploiement

### Déploiement local

- Fonctionnel en local avec Deno + SQLite
- WebSocket stable

### Déploiement en ligne

- Tentative via **Deno Deploy**
- Base : Supabase PostgreSQL
- Problèmes :
  - Connexions WebSocket instables
  - Action "achat entrepôt" provoque l’arrêt du flux temps réel



---

## 8. Évolutions envisagées

- Marché influencé par les autres joueurs
- Missions / objectifs pour guider la progression
- Événements aléatoires (crises, booms, pénuries)

---

## 10. Annexes

- Lien version déployée : [Lien vers le projet déployé](https://monetix-front.deno.dev/register.html)

---

## 11. Conclusion

Le projet **Monetix** propose une architecture cohérente pour un jeu de gestion en temps réel.  
Il fonctionne bien en local, mais le passage à une architecture cloud présente des défis, notamment au niveau de la **gestion du temps réel et du déploiement**.

---



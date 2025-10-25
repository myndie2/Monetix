//-------------------------------------------------------------------------------------
//                                  GAME
//-------------------------------------------------------------------------------------


// Vérifie que l'utilisateur est authentifié avant d'accéder au jeu
fetch("http://localhost:3003/game-check", {
    method: "GET",
    credentials: "include"
})
.then(res => {
    if (!res.ok) {
        console.warn("Token invalide ou manquant");
        window.location.href = "login.html";
    }
})
.catch(() => {
    window.location.href = "login.html";
});



// Fonction pour se déconnecter
function logout() {
    fetch("http://localhost:3003/logout", {
        method: "GET",
        credentials: "include"
    }).then(() => {
        window.location.href = "login.html";
    });
}


// Établit la connexion WebSocket au serveur de jeu
const socket = new WebSocket("ws://localhost:3003/game");

// Confirme la connexion WebSocket établie
socket.addEventListener("open", () => {
    console.log("Connecté au serveur de jeu");
});


// Fonction utilitaire pour arrondir les valeurs ou afficher 0 si invalide
const safe = (val, digits = 2) => isNaN(val) || val === undefined ? "0" : Number(val).toFixed(digits);


// Écoute les messages du serveur via WebSocket
socket.addEventListener("message", (event) => {
    const data = JSON.parse(event.data);

    if (data.type === "tickProfit") updateTickUI(data);
    if (data.type === "updateProduct") updateProductUI(data);
    if (data.type === "updateUserData") document.getElementById("money").textContent = safe(data.money, 2);
    if (["updateProduct", "productUnlocked"].includes(data.type)) disableUnlockButton(data.productId);
    if (data.type === "leaderboardUpdate") updateLeaderboard(data.leaderboard);
    if (["unlockProduct", "factoryBought", "sellFactory", "buyStorage", "sellStorage", "error"].includes(data.type)) alert(data.message);
});

// Fonction générique pour envoyer une action de jeu avec l’ID du produit ciblé
function sendAction(type, event) {
    const productId = event.target.closest(".product").querySelector("button").id;
    socket.send(JSON.stringify({ type, productId }));
}


// Fonctions spécifiques déclenchées par les boutons d'action
function unlockProduct(event)   { sendAction("unlockProduct", event); }
function buyFactory(event)     { sendAction("buyFactory", event); }
function sellFactory(event)    { sendAction("sellFactory", event); }
function buyStorage(event)     { sendAction("buyStorage", event); }
function sellStorage(event)    { sendAction("sellStorage", event); }



// Affiche le classement des joueurs dans la section leaderboard
function updateLeaderboard(leaderboard) {
    const ul = document.getElementById("leaderboard");
    ul.innerHTML = "";
    leaderboard.forEach((entry, index) => {
        const li = document.createElement("li");
        li.textContent = `${index + 1}. ${entry.name} — ${safe(entry.money)} €`;
        ul.appendChild(li);
    });
}

// Met à jour uniquement les données dynamiques (demande, profit, argent) d’un produit
function updateTickUI(data) {
    const container = document.getElementById(`product-${data.productId}`);
    if (!container) return;
    container.querySelector(".demande").textContent = safe(data.demande, 3);
    container.querySelector(".profit").textContent = safe(data.profit, 2);
    document.getElementById("money").textContent = safe(data.money, 2);
}

// Met à jour toutes les informations d’un produit (quantités, demande, profit)
function updateProductUI(data) {
    const container = document.getElementById(`product-${data.productId}`);
    if (!container) return;
    container.querySelector(".factories").textContent = data.factories ?? "0";
    container.querySelector(".storage").textContent = data.storage ?? "0";
    container.querySelector(".demande").textContent = safe(data.demande, 3);
    container.querySelector(".profit").textContent = safe(data.profit, 2);
    document.getElementById("money").textContent = safe(data.money, 2);
}

// Désactive le bouton de déverrouillage d’un produit une fois débloqué
function disableUnlockButton(productId) {
    const btn = document.getElementById(productId);
    if (btn && !btn.classList.contains("disabled-button")) {
        btn.classList.add("disabled-button");
        btn.textContent += " ✅";
    }
}



// Charge la liste des produits depuis le backend et les insère dans le DOM
fetch("http://localhost:3003/products", {
    method: "GET",
    credentials: "include"
})
.then(res => res.json())
.then(products => {
    const container = document.querySelector(".products-container");
    const template = document.getElementById("product-template").innerHTML;
    container.innerHTML = "";
    products.forEach(p => {
        const html = template
            .replace(/__ID__/g, p.id)
            .replace(/__NAME__/g, p.name)
            .replace(/__BASE__/g, p.base_price)
            .replace(/__FPRICE__/g, p.factory_price)
            .replace(/__FSELL__/g, p.factory_sell_price)
            .replace(/__SPRICE__/g, p.storage_price)
            .replace(/__SSELL__/g, p.storage_sell_price);
        const wrapper = document.createElement("div");
        wrapper.innerHTML = html;
        container.appendChild(wrapper.firstElementChild);
    });
})
.then(() => {
    fetch("http://localhost:3003/unlocked-products", {
        credentials: "include"
    })
    .then(res => res.json())
    .then(unlockedIds => {
        unlockedIds.forEach(id => {
            disableUnlockButton(id);
            socket.send(JSON.stringify({ type: "updateRequest", productId: id }));
        });
    });
})
.catch(err => console.error("Erreur lors du chargement des produits :", err));
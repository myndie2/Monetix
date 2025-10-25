//-------------------------------------------------------------------------------------
//                                     ADMIN
//-------------------------------------------------------------------------------------


// Vérifie que l'utilisateur est bien authentifié avant d'accéder à la page d'administration
fetch("http://localhost:3003/admin-check", {
    method: "GET",
    credentials: "include"
})
.then(res => {
    if (!res.ok) {
        console.warn("Token invalide ou manquant");
        window.location.href = "login.html";
    } else {
        loadUsers();
        loadProducts();
    }
})
.catch(() => {
    window.location.href = "login.html";
});



// Fonction de déconnexion : supprime le cookie côté serveur et redirige vers login
function logout() {
    fetch("http://localhost:3003/logout", {
        method: "GET",
        credentials: "include"
    }).then(() => {
        window.location.href = "login.html";
    });
}


// Envoie un produit à ajouter au backend via une requête POST
async function addProduct() {
    const name = document.getElementById('productName').value;
    const base_price = parseFloat(document.getElementById('productBasePrice').value);
    const factory_price = parseFloat(document.getElementById('productFactoryPrice').value);
    const factory_sell_price = parseFloat(document.getElementById('productFactorySellPrice').value);
    const storage_price = parseFloat(document.getElementById('productStoragePrice').value);
    const storage_sell_price = parseFloat(document.getElementById('productStorageSellPrice').value);
    const unitPrice = parseFloat(document.getElementById('unitPrice').value);
    const coeff_tick = parseFloat(document.getElementById('coeff_tick').value);
    const coeff_demand = parseFloat(document.getElementById('coeff_demand').value);
    const tick_min = parseFloat(document.getElementById('tick_min').value);
    const tick_base = parseFloat(document.getElementById('tick_base').value);


    fetch('http://localhost:3003/admin/products', {
        method: 'POST',
        mode: 'cors',
        contentType: 'application/json', 
        body: JSON.stringify({ 
            name,
            base_price,
            factory_price,
            factory_sell_price,
            storage_price,
            storage_sell_price,
            unitPrice,
            coeff_tick,
            coeff_demand,
            tick_min,
            tick_base}),
        credentials: 'include'
    })
    .then(response => {
        if (response.ok) {
            return response.json();
        } else {
            throw new Error('Erreur lors de l\'ajout du produit');
        }
    })
    .then(data => {
        alert(data.message || data.error);
    })
    .catch(error => {
        alert('Erreur: ' + error.message);
    });
}






// Charge la liste des utilisateurs depuis le backend et les insère dans le tableau
function loadUsers() {
  fetch("http://localhost:3003/admin/users", {
      method: "GET",
      credentials: "include"
  })
  .then(res => res.json())
  .then(users => {
      const tbody = document.getElementById("userTableBody");
      tbody.innerHTML = "";
      users.forEach(user => {
          const tr = document.createElement("tr");
          tr.innerHTML = `
              <td>${user.username}</td>
              <td>${user.age}</td>
              <td>${user.role}</td>
              <td>
                  <button onclick="deleteUser(${user.id})">🗑️</button>
                  <button onclick="toggleRole(${user.id}, '${user.role}')">🔄</button>
              </td>`;
          tbody.appendChild(tr);
      });
  });
}


// Supprime un utilisateur via son ID
function deleteUser(id) {
  fetch(`http://localhost:3003/admin/users/${id}`, {
    method: "DELETE",
    credentials: "include"
  })
    .then(res => res.json())
    .then(() => loadUsers())
    .catch(err => alert("Erreur : " + err.message));
}


// Change le rôle d’un utilisateur (admin <-> user)
function toggleRole(id, currentRole) {
const newRole = currentRole === "admin" ? "user" : "admin";
fetch(`http://localhost:3003/admin/users/${id}/role`, {
    method: "PUT",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action: "updateRole", id, role: newRole })
})
    .then(res => res.json())
    .then(() => loadUsers())
    .catch(err => alert("Erreur : " + err.message));
}


// Charge la liste des produits et les insère dans le tableau HTML
function loadProducts() {
  fetch("http://localhost:3003/admin/products", {
      method: "GET",
      credentials: "include"
  })
  .then(res => res.json())
  .then(products => {
      const tbody = document.getElementById("productTableBody");
      tbody.innerHTML = "";

      if (!Array.isArray(products)) {
          alert("Erreur : produits reçus invalides");
          return;
      }

      products.forEach(p => {
          const tr = document.createElement("tr");
          tr.innerHTML = `
              <td>${p.name}</td>
              <td>${p.base_price} €</td>
              <td>${p.factory_price} / ${p.factory_sell_price}</td>
              <td>${p.storage_price} / ${p.storage_sell_price}</td>
              <td>${p.unitPrice}</td>
              <td><button onclick="deleteProduct(${p.id})">🗑️ Supprimer</button></td>
          `;
          tbody.appendChild(tr);
      });
  });
}

// Supprime un produit via son ID après confirmation
function deleteProduct(id) {
  if (!confirm("Confirmer la suppression de ce produit ?")) return;

  fetch(`http://localhost:3003/admin/products/${id}`, {
      method: "DELETE",
      credentials: "include"
  })
  .then(res => res.json())
  .then(() => loadProducts())
  .catch(err => alert("Erreur : " + err.message));
}

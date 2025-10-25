//-------------------------------------------------------------------------------------
//                                   LOGIN
//-------------------------------------------------------------------------------------


async function fetchLogin(isAdmin = false) {
    const usernameId = isAdmin ? "adminUsername" : "username";
    const passwordId = isAdmin ? "adminPassword" : "password";

    const username = document.getElementById(usernameId).value;
    const password = document.getElementById(passwordId).value;

    fetch("http://localhost:3003/login", {
        method: "POST",
        mode: 'cors',
        contentType: 'application/json', 
        body: JSON.stringify({ username, password }),
        credentials: 'include',
    })
    .then(response => {
        if (!response.ok) {
            throw new Error("Identifiant ou mot de passe incorrect");
        }
        return response.json();
    })
    .then(data => {
        if (isAdmin) {
            if (data.role === 'admin') {
                window.location.href = 'admin.html';
            } else {
                throw new Error("Vous n'êtes pas admin");
            }
        } else {
            window.location.href = 'game.html';
        }
    })
    .catch(error => {
        alert("Erreur : " + error.message);
    });
}
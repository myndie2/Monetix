//-------------------------------------------------------------------------------------
//                                  REGISTER
//-------------------------------------------------------------------------------------

document.getElementById('registerButton').addEventListener('click', async () => {
    console.log("Bouton 'S'inscrire' cliqué");

    const username = document.getElementById('username').value;
    const password = document.getElementById('password').value;
    const age = parseInt(document.getElementById('age').value, 10); 
    const secret = document.getElementById('secret').value || '';;

    fetch('http://localhost:3003/register', {
        method: 'POST',
        mode: 'cors', 
        headers: {
            'Content-Type': 'application/json' 
        },
        body: JSON.stringify({ username, password, age, secret }), 
        credentials: 'include', 
    })
    .then(response => {
        if (response.ok) {
            return response.json(); 
        } else {
            throw new Error('Nom d\'utilisateur dejà pris'); 
        }
    })
    .then(data => {
        alert(data.message);
        window.location.href = 'login.html'; 
    })
    .catch(error => {
        console.error('Erreur:', error); 
        alert(`Erreur: ${error.message}`); 
    });
});
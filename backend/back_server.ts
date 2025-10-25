// -----------------------------------------------------------------------------
//                                    BACK_SERVER
// -----------------------------------------------------------------------------

// Importation des modules nécessaires
import { Application, Router } from "https://deno.land/x/oak@v17.1.4/mod.ts";
import { oakCors } from "https://deno.land/x/cors@v1.2.2/mod.ts";
import db from "./database.ts";
import { create, verify } from "https://deno.land/x/djwt/mod.ts";
import * as bcrypt from "https://deno.land/x/bcrypt/mod.ts";
import type { Context } from "https://deno.land/x/oak@v17.1.4/mod.ts";


// Variables
const PORT = 3003
const CORS_IP = Deno.args.length >= 1 ? Deno.args[0] : "localhost";
const CORS_PORT = Deno.args.length >= 2 ? Deno.args[1] : "8001";


// Initialisation de l'application Oak et du routeur
const app = new Application();
const router = new Router();


// Configurer CORS/ Middleware
app.use(oakCors({
    origin: "http://localhost:8003",
    methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"], 
    allowedHeaders: ["Content-Type", "Authorization"], 
    credentials: true,
}));



// -----------------------------------------------------------------------------
//                                     UTILITAIRES 
// -----------------------------------------------------------------------------

// Clé secrète utilisée pour signer et vérifier les JWT
const secretKey = await crypto.subtle.generateKey(
    { name: "HMAC", hash: "SHA-512" },
    true,
    ["sign", "verify"]
);


// Fonction pour hacher un mot de passe 
async function get_hash(password: string): Promise<string> {
    const saltRounds = 10;
    const salt = await bcrypt.genSalt(saltRounds);  
    return await bcrypt.hash(password, salt); 
}


// Interface représentant les données stockées dans le token JWT
interface TokenData {
    userName: string;
}


// Ensemble des connexions WebSocket
const clients: Set<WebSocket> = new Set();




// -----------------------------------------------------------------------------
//                                        MIDDLEWARES
// -----------------------------------------------------------------------------


// Middleware d'authentification : vérifie la présence et la validité du token JWT
const authorizationMiddleware = async (ctx: Context, next: () => Promise<unknown>) => {
    // Récupérer le cookie "auth_token" depuis la requête
    const cookies = ctx.request.headers.get("cookie");
    const authToken = cookies?.split("; ").find(cookie => cookie.startsWith("auth_token="))?.split("=")[1];

    if (!authToken) {
        ctx.response.status = 401;
        ctx.response.body = { error: "Unauthorized: Missing token" };
        return;
    }

    try {
        // Vérifier le token
        const tokenData: TokenData = await verify(authToken, secretKey, "HS512");
        if (!tokenData || !tokenData.userName) {
            ctx.response.status = 401;
            ctx.response.body = { error: "Unauthorized: Invalid token." };
            return;
        }

        // Vérifier si l'utilisateur existe
        const user = db.query("SELECT id, role FROM users WHERE username = ?", [tokenData.userName])[0];
        if (!user) {
            ctx.response.status = 401;
            ctx.response.body = { error: "Unauthorized: User not found" };
            return;
        }

        // Vérifier si le token est encore valide en base de données
        const tokenRecord = db.query(
            "SELECT * FROM user_tokens WHERE user_id = ? AND token = ? AND expiration > ?",
            [user[0], authToken, Math.floor(Date.now() / 1000)] // Vérifier si le token n'est pas expiré
        )[0];

        if (!tokenRecord) {
            ctx.response.status = 401;
            ctx.response.body = { error: "Unauthorized: Invalid or expired token" };
            return;
        }

        // Stocker l'utilisateur dans le context pour les prochaines étapes
        ctx.state.tokenData = tokenData;

        await next();
    } catch (error) {
        console.error("Erreur d'authentification:", error);
        ctx.response.status = 401;
        ctx.response.body = { error: "Unauthorized: Invalid token" };
    }
};





// Middleware d'autorisation administrateur : vérifie que l'utilisateur est admin
const adminAuthorizationMiddleware = async (ctx: Context, next: () => Promise<unknown>) => {
    const tokenData = ctx.state.tokenData;
    const user = db.query("SELECT role FROM users WHERE username = ?", [tokenData.userName])[0];

    if (!user || user[0] !== 'admin') {
        ctx.response.status = 403;
        ctx.response.body = { error: "Forbidden: Access denied" };
        return;
    }

    await next();
};













// -----------------------------------------------------------------------------
//                                        REGISTER
// -----------------------------------------------------------------------------


// Clé secrète utilisée pour permettre à un utilisateur de devenir admin
const adminSecretKey = "ok"; 

// Route POST /register : permet à un utilisateur de s'inscrire (rôle "user" ou "admin" si secret correct)
router.post("/register", async (context) => {
    const body = await context.request.body.json();
    const { username, password, age, secret } = body;

    // Vérifier si l'utilisateur existe déjà
    const existingUser = db.query("SELECT * FROM users WHERE username = ?", [username])[0];
    if (existingUser) {
        context.response.status = 400;
        context.response.body = { message: "Nom d'utilisateur déjà pris" };
        return;
    }

    // Déterminer le rôle de l'utilisateur
    const role = secret === adminSecretKey ? 'admin' : 'user';

    // Hacher le mot de passe
    const hashedPassword = await get_hash(password);

    // Insérer l'utilisateur dans la base de données
    db.query("INSERT INTO users (username, password, age, role) VALUES (?, ?, ?, ?)", [username, hashedPassword, age, role]);
    context.response.status = 201;
    context.response.body = { message: "Utilisateur créé avec succès !" };
});






// -----------------------------------------------------------------------------
//                                        LOGIN
// -----------------------------------------------------------------------------

// Route POST /login : permet à un utilisateur de se connecter et reçoit un token JWT en retour
router.post("/login", async (context) => {
    try {
        const body = await context.request.body.json();
        const { username, password } = body;

        // Vérifier si l'utilisateur existe
        const user = db.query("SELECT * FROM users WHERE username = ?", [username])[0];
        if (!user) {
            context.response.status = 401;
            context.response.body = { error: "Invalid username or password" };
            return;
        }

        // Vérifier le mot de passe
        const hashedPassword = user[2];
        const role = user[4]; 

        const result = await bcrypt.compare(password, hashedPassword);
        if (!result) {
            context.response.status = 401;
            context.response.body = { error: "Invalid username or password" };
            return;
        }
        removeTokenByUser(user[0]);

        // Générer un token JWT
        const token = await create({ alg: "HS512", typ: "JWT" }, { userName: user[1] }, secretKey);

        // Calculer l'expiration du token
        const expiration = Math.floor(Date.now() / 1000) + (60 * 60);

        // Enregistrer le token dans la base de données
        db.query(
            "INSERT INTO user_tokens (user_id, token, expiration) VALUES (?, ?, ?)",
            [user[0], token, expiration]
        );
        
        // Ajouter le token au cookie de la réponse
        context.response.headers.set("Set-Cookie", `auth_token=${token}; HttpOnly; Secure; SameSite=Strict; Max-Age=3600`);


        context.response.status = 200;
        context.response.body = {
            message: "Connexion réussie",
            auth_token: token,
            role: role 
        };

    } catch (error) {
        console.error("Error during login:", error);
        context.response.status = 500;
        context.response.body = { message: "Erreur lors de la connexion", error: error.message };
    }
});

const removeTokenByUser = (userId: number) => {
    db.query("DELETE FROM user_tokens WHERE user_id = ?", [userId]);
};

















// -----------------------------------------------------------------------------
//                                        ADMIN
// -----------------------------------------------------------------------------

// Route POST /admin/products : ajoute un nouveau produit à la base de données
router.post("/admin/products", authorizationMiddleware, adminAuthorizationMiddleware, async (context) => {
    const body = await context.request.body.json();
    const { name, base_price, factory_price, factory_sell_price, storage_price, storage_sell_price, unitPrice, coeff_tick, coeff_demand, tick_min, tick_base } = body;

    if (!name || base_price == null || factory_price == null || factory_sell_price == null || storage_price == null || storage_sell_price == null || unitPrice == null || coeff_tick == null || coeff_demand == null || tick_min == null || tick_base == null) {
        context.response.status = 400;
        context.response.body = { error: "Données incomplètes" };
        return;
    }

    const existingProduct = db.query("SELECT id FROM products WHERE name = ?", [name]);
    if (existingProduct.length > 0) {
        context.response.status = 400;
        context.response.body = { error: "Ce produit existe déjà" };
        return;
    }

    db.query(`
        INSERT INTO products (name, base_price, factory_price, factory_sell_price, storage_price, storage_sell_price, profit_per_product, coeff_tick, coeff_demand, tick_min, tick_base)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [name, base_price, factory_price, factory_sell_price, storage_price, storage_sell_price, unitPrice, coeff_tick, coeff_demand, tick_min, tick_base]
    );

    context.response.body = { message: "Produit ajouté avec succès !" };
});




// Route GET /admin/products : retourne tous les produits enregistrés
router.get("/admin/products", authorizationMiddleware, adminAuthorizationMiddleware, (context) => {
    const products = db.query("SELECT id, name, base_price, factory_price, factory_sell_price, storage_price, storage_sell_price, profit_per_product FROM products");
    context.response.body = products.map(([id, name, base, fBuy, fSell, sBuy, sSell, profit]) => ({
        id, name, base_price: base, factory_price: fBuy, factory_sell_price: fSell,
        storage_price: sBuy, storage_sell_price: sSell, unitPrice: profit
    }));
});




// Route DELETE /admin/products/:id : supprime un produit par son identifiant 
router.delete("/admin/products/:id", authorizationMiddleware, adminAuthorizationMiddleware, (context) => {
    const id = context.params.id;
    db.query("DELETE FROM products WHERE id = ?", [id]);
    context.response.body = { message: "Produit supprimé avec succès" };
});


// Route DELETE /admin/users/:id : supprime complètement un utilisateur et toutes ses données liées 
router.delete("/admin/users/:id", authorizationMiddleware, adminAuthorizationMiddleware, (context) => {
    const id = context.params.id;

    db.query("DELETE FROM user_tokens WHERE user_id = ?", [id]);
    db.query("DELETE FROM factories WHERE user_id = ?", [id]);
    db.query("DELETE FROM storage WHERE user_id = ?", [id]);
    db.query("DELETE FROM user_products WHERE user_id = ?", [id]);
    db.query("DELETE FROM users WHERE id = ?", [id]);

    context.response.body = { message: "Utilisateur supprimé" };
});



// Route PUT /admin/users/:id/role : met à jour le rôle d’un utilisateur ("user" ou "admin") 
router.put("/admin/users/:id/role", authorizationMiddleware, adminAuthorizationMiddleware, async (context) => {
    const id = context.params.id;
    const body = await context.request.body.json();
    const { role } = body;

    if (!['admin', 'user'].includes(role)) {
        context.response.status = 400;
        context.response.body = { error: "Rôle invalide" };
        return;
    }

    db.query("UPDATE users SET role = ? WHERE id = ?", [role, id]);
    context.response.body = { message: `Rôle mis à jour en ${role}` };
});



// Route GET /admin/users : retourne la liste des utilisateurs 
router.get("/admin/users", authorizationMiddleware, adminAuthorizationMiddleware, (context) => {
    const users = db.query("SELECT id, username, age, role FROM users");
    context.response.headers.set("Content-Type", "application/json");
    context.response.body = users.map(([id, username, age, role]) => ({
        id, username, age, role
    }));
});


// Route GET /admin-check : permet au frontend de vérifier si l'utilisateur est bien connecté avec un token valide 
router.get("/admin-check", authorizationMiddleware, (ctx) => {
    ctx.response.status = 200;
    ctx.response.body = { message: "OK" };
});






// Route GET /logout : supprime le token de session (cookie + base) pour déconnecter l'utilisateur
router.get("/logout", async (ctx) => {
    // Supprimer le cookie côté navigateur
    ctx.response.headers.set("Set-Cookie", "auth_token=; HttpOnly; Max-Age=0; Path=/; SameSite=Strict; Secure");

    // Supprimer le token côté base
    const cookies = ctx.request.headers.get("cookie");
    const authToken = cookies?.split("; ").find(c => c.startsWith("auth_token="))?.split("=")[1];

    if (authToken) {
        const userId = db.query("SELECT user_id FROM user_tokens WHERE token = ?", [authToken])[0]?.[0];
        if (userId) {
            db.query("DELETE FROM user_tokens WHERE user_id = ?", [userId]);
        }
    }

    ctx.response.status = 200;
    ctx.response.body = { message: "Déconnexion réussie" };
});
































// -----------------------------------------------------------------------------
//                                        GAME
// -----------------------------------------------------------------------------


// Fonction utilitaire : récupère les données de production d'un produit pour un utilisateur
function getProductionData(userId, productId) {
    const usineQty = db.query("SELECT quantity FROM factories WHERE user_id = ? AND product_id = ?", [userId, productId])[0]?.[0] || 0;
    const stockQty = db.query("SELECT quantity FROM storage WHERE user_id = ? AND product_id = ?", [userId, productId])[0]?.[0] || 0;

    const [unitPrice, coeff_tick, coeff_demand, tick_min, tick_base] =
        db.query("SELECT profit_per_product, coeff_tick, coeff_demand, tick_min, tick_base FROM products WHERE id = ?", [productId])[0] ?? [];

    return { usineQty, stockQty, unitPrice, coeff_tick, coeff_demand, tick_min, tick_base };
}

// Fonction utilitaire : calcule le profit et la demande pour un produit en fonction des données actuelles
function calculateProduction({ usineQty, stockQty, unitPrice, coeff_tick, coeff_demand, tick_min, tick_base }) {
    const demande = Math.max(1 - coeff_demand * usineQty, 0);
    const tick = Math.max(tick_base - Math.sqrt(stockQty / coeff_tick), tick_min);
    const profit = usineQty > 0 ? (usineQty * unitPrice * demande) / tick : 0;
    return { demande, tick, profit };
}

// Fonction utilitaire : envoie les mises à jour de produit à un client WebSocket
function sendProductUpdate(ws, productId, userMoney, usineQty, stockQty, demande, tick, profit, type = "updateProduct") {
    if (ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({
            type,
            productId,
            factories: usineQty,
            storage: stockQty,
            demande,
            tick,
            profit,
            money: userMoney
        }));
    }
}





// Route GET /game (WebSocket) : ouvre une connexion temps réel pour gérer l'état du joueur, la production, les achats/ventes et le classement en direct
router.get("/game", authorizationMiddleware, (ctx) => {
    try {
        if (!ctx.isUpgradable) return ctx.throw(400, "WebSocket upgrade required");

        const ws = ctx.upgrade();
        const tokenData = ctx.state.tokenData;
        const user = db.query("SELECT id, money FROM users WHERE username = ?", [tokenData.userName])[0];
        if (!user) return ws.close(1008, "Unauthorized");

        ws.user = { id: user[0], money: user[1] };
        clients.add(ws);
        console.log(`Connexion WebSocket pour ${tokenData.userName}`);

        function broadcastLeaderboard() {
            const leaderboard = db.query("SELECT username, money FROM users ORDER BY money DESC LIMIT 10")
                .map(([name, money]) => ({ name, money }));
            for (const client of clients) {
                if (client.readyState === WebSocket.OPEN) {
                    client.send(JSON.stringify({ type: "leaderboardUpdate", leaderboard }));
                }
            }
        }

        const sendUpdateUserData = () => {
            const totalFactories = db.query("SELECT SUM(quantity) FROM factories WHERE user_id = ?", [ws.user.id])[0][0] || 0;
            const totalStorage = db.query("SELECT SUM(quantity) FROM storage WHERE user_id = ?", [ws.user.id])[0][0] || 0;
            if (ws.readyState === WebSocket.OPEN) {
                ws.send(JSON.stringify({
                    type: "updateUserData",
                    money: ws.user.money,
                    factories: totalFactories,
                    storage: totalStorage,
                    profit: 0,
                    demande: 0
                }));
            }
        };
        setTimeout(sendUpdateUserData, 200);

        const productIntervals: Map<number, number> = new Map();
        const unlockedProducts = db.query("SELECT product_id FROM user_products WHERE user_id = ? AND unlock = 1", [ws.user.id]);

        for (const [productId] of unlockedProducts) {
            const data = getProductionData(ws.user.id, productId);
            console.log("Données de production:", data);
            const { demande, tick, profit } = calculateProduction(data);
            console.log(`Envoi updateProduct pour produit ${productId}`, data);
            sendProductUpdate(ws, productId, ws.user.money, data.usineQty, data.stockQty, demande, tick, profit);

            const intervalId = setInterval(() => {
                const updated = getProductionData(ws.user.id, productId);
                if (updated.usineQty === 0) return;
                const { demande, tick, profit } = calculateProduction(updated);
                ws.user.money += profit;
                db.query("UPDATE users SET money = ? WHERE id = ?", [ws.user.money, ws.user.id]);
                broadcastLeaderboard();
                sendProductUpdate(ws, productId, ws.user.money, updated.usineQty, updated.stockQty, demande, tick, profit, "tickProfit");
            }, 1000);
            productIntervals.set(productId, intervalId);
        }

        ws.addEventListener("message", (event) => {
            try {
                const data = JSON.parse(event.data);
                const productId = parseInt(data.productId, 10);
                if (data.type === "updateRequest") {
                    const updated = getProductionData(ws.user.id, productId);
                    const { demande, tick, profit } = calculateProduction(updated);
                    sendProductUpdate(ws, productId, ws.user.money, updated.usineQty, updated.stockQty, demande, tick, profit);
                }


            const sendUpdate = () => {
                const updated = getProductionData(ws.user.id, productId);
                const { demande, tick, profit } = calculateProduction(updated);
                sendProductUpdate(ws, productId, ws.user.money, updated.usineQty, updated.stockQty, demande, tick, profit);
            };


            if (data.type === "unlockProduct") {
                const product = db.query("SELECT id, base_price FROM products WHERE id = ?", [productId])[0];
                if (!product) {
                    ws.send(JSON.stringify({ type: "error", message: "Produit non trouvé" }));
                    return;
                }
                const already = db.query("SELECT unlock FROM user_products WHERE user_id = ? AND product_id = ?", [ws.user.id, productId])[0];
                if (already && already[0] === 1) {
                    ws.send(JSON.stringify({ type: "error", message: "Produit déjà débloqué" }));
                    return;
                }
                if (!already) {
                    db.query("INSERT INTO user_products (user_id, product_id, unlock) VALUES (?, ?, 0)", [ws.user.id, productId]);
                }
                if (ws.user.money < product[1]) {
                    ws.send(JSON.stringify({ type: "error", message: "Pas assez d'argent" }));
                    return;
                }
                db.query("UPDATE user_products SET unlock = 1 WHERE user_id = ? AND product_id = ?", [ws.user.id, productId]);
                ws.user.money -= product[1];
                db.query("UPDATE users SET money = ? WHERE id = ?", [ws.user.money, ws.user.id]);
                broadcastLeaderboard();
                sendUpdate();
            }
            const unlock = db.query("SELECT unlock FROM user_products WHERE user_id = ? AND product_id = ?", [ws.user.id, productId])[0];
            if (!unlock || unlock[0] === 0) {
                ws.send(JSON.stringify({ type: "error", message: "Produit non débloqué" }));
                return;
            }
            



            if (data.type === "buyFactory") {
                const price = db.query("SELECT factory_price FROM products WHERE id = ?", [productId])[0]?.[0] || 400;
            
                if (ws.user.money < price) {
                    ws.send(JSON.stringify({ type: "error", message: "Pas assez d'argent" }));
                    return;
                }
            
                const existing = db.query("SELECT id FROM factories WHERE user_id = ? AND product_id = ?", [ws.user.id, productId]);
                if (existing.length > 0) {
                    db.query("UPDATE factories SET quantity = quantity + 1 WHERE id = ?", [existing[0][0]]);
                } else {
                    db.query("INSERT INTO factories (user_id, product_id, quantity) VALUES (?, ?, 1)", [ws.user.id, productId]);
                }
            
                ws.user.money -= price;
                db.query("UPDATE users SET money = ? WHERE id = ?", [ws.user.money, ws.user.id]);
            
                ws.user.money = db.query("SELECT money FROM users WHERE id = ?", [ws.user.id])[0]?.[0] || ws.user.money;
            
                const factoryCount = db.query("SELECT quantity FROM factories WHERE user_id = ? AND product_id = ?", [ws.user.id, productId])[0]?.[0] || 0;
                if (factoryCount === 1 && !productIntervals.has(productId)) {
                    const data = getProductionData(ws.user.id, productId);
                    const { demande, tick, profit } = calculateProduction(data);
            
                    const intervalId = setInterval(() => {
                        const updated = getProductionData(ws.user.id, productId);
                        if (updated.usineQty === 0) return; 
            
                        const { demande, tick, profit } = calculateProduction(updated);
                        ws.user.money += profit;
                        db.query("UPDATE users SET money = ? WHERE id = ?", [ws.user.money, ws.user.id]);
                        broadcastLeaderboard();
                        sendProductUpdate(ws, productId, ws.user.money, updated.usineQty, updated.stockQty, demande, tick, profit, "tickProfit");
                    }, 1000);
            
                    productIntervals.set(productId, intervalId);
                }
            
                broadcastLeaderboard();
                sendUpdate();
            }

            if (data.type === "sellFactory") {
                const row = db.query("SELECT id, quantity FROM factories WHERE user_id = ? AND product_id = ?", [ws.user.id, productId])[0];
                if (!row || row[1] <= 0) {
                    ws.send(JSON.stringify({ type: "error", message: "Aucune usine à vendre" }));
                    return;
                }
                const price = db.query("SELECT factory_sell_price FROM products WHERE id = ?", [productId])[0]?.[0] || 300;
                if (row[1] === 1) {
                    db.query("DELETE FROM factories WHERE id = ?", [row[0]]);
                } else {
                    db.query("UPDATE factories SET quantity = quantity - 1 WHERE id = ?", [row[0]]);
                }
                ws.user.money += price;
                db.query("UPDATE users SET money = ? WHERE id = ?", [ws.user.money, ws.user.id]);
                broadcastLeaderboard();
                sendUpdate();
            }

            if (data.type === "buyStorage") {
                const usine = db.query("SELECT quantity FROM factories WHERE user_id = ? AND product_id = ?", [ws.user.id, productId])[0]?.[0] || 0;
                if (usine === 0) {
                    ws.send(JSON.stringify({ type: "error", message: "Vous devez posséder une usine" }));
                    return;
                }
                const price = db.query("SELECT storage_price FROM products WHERE id = ?", [productId])[0]?.[0] || 300;
                if (ws.user.money < price) {
                    ws.send(JSON.stringify({ type: "error", message: "Pas assez d'argent" }));
                    return;
                }
                const existing = db.query("SELECT id FROM storage WHERE user_id = ? AND product_id = ?", [ws.user.id, productId]);
                if (existing.length > 0) {
                    db.query("UPDATE storage SET quantity = quantity + 1 WHERE id = ?", [existing[0][0]]);
                } else {
                    db.query("INSERT INTO storage (user_id, product_id, quantity) VALUES (?, ?, 1)", [ws.user.id, productId]);
                }
                ws.user.money -= price;
                db.query("UPDATE users SET money = ? WHERE id = ?", [ws.user.money, ws.user.id]);
                broadcastLeaderboard();
                sendUpdate();
            }

            if (data.type === "sellStorage") {
                const row = db.query("SELECT id, quantity FROM storage WHERE user_id = ? AND product_id = ?", [ws.user.id, productId])[0];
                if (!row || row[1] <= 0) {
                    ws.send(JSON.stringify({ type: "error", message: "Aucun entrepôt à vendre" }));
                    return;
                }
                const price = db.query("SELECT storage_sell_price FROM products WHERE id = ?", [productId])[0]?.[0] || 200;
                if (row[1] === 1) {
                    db.query("DELETE FROM storage WHERE id = ?", [row[0]]);
                } else {
                    db.query("UPDATE storage SET quantity = quantity - 1 WHERE id = ?", [row[0]]);
                }
                ws.user.money += price;
                db.query("UPDATE users SET money = ? WHERE id = ?", [ws.user.money, ws.user.id]);
                broadcastLeaderboard();
                sendUpdate();
            }




            } catch (e) {
                console.error("Erreur WebSocket:", e);
            }
        });

        ws.addEventListener("close", () => {
            clients.delete(ws);
            for (const intervalId of productIntervals.values()) clearInterval(intervalId);
            productIntervals.clear();
            console.log(`Déconnexion WebSocket pour ${tokenData.userName}`);
        });

        ws.addEventListener("error", (error) => console.error("Erreur WebSocket:", error));
    } catch (error) {
        console.error("Erreur WebSocket /game :", error);
    }
});















// Route GET /game-check : permet de vérifier si l'utilisateur est connecté (token valide)
router.get("/game-check", authorizationMiddleware, (ctx) => {
    ctx.response.status = 200;
    ctx.response.body = { message: "OK" };
});






// Route GET /products : retourne les infos publiques sur les produits (sans profit ni coeffs internes)
router.get("/products", authorizationMiddleware, (ctx) => {
    const products = db.query("SELECT id, name, base_price, factory_price, factory_sell_price, storage_price, storage_sell_price FROM products");
    ctx.response.body = products.map(([id, name, base, fPrice, fSell, sPrice, sSell]) => ({
        id,
        name,
        base_price: base,
        factory_price: fPrice,
        factory_sell_price: fSell,
        storage_price: sPrice,
        storage_sell_price: sSell
    }));
});




// Route GET /unlocked-products : retourne les ID des produits débloqués pour l'utilisateur connecté
router.get("/unlocked-products", authorizationMiddleware, (ctx) => {
    try {
      const username = ctx.state.tokenData.userName;
  
      const user = db.query("SELECT id FROM users WHERE username = ?", [username])[0];
      if (!user) {
        ctx.response.status = 404;
        ctx.response.body = { error: "Utilisateur introuvable" };
        return;
      }
  
      const userId = user[0];
      const results = db.query("SELECT product_id FROM user_products WHERE user_id = ? AND unlock = 1", [userId]);
      const unlockedIds = results.map(([productId]) => productId);
  
      ctx.response.body = unlockedIds;
    } catch (e) {
      console.error("Erreur /unlocked-products :", e);
      ctx.response.status = 500;
      ctx.response.body = { error: "Erreur serveur" };
    }
  });



















// Enregistrement des routes et des méthodes autorisées (GET, POST, etc.) dans l'application Oak
app.use(router.routes());
app.use(router.allowedMethods());

// Si aucun argument n'est passé (au moins le port), afficher l'usage attendu et arrêter l'exécution
if (Deno.args.length < 1) {
    console.log(`Usage: $ deno run --allow-net back_server.ts PORT [CERT_PATH KEY_PATH]`);
    Deno.exit();
}

const options = { port: parseInt(Deno.args[0]) };

if (Deno.args.length >= 3) {
    options.secure = true;
    options.cert = await Deno.readTextFile(Deno.args[1]);
    options.key = await Deno.readTextFile(Deno.args[2]);
    console.log(`SSL conf ready (use https)`);
}


console.log(`Server is listening on ${PORT}`);
console.log(`CORS allows origin http://${CORS_IP}:${CORS_PORT}`);
await app.listen({ port: PORT });







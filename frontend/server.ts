// -----------------------------------------------------------------------------
//                                     SERVER
// -----------------------------------------------------------------------------


import { Application, Router, send } from "https://deno.land/x/oak@v17.1.4/mod.ts";




const app = new Application();
const router = new Router();
const ROOT = `${Deno.cwd()}/`;




// Route pour la page d'inscription
router.get("/register", async (ctx) => {
  await send(ctx, "register.html", {
    root: ROOT,
  });
});

// Route pour la page de connexion
router.get("/login", async (ctx) => {
  await send(ctx, "login.html", {
    root: ROOT,
  });
});

// Route pour la page d'administration
router.get("/admin", async (ctx) => {
  await send(ctx, "admin.html", {
    root: ROOT,
  });
});

// Route pour la page d'administration
router.get("/game", async (ctx) => {
  await send(ctx, "game.html", {
    root: ROOT,
  });
});

// Route par défaut pour les fichiers statiques
router.get("/:path+", async (ctx) => {
  try {
    await send(ctx, ctx.params.path, {
      root: ROOT,
    });
  } catch {
    ctx.response.status = 404;
    ctx.response.body = "404 File not found";
  }
});





app.use(router.routes());
app.use(router.allowedMethods());

if (Deno.args.length < 1) {
  console.log(`Usage: $ deno run --allow-net --allow-read=./ server.ts PORT [CERT_PATH KEY_PATH]`);
  Deno.exit();
}

const options = { port: parseInt(Deno.args[0]) };

if (Deno.args.length >= 3) {
  options.secure = true;
  options.cert = await Deno.readTextFile(Deno.args[1]);
  options.key = await Deno.readTextFile(Deno.args[2]);
  console.log(`SSL conf ready (use https)`);
}

console.log(`Oak static server running on port ${options.port} for the files in ${ROOT}`);
await app.listen(options);
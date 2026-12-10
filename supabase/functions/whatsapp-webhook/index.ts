import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";

/**
 * whatsapp-webhook — Bot WhatsApp Cloud API de DaloaMarket.
 *
 *  GET  : vérification du webhook par Meta (hub.challenge).
 *  POST : messages entrants. La signature X-Hub-Signature-256 est vérifiée
 *         avec le secret de l'app, la réponse 200 part tout de suite et le
 *         traitement continue en tâche de fond (Meta relance si on tarde).
 *
 * Parcours guidé (machine à états dans public.whatsapp_sessions) :
 *  - recherche et catégories ouvertes à tous, résultats en cartes avec photo ;
 *  - compte demandé seulement pour commander / vendre : liaison d'un compte
 *    existant par numéro + e-mail, ou création, puis reprise de l'action ;
 *  - fiche → commande (paiement à la livraison / au
 *    retrait via whatsapp_create_cod_order, ou lien de paiement en ligne) ;
 *  - publication d'annonce en 7 étapes, photos comprises ;
 *  - mes commandes, mes annonces, mon compte.
 *
 * Secrets requis : WHATSAPP_TOKEN, WHATSAPP_APP_SECRET, WHATSAPP_VERIFY_TOKEN,
 * WHATSAPP_PHONE_NUMBER_ID. Optionnels : WHATSAPP_GRAPH_VERSION, SITE_URL.
 * À déployer avec verify_jwt = false (Meta n'envoie pas de JWT Supabase).
 */

declare const EdgeRuntime: { waitUntil(promise: Promise<unknown>): void };

const env = (k: string) => Deno.env.get(k) ?? "";
const SUPABASE_URL = env("SUPABASE_URL");
const SERVICE_ROLE = env("SUPABASE_SERVICE_ROLE_KEY");
const WA_TOKEN = env("WHATSAPP_TOKEN");
const WA_APP_SECRET = env("WHATSAPP_APP_SECRET");
const WA_VERIFY_TOKEN = env("WHATSAPP_VERIFY_TOKEN");
const WA_PHONE_ID = env("WHATSAPP_PHONE_NUMBER_ID");
// On répond depuis le numéro qui a reçu le message (metadata du webhook) :
// le secret ne sert que de valeur par défaut.
let replyPhoneId = WA_PHONE_ID;
const GRAPH = `https://graph.facebook.com/${env("WHATSAPP_GRAPH_VERSION") || "v23.0"}`;
const SITE = (env("SITE_URL") || "https://daloamarket.com").replace(/\/$/, "");

const SESSION_TTL_MIN = 30;
const MAX_PHOTOS = 5;
const MAX_LINK_ATTEMPTS = 3;

const db = createClient(SUPABASE_URL, SERVICE_ROLE, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const enc = new TextEncoder();

// ─── Types ──────────────────────────────────────────────────────────────────

type Incoming = {
  id: string;
  from: string; // wa_id, ex. 2250707123456
  type: string;
  text: string; // texte tapé, ou titre du bouton/ligne choisi
  replyId: string; // id du bouton/ligne choisi ("" si texte libre)
  mediaId: string;
  mime: string;
};

type Session = {
  phone: string;
  user_id: string | null;
  state: string;
  draft: Record<string, any>;
  expires_at: string;
  link_attempts?: number;
  link_locked_until?: string | null;
  fresh?: boolean; // premier message de ce numéro
};

type Row = { id: string; title: string; description?: string };

const CATEGORIES: Record<string, string> = {
  electronics: "Électronique",
  fashion: "Mode",
  home: "Maison",
  beauty: "Beauté",
  food: "Alimentation",
  sports: "Sport",
  vehicles: "Véhicules",
  books: "Livres",
};

const CONDITIONS: Record<string, string> = {
  new: "Neuf",
  like_new: "Comme neuf",
  good: "Bon état",
};

const GREETINGS = new Set([
  "menu", "bonjour", "bonsoir", "salut", "slt", "hello", "hi", "cc", "coucou",
  "yo", "hey", "start", "debut", "accueil", "aide", "help", "0",
]);
const CANCEL = new Set(["annuler", "stop", "retour", "quitter", "cancel"]);
const PASSWORD_WORDS = new Set(["mot de passe", "mdp", "password"]);

/** Mots ignorés dans une recherche : « je cherche un frigo pas cher » → « frigo ». */
const STOPWORDS = new Set([
  "je", "tu", "il", "on", "nous", "vous", "me", "moi", "mon", "ma", "mes", "ce", "ca", "qui", "quoi",
  "cherche", "cherches", "chercher", "recherche", "veux", "voudrais", "voulais", "besoin", "avez",
  "acheter", "achete", "vend", "vendez", "vente", "trouver", "y", "est", "ya", "il",
  "un", "une", "des", "du", "de", "la", "le", "les", "au", "aux", "en", "et", "ou", "pour", "avec",
  "svp", "stp", "pas", "cher", "prix", "bon", "bonne", "merci", "please",
]);

/** États du parcours de connexion / création de compte. */
const ONBOARDING = new Set(["link_email", "signup_name", "signup_email"]);
/** Actions qui demandent un compte : on les reprend une fois le compte relié. */
const ACCOUNT_ACTIONS = new Set(["sell", "orders", "mylistings", "account"]);
const needsAccount = (id: string) => id.startsWith("order:") || ACCOUNT_ACTIONS.has(id);

/** Nombre d'articles par page de résultats (une carte = un message). */
const PAGE = 3;

/** WhatsApp n'accepte que JPEG et PNG en image d'en-tête (pas de WebP). */
const WA_IMAGE = /\.(jpe?g|png)(\?|$)/i;
const waPhotos = (photos: unknown): string[] =>
  (Array.isArray(photos) ? photos : []).filter((p): p is string => typeof p === "string" && WA_IMAGE.test(p));

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// ─── Utilitaires ────────────────────────────────────────────────────────────

const norm = (s: string) =>
  s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

const fcfa = (n: number) =>
  `${Math.round(n).toLocaleString("fr-FR").replace(/[  ]/g, " ")} FCFA`;

const cut = (s: string, n: number) => (s.length <= n ? s : s.slice(0, n - 1) + "…");

const firstName = (full: string | null) => (full ?? "").trim().split(/\s+/)[0] || "";

function maskEmail(email: string) {
  const [local, domain] = email.split("@");
  return `${local.slice(0, 2)}***@${domain ?? ""}`;
}

/**
 * wa_id ivoirien → numéro local à 10 chiffres.
 * Beaucoup de comptes WhatsApp ivoiriens ont gardé l'ancien format à 8 chiffres
 * (225 + 8 chiffres). On le convertit selon la règle de la renumérotation de
 * 2021 : préfixe 07 (Orange), 05 (MTN) ou 01 (Moov) selon les deux premiers chiffres.
 */
function localPhone(waId: string): string | null {
  const d = waId.replace(/\D/g, "");
  if (!d.startsWith("225")) return null;
  if (d.length === 13) return d.slice(3);
  if (d.length !== 11) return null;
  const old = d.slice(3);
  const p = old.slice(0, 2);
  const second = Number(p[1]);
  const first = Number(p[0]);
  if (["07", "08", "09"].includes(p) || (first >= 4 && second >= 7)) return `07${old}`;
  if (["04", "05", "06"].includes(p) || (first >= 4 && second >= 4 && second <= 6)) return `05${old}`;
  if (["01", "02", "03"].includes(p) || (first >= 4 && second <= 3)) return `01${old}`;
  return null;
}

/** "25 000", "25.000 F", "25k", "25000fcfa" → 25000 */
function parsePrice(raw: string): number | null {
  const s = norm(raw).replace(/fcfa|cfa|francs?|f\b/g, "").replace(/[\s.,]/g, "");
  const m = s.match(/^(\d+)(k|m)?$/);
  if (!m) return null;
  let n = parseInt(m[1], 10);
  if (m[2] === "k") n *= 1000;
  if (m[2] === "m") n *= 1_000_000;
  return n >= 100 && n <= 100_000_000 ? n : null;
}

function timingSafeEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

async function validSignature(raw: string, header: string | null) {
  if (!WA_APP_SECRET || !header?.startsWith("sha256=")) return false;
  const key = await crypto.subtle.importKey(
    "raw", enc.encode(WA_APP_SECRET), { name: "HMAC", hash: "SHA-256" }, false, ["sign"],
  );
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", key, enc.encode(raw)));
  const hex = Array.from(sig, (b) => b.toString(16).padStart(2, "0")).join("");
  return timingSafeEqual(hex, header.slice(7).toLowerCase());
}

// ─── Envoi WhatsApp ─────────────────────────────────────────────────────────

async function wa(payload: Record<string, unknown>) {
  const post = (body: Record<string, unknown>) =>
    fetch(`${GRAPH}/${replyPhoneId}/messages`, {
      method: "POST",
      headers: { Authorization: `Bearer ${WA_TOKEN}`, "Content-Type": "application/json" },
      body: JSON.stringify({ messaging_product: "whatsapp", ...body }),
    });
  const res = await post(payload);
  if (res.ok) return;
  const err = await res.text();

  // Numéro ivoirien à 8 chiffres refusé (131030 : hors liste des destinataires
  // autorisés en mode test, où l'on ne peut inscrire que le format à 10 chiffres) :
  // on réessaie avec le format à 10 chiffres.
  const to = typeof payload.to === "string" ? payload.to : "";
  const local = localPhone(to);
  if (err.includes("131030") && to.length === 11 && local) {
    const retry = await post({ ...payload, to: `225${local}` });
    if (retry.ok) return;
    console.error("[wa] envoi échoué (format 10 chiffres)", retry.status, await retry.text());
    return;
  }
  console.error("[wa] envoi échoué", res.status, err);
}

const sendText = (to: string, body: string) =>
  wa({ to, type: "text", text: { body: cut(body, 4096), preview_url: true } });

const sendImage = (to: string, link: string, caption = "") =>
  wa({ to, type: "image", image: { link, ...(caption ? { caption: cut(caption, 1024) } : {}) } });

/** Jusqu'à 3 boutons, titre ≤ 20 caractères, avec une photo en en-tête si fournie. */
const sendButtons = (to: string, body: string, buttons: Row[], image?: string | null, footer?: string) =>
  wa({
    to,
    type: "interactive",
    interactive: {
      type: "button",
      ...(image ? { header: { type: "image", image: { link: image } } } : {}),
      body: { text: cut(body, 1024) },
      ...(footer ? { footer: { text: cut(footer, 60) } } : {}),
      action: {
        buttons: buttons.slice(0, 3).map((b) => ({
          type: "reply",
          reply: { id: b.id, title: cut(b.title, 20) },
        })),
      },
    },
  });

/** Liste de 10 lignes max, titre ≤ 24, description ≤ 72. */
const sendList = (to: string, body: string, button: string, rows: Row[]) =>
  wa({
    to,
    type: "interactive",
    interactive: {
      type: "list",
      body: { text: cut(body, 1024) },
      action: {
        button: cut(button, 20),
        sections: [{
          title: "Choix",
          rows: rows.slice(0, 10).map((r) => ({
            id: r.id,
            title: cut(r.title, 24),
            ...(r.description ? { description: cut(r.description, 72) } : {}),
          })),
        }],
      },
    },
  });

/** Marque le message comme lu et affiche « en train d'écrire… » jusqu'à la réponse. */
function markRead(messageId: string) {
  return wa({ status: "read", message_id: messageId, typing_indicator: { type: "text" } });
}

// ─── Sessions ───────────────────────────────────────────────────────────────

async function getSession(phone: string): Promise<Session> {
  const { data } = await db.from("whatsapp_sessions").select("*").eq("phone", phone).maybeSingle();
  if (!data) {
    const fresh = { phone, user_id: null, state: "menu", draft: {} };
    await db.from("whatsapp_sessions").upsert(fresh, { onConflict: "phone", ignoreDuplicates: true });
    return { ...fresh, expires_at: new Date(Date.now() + SESSION_TTL_MIN * 60_000).toISOString(), fresh: true };
  }
  if (data.state !== "menu" && new Date(data.expires_at).getTime() < Date.now()) {
    // Parcours abandonné : on repart du menu, le lien au compte est conservé.
    await setState(phone, "menu", {});
    return { ...data, state: "menu", draft: {} };
  }
  return data as Session;
}

async function setState(phone: string, state: string, draft: Record<string, any>, ttlMin = SESSION_TTL_MIN) {
  await db.from("whatsapp_sessions").update({
    state,
    draft,
    updated_at: new Date().toISOString(),
    expires_at: new Date(Date.now() + ttlMin * 60_000).toISOString(),
  }).eq("phone", phone);
}

/** Passe d'un état à un autre seulement si on y est encore (anti double-clic). */
async function claimState(phone: string, from: string, to: string): Promise<Session | null> {
  const { data } = await db.from("whatsapp_sessions")
    .update({ state: to, updated_at: new Date().toISOString() })
    .eq("phone", phone).eq("state", from)
    .select("*").maybeSingle();
  return (data as Session) ?? null;
}

// ─── Quartiers ──────────────────────────────────────────────────────────────

let districtCache: string[] | null = null;

async function matchDistrict(input: string): Promise<{ match: string | null; suggestions: string[] }> {
  if (!districtCache) {
    const { data } = await db.from("daloa_districts").select("name").order("name");
    districtCache = (data ?? []).map((d: { name: string }) => d.name);
  }
  const q = norm(input);
  if (!q) return { match: null, suggestions: [] };
  const exact = districtCache.find((d) => norm(d) === q);
  if (exact) return { match: exact, suggestions: [] };
  const partial = districtCache.filter((d) => norm(d).includes(q) || q.includes(norm(d)));
  if (partial.length === 1) return { match: partial[0], suggestions: [] };
  const prefix = districtCache.filter((d) => norm(d).startsWith(q.slice(0, 3)));
  return { match: null, suggestions: (partial.length ? partial : prefix).slice(0, 6) };
}

async function askDistrict(to: string, input: string): Promise<string | null> {
  const { match, suggestions } = await matchDistrict(input);
  if (match) return match;
  await sendText(
    to,
    `Je ne trouve pas le quartier « ${cut(input, 40)} ».` +
      (suggestions.length ? `\nTu voulais dire : ${suggestions.join(", ")} ?` : "") +
      `\n\nRenvoie le nom du quartier (ex : Lobia, Tazibouo, Commerce).`,
  );
  return null;
}

// ─── Menu ───────────────────────────────────────────────────────────────────

/**
 * Menu principal : 3 gros boutons visibles d'un coup (une liste demandait
 * d'ouvrir « Menu » puis de choisir, ce qui perdait les nouveaux venus).
 * `intro` : présentation complète pour les visiteurs sans compte.
 */
async function showMenu(to: string, name: string | null, intro = false) {
  const hi = firstName(name);
  const body = intro
    ? "👋 Bienvenue sur *DaloaMarket*, le marché en ligne de Daloa !\n\n" +
      "🛍️ *Acheter* : trouve un article et fais-toi livrer chez toi.\n" +
      "📢 *Vendre* : publie ton annonce en 2 minutes, avec photos.\n\n" +
      "💡 Le plus simple : *écris ce que tu cherches*, par exemple _frigo_, _iPhone_ ou _chaussures_."
    : `${hi ? `Salut ${hi} 👋` : "Salut 👋"} Que veux-tu faire ?\n\n💡 Tu peux aussi écrire directement ce que tu cherches (ex : _iPhone_).`;
  await sendButtons(to, body, [
    { id: "buy", title: "🛍️ Acheter" },
    { id: "sell", title: "📢 Vendre" },
    { id: "more_menu", title: "☰ Plus" },
  ]);
}

async function showMoreMenu(to: string, linked: boolean) {
  await sendList(to, "Que veux-tu faire ?", "Choisir", [
    { id: "orders", title: "📦 Mes commandes", description: "Suivre tes achats et tes ventes" },
    { id: "mylistings", title: "🏷️ Mes annonces", description: "Tes annonces en ligne" },
    linked
      ? { id: "account", title: "👤 Mon compte", description: "Tes infos, délier WhatsApp" }
      : { id: "account", title: "👤 Créer mon compte", description: "Ou relier un compte existant" },
    { id: "help", title: "❓ Comment ça marche", description: "Acheter et vendre pas à pas" },
    { id: "menu", title: "🏠 Accueil" },
  ]);
}

// ─── Compte : liaison / création ────────────────────────────────────────────

async function findAccounts(waId: string) {
  const local = localPhone(waId);
  if (!local) return [];
  const { data, error } = await db.rpc("whatsapp_find_users_by_phone", { p_local: local });
  if (error) console.error("[wa] recherche compte", error);
  return (data ?? []) as { id: string; email: string; full_name: string | null; banned: boolean }[];
}

const ONBOARDING_REASON: Record<string, string> = {
  sell: "📢 Pour publier une annonce",
  orders: "📦 Pour voir tes commandes",
  mylistings: "🏷️ Pour voir tes annonces",
  account: "👤 Pour accéder à ton espace",
};

/**
 * Le visiteur veut faire une action qui demande un compte (`resume`) :
 * on relie son compte existant ou on en crée un, puis on reprend l'action.
 */
async function startOnboarding(s: Session, to: string, resume = "") {
  const reason = resume.startsWith("order:") ? "🛒 Pour commander" : ONBOARDING_REASON[resume] ?? "👤 Pour continuer";
  const accounts = (await findAccounts(to)).filter((a) => !a.banned);
  if (accounts.length) {
    const lockedUntil = s.link_locked_until ? new Date(s.link_locked_until).getTime() : 0;
    if (lockedUntil > Date.now()) {
      const min = Math.ceil((lockedUntil - Date.now()) / 60_000);
      await sendText(to, `⛔ Trop d'essais de connexion. Réessaie dans ${min} min.\n\nEn attendant, tu peux toujours chercher des articles : écris ce que tu veux 🔎`);
      return;
    }
    await setState(s.phone, "link_email", { resume });
    const hints = accounts.map((a) => `• ${maskEmail(a.email)}`).join("\n");
    await sendButtons(
      to,
      `${reason}, connecte ton compte DaloaMarket.\n\nCe numéro est enregistré sur ${accounts.length > 1 ? "ces comptes" : "ce compte"} :\n${hints}\n\n✉️ *Envoie l'adresse e-mail complète* du compte.`,
      [{ id: "signup", title: "Ce n'est pas moi" }, { id: "menu", title: "🏠 Plus tard" }],
    );
    return;
  }
  await setState(s.phone, "signup_name", { resume });
  await sendText(
    to,
    `${reason}, il te faut un compte DaloaMarket : c'est gratuit et ça prend 30 secondes (2 questions).\n\n*1/2 — Quel est ton nom complet ?* (ex : Konan Yao)\n\nTape *annuler* pour revenir.`,
  );
}

/** Compte relié : on reprend l'action qui avait déclenché la connexion. */
async function resumeAfterLogin(s: Session, to: string, resume: string, name: string | null) {
  if (resume.startsWith("order:")) return startOrder(s, to, resume.slice(6));
  if (resume === "sell") return startSell(s, to);
  if (resume === "orders") return showOrders(s, to);
  if (resume === "mylistings") return showMyListings(s, to);
  return showMenu(to, name);
}

async function handleOnboarding(s: Session, m: Incoming) {
  const to = m.from;
  const resume: string = s.draft.resume ?? "";

  if (m.replyId === "signup") {
    await setState(s.phone, "signup_name", { resume });
    await sendText(to, "D'accord, on crée ton compte.\n\n*1/2 — Quel est ton nom complet ?* (ex : Konan Yao)");
    return;
  }

  switch (s.state) {
    case "link_email": {
      const email = norm(m.text);
      const accounts = (await findAccounts(to)).filter((a) => !a.banned);
      const found = accounts.find((a) => norm(a.email) === email);
      if (found) {
        await db.from("whatsapp_sessions")
          .update({ user_id: found.id, link_attempts: 0, link_locked_until: null })
          .eq("phone", s.phone);
        await setState(s.phone, "menu", {});
        await sendText(to, `✅ C'est bon ${firstName(found.full_name)}, ton compte est relié à WhatsApp !`);
        return resumeAfterLogin({ ...s, user_id: found.id, state: "menu", draft: {} }, to, resume, found.full_name);
      }
      // Le compteur vit dans des colonnes : revenir au menu ne le remet pas à zéro.
      const attempts = (s.link_attempts ?? 0) + 1;
      if (attempts >= MAX_LINK_ATTEMPTS) {
        await db.from("whatsapp_sessions")
          .update({ link_attempts: 0, link_locked_until: new Date(Date.now() + 3_600_000).toISOString() })
          .eq("phone", s.phone);
        await setState(s.phone, "menu", {});
        await sendText(to, "⛔ Trop d'essais. Réessaie dans 1 heure, ou contacte le support DaloaMarket.\n\nTu peux quand même chercher des articles : écris ce que tu veux 🔎");
        return;
      }
      await db.from("whatsapp_sessions").update({ link_attempts: attempts }).eq("phone", s.phone);
      await sendButtons(
        to,
        `Cette adresse ne correspond pas. Il te reste ${MAX_LINK_ATTEMPTS - attempts} essai(s).`,
        [{ id: "signup", title: "Nouveau compte" }, { id: "menu", title: "🏠 Plus tard" }],
      );
      return;
    }

    case "signup_name": {
      const name = m.text.trim().replace(/\s+/g, " ");
      if (name.length < 2 || name.length > 60 || !/\p{L}/u.test(name)) {
        await sendText(to, "Envoie ton nom complet (ex : Konan Yao).");
        return;
      }
      await setState(s.phone, "signup_email", { resume, full_name: name });
      await sendText(
        to,
        `Merci ${firstName(name)} ! *2/2 — Quelle est ton adresse e-mail ?*\n\nElle te servira à te connecter sur l'app et le site (avec « Mot de passe oublié »).`,
      );
      return;
    }

    case "signup_email": {
      const email = m.text.trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(email)) {
        await sendText(to, "Adresse e-mail invalide. Exemple : konan.yao@gmail.com");
        return;
      }
      const { data: taken } = await db.from("users").select("id").ilike("email", email.replace(/[%_\\]/g, "\\$&")).limit(1);
      if (taken?.length) {
        await sendText(
          to,
          "Cette adresse est déjà utilisée par un compte.\n\nSi c'est le tien : ajoute ce numéro WhatsApp dans ton profil sur l'app, puis écris *menu* ici.\nSinon, envoie une autre adresse.",
        );
        return;
      }
      const local = localPhone(to);
      const { data, error } = await db.auth.admin.createUser({
        email,
        email_confirm: false,
        user_metadata: {
          full_name: s.draft.full_name,
          phone: local ?? `+${to}`,
          signup_source: "whatsapp",
        },
      });
      if (error || !data?.user) {
        console.error("[wa] création compte", error);
        await sendText(to, "😕 Impossible de créer le compte avec cette adresse. Essaie une autre adresse e-mail.");
        return;
      }
      await db.from("whatsapp_sessions").update({ user_id: data.user.id }).eq("phone", s.phone);
      await setState(s.phone, "menu", {});
      await sendPasswordLink(
        to,
        email,
        `🎉 Compte créé, bienvenue ${firstName(s.draft.full_name)} !\n\n` +
          `Pour te connecter aussi sur ${SITE} et l'app, choisis ton mot de passe 👇\n` +
          `Ton identifiant : *${email}*`,
      );
      return resumeAfterLogin({ ...s, user_id: data.user.id, state: "menu", draft: {} }, to, resume, s.draft.full_name);
    }

    default:
      await startOnboarding(s, to, resume);
  }
}

// ─── Achat ──────────────────────────────────────────────────────────────────

const browseRows = (): Row[] => [
  { id: "browse:new", title: "🆕 Nouveautés", description: "Les dernières annonces publiées" },
  ...Object.entries(CATEGORIES).map(([id, title]) => ({ id: `browse:${id}`, title })),
];

async function showBuyStart(s: Session, to: string) {
  await setState(s.phone, "buy_search", {});
  await sendList(
    to,
    "🔎 *Qu'est-ce que tu cherches ?*\n\nÉcris un mot (ex : _iPhone_, _chaussures_, _frigo_), ou parcours les catégories 👇",
    "Parcourir",
    browseRows(),
  );
}

const searchWords = (q: string) =>
  norm(q).replace(/[^a-z0-9 ]/g, " ").split(/\s+/)
    .filter((w) => w.length >= 2 && !STOPWORDS.has(w)).slice(0, 4);

type Browse = { q?: string; cat?: string; offset: number; any?: boolean };

/**
 * Résultats en « cartes » : un message par article, avec sa photo en en-tête
 * et les boutons Commander / Détails (une liste WhatsApp ne peut pas afficher
 * d'images). PAGE articles par page, puis un message « Voir plus ».
 */
async function browse(s: Session, to: string, b: Browse) {
  const words = b.q !== undefined ? searchWords(b.q) : [];
  if (b.q !== undefined && !words.length) {
    await setState(s.phone, "buy_search", {});
    await sendText(to, "Écris le nom de l'article que tu cherches (ex : _chaussures_, _télé_, _frigo_).");
    return;
  }

  // Tous les mots doivent être dans le titre ; sinon, au moins un (`any`).
  const run = (any: boolean) => {
    let r: any = db.from("listings")
      .select("id,title,price,district,condition,photos")
      .eq("status", "active").gt("stock", 0);
    if (b.cat) r = r.eq("category", b.cat);
    if (words.length && any) r = r.or(words.map((w) => `title.ilike.%${w}%`).join(","));
    else for (const w of words) r = r.ilike("title", `%${w}%`);
    // Une ligne de plus que la page, pour savoir s'il y a une suite.
    return r.order("sort_at", { ascending: false, nullsFirst: false }).range(b.offset, b.offset + PAGE);
  };
  let any = !!b.any;
  let { data, error } = await run(any);
  if (!data?.length && !any && words.length > 1 && b.offset === 0) {
    any = true;
    ({ data, error } = await run(true));
  }
  if (error) console.error("[wa] recherche", error);

  const label = b.q !== undefined ? `« ${cut(b.q, 40)} »` : b.cat ? CATEGORIES[b.cat] : "Nouveautés";
  if (!data?.length) {
    await setState(s.phone, "buy_search", {});
    await sendList(
      to,
      b.offset
        ? "C'est tout pour cette recherche 🙂\n\nÉcris un autre mot, ou parcours les catégories 👇"
        : `Aucun article trouvé pour ${label} 😕\n\nEssaie un mot plus simple (ex : _téléphone_ au lieu de _iPhone 12 Pro Max_), ou parcours les catégories 👇`,
      "Parcourir",
      browseRows(),
    );
    return;
  }

  const page = data.slice(0, PAGE);
  const hasMore = data.length > PAGE;
  await setState(s.phone, "buy_pick", { q: b.q, cat: b.cat, offset: b.offset, any });
  if (b.offset === 0) await sendText(to, `🔎 ${label} : voici ${hasMore ? "les premiers articles" : "ce que j'ai trouvé"} 👇`);
  for (const l of page) await sendCard(to, l);
  // Les images arrivent un peu après le texte : on laisse les cartes s'afficher
  // avant le message de navigation, pour qu'il reste en dernier.
  await sleep(1500);
  await sendButtons(
    to,
    `${hasMore ? "Tu veux voir d'autres articles ?" : "C'est tout pour cette recherche."}\n\n💡 Appuie sur *🛒 Commander* sous un article, ou écris un autre mot.`,
    [
      ...(hasMore ? [{ id: "more", title: "➡️ Voir plus" }] : []),
      { id: "buy", title: "🔎 Autre recherche" },
      { id: "menu", title: "🏠 Accueil" },
    ],
  );
}

/** Une carte article : photo, titre, prix, quartier, et les boutons d'action. */
function sendCard(to: string, l: any) {
  return sendButtons(
    to,
    `*${cut(l.title, 80)}*\n💰 *${fcfa(l.price)}*\n📍 ${l.district} · ${CONDITIONS[l.condition] ?? l.condition ?? ""}`,
    [
      { id: `order:${l.id}`, title: "🛒 Commander" },
      { id: `item:${l.id}`, title: "ℹ️ Détails" },
    ],
    waPhotos(l.photos)[0] ?? null,
  );
}

async function showItem(s: Session, to: string, listingId: string) {
  const { data: l } = await db.from("listings")
    .select("id,title,description,price,district,condition,photos,stock,status")
    .eq("id", listingId).maybeSingle();
  if (!l || l.status !== "active" || l.stock <= 0) {
    await sendText(to, "Cet article n'est plus disponible. Écris un autre mot pour chercher 🔎");
    await setState(s.phone, "buy_search", {});
    return;
  }
  // Les autres photos d'abord, la fiche avec ses boutons en dernier.
  const photos = waPhotos(l.photos);
  for (const p of photos.slice(1, 4)) await sendImage(to, p);
  if (photos.length > 1) await sleep(1500);
  await sendButtons(
    to,
    `*${l.title}*\n💰 *${fcfa(l.price)}*\n📍 ${l.district} · ${CONDITIONS[l.condition] ?? l.condition}\n\n` +
      `${cut(l.description ?? "", 600)}\n\n🔗 ${SITE}/l/${l.id}`,
    [
      { id: `order:${l.id}`, title: "🛒 Commander" },
      { id: "buy", title: "🔎 Autre recherche" },
      { id: "menu", title: "🏠 Accueil" },
    ],
    photos[0] ?? null,
  );
}

async function startOrder(s: Session, to: string, listingId: string) {
  const { data: l } = await db.from("listings")
    .select("id,title,price,user_id,stock,status,variants")
    .eq("id", listingId).maybeSingle();
  if (!l || l.status !== "active" || l.stock <= 0) {
    await sendText(to, "Cet article n'est plus disponible.");
    return;
  }
  if (l.user_id === s.user_id) {
    await sendText(to, "C'est ton annonce, tu ne peux pas la commander 🙂");
    return;
  }
  const draft = { listing_id: l.id, title: l.title, price: l.price, seller_id: l.user_id };
  const variants = (Array.isArray(l.variants) ? l.variants : []).filter(
    (v: any) => v?.id && v.active !== false && Number(v.stock ?? 0) > 0,
  );
  if (variants.length) {
    await setState(s.phone, "buy_variant", draft);
    await sendList(to, `*${l.title}* : choisis ta version.`, "Versions", variants.slice(0, 10).map((v: any) => ({
      id: `var:${v.id}`,
      title: v.label ?? "Version",
      description: fcfa(Number(v.price ?? l.price)),
    })));
    return;
  }
  await askMode(s, to, draft);
}

async function askMode(s: Session, to: string, draft: Record<string, any>) {
  await setState(s.phone, "buy_mode", draft);
  await sendButtons(to, `*${draft.title}*${draft.variant_label ? ` (${draft.variant_label})` : ""}\n\nLivraison ou retrait chez le vendeur ?`, [
    { id: "mode:delivery", title: "🚚 Livraison" },
    { id: "mode:pickup", title: "🏪 Retrait" },
  ]);
}

async function askPayment(s: Session, to: string, draft: Record<string, any>) {
  await setState(s.phone, "buy_pay", draft);
  const pickup = draft.mode === "pickup";
  await sendButtons(to, "Comment veux-tu payer ?", [
    { id: pickup ? "pay:cash_at_shop" : "pay:cod", title: pickup ? "💵 Au retrait" : "💵 À la livraison" },
    { id: "pay:online", title: "📱 Mobile Money" },
  ]);
}

async function quoteDeliveryFee(draft: Record<string, any>): Promise<number | null> {
  if (draft.mode === "pickup") return 0;
  const { data: pt, error: e1 } = await db.rpc("fn_daloa_point", {
    p_lat: null, p_lng: null, p_district: draft.district,
  });
  const point = Array.isArray(pt) ? pt[0] : pt;
  if (e1 || !point) return null;
  const { data: q, error: e2 } = await db.rpc("fn_delivery_quote", {
    p_seller_id: draft.seller_id,
    p_buyer_lat: point.latitude,
    p_buyer_lng: point.longitude,
    p_buyer_district: draft.district,
    p_road_km: null,
    p_is_pickup: false,
  });
  const quote = Array.isArray(q) ? q[0] : q;
  if (e2 || !quote) return null;
  return Number(quote.delivery_fee ?? 0);
}

async function askConfirm(s: Session, to: string, draft: Record<string, any>) {
  const fee = await quoteDeliveryFee(draft);
  const unit = Number(draft.price);
  const lines = [
    "🧾 *Récapitulatif*",
    `Article : ${draft.title}${draft.variant_label ? ` (${draft.variant_label})` : ""}`,
    `Prix : ${fcfa(unit)}`,
    draft.mode === "pickup" ? "Retrait chez le vendeur" : `Livraison : ${draft.district} — ${draft.address}`,
    fee === null ? "Frais de livraison : calculés à la confirmation" : `Frais de livraison : ${fcfa(fee)}`,
    fee === null ? "" : `*Total : ${fcfa(unit + fee)}*`,
    `Paiement : ${draft.payment === "cash_at_shop" ? "au retrait" : "à la livraison"}`,
  ].filter(Boolean);
  await setState(s.phone, "buy_confirm", draft);
  await sendButtons(to, lines.join("\n"), [
    { id: "confirm_order", title: "✅ Confirmer" },
    { id: "menu", title: "❌ Annuler" },
  ]);
}

const ORDER_ERRORS: Record<string, string> = {
  listing_unavailable: "Cet article n'est plus disponible.",
  out_of_stock: "Stock épuisé pour cet article.",
  self_order_forbidden: "Tu ne peux pas commander ta propre annonce.",
  buyer_banned: "Ton compte est suspendu.",
  invalid_variant: "Cette version n'est plus disponible.",
  pickup_not_allowed: "Le retrait n'est pas possible pour cet article. Choisis la livraison.",
  cod_not_allowed: "Le paiement à la livraison n'est pas possible ici. Paie par Mobile Money.",
};

async function confirmOrder(s: Session, to: string) {
  const claimed = await claimState(s.phone, "buy_confirm", "menu");
  if (!claimed) return; // double clic ou parcours déjà terminé
  const d = claimed.draft;
  const { data, error } = await db.rpc("whatsapp_create_cod_order", {
    p_buyer_id: s.user_id,
    p_listing_id: d.listing_id,
    p_quantity: 1,
    p_delivery_mode: d.mode === "pickup" ? "pickup" : "delivery",
    p_payment_method: d.payment,
    p_delivery_address: d.mode === "pickup" ? "Retrait en boutique" : `${d.district} — ${d.address}`,
    p_delivery_district: d.mode === "pickup" ? null : d.district,
    p_variant_id: d.variant_id ?? null,
  });
  await setState(s.phone, "menu", {});
  if (error || !data?.success) {
    console.error("[wa] commande", error ?? data);
    const msg = data?.message ?? ORDER_ERRORS[data?.reason] ?? "😕 La commande n'a pas pu être créée. Réessaie plus tard.";
    await sendText(to, `❌ ${msg}`);
    return;
  }
  await sendButtons(
    to,
    `✅ *Commande confirmée !*\n\nTotal : *${fcfa(data.total_amount)}*` +
      (data.delivery_fee ? ` (dont livraison ${fcfa(data.delivery_fee)})` : "") +
      `\nLe vendeur va confirmer ta commande.\n\n📍 Suivi : ${SITE}/suivi/${data.order_id}`,
    [{ id: "buy", title: "🛍️ Continuer" }, { id: "menu", title: "🏠 Accueil" }],
  );
}

async function handleBuy(s: Session, m: Incoming) {
  const to = m.from;
  const d = s.draft;
  const id = m.replyId;

  if (id.startsWith("item:")) return showItem(s, to, id.slice(5));
  if (id.startsWith("order:")) return startOrder(s, to, id.slice(6));
  if (id.startsWith("browse:")) {
    const cat = id.slice(7);
    return browse(s, to, { cat: CATEGORIES[cat] ? cat : undefined, offset: 0 });
  }
  if (id === "more") {
    if (s.state !== "buy_pick") return showBuyStart(s, to); // ancien bouton
    return browse(s, to, { q: d.q, cat: d.cat, any: d.any, offset: (d.offset ?? 0) + PAGE });
  }

  switch (s.state) {
    case "buy_search":
    case "buy_pick":
      if (m.text) return browse(s, to, { q: m.text, offset: 0 });
      break;

    case "buy_variant":
      if (id.startsWith("var:")) {
        const { data: l } = await db.from("listings").select("variants,price").eq("id", d.listing_id).maybeSingle();
        const v = (l?.variants ?? []).find((x: any) => x?.id === id.slice(4));
        if (!v) break;
        return askMode(s, to, { ...d, variant_id: v.id, variant_label: v.label, price: Number(v.price ?? l!.price) });
      }
      break;

    case "buy_mode":
      if (id === "mode:pickup") return askPayment(s, to, { ...d, mode: "pickup" });
      if (id === "mode:delivery") {
        await setState(s.phone, "buy_district", { ...d, mode: "delivery" });
        return sendText(to, "🚚 *Dans quel quartier de Daloa* veux-tu être livré ? (ex : Lobia, Tazibouo, Commerce)");
      }
      break;

    case "buy_district":
      if (m.text) {
        const district = await askDistrict(to, m.text);
        if (!district) return;
        await setState(s.phone, "buy_address", { ...d, district });
        return sendText(to, `📍 ${district}. Précise l'adresse ou un repère (ex : près de la pharmacie, maison bleue).`);
      }
      break;

    case "buy_address":
      if (m.text && m.text.trim().length >= 3) return askPayment(s, to, { ...d, address: cut(m.text.trim(), 200) });
      if (m.text) return sendText(to, "Donne un peu plus de détails sur l'adresse 🙂");
      break;

    case "buy_pay":
      if (id === "pay:online") {
        await setState(s.phone, "menu", {});
        return sendText(
          to,
          `📱 Finalise ta commande et paie par Mobile Money ici :\n${SITE}/checkout/${d.listing_id}\n\n(Connecte-toi avec ton compte DaloaMarket.)`,
        );
      }
      if (id === "pay:cod" || id === "pay:cash_at_shop") return askConfirm(s, to, { ...d, payment: id.slice(4) });
      break;

    case "buy_confirm":
      if (id === "confirm_order") return confirmOrder(s, to);
      break;
  }
  await sendText(to, "👆 Appuie sur un des boutons du message précédent, ou tape *menu* pour recommencer.");
}

// ─── Vente ──────────────────────────────────────────────────────────────────

async function uploadPhoto(userId: string, listingId: string, m: Incoming): Promise<string | null> {
  const meta = await fetch(`${GRAPH}/${m.mediaId}`, { headers: { Authorization: `Bearer ${WA_TOKEN}` } });
  if (!meta.ok) {
    console.error("[wa] média", meta.status, await meta.text());
    return null;
  }
  const { url, mime_type } = await meta.json();
  const file = await fetch(url, { headers: { Authorization: `Bearer ${WA_TOKEN}` } });
  if (!file.ok) return null;
  const bytes = new Uint8Array(await file.arrayBuffer());
  const type = mime_type || m.mime || "image/jpeg";
  const ext = type.includes("png") ? "png" : type.includes("webp") ? "webp" : "jpg";
  const path = `${userId}/${listingId}/wa_${Date.now()}_${m.id.slice(-8).replace(/\W/g, "")}.${ext}`;
  const { error } = await db.storage.from("listings").upload(path, bytes, { contentType: type });
  if (error) {
    console.error("[wa] upload", error);
    return null;
  }
  return db.storage.from("listings").getPublicUrl(path).data.publicUrl;
}

async function sellRecap(s: Session, to: string, d: Record<string, any>) {
  await setState(s.phone, "sell_confirm", d);
  const text =
    `📋 *Vérifie ton annonce*\n\n*${d.title}*\n💰 ${fcfa(d.price)}\n🏷️ ${CATEGORIES[d.category]} · ${CONDITIONS[d.condition]}\n📍 ${d.district}\n📷 ${d.photos.length} photo(s)\n\n${cut(d.description, 500)}`;
  await sendImage(to, d.photos[0], `*${d.title}*`);
  await sendButtons(to, text, [
    { id: "publish", title: "✅ Publier" },
    { id: "menu", title: "❌ Annuler" },
  ]);
}

async function publishListing(s: Session, to: string) {
  const claimed = await claimState(s.phone, "sell_confirm", "menu");
  if (!claimed) return;
  const d = claimed.draft;
  const { error } = await db.from("listings").insert({
    id: d.listing_id,
    user_id: s.user_id,
    title: d.title,
    description: d.description,
    price: d.price,
    category: d.category,
    condition: d.condition,
    district: d.district,
    photos: d.photos,
    contact_phone: localPhone(to) ?? `+${to}`,
    stock: 1,
    variants: [],
    status: "active",
  });
  await setState(s.phone, "menu", {});
  if (error) {
    console.error("[wa] publication", error);
    await sendText(to, "😕 L'annonce n'a pas pu être publiée. Réessaie plus tard.");
    return;
  }
  await sendButtons(
    to,
    `🎉 *Annonce publiée !*\n\nPartage-la à tes contacts et dans ton statut WhatsApp :\n${SITE}/l/${d.listing_id}`,
    [{ id: "sell", title: "📢 Une autre" }, { id: "menu", title: "🏠 Accueil" }],
  );
}

async function startSell(s: Session, to: string) {
  await setState(s.phone, "sell_title", { listing_id: crypto.randomUUID(), photos: [] });
  await sendText(
    to,
    "📢 *Nouvelle annonce* — 7 petites questions, environ 2 minutes.\n\n*Étape 1/7* — Quel est le titre de ton article ? (ex : _iPhone 12 128 Go_)\n\nTape *annuler* à tout moment pour arrêter.",
  );
}

async function handleSell(s: Session, m: Incoming) {
  const to = m.from;
  const d = s.draft;
  const t = m.text.trim();

  switch (s.state) {
    case "sell_title":
      if (t.length < 3 || t.length > 80) return sendText(to, "Le titre doit faire entre 3 et 80 caractères.");
      await setState(s.phone, "sell_price", { ...d, title: t });
      return sendText(to, "💰 *Étape 2/7* — Quel est le prix en FCFA ? (ex : 25000 ou 25k)");

    case "sell_price": {
      const price = parsePrice(t);
      if (!price) return sendText(to, "Prix invalide. Envoie un nombre, ex : *25000* ou *25k* (minimum 100 FCFA).");
      await setState(s.phone, "sell_category", { ...d, price });
      return sendList(to, "🏷️ *Étape 3/7* — Choisis la catégorie :", "Catégories",
        Object.entries(CATEGORIES).map(([id, title]) => ({ id: `cat:${id}`, title })));
    }

    case "sell_category":
      if (m.replyId.startsWith("cat:") && CATEGORIES[m.replyId.slice(4)]) {
        await setState(s.phone, "sell_condition", { ...d, category: m.replyId.slice(4) });
        return sendButtons(to, "✨ *Étape 4/7* — État de l'article ?",
          Object.entries(CONDITIONS).map(([id, title]) => ({ id: `cond:${id}`, title })));
      }
      break;

    case "sell_condition":
      if (m.replyId.startsWith("cond:") && CONDITIONS[m.replyId.slice(5)]) {
        await setState(s.phone, "sell_district", { ...d, condition: m.replyId.slice(5) });
        return sendText(to, "📍 *Étape 5/7* — Dans quel quartier de Daloa se trouve l'article ?");
      }
      break;

    case "sell_district":
      if (t) {
        const district = await askDistrict(to, t);
        if (!district) return;
        await setState(s.phone, "sell_description", { ...d, district });
        return sendText(to, "📝 *Étape 6/7* — Décris l'article (taille, couleur, défauts éventuels…).");
      }
      break;

    case "sell_description":
      if (t.length < 10) return sendText(to, "Décris un peu plus l'article (10 caractères minimum).");
      await setState(s.phone, "sell_photos", { ...d, description: cut(t, 2000), photos: [] });
      return sendText(to, `📷 *Étape 7/7* — Envoie de 1 à ${MAX_PHOTOS} photos de l'article.`);

    case "sell_photos":
      if (m.type === "image" && m.mediaId) {
        const url = await uploadPhoto(s.user_id!, d.listing_id, m);
        if (!url) return sendText(to, "😕 Cette photo n'a pas pu être enregistrée. Renvoie-la.");
        const { data: count } = await db.rpc("whatsapp_append_photo", { p_phone: s.phone, p_url: url, p_max: MAX_PHOTOS });
        if (count === -1) return sendText(to, `Tu as déjà ${MAX_PHOTOS} photos.`);
        return sendButtons(to, `📷 Photo ${count}/${MAX_PHOTOS} reçue. Envoie-en d'autres ou appuie sur Terminé.`, [
          { id: "photos_done", title: "✅ Terminé" },
        ]);
      }
      if (m.replyId === "photos_done" || norm(t) === "termine") {
        const fresh = await getSession(s.phone);
        if (!fresh.draft.photos?.length) return sendText(to, "Envoie au moins une photo 📷");
        return sellRecap(s, to, fresh.draft);
      }
      return sendText(to, "Envoie une photo de l'article 📷 (ou tape *annuler*).");

    case "sell_confirm":
      if (m.replyId === "publish") return publishListing(s, to);
      break;
  }
  await sendText(to, "Utilise les boutons ci-dessus, ou tape *annuler* pour arrêter.");
}

// ─── Consultation ───────────────────────────────────────────────────────────

const STATUS_LABELS: Record<string, string> = {
  pending: "⏳ En attente",
  confirmed: "👍 Confirmée",
  shipped: "🚚 En livraison",
  in_delivery: "🚚 En livraison",
  delivered: "✅ Livrée",
  completed: "✅ Terminée",
  cancelled: "❌ Annulée",
  refunded: "↩️ Remboursée",
};

async function showOrders(s: Session, to: string) {
  const sel = "id,total_amount,status,created_at,listings(title)";
  const [buys, sales] = await Promise.all([
    db.from("orders").select(sel).eq("buyer_id", s.user_id).order("created_at", { ascending: false }).limit(5),
    db.from("orders").select(sel).eq("seller_id", s.user_id).order("created_at", { ascending: false }).limit(5),
  ]);
  const fmt = (o: any) =>
    `• ${cut(o.listings?.title ?? "Commande", 40)} — ${fcfa(o.total_amount)}\n  ${STATUS_LABELS[o.status] ?? o.status} · ${SITE}/suivi/${o.id}`;
  const parts: string[] = [];
  if (buys.data?.length) parts.push(`🛍️ *Mes achats*\n${buys.data.map(fmt).join("\n")}`);
  if (sales.data?.length) parts.push(`💼 *Mes ventes*\n${sales.data.map(fmt).join("\n")}`);
  await sendText(to, parts.length ? parts.join("\n\n") : "Tu n'as pas encore de commande. Tape un mot pour chercher un article 🔎");
}

async function showMyListings(s: Session, to: string) {
  const { data } = await db.from("listings").select("id,title,price,stock")
    .eq("user_id", s.user_id).eq("status", "active")
    .order("created_at", { ascending: false }).limit(10);
  await sendText(
    to,
    data?.length
      ? `🏷️ *Mes annonces en ligne*\n\n${data.map((l: any) => `• ${cut(l.title, 40)} — ${fcfa(l.price)} (stock ${l.stock})\n  ${SITE}/l/${l.id}`).join("\n")}\n\nPour modifier une annonce, passe par l'app.`
      : "Tu n'as aucune annonce en ligne. Appuie sur 📢 *Vendre* à l'accueil pour en publier une.",
  );
}

async function showAccount(s: Session, to: string, user: { id: string; full_name: string | null; email: string; district: string | null }) {
  const fromBot = await createdByBot(user.id);
  await sendButtons(
    to,
    `👤 *Mon compte*\n\nNom : ${user.full_name ?? "—"}\nE-mail : ${maskEmail(user.email)}\nQuartier : ${user.district ?? "—"}\n\nGère ton profil sur ${SITE}`,
    [
      ...(fromBot ? [{ id: "password", title: "🔑 Mot de passe" }] : []),
      { id: "unlink", title: "Délier WhatsApp" },
      { id: "menu", title: "🏠 Menu" },
    ],
  );
}

/**
 * Seuls les comptes créés ici reçoivent un lien de mot de passe par WhatsApp :
 * pour eux, le numéro est la seule preuve d'identité. Un compte relié depuis
 * l'app a déjà son mot de passe, et « Mot de passe oublié » passe par l'e-mail.
 */
async function createdByBot(userId: string) {
  const { data, error } = await db.auth.admin.getUserById(userId);
  if (error) console.error("[wa] lecture compte auth", error);
  return data?.user?.user_metadata?.signup_source === "whatsapp";
}

/**
 * Bouton vers la page « Nouveau mot de passe » du site. Le lien porte un jeton
 * de récupération à usage unique : la page le vérifie (verifyOtp), ce qui
 * connecte la personne et confirme son e-mail, puis elle choisit son mot de passe.
 */
async function sendPasswordLink(to: string, email: string, body: string) {
  const { data, error } = await db.auth.admin.generateLink({ type: "recovery", email });
  const hash = data?.properties?.hashed_token;
  if (error || !hash) {
    console.error("[wa] lien mot de passe", error);
    await sendText(to, `${body}\n\n😕 Le lien n'a pas pu être créé. Sur ${SITE}, utilise « Mot de passe oublié » avec ton e-mail.`);
    return;
  }
  const url = `${SITE}/auth/update-password?token_hash=${encodeURIComponent(hash)}&type=recovery`;
  await wa({
    to,
    type: "interactive",
    interactive: {
      type: "cta_url",
      body: { text: cut(body, 1024) },
      footer: { text: "Lien à usage unique, valable peu de temps" },
      action: { name: "cta_url", parameters: { display_text: "🔑 Mot de passe", url } },
    },
  });
}

const HELP =
  "❓ *Comment ça marche ?*\n\n" +
  "🛍️ *Pour acheter*\n" +
  "1. Écris ce que tu cherches (ex : _frigo_)\n" +
  "2. Appuie sur *🛒 Commander* sous l'article qui te plaît\n" +
  "3. Choisis livraison ou retrait, puis le paiement\n" +
  "Tu peux payer à la livraison, en espèces.\n\n" +
  "📢 *Pour vendre*\n" +
  "Appuie sur *Vendre* et réponds aux questions (titre, prix, photos…). Ton annonce est en ligne en 2 minutes.\n\n" +
  "⌨️ *Mots utiles*\n" +
  "• *menu* : revenir à l'accueil\n" +
  "• *annuler* : arrêter ce que tu fais\n" +
  "• *mot de passe* : choisir ton mot de passe pour le site et l'app\n\n" +
  `🌐 ${SITE}`;

// ─── Routeur ────────────────────────────────────────────────────────────────

function parseMessage(msg: any): Incoming | null {
  const base = { id: msg.id, from: msg.from, type: msg.type, text: "", replyId: "", mediaId: "", mime: "" };
  switch (msg.type) {
    case "text":
      return { ...base, text: msg.text?.body ?? "" };
    case "interactive": {
      const r = msg.interactive?.button_reply ?? msg.interactive?.list_reply;
      return r ? { ...base, replyId: r.id ?? "", text: r.title ?? "" } : null;
    }
    case "button":
      return { ...base, replyId: msg.button?.payload ?? "", text: msg.button?.text ?? "" };
    case "image":
      return { ...base, mediaId: msg.image?.id ?? "", mime: msg.image?.mime_type ?? "", text: msg.image?.caption ?? "" };
    default:
      return base;
  }
}

async function handleMessage(raw: any) {
  const m = parseMessage(raw);
  if (!m?.id || !m.from) return;

  // Idempotence : Meta peut livrer le même message plusieurs fois.
  const { error: dup } = await db.from("whatsapp_processed_messages").insert({ wa_message_id: m.id, phone: m.from });
  if (dup) return;
  if (Math.random() < 0.01) {
    await db.from("whatsapp_processed_messages").delete()
      .lt("received_at", new Date(Date.now() - 7 * 86_400_000).toISOString());
  }

  markRead(m.id).catch(() => {});
  let s = await getSession(m.from);
  const to = m.from;
  const word = norm(m.text);
  const id = m.replyId;

  if (!["text", "interactive", "button", "image"].includes(m.type)) {
    await sendText(to, "Je comprends les messages texte, les boutons et les photos. Tape *menu* 🙂");
    return;
  }

  // Compte relié ? Sans compte, on peut chercher et consulter les articles :
  // le compte n'est demandé que pour commander, vendre ou voir son espace.
  let user: { id: string; full_name: string | null; email: string; district: string | null } | null = null;
  if (s.user_id) {
    const { data } = await db.from("users")
      .select("id,full_name,email,district,banned,deleted_at")
      .eq("id", s.user_id).maybeSingle();
    if (!data || data.deleted_at) {
      await db.from("whatsapp_sessions").update({ user_id: null }).eq("phone", s.phone);
      await setState(s.phone, "menu", {});
      s = { ...s, user_id: null, state: "menu", draft: {} };
    } else if (data.banned) {
      await sendText(to, "⛔ Ton compte DaloaMarket est suspendu. Contacte le support pour plus d'informations.");
      return;
    } else {
      user = data;
    }
  }
  const name = user?.full_name ?? null;

  // Tout premier message : on se présente, quoi qu'il ait écrit.
  if (s.fresh && !user && !id) return showMenu(to, name, true);

  // Commandes globales.
  if (id === "menu" || (!id && (CANCEL.has(word) || GREETINGS.has(word)))) {
    await setState(s.phone, "menu", {});
    if (word === "aide" || word === "help") return sendText(to, HELP);
    return showMenu(to, name, !user);
  }
  if (id === "help") {
    await setState(s.phone, "menu", {});
    return sendText(to, HELP);
  }
  if (id === "more_menu") return showMoreMenu(to, !!user);
  if (id === "buy") return showBuyStart(s, to);

  if (!user) {
    if (id === "signup" || (ONBOARDING.has(s.state) && !id)) return handleOnboarding(s, m);
    if (needsAccount(id)) return startOnboarding(s, to, id);
    if (!id && PASSWORD_WORDS.has(word) && !ONBOARDING.has(s.state)) return startOnboarding(s, to, "account");
    if (id === "unlink") return showMenu(to, null, true);
  } else {
    const typedPassword = !id && PASSWORD_WORDS.has(word) && !s.state.startsWith("sell_");
    switch (typedPassword ? "password" : id) {
      case "sell":
        return startSell(s, to);
      case "orders":
        await setState(s.phone, "menu", {});
        return showOrders(s, to);
      case "mylistings":
        await setState(s.phone, "menu", {});
        return showMyListings(s, to);
      case "account":
        await setState(s.phone, "menu", {});
        return showAccount(s, to, user);
      case "password":
        await setState(s.phone, "menu", {});
        if (!(await createdByBot(user.id))) {
          return sendText(to, `Ton compte a été créé sur l'app. Pour changer ton mot de passe, va sur ${SITE} et utilise « Mot de passe oublié ».`);
        }
        return sendPasswordLink(to, user.email, "🔑 Appuie sur le bouton pour choisir ton nouveau mot de passe.");
      case "signup": // ancien bouton, compte déjà relié
        return showMenu(to, name);
      case "unlink":
        await db.from("whatsapp_sessions").update({ user_id: null }).eq("phone", s.phone);
        await setState(s.phone, "menu", {});
        return sendText(to, "Ton compte n'est plus relié à ce numéro WhatsApp. Écris *menu* pour le relier à nouveau.");
    }
    if (s.state.startsWith("sell_")) return handleSell(s, m);
  }

  if (
    s.state.startsWith("buy_") || id === "more" ||
    id.startsWith("item:") || id.startsWith("order:") || id.startsWith("browse:")
  ) {
    return handleBuy(s, m);
  }

  // Accueil : un texte libre est une recherche.
  if (m.type === "image") {
    return sendButtons(to, "📷 Tu veux vendre cet article ? Appuie sur *Vendre* : je te demanderai les photos à la fin.", [
      { id: "sell", title: "📢 Vendre" },
      { id: "menu", title: "🏠 Accueil" },
    ]);
  }
  if (m.text) return browse(s, to, { q: m.text, offset: 0 });
  return showMenu(to, name, !user);
}

// ─── Serveur HTTP ───────────────────────────────────────────────────────────

Deno.serve(async (req: Request) => {
  const url = new URL(req.url);

  if (req.method === "GET") {
    const ok = url.searchParams.get("hub.mode") === "subscribe" &&
      WA_VERIFY_TOKEN !== "" &&
      url.searchParams.get("hub.verify_token") === WA_VERIFY_TOKEN;
    return ok
      ? new Response(url.searchParams.get("hub.challenge") ?? "", { status: 200 })
      : new Response("Forbidden", { status: 403 });
  }

  if (req.method !== "POST") return new Response("Method Not Allowed", { status: 405 });

  const raw = await req.text();
  if (!(await validSignature(raw, req.headers.get("x-hub-signature-256")))) {
    return new Response("Invalid signature", { status: 401 });
  }

  let body: any;
  try {
    body = JSON.parse(raw);
  } catch {
    return new Response("Bad Request", { status: 400 });
  }

  const values = (body.entry ?? []).flatMap((e: any) => (e.changes ?? []).map((c: any) => c.value ?? {}));
  for (const v of values) {
    const pid = v.metadata?.phone_number_id;
    if (pid && pid !== replyPhoneId) {
      if (WA_PHONE_ID && pid !== WA_PHONE_ID) {
        console.warn(`[wa] WHATSAPP_PHONE_NUMBER_ID (${WA_PHONE_ID}) différent du numéro du webhook (${pid}) : on répond depuis ${pid}`);
      }
      replyPhoneId = pid;
    }
    // Meta signale les échecs de livraison dans les statuts, pas dans la réponse d'envoi.
    for (const st of v.statuses ?? []) {
      if (st.status === "failed") {
        console.error("[wa] livraison échouée", st.recipient_id, JSON.stringify(st.errors ?? []));
      }
    }
  }
  const messages = values.flatMap((v: any) => v.messages ?? []);
  const work = Promise.all(messages.map((msg: any) =>
    handleMessage(msg).catch((err) => console.error("[wa] traitement", err))
  ));
  EdgeRuntime.waitUntil(work);

  return new Response("OK", { status: 200 });
});

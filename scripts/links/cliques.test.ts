import { test } from "node:test";
import assert from "node:assert/strict";
import { aplicativo, destinoDoClique, dispositivo, ehRobo, limparRotulo, origem, registro } from "../../lib/links/cliques.ts";

const UA = {
  instagramIphone:
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 357.0.0.25.101 (iPhone15,3; iOS 18_1; pt_BR; pt; scale=3.00; 1290x2796; 654321)",
  instagramAndroid:
    "Mozilla/5.0 (Linux; Android 14; SM-S918B Build/UP1A.231005.007; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0.6778.39 Mobile Safari/537.36 Instagram 357.0.0.48.83 Android",
  facebook: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 [FBAN/FBIOS;FBAV/470.0.0.40.94;]",
  safariMac: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15",
  ipad: "Mozilla/5.0 (iPad; CPU OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1",
  previaWhatsapp: "WhatsApp/2.24.25.78 A",
  previaFacebook: "facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)",
  googlebot: "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)",
  headless: "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/131.0.0.0 Safari/537.36",
};

test("robôs e prévias de link não contam como visita", () => {
  for (const ua of [UA.previaWhatsapp, UA.previaFacebook, UA.googlebot, UA.headless, "", "curl/8.4.0"]) assert.equal(ehRobo(ua), true, ua);
  for (const ua of [UA.instagramIphone, UA.instagramAndroid, UA.facebook, UA.safariMac, UA.ipad]) assert.equal(ehRobo(ua), false, ua);
});

test("aparelho e aplicativo", () => {
  assert.equal(dispositivo(UA.instagramIphone), "celular");
  assert.equal(dispositivo(UA.instagramAndroid), "celular");
  assert.equal(dispositivo(UA.ipad), "tablet");
  assert.equal(dispositivo(UA.safariMac), "computador");
  assert.equal(aplicativo(UA.instagramAndroid), "instagram");
  assert.equal(aplicativo(UA.facebook), "facebook");
  assert.equal(aplicativo(UA.safariMac), "navegador");
});

test("origem: declarada vence; senão aplicativo; senão quem mandou", () => {
  const p = (q: string) => new URLSearchParams(q);
  assert.equal(origem(p("o=stories"), null, UA.instagramIphone), "stories");
  assert.equal(origem(p("utm_source=QR Cartaz"), null, UA.safariMac), "qr-cartaz");
  assert.equal(origem(p(""), null, UA.instagramIphone), "instagram");
  assert.equal(origem(p(""), "https://l.instagram.com/", UA.safariMac), "instagram");
  assert.equal(origem(p(""), "https://www.google.com.br/", UA.safariMac), "google");
  assert.equal(origem(p(""), "https://guiachurch.com/cultos", UA.safariMac), "site");
  assert.equal(origem(p(""), null, UA.safariMac), "direto");
  assert.equal(origem(p(""), "lixo", UA.safariMac), "direto");
});

test("rótulos limpos: nada de texto livre, acento ou tamanho grande no banco", () => {
  assert.equal(limparRotulo("Virada 2027 ÉPICA!!"), "virada-2027-epica");
  assert.equal(limparRotulo("<script>alert(1)</script>"), "script-alert-1-script");
  assert.equal(limparRotulo("a".repeat(80))?.length, 32);
  assert.equal(limparRotulo("---"), null);
  assert.equal(limparRotulo(null), null);
});

test("registro não leva nada pessoal", () => {
  const r = registro({ tipo: "clique", itemId: "ofertar", params: new URLSearchParams("o=bio&c=natal"), referer: null, ua: UA.instagramIphone, topo: "proximo" });
  assert.deepEqual(r, { tipo: "clique", itemId: "ofertar", origem: "bio", campanha: "natal", dispositivo: "celular", app: "instagram", topo: "proximo" });
  assert.deepEqual(Object.keys(r!).sort(), ["app", "campanha", "dispositivo", "itemId", "origem", "tipo", "topo"]);
  assert.equal(registro({ tipo: "visita", params: new URLSearchParams(), referer: null, ua: UA.previaWhatsapp }), null);
});

test("destino: só https, da casa ganha ?de=links, sem redirecionamento aberto", () => {
  assert.equal(destinoDoClique("/virada"), "/virada?de=links");
  assert.equal(destinoDoClique("/cultos#primeira-vez"), "/cultos?de=links#primeira-vez");
  assert.equal(destinoDoClique("https://guiaservir.com/eu"), "https://guiaservir.com/eu?de=links");
  assert.equal(destinoDoClique("https://guiafollow.com/"), "https://guiafollow.com/?de=links");
  assert.equal(destinoDoClique("https://flic.kr/ps/487jLr"), "https://flic.kr/ps/487jLr");
  assert.equal(destinoDoClique("https://wa.me/5521972976946?text=Ol%C3%A1"), "https://wa.me/5521972976946?text=Ol%C3%A1");
  assert.equal(destinoDoClique("/virada?de=qr"), "/virada?de=qr", "não sobrescreve a origem que já veio");
  assert.equal(destinoDoClique("http://exemplo.com"), null);
  assert.equal(destinoDoClique("javascript:alert(1)"), null);
});

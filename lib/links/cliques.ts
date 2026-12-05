// Métricas próprias, sem cookie e sem dado pessoal: nada de IP, nada de identificador,
// nada do user-agent guardado. Conta cliques e visitas, não pessoas (e o painel diz isso).

export type Dispositivo = "celular" | "tablet" | "computador";
export type Registro = {
  tipo: "visita" | "clique" | "conversao";
  itemId: string | null;
  origem: string;
  campanha: string | null;
  dispositivo: Dispositivo;
  app: "instagram" | "facebook" | "whatsapp" | "navegador";
  topo: string | null;
};

const ROBO =
  /bot\b|bot\/|crawl|spider|slurp|preview|facebookexternalhit|facebookcatalog|whatsapp\/|telegrambot|discordbot|slackbot|twitterbot|linkedinbot|embedly|pinterest|googlebot|bingbot|yandex|baidu|duckduck|applebot|petalbot|semrush|ahrefs|mj12|headlesschrome|lighthouse|pagespeed|gtmetrix|curl\/|wget\/|python-requests|python-urllib|node-fetch|undici|axios|go-http-client|okhttp|java\/|vercel-screenshot|playwright|puppeteer/i;

export function ehRobo(ua: string | null | undefined): boolean {
  if (!ua || ua.length < 12) return true;
  return ROBO.test(ua);
}

export function dispositivo(ua: string): Dispositivo {
  if (/ipad|tablet|kindle|silk|playbook/i.test(ua) || (/android/i.test(ua) && !/mobile/i.test(ua))) return "tablet";
  if (/iphone|ipod|android|mobile|windows phone|blackberry|opera mini/i.test(ua)) return "celular";
  return "computador";
}

export function aplicativo(ua: string): Registro["app"] {
  if (/instagram/i.test(ua)) return "instagram";
  if (/fban|fbav|fb_iab|fbios|messenger/i.test(ua)) return "facebook";
  if (/whatsapp/i.test(ua)) return "whatsapp";
  return "navegador";
}

/** Só letras minúsculas, números e hífen; até 32. Texto livre de query não entra no banco. */
export function limparRotulo(v: string | null | undefined): string | null {
  if (!v) return null;
  const s = v
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 32);
  return s || null;
}

export function origem(params: URLSearchParams, referer: string | null, ua: string): string {
  const declarada = limparRotulo(params.get("o") ?? params.get("utm_source"));
  if (declarada) return declarada;
  const app = aplicativo(ua);
  if (app === "instagram") return "instagram";
  if (app === "facebook") return "facebook";
  let host = "";
  try {
    host = referer ? new URL(referer).hostname : "";
  } catch {
    host = "";
  }
  if (!host) return "direto";
  if (/(^|\.)instagram\.com$/.test(host)) return "instagram";
  if (/(^|\.)(facebook\.com|fb\.me)$/.test(host)) return "facebook";
  if (/whatsapp/.test(host)) return "whatsapp";
  if (/(^|\.)(youtube\.com|youtu\.be)$/.test(host)) return "youtube";
  if (/(^|\.)google\./.test(host)) return "google";
  if (/(^|\.)(guiachurch|guiaservir|guiafollow)\.com$/.test(host)) return "site";
  return "outro";
}

export function registro(args: {
  tipo: Registro["tipo"];
  itemId?: string | null;
  params: URLSearchParams;
  referer: string | null;
  ua: string | null;
  topo?: string | null;
}): Registro | null {
  const ua = args.ua ?? "";
  if (ehRobo(ua)) return null;
  return {
    tipo: args.tipo,
    itemId: args.itemId ?? null,
    origem: origem(args.params, args.referer, ua),
    campanha: limparRotulo(args.params.get("c") ?? args.params.get("utm_campaign")),
    dispositivo: dispositivo(ua),
    app: aplicativo(ua),
    topo: limparRotulo(args.topo ?? null),
  };
}

const HOSTS_DA_CASA = /^(www\.)?(guiachurch|guiaservir|guiafollow)\.com$/;

/**
 * Destino final do clique. O endereço vem SEMPRE do item cadastrado (nunca da query),
 * então não existe redirecionamento aberto. Destinos da casa ganham ?de=links para a
 * inscrição saber de onde a pessoa veio.
 */
export function destinoDoClique(href: string, base = "https://guiachurch.com"): string | null {
  let url: URL;
  try {
    url = new URL(href, base);
  } catch {
    return null;
  }
  if (url.protocol !== "https:") return null;
  const daCasa = href.startsWith("/") || HOSTS_DA_CASA.test(url.hostname);
  if (daCasa && !url.searchParams.has("de")) url.searchParams.set("de", "links");
  if (href.startsWith("/")) return url.pathname + url.search + url.hash;
  return url.toString();
}

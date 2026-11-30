/* O Pix gerado fica no banco (30/11/2026, migração 121). Roda com `npm test`.

   O que este arquivo protege:
     1. A ROTA. /api/followcamp/minha grava o Pix que a página mostrou
        ({ token, gerado }) e o cancela ({ token, cancelado }), pela chave de
        serviço, com o código normalizado (sem o hífen da tela). Código,
        valor ou meio errado nem chega ao banco; banco fora responde 503 e
        banco que recusa, 409. O pedido do carnê continua igual.
     2. O PENDENTE. lerPixPendente nunca lança: sem banco, sem a 121 ou com
        resposta estranha, é null (a página segue como antes).
     3. A PORTA. As três funções da página pessoal são só da chave de
        serviço; a lista da administração está no inventário da porta
        pública e responde SO_ADMIN. A conferência da 121 prova no banco.

   O único dublê é o fetch: a rota e lib/followcamp-banco.ts são o código de
   produção. Nada sai da máquina. */
import { readFileSync } from 'node:fs';
import { register } from 'node:module';

/* a rota importa 'next/server', que no Node puro só resolve com a extensão */
register(new URL('data:text/javascript,' + encodeURIComponent(`
  export async function resolve(spec, ctx, next) {
    return next(spec === 'next/server' ? 'next/server.js' : spec, ctx);
  }
`)));

let mal = 0, feitas = 0;
const ok = (cond, queixa) => { feitas++; if (!cond) { mal++; console.error(`MAL  ${queixa}`); } };

const SUPA = 'http://banco-de-mentira.invalid';
process.env.NEXT_PUBLIC_SUPABASE_URL = SUPA;
process.env.SUPABASE_SERVICE_ROLE = 'chave-de-servico-de-mentira';

let pedidos = [];
let resposta = () => ({ status: 200, corpo: { ok: true } });
globalThis.fetch = async (entrada, init = {}) => {
  const url = String(entrada);
  if (!url.startsWith(SUPA)) throw new Error(`fetch para fora do banco de mentira: ${url}`);
  const corpo = init.body ? JSON.parse(String(init.body)) : null;
  pedidos.push({ url, corpo, chave: init.headers?.apikey });
  const r = resposta(url, corpo);
  if (r === 'cai') throw new TypeError('fetch failed');
  return new Response(JSON.stringify(r.corpo), { status: r.status, headers: { 'content-type': 'application/json' } });
};

const { conferirPixGerado } = await import('../lib/followcamp-minha.ts');
const { lerPixPendente } = await import('../lib/followcamp-banco.ts');
const rota = await import('@/app/api/followcamp/minha/route');
const TOKEN = 'a'.repeat(24);
let ip = 0;
const post = (corpo) => rota.POST(new Request('http://site.invalid/api/followcamp/minha', {
  method: 'POST', headers: { 'content-type': 'application/json', 'x-forwarded-for': `10.0.0.${++ip}` }, body: JSON.stringify(corpo),
}));

/* ------------------------------------------------------------ o validador --- */
{
  const v = conferirPixGerado({ codigo: 'fc27-abcd2345', valor: 50, meio: 'pixdireto' });
  ok(v.ok && v.dados.codigo === 'FC27ABCD2345' && v.dados.valor === 50 && v.dados.meio === 'pixdireto', `código da tela normalizado: ${JSON.stringify(v)}`);
  ok(conferirPixGerado({ codigo: 'FC27ABCD2345', valor: 0.29 }).ok, 'centavos que o float não representa (0,29) passam');
  ok(conferirPixGerado({ codigo: 'FC27ABCD2345', valor: 697 }).dados?.meio === 'pixdireto', 'sem meio, é Pix direto');
  ok(conferirPixGerado({ codigo: 'FC27ABCD2345', valor: 697, meio: 'cartaoLink' }).ok, 'link do cartão também');
  for (const [c, por] of [
    [{ codigo: 'FC27ABCD234I', valor: 50 }, 'letra que o código não usa (I)'],
    [{ codigo: 'FC27ABCD234', valor: 50 }, 'código curto'],
    [{ codigo: 'XX27ABCD2345', valor: 50 }, 'sem FC27'],
    [{ codigo: 'FC27ABCD2345', valor: 0 }, 'valor zero'],
    [{ codigo: 'FC27ABCD2345', valor: 50.001 }, 'fração de centavo'],
    [{ codigo: 'FC27ABCD2345', valor: 10000.01 }, 'acima do teto'],
    [{ codigo: 'FC27ABCD2345', valor: '50' }, 'valor em texto'],
    [{ codigo: 'FC27ABCD2345', valor: 50, meio: 'boleto' }, 'meio que não existe'],
    [null, 'nada'],
  ]) ok(!conferirPixGerado(c).ok, `não passa: ${por}`);
}

/* ---------------------------------------------------------------- a rota --- */
{
  pedidos = []; resposta = () => ({ status: 200, corpo: { ok: true } });
  let r = await post({ token: TOKEN, gerado: { codigo: 'FC27-ABCD2345', valor: 50, meio: 'pixdireto' } });
  let j = await r.json();
  ok(r.status === 200 && j.ok === true, `gravou: ${r.status} ${JSON.stringify(j)}`);
  ok(pedidos.length === 1 && pedidos[0].url === `${SUPA}/rest/v1/rpc/fc27_pix_gerado`, `uma chamada, a fc27_pix_gerado: ${pedidos.map(p => p.url)}`);
  ok(JSON.stringify(pedidos[0]?.corpo) === JSON.stringify({ p: { token: TOKEN, codigo: 'FC27ABCD2345', valor: 50, meio: 'pixdireto' } }),
    `o corpo, sem hífen: ${JSON.stringify(pedidos[0]?.corpo)}`);
  ok(pedidos[0]?.chave === 'chave-de-servico-de-mentira', 'pela chave de serviço');

  pedidos = [];
  r = await post({ token: TOKEN, cancelado: 'fc27-abcd2345' });
  ok(r.status === 200 && pedidos[0]?.url === `${SUPA}/rest/v1/rpc/fc27_pix_cancelar`
    && JSON.stringify(pedidos[0]?.corpo) === JSON.stringify({ p: { token: TOKEN, codigo: 'FC27ABCD2345' } }), `cancelou: ${JSON.stringify(pedidos[0])}`);

  pedidos = [];
  for (const corpo of [
    { token: TOKEN, gerado: { codigo: 'FC27ABCD234I', valor: 50 } },
    { token: TOKEN, gerado: { codigo: 'FC27ABCD2345', valor: -1 } },
    { token: TOKEN, cancelado: 'nada' },
    { token: 'nao-e-token', gerado: { codigo: 'FC27ABCD2345', valor: 50 } },
  ]) {
    r = await post(corpo);
    ok(r.status === 400 && (await r.json()).ok === false, `recusa sem ir ao banco: ${JSON.stringify(corpo)} -> ${r.status}`);
  }
  ok(pedidos.length === 0, `nada disso chegou ao banco: ${pedidos.length}`);

  resposta = () => ({ status: 200, corpo: { ok: false, erro: 'LINK_INVALIDO' } });
  r = await post({ token: TOKEN, gerado: { codigo: 'FC27ABCD2345', valor: 50 } });
  ok(r.status === 409 && (await r.json()).ok === false, `o banco recusou: 409 (${r.status})`);
  resposta = () => 'cai';
  r = await post({ token: TOKEN, gerado: { codigo: 'FC27ABCD2345', valor: 50 } });
  ok(r.status === 503 && (await r.json()).ok === false, `banco fora: 503 (${r.status})`);
  resposta = () => ({ status: 404, corpo: { code: 'PGRST202' } });
  r = await post({ token: TOKEN, gerado: { codigo: 'FC27ABCD2345', valor: 50 } });
  ok(r.status === 503, `sem a 121 no banco: 503 (${r.status})`);
}

/* ------------------------------------------------------------- o pendente --- */
{
  const pix = { codigo: 'FC27ABCD2345', valor: 50, meio: 'pixdireto', criado_em: '2026-11-30T17:21:00Z' };
  resposta = () => ({ status: 200, corpo: { ok: true, pix } });
  pedidos = [];
  const p = await lerPixPendente(TOKEN);
  ok(p?.codigo === 'FC27ABCD2345' && pedidos[0]?.url === `${SUPA}/rest/v1/rpc/fc27_pix_pendente`
    && JSON.stringify(pedidos[0]?.corpo) === JSON.stringify({ p_token: TOKEN }), `leu o pendente: ${JSON.stringify(p)}`);
  for (const [resp, por] of [
    [() => ({ status: 200, corpo: { ok: true, pix: null } }), 'nenhum'],
    [() => ({ status: 200, corpo: { ok: true, pix: { ...pix, codigo: '<script>' } } }), 'código estranho'],
    [() => ({ status: 200, corpo: { ok: false, erro: 'LINK_INVALIDO' } }), 'link inválido'],
    [() => ({ status: 404, corpo: { code: 'PGRST202' } }), 'sem a 121'],
    [() => 'cai', 'banco fora'],
  ]) {
    resposta = resp;
    ok(await lerPixPendente(TOKEN) === null, `pendente null: ${por}`);
  }
  const guardada = process.env.SUPABASE_SERVICE_ROLE;
  delete process.env.SUPABASE_SERVICE_ROLE;
  pedidos = [];
  ok(await lerPixPendente(TOKEN) === null && pedidos.length === 0, 'sem a chave de serviço, null e nenhuma chamada');
  process.env.SUPABASE_SERVICE_ROLE = guardada;
}

/* --------------------------------------------------------------- a porta --- */
{
  const SQL = readFileSync('supabase/121-o-pix-gerado-fica-no-banco.sql', 'utf8');
  for (const fn of ['fc27_pix_gerado(jsonb)', 'fc27_pix_cancelar(jsonb)', 'fc27_pix_pendente(text)']) {
    ok(SQL.includes(`revoke all on function public.${fn} from public, anon, authenticated`) && SQL.includes(`grant execute on function public.${fn} to service_role`),
      `${fn}: só a chave de serviço`);
    ok(!new RegExp(`grant execute on function public\\.${fn.replace(/[()]/g, '\\$&')} to (anon|authenticated)`).test(SQL), `${fn}: nunca para anon`);
  }
  ok(SQL.includes("('fc27_pix_gerados(p_token text)',") && /m\.papel <> 'admin' then return jsonb_build_object\('ok', false, 'erro', 'SO_ADMIN'\)/.test(SQL),
    'a lista da administração está no inventário e responde SO_ADMIN');
  ok(SQL.includes('revoke all on followcamp.pix_gerados from public, anon, authenticated;'), 'a tabela não se lê de fora');
  ok(/raise exception 'CONF121_DESFAZ'/.test(SQL) && /OK 121/.test(SQL), 'a 121 tem a conferência que se desfaz');
  const TELA = readFileSync('components/followcamp/Minha.tsx', 'utf8');
  ok(/gerado: \{ codigo, valor: valor \/ 100, meio \}/.test(TELA) && /cancelado: codigo/.test(TELA), 'a página manda o gerado (em reais) e o cancelado');
}

console.log(`followcamp-pix-gerado: ${feitas - mal}/${feitas} ${mal ? 'FALHOU' : 'ok'}`);
process.exit(mal ? 1 : 0);

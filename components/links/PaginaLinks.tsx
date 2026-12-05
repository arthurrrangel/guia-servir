// A página guiachurch.com/links. Componente de servidor, sem estado: recebe a Pagina pronta
// (lib/links/destaques.ts) e desenha. Todo clique passa por /links/ir/<id> (conta e redireciona;
// funciona sem JavaScript). O único JavaScript é o relógio da contagem e o aviso de visita.
import type { ReactNode } from "react";
import type { Pagina, Pontuado, Topo } from "@/lib/links/destaques";
import { horaCurta, nomeDoDia, partesSP } from "@/lib/links/tempo";
import type { Pregacao } from "@/lib/links/tipos";
import type { Evento } from "@/lib/site/medir";
import { Simbolo } from "@/components/Marca";
import { Raios } from "@/components/virada/Abertura";
import Relogio from "./Relogio";
import { Icone, type NomeIcone } from "./Icone";
import { ContagemViva } from "./ContagemViva";
import { IGREJA } from "@/lib/igreja";

const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

const ir = (id: string) => `/links/ir/${id}`;

/* Os cliques que o Medidor do site já conhece (lib/site/medir.ts): vão para a
   Vercel e, com o aceite, para o Pixel. A contagem por link é a nossa (/links/ir). */
const MEDIR: Partial<Record<string, Evento>> = {
  "como-chegar": "mapa",
  avisar: "avisou_que_vai",
  oracao: "whatsapp",
  whatsapp: "whatsapp",
  servir: "quero_servir",
};

/** "quinta, 19h30": o dia da semana e a hora (a data já está no bloco ao lado). */
function diaEHora(iso: string): string {
  const d = new Date(iso);
  return `${nomeDoDia(partesSP(d).diaSemana)}, ${horaCurta(d)}`;
}

/** A linha de data de um evento: o rótulo dele quando tem vários dias ("05 a 10 de fevereiro"). */
function quandoDoEvento(item: Pontuado): string {
  if (item.acontecendo) return "Acontecendo agora";
  if (!item.evento) return "";
  return item.evento.rotulo ?? diaEHora(item.evento.inicio);
}

/** Copy de cada encontro: frases do próprio site (/eventos e /cultos). */
const LINHA_ENCONTRO: Record<string, string> = {
  celebracao: "Louvor, Palavra, oração e café.",
  follow: "Mesma casa, mesma fé, outra energia.",
};

const SEGUNDA_ACAO: Record<string, { id: string; rotulo: string }> = {
  celebracao: { id: "avisar", rotulo: "Avisar que vou" },
  follow: { id: "follow", rotulo: "Conhecer o Follow" },
};

function quandoComoFrase(quando: string): string {
  // "hoje, 19h" → "às 19h" | "domingo, 10h" → "domingo às 10h" | "31/12, 19h30" → "31/12 às 19h30"
  const [dia, hora] = quando.split(", ");
  if (!hora) return quando;
  if (dia === "hoje" || dia === "amanhã") return `às ${hora}`;
  return `${dia} às ${hora}`;
}

function chapeuDoQuando(quando: string, padrao: string): string {
  if (quando.startsWith("hoje")) return "Hoje";
  if (quando.startsWith("amanhã")) return "Amanhã";
  return padrao;
}

/** Igual ao chapéu do site: a palavra forte, o ponto e o resto em peso leve. */
function Chapeu({ forte, resto, vivo = false }: { forte: string; resto?: string; vivo?: boolean }) {
  return (
    <p className={vivo ? "lk-chapeu lk-chapeu-vivo" : "lk-chapeu"}>
      <b>{forte}</b>
      {resto && (
        <>
          <i aria-hidden="true" />
          <span>{resto}</span>
        </>
      )}
    </p>
  );
}

function Contagem({ alvo, texto, prefixo = "Começa" }: { alvo: string; texto: string; prefixo?: string }) {
  return (
    <p className="lk-contagem">
      <Icone nome="relogio" tamanho={16} />
      <span>
        {prefixo} <ContagemViva alvo={alvo} texto={texto} />
      </span>
    </p>
  );
}

function Botao({ id, children, principal = false, icone }: { id: string; children: ReactNode; principal?: boolean; icone?: NomeIcone }) {
  return (
    <a className={principal ? "lk-botao lk-botao-principal" : "lk-botao"} href={ir(id)} data-medir={MEDIR[id]}>
      {icone && <Icone nome={icone} tamanho={18} />}
      <span>{children}</span>
    </a>
  );
}

function Capa({ videoId, alt }: { videoId: string; alt: string }) {
  return (
    <span className="lk-capa">
      <img src={`/tv/capa/${videoId}-g.jpg`} alt={alt} width={640} height={360} loading="eager" decoding="async" />
      <span className="lk-capa-play" aria-hidden="true">
        <Icone nome="play" tamanho={20} />
      </span>
    </span>
  );
}

function DataBloco({ inicio }: { inicio: string }) {
  const p = partesSP(new Date(inicio));
  return (
    <span className="lk-data" aria-hidden="true">
      <span className="lk-data-mes">{MESES[p.mes - 1]}</span>
      <span className="lk-data-dia">{p.dia}</span>
    </span>
  );
}

/** A peça principal do ApVirada.pdf, como o guiachurch.com/virada a desenha: as formas em degradê,
 *  os fogos, o 2027 da arte com as duas palavras, a pílula da data e o endereço. */
function TopoVirada({ topo }: { topo: Extract<Topo, { tipo: "evento" }> }) {
  const { item } = topo;
  const falta = topo.contagem.replace(/^em /, "");
  const chapeu = item.acontecendo ? "Acontecendo agora" : /dias?$/.test(falta) ? `Faltam ${falta}` : `Começa ${topo.contagem}`;
  return (
    <section className="lk-topo lk-topo-virada" aria-labelledby="lk-topo-titulo">
      <div className="lk-vr-arte" aria-hidden="true">
        <i className="lk-vr-f arco" />
        <i className="lk-vr-f aba" />
        <i className="lk-vr-f disco" />
        <Raios className="lk-vr-fogos-a" />
        <Raios className="lk-vr-fogos-b" />
      </div>
      <p className="lk-vr-selo">
        <i aria-hidden="true" />
        {chapeu}
      </p>
      <h2 id="lk-topo-titulo" className="lk-vr-marca">
        <img
          src="/site/virada-2027.webp"
          srcSet="/site/virada-2027-s.webp 909w, /site/virada-2027.webp 1818w"
          sizes="(max-width: 560px) 72vw, 380px"
          width={1818}
          height={928}
          alt="Virada 2027 na GUIA"
          decoding="async"
        />
        <svg viewBox="0 0 909 464" aria-hidden="true" focusable="false">
          <text x="530 590 699 762 823 871" y="74" fontSize="27.5">
            NAGUIA
          </text>
          <text x="15 93 157 232 311 386" y="438" fontSize="33">
            VIRADA
          </text>
        </svg>
      </h2>
      <p className="lk-vr-data">
        <span className="lk-so-leitor">31 de dezembro, 19h30</span>
        <span aria-hidden="true">31.DEZ</span>
        <i aria-hidden="true" />
        <span aria-hidden="true">19H30</span>
      </p>
      {item.evento?.local && <p className="lk-vr-endereco">{item.evento.local.replace(", Barra", " - Barra")}</p>}
      {item.apoio && <p className="lk-vr-linha">{item.apoio}.</p>}
      <div className="lk-acoes">
        <Botao id={item.id} principal>
          {item.evento?.inscricao ? "Garantir minha vaga" : "Saber mais"}
        </Botao>
      </div>
    </section>
  );
}

function TopoCartao({ topo }: { topo: Topo }) {
  if (topo.tipo === "evento" && topo.item.tema === "virada-2027") return <TopoVirada topo={topo} />;
  switch (topo.tipo) {
    case "ao-vivo":
      return (
        <section className="lk-topo lk-topo-vivo" aria-labelledby="lk-topo-titulo">
          <a className="lk-topo-midia" href={ir("ao-vivo")} tabIndex={-1} aria-hidden="true">
            <Capa videoId={topo.videoId} alt="" />
          </a>
          <Chapeu vivo forte="Ao vivo" resto="GUIA Church TV" />
          <h2 id="lk-topo-titulo" className="lk-topo-titulo">
            {topo.titulo || "Culto ao vivo"}
          </h2>
          <div className="lk-acoes">
            <Botao id={"ao-vivo"} principal icone="play">
              Assistir agora
            </Botao>
            <Botao id={"como-chegar"} icone="mapa">
              Como chegar
            </Botao>
          </div>
        </section>
      );

    case "culto-agora": {
      const ate = horaCurta(new Date(topo.fim));
      return (
        <section className="lk-topo" aria-labelledby="lk-topo-titulo">
          <Chapeu vivo forte="Agora" resto={IGREJA.rua} />
          <h2 id="lk-topo-titulo" className="lk-topo-titulo">
            {topo.nome}, <em>agora</em>
          </h2>
          <p className="lk-topo-linha">Até as {ate}. Ainda dá tempo de chegar.</p>
          <div className="lk-acoes">
            <Botao id={"como-chegar"} principal icone="mapa">
              Como chegar
            </Botao>
            {topo.transmissao === "provavel" && (
              <Botao id={"ao-vivo"} icone="play">
                Assistir
              </Botao>
            )}
          </div>
        </section>
      );
    }

    case "proximo": {
      const segunda = SEGUNDA_ACAO[topo.encontroId];
      return (
        <section className="lk-topo" aria-labelledby="lk-topo-titulo">
          <Chapeu forte={chapeuDoQuando(topo.quando, "Próximo culto")} resto={IGREJA.rua} />
          <h2 id="lk-topo-titulo" className="lk-topo-titulo">
            {topo.nome}, <em>{quandoComoFrase(topo.quando)}</em>
          </h2>
          {LINHA_ENCONTRO[topo.encontroId] && <p className="lk-topo-linha">{LINHA_ENCONTRO[topo.encontroId]}</p>}
          <Contagem alvo={topo.alvo} texto={topo.contagem} />
          <div className="lk-acoes">
            <Botao id={"como-chegar"} principal icone="mapa">
              Como chegar
            </Botao>
            {segunda && <Botao id={segunda.id}>{segunda.rotulo}</Botao>}
          </div>
          {topo.live && (
            <a className="lk-faixa-live" href={ir("transmissao")}>
              <span className="lk-faixa-icone" aria-hidden="true">
                <Icone nome="youtube" tamanho={18} />
              </span>
              <span className="lk-faixa-texto">
                <strong>Também ao vivo no YouTube</strong>
                <span>{topo.live.titulo}</span>
              </span>
              <Icone nome="seta" tamanho={18} />
            </a>
          )}
        </section>
      );
    }

    case "evento": {
      const { item } = topo;
      const chapeu = item.acontecendo
        ? "Acontecendo agora"
        : item.quando?.startsWith("hoje")
          ? "É hoje"
          : item.quando?.startsWith("amanhã")
            ? "É amanhã"
            : `Faltam ${topo.contagem.replace(/^em /, "")}`;
      return (
        <section className="lk-topo lk-topo-evento" aria-labelledby="lk-topo-titulo">
          <div className="lk-topo-evento-cabeca">
            {item.evento && <DataBloco inicio={item.evento.inicio} />}
            <div>
              <Chapeu vivo={Boolean(item.acontecendo)} forte={chapeu} />
              <h2 id="lk-topo-titulo" className="lk-topo-titulo">
                {item.titulo}
              </h2>
            </div>
          </div>
          <p className="lk-topo-linha">
            {item.quando}
            {item.evento?.local ? `, ${item.evento.local.split(",").slice(-1)[0]?.trim()}` : ""}
          </p>
          {item.apoio && <p className="lk-topo-linha lk-topo-linha-2">{item.apoio}</p>}
          {/* O chapéu já diz "Faltam N dias"; o relógio só aparece quando a conta é em horas. */}
          {!item.acontecendo && !/dias$/.test(topo.contagem) && <Contagem alvo={topo.alvo} texto={topo.contagem} />}
          <div className="lk-acoes">
            <Botao id={item.id} principal>
              {item.evento?.inscricao ? "Garantir minha vaga" : "Saber mais"}
            </Botao>
          </div>
        </section>
      );
    }

    case "pregacao":
      return (
        <section className="lk-topo lk-topo-vivo" aria-labelledby="lk-topo-titulo">
          <a className="lk-topo-midia" href={ir("pregacao")} tabIndex={-1} aria-hidden="true">
            <Capa videoId={topo.pregacao.videoId} alt="" />
          </a>
          <Chapeu forte="Pra ver de novo" resto="GUIA Church TV" />
          <h2 id="lk-topo-titulo" className="lk-topo-titulo">
            {topo.pregacao.titulo}
          </h2>
          <div className="lk-acoes">
            <Botao id={"pregacao"} principal icone="play">
              Assistir a mensagem
            </Botao>
          </div>
        </section>
      );

    case "campanha":
      return (
        <section className="lk-topo" aria-labelledby="lk-topo-titulo">
          {topo.item.imagem && (
            <a className="lk-topo-midia" href={ir(topo.item.id)} tabIndex={-1} aria-hidden="true">
              <span className="lk-capa">
                <img src={topo.item.imagem} alt="" width={640} height={360} />
              </span>
            </a>
          )}
          <Chapeu forte="Destaque" />
          <h2 id="lk-topo-titulo" className="lk-topo-titulo">
            {topo.item.titulo}
          </h2>
          {topo.item.apoio && <p className="lk-topo-linha">{topo.item.apoio}</p>}
          <div className="lk-acoes">
            <Botao id={topo.item.id} principal>
              Saber mais
            </Botao>
          </div>
        </section>
      );

    default:
      return null;
  }
}

function Destaque({ item }: { item: Pontuado }) {
  return (
    <a className="lk-destaque" href={ir(item.id)} data-medir={MEDIR[item.id]}>
      {item.evento ? (
        <DataBloco inicio={item.evento.inicio} />
      ) : (
        <span className="lk-destaque-icone" aria-hidden="true">
          <Icone nome={item.icone ?? "link"} />
        </span>
      )}
      <span className="lk-texto">
        <strong>{item.titulo}</strong>
        {item.evento ? <span>{quandoDoEvento(item)}</span> : item.apoio && <span>{item.apoio}</span>}
      </span>
      <span className="lk-seta" aria-hidden="true">
        <Icone nome="seta" tamanho={18} />
      </span>
    </a>
  );
}

function Linha({ item }: { item: Pontuado }) {
  return (
    <li>
      <a className="lk-linha" href={ir(item.id)} data-medir={MEDIR[item.id]}>
        {item.evento ? (
          <DataBloco inicio={item.evento.inicio} />
        ) : (
          <span className="lk-linha-icone" aria-hidden="true">
            <Icone nome={item.icone ?? "link"} />
          </span>
        )}
        <span className="lk-texto">
          <strong>{item.titulo}</strong>
          {item.evento ? (
            <span>{quandoDoEvento(item)}</span>
          ) : (
            item.apoio && <span>{item.apoio}</span>
          )}
        </span>
        <Icone nome="seta" tamanho={16} />
      </a>
    </li>
  );
}

function Grupo({ grupo }: { grupo: Pagina["grupos"][number] }) {
  return (
    <section className="lk-secao" aria-labelledby={`lk-g-${grupo.grupo}`}>
      <h2 className="lk-secao-titulo" id={`lk-g-${grupo.grupo}`}>
        {grupo.titulo}
      </h2>
      <ul className="lk-lista">
        {grupo.itens.map((i) => (
          <Linha key={i.id} item={i} />
        ))}
      </ul>
    </section>
  );
}

function Mensagem({ pregacao }: { pregacao: Pregacao }) {
  return (
    <a className="lk-mensagem" href={ir("pregacao")}>
      <Capa videoId={pregacao.videoId} alt="" />
      <span className="lk-texto">
        <span className="lk-mensagem-rotulo">A última mensagem</span>
        <strong>{pregacao.titulo}</strong>
      </span>
    </a>
  );
}

const TITULO: Record<Pagina["tema"], ReactNode> = {
  casa: (
    <>
      Existe um lugar <em>para você.</em>
    </>
  ),
  // A frase da própria identidade (ApVirada.pdf, tela 5)
  "virada-2027": "Um novo ano na presença de Deus",
};

export function PaginaLinks({ pagina }: { pagina: Pagina }) {
  const acompanhe = pagina.grupos.find((g) => g.grupo === "acompanhe");
  const comece = pagina.grupos.filter((g) => g.grupo === "comece");
  const depois = pagina.grupos.filter((g) => g.grupo !== "acompanhe" && g.grupo !== "comece");
  const virada = pagina.tema === "virada-2027";
  return (
    <div className="lk-fundo" data-tema={pagina.tema}>
      {virada && (
        <div className="lk-vr-cena" aria-hidden="true">
          <Raios className="lk-vr-cena-fogos" />
        </div>
      )}
    <main className="lk" data-momento={pagina.momento} data-topo={pagina.topo.tipo}>
      <header className="lk-cabeca">
        <a className="lk-marca" href="/" aria-label="GUIA Church, ir para o site">
          <Simbolo className="lk-simbolo" />
        </a>
        <p className="lk-cabeca-chapeu">
          <b>GUIA Church</b> · Igreja na Barra da Tijuca
        </p>
        <h1 className="lk-cabeca-titulo">{TITULO[pagina.tema]}</h1>
      </header>

      <TopoCartao topo={pagina.topo} />

      {pagina.destaques.length > 0 && (
        <section className="lk-secao" aria-label="Em destaque">
          <div className="lk-destaques">
            {pagina.destaques.map((d) => (
              <Destaque key={d.id} item={d} />
            ))}
          </div>
        </section>
      )}

      {comece.map((g) => (
        <Grupo key={g.grupo} grupo={g} />
      ))}

      {(pagina.pregacao || acompanhe) && (
        <section className="lk-secao" aria-labelledby="lk-g-acompanhe">
          <h2 className="lk-secao-titulo" id="lk-g-acompanhe">
            Acompanhe
          </h2>
          {pagina.pregacao && <Mensagem pregacao={pagina.pregacao} />}
          {acompanhe && (
            <ul className="lk-lista">
              {acompanhe.itens.map((i) => (
                <Linha key={i.id} item={i} />
              ))}
            </ul>
          )}
        </section>
      )}

      {depois.map((g) => (
        <Grupo key={g.grupo} grupo={g} />
      ))}

      <footer className="lk-pe">
        <nav className="lk-redes" aria-label="Redes da GUIA">
          <a href={ir("instagram")} aria-label="Instagram da GUIA Church">
            <Icone nome="instagram" />
          </a>
          <a href={ir("youtube")} aria-label="GUIA Church TV no YouTube">
            <Icone nome="youtube" />
          </a>
          <a href={ir("whatsapp")} aria-label="WhatsApp da GUIA Church" data-medir="whatsapp">
            <Icone nome="whatsapp" />
          </a>
        </nav>
        <p>
          {IGREJA.rua}, {IGREJA.bairro}
        </p>
        <p>
          <a href="/">guiachurch.com</a>
          <span aria-hidden="true"> · </span>
          <a href="/privacidade">Privacidade</a>
        </p>
      </footer>
      <Relogio geradoEm={pagina.geradoEm} />
    </main>
    </div>
  );
}

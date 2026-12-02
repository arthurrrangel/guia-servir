import type { Metadata, Viewport } from 'next';
import { og } from '@/lib/site/meta';
import { IGREJA, SITE_IGREJA } from '@/lib/igreja';
import { VIRADA, MAX_POR_RESERVA, whatsDuvida } from '@/lib/virada';
import { Chapeu, Pil, Img, Fecho, Vozes, Sede, SerifaCab, FaixaPerguntas, Visto, Seta, ligaTexto, liga } from '@/components/site/Blocos';
import { Schema } from '@/components/site/Schema';
import ReservaVirada from '@/components/site/ReservaVirada';
import Abertura, { Raios } from '@/components/virada/Abertura';
import Faiscas from '@/components/virada/Faiscas';
import Fogos from '@/components/virada/Fogos';
import BarraReserva from '@/components/virada/BarraReserva';
import { ContagemVirada, InscritosVirada } from '@/components/virada/Ingresso';
import Letreiro from '@/components/virada/Letreiro';

/* =============================================================================
   /virada — A VIRADA 2027 · 21/11/2026

   A landing page da noite de 31 de dezembro, com a copy do Arthur
   (Virada_2027_landing_page.pdf) na identidade do guiachurch.com, e a
   reserva, com no máximo VIRADA.capacidade inscritos (200 desde 01/12/2026;
   eram 150), gravada pelo site (app/api/virada,
   migração 118). O QR impresso aponta para cá.

   O que a copy deixou entre colchetes não vai ao ar com colchete (a regra
   dele desde 23/10): a data de fim das reservas e "como chego até lá" ficam
   fora até ele mandar (o endereço veio em 02/12, na arte da identidade);
   "quantas pessoas" vale a regra de lib/virada.ts (até 6 por reserva,
   contando quem reserva), que é a que o formulário aplica; o contato é o
   WhatsApp da igreja.

   A IDENTIDADE DA NOITE (02/12/2026, "Atualize o site com essa IDV", com o
   ApVirada.pdf): a página deixa a noite preta e o laranja da casa e veste a
   identidade da Virada, só aqui. O creme (#f5e8d6), o marrom (#823f35) e o
   degradê do pêssego ao telha (#e3a97e, #ca6c4a); a abertura é a arte
   (components/virada/Abertura.tsx); a letra é uma só, em dois pesos (a
   identidade é "Bold" e "Medium", sem serifa). A folha é
   app/(igreja)/virada/virada.css, que diz como o tema fica preso a esta
   página. A copy é a mesma; entrou o endereço que a arte traz.

   AS RODADAS "MAIS COMERCIAL" E "CHAMATIVO" (21 e 22/11/2026), dentro da
   identidade da casa (ele já reprovou página fora dela) e sem inventar fato:
     · 21/11: as chamadas dizem o que a pessoa ganha ("Garantir meu lugar") e
       a principal é laranja, só nesta página; o relógio até a noite; a linha
       do tempo da programação; a barra da reserva no celular; "Convidar
       alguém" depois de reservar. "Não terá ceia na virada": o culto é
       louvor e palavra.
     · 22/11 ("pra mobile principalmente", "fotos melhores", "comercialmente
       agressivo", "entrada franca", "fogos de artifício", "jantar para
       família", "150 pessoas máximo de inscritos", "ir totalizando a
       quantidade de inscritos"): o herói passa a ser a cantora de braços
       abertos, em cor, com fogos de artifício desenhados no alto da foto; o
       selo que pulsa com os dias e os inscritos; o letreiro; a faixa laranja
       com o relógio, o contador de inscritos ao vivo (com a 118) e os quatro
       argumentos dele; os cartões do que a noite tem (a família, as crianças,
       o culto, os fogos); a chamada depois da programação.
   ============================================================================= */

const DESCRICAO = `${VIRADA.dataLonga}, no ${VIRADA.local}, ${VIRADA.bairro}. Entrada franca, jantar para a família e fogos de artifício. Máximo de ${VIRADA.capacidade} inscritos.`;

export const metadata: Metadata = {
  title: VIRADA.nome,
  description: DESCRICAO,
  alternates: { canonical: '/virada' },
  /* o cartão é a arte da identidade (02/12/2026): a versão própria troca o endereço só desta imagem */
  openGraph: og('igreja', '/virada', `${VIRADA.nome}: entre em 2027 na presença de Deus`, DESCRICAO, '/og-virada.jpg',
    `${VIRADA.nome} na GUIA: 31 de dezembro, ${VIRADA.chegada}, ${VIRADA.endereco}, ${VIRADA.bairro}`, '20261202'),
};

/* a barra do navegador no celular na cor da barra desta página (o marrom da identidade, e não a noite da casa) */
export const viewport: Viewport = {
  width: 'device-width', initialScale: 1, themeColor: '#823f35',
  colorScheme: 'light', viewportFit: 'cover',
};

/* a programação da noite, como está na copy (22/11: "jantar para família" e
   "fogos de artifício", nas palavras dele) */
const NOITE: ReadonlyArray<{ h: string; t: string; d: string; declaracao?: string }> = [
  { h: '19h30', t: 'Chegada e Momento de Reflexão', d: 'Um tempo para desacelerar e lembrar das bondades que Deus fez em 2026. Ao entrar, você é convidado a parar por alguns instantes, olhar para trás com gratidão e deixar que a presença de Deus acalme o coração antes da noite.' },
  { h: '20h', t: 'Jantar para a família', d: 'Uma mesa farta, com tempo para conversar e se conectar com quem está ao seu lado.' },
  { h: '21h30', t: 'Muro das Bondades', d: 'Em cada mesa, um cartão dourado: “A bondade de Deus na minha vida em 2026 foi…”. Escreva seu testemunho e prenda no muro.' },
  { h: '22h', t: 'Culto da virada', d: 'Louvor e palavra do Pr. Altomir.' },
  { h: '23h35', t: 'Oração da virada', d: 'Luzes apagadas, só a cortina de luz. A igreja ora em pé por saúde, famílias, propósito e portas abertas.' },
  { h: '23h50', t: 'Cortejo de luzes', d: 'Você recebe uma vela de LED e caminha até o campo com a igreja inteira.' },
  { h: '0h', t: 'Fogos de artifício e declaração de 2027', d: 'Todos juntos leem a declaração:',
    declaracao: 'Viveremos a Sua bondade. Cresceremos para alcançar mais vidas. Avançaremos para o Seu propósito. Daremos a Ele toda a glória. Soli Deo Gloria!' },
  { h: '0h15', t: 'Brinde, abraços e sobremesa', d: 'Brinde sem álcool e tempo para celebrar com a família e os irmãos.' },
];

/* os quatro argumentos dele, na faixa do ingresso, com um desenho cada */
const I = { width: 28, height: 28, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, 'aria-hidden': true };
const ARGUMENTOS = [
  { t: 'Entrada franca', d: 'É só garantir o lugar', ico: <svg {...I}><path d="M3 8a2 2 0 0 0 2-2h14a2 2 0 0 0 2 2v2a2 2 0 0 0 0 4v2a2 2 0 0 0-2 2H5a2 2 0 0 0-2-2v-2a2 2 0 0 0 0-4Z" /><path d="M14 6v12" strokeDasharray="2 2.4" /></svg> },
  { t: 'Jantar para a família', d: 'Às 20h, mesa farta', ico: <svg {...I}><path d="M7 3v8M5 3v5a2 2 0 0 0 4 0V3M7 11v10" /><path d="M17 21V3c-2.2 1.2-3 3.6-3 6.5V13h3" /></svg> },
  { t: 'Fogos de artifício', d: 'À meia-noite, todos juntos', ico: <svg {...I}><path d="M12 3v4M12 17v4M3 12h4M17 12h4M5.6 5.6l2.8 2.8M15.6 15.6l2.8 2.8M5.6 18.4l2.8-2.8M15.6 8.4l2.8-2.8" /><circle cx="12" cy="12" r="1.6" /></svg> },
  /* "acabar, acabou" presos (espaço inquebrável): no celular a frase
     quebra em "Quando / acabar, acabou", sem a palavra sozinha no fim */
  { t: `Só ${VIRADA.capacidade} lugares`, d: 'Quando acabar,\u00a0acabou', ico: <svg {...I}><circle cx="9" cy="8" r="3.2" /><path d="M3 20c.6-3.4 3-5.5 6-5.5s5.4 2.1 6 5.5" /><path d="M16 5.2a3 3 0 0 1 0 5.6M18 14.8c1.7.8 2.8 2.6 3.1 5.2" /></svg> },
];

/* os cartões do que a noite tem: três fotos da igreja e os fogos desenhados */
const CARTOES = [
  { lugar: 'virada-familia', t: 'Jantar para a família', d: 'Às 20h' },
  { lugar: 'virada-criancas', t: 'Atividades para as crianças', d: 'Durante o jantar' },
  { lugar: 'virada-culto', t: 'Culto da virada', d: 'Às 22h, louvor e palavra' },
] as const;

const PARA_QUEM = [
  'Para quem quer começar 2027 com fé, e não só com metas.',
  'Para quem atravessa um ano difícil e precisa de um lugar de oração.',
  'Para quem já caminha com a igreja e quer viver esse marco em comunidade.',
  'Para famílias: uma noite com atividades para as crianças, jantar juntos e muita adoração em família.',
];

const PERGUNTAS = [
  { q: 'A entrada é franca?', r: `Sim, a entrada é franca. A reserva só garante o seu lugar, porque são no máximo ${VIRADA.capacidade} inscritos.` },
  { q: 'Onde será o evento?', r: `${VIRADA.local}: ${VIRADA.endereco}, ${VIRADA.bairro}.` },
  { q: 'Quais dados preciso informar para reservar?', r: 'Nome completo, CPF, e-mail e telefone para contato.' },
  { q: 'Preciso ser membro da igreja?', r: 'Não. Membros, famílias e visitantes podem reservar. No formulário, você informa se é membro ou visitante.' },
  { q: 'Crianças podem ir?', r: 'Sim. A noite tem atividades para as crianças durante o jantar, com muita adoração em família.' },
  { q: 'Quantas pessoas posso reservar?', r: `Até ${MAX_POR_RESERVA} pessoas numa reserva, contando você. Cada pessoa conta nos ${VIRADA.capacidade} lugares.` },
];

export default function Virada() {
  return (
    <>
      <Schema dados={{
        '@context': 'https://schema.org', '@type': 'Event',
        name: VIRADA.nome, description: DESCRICAO,
        startDate: '2026-12-31T19:30:00-03:00', endDate: '2027-01-01T01:00:00-03:00',
        eventStatus: 'https://schema.org/EventScheduled', eventAttendanceMode: 'https://schema.org/OfflineEventAttendanceMode',
        location: { '@type': 'Place', name: VIRADA.local, address: { '@type': 'PostalAddress', streetAddress: VIRADA.endereco, addressLocality: `${VIRADA.bairro}, Rio de Janeiro`, addressRegion: 'RJ', addressCountry: 'BR' } },
        organizer: { '@type': 'Organization', name: IGREJA.nome, url: SITE_IGREJA },
        isAccessibleForFree: true, maximumAttendeeCapacity: VIRADA.capacidade,
        offers: { '@type': 'Offer', price: 0, priceCurrency: 'BRL', url: `${SITE_IGREJA}/virada#reserva`, availability: 'https://schema.org/LimitedAvailability' },
        url: `${SITE_IGREJA}/virada`, image: `${SITE_IGREJA}/og-virada.jpg`,
      }} />

      <Abertura />

      <Letreiro />

      {/* O INGRESSO: a faixa do pêssego, com o relógio, os inscritos ao vivo (com a
          118), os quatro argumentos e a chamada */}
      <section id="ingresso" className="s-faixa vr-faixa-ouro" aria-labelledby="t-vr-ingresso">
        <div className="s-in vr-ingresso s-rev">
          <Chapeu forte={VIRADA.nome} resto={`Máximo de ${VIRADA.capacidade} inscritos`} />
          <ContagemVirada id="t-vr-ingresso" />
          <p className="s-lead">{ligaTexto(`31 de dezembro, a partir das ${VIRADA.chegada}, no ${VIRADA.local}.`)}</p>
          <InscritosVirada />
          <ul className="vr-argumentos">
            {ARGUMENTOS.map(a => <li key={a.t}>{a.ico}<b>{liga(a.t)}</b><span>{a.d}</span></li>)}
          </ul>
          <div className="s-acoes centro"><Pil href="#reserva" tom="preta" className="vr-grande">Garantir meu lugar <Seta /></Pil></div>
        </div>
      </section>

      <section className="s-faixa papel" aria-labelledby="t-vr-2027">
        <div className="s-in">
          <Sede className="topo" />
          <div className="s-cab centro s-rev vr-abre">
            <Vozes id="t-vr-2027" className="s-h2 media" it="para 2027?">Você já sabe o que quer para 2027?</Vozes>
            <p className="s-lead">{ligaTexto('Todo fim de ano a gente faz planos, promessas e pedidos. Mas e se desta vez a virada começasse diante de Deus, e não só diante das metas?')}</p>
            <p className="s-lead">{ligaTexto('Moisés pediu para ver a glória de Deus, e em Cristo nós a vemos. Esta noite é para parar, olhar e entrar em 2027 com o coração em oração.')}</p>
          </div>
          {/* o que a noite tem: a família, as crianças, o culto e os fogos */}
          <ul className="vr-cartoes s-rev d1">
            {CARTOES.map(c => (
              <li key={c.lugar} className="vr-cartao">
                <Img lugar={c.lugar} sizes="(max-width: 759px) 92vw, (max-width: 1199px) 46vw, 560px" />
                <span className="vr-cartao-t"><b>{liga(c.t)}</b><small>{c.d}</small></span>
              </li>
            ))}
            <li className="vr-cartao fogos">
              <Fogos regiao="tudo" ritmo={1.2} />
              <span className="vr-cartao-t"><b>Fogos de artifício</b><small>À meia-noite, com a declaração de 2027</small></span>
            </li>
          </ul>
        </div>
      </section>

      <section id="programacao" className="s-faixa areia" aria-labelledby="t-vr-prog">
        <div className="s-in">
          <SerifaCab id="t-vr-prog" titulo="Programação da noite" sub="Chegue cedo e confira aqui os detalhes da melhor virada da sua vida." />
          <ol className="s-passos vr-noite s-rev d1">
            {NOITE.map(p => (
              <li key={p.h}>
                <b><span className="vr-hora">{p.h}</span> {liga(p.t)}</b>
                <div>
                  <p>{ligaTexto(p.d)}</p>
                  {p.declaracao && <blockquote className="vr-declaracao"><p>“{p.declaracao}”</p></blockquote>}
                </div>
              </li>
            ))}
          </ol>
          <div className="vr-chamada-meio s-rev">
            <p className="s-lead">{ligaTexto(`Entrada franca, e são no máximo ${VIRADA.capacidade} inscritos.`)}</p>
            <div className="s-acoes centro"><Pil href="#reserva" className="vr-ouro">Garantir meu lugar <Seta /></Pil></div>
          </div>
          <Sede className="base" />
        </div>
      </section>

      <section className="s-faixa noite s-grao" aria-labelledby="t-vr-quem">
        <Raios className="d" />
        <div className="s-in">
          <div className="s-duas inv">
            <div className="s-foto v s-rev"><Img lugar="virada-noite" sizes="(max-width: 999px) 90vw, 420px" /></div>
            <div className="s-rev d1">
              <Chapeu forte={VIRADA.nome} resto="Para quem é" />
              <Vozes id="t-vr-quem" className="s-h2 media" it="quem é">Para quem é</Vozes>
              <ul className="vr-lista">
                {PARA_QUEM.map(t => <li key={t}><span className="vr-check"><Visto /></span><span>{ligaTexto(t)}</span></li>)}
              </ul>
            </div>
          </div>
          <Sede className="base" />
        </div>
      </section>

      <section id="reserva" className="s-faixa papel vr-reserva" aria-labelledby="t-vr-reserva">
        <div className="s-in">
          <div className="s-cab centro s-rev">
            <Chapeu forte="Entrada franca" resto={`Máximo de ${VIRADA.capacidade} inscritos`} />
            <Vozes id="t-vr-reserva" className="s-h2 media" it="lugar">Garanta seu lugar</Vozes>
            <p className="s-lead">{ligaTexto('Reserve seu lugar nesta noite incrível na presença de Deus. A entrada é franca, mas temos vagas limitadas para que possamos receber você com mais conforto e segurança.')}</p>
          </div>
          <div className="s-rev d1"><ReservaVirada /></div>
        </div>
      </section>

      <FaixaPerguntas tid="t-vr-faq" titulo="Perguntas frequentes" itens={PERGUNTAS} tom="areia" />

      {/* a barra do celular é fixa: antes do fecho no DOM, para o fecho seguir como o último
          filho do main (app/site.css dá a ele o pé mais curto da casa) */}
      <BarraReserva />

      <Fecho titulo="Entre em 2027 com o coração em oração" it="em oração" enfeite={<><Faiscas densidade={0.7} /><Raios className="e" /><Raios className="f" /></>}
             lead="Você não precisa ter tudo resolvido para vir. Basta ir com o coração aberto para ver a glória de Deus transformar a sua vida."
             micro={<>{`Entrada franca, máximo de ${VIRADA.capacidade} inscritos.`} Dúvidas? <a href={whatsDuvida()} target="_blank" rel="noreferrer" data-medir="whatsapp">Fale no WhatsApp</a>.</>}>
        <Pil href="#reserva" className="vr-ouro">Garantir meu lugar <Seta /></Pil>
      </Fecho>
    </>
  );
}

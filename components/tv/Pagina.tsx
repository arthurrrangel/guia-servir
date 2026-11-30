import { IGREJA } from '@/lib/igreja';
import { CANAL, quantasNaGrade, type Mensagem } from '@/lib/site/tv';
import { Chapeu, Fecho, Pil, UmaLinha, Vozes, pontos } from '@/components/site/Blocos';
import AoVivo from './AoVivo';
import Grade from './Grade';
import Player from './Player';

/* =============================================================================
   A PÁGINA DA GUIA CHURCH TV · 30/11/2026

   A mesma página em dois endereços:

   · /tv: a aba. Em cima, o nome da casa ("A mensagem de domingo") e o
     horário; o player com a mensagem mais recente; embaixo dele, qual é.
   · /tv/<id>: a página de uma mensagem (é o link que se manda no WhatsApp).
     O player sobe para logo abaixo do chapéu e o título da mensagem, que é o
     h1, fica embaixo dele, como em toda página de vídeo.

   Nas duas: a grade das mensagens ("Pra ver de novo"), com a que está no
   player marcada, o caminho para o canal e o convite para vir de perto (o
   fecho do /sobre, com a copy dele).

   A copy de cima é a que o site já tinha para o ao vivo (a faixa de /cultos):
   "A mensagem de domingo" e "Ao vivo todo domingo, às 10h, e pra ver de novo
   quando quiser."
   ============================================================================= */
export default function Pagina({ atual, lista, inicio }: { atual: Mensagem; lista: Mensagem[]; inicio: boolean }) {
  const grade = lista.slice(0, quantasNaGrade(lista.length)).map(m => ({ id: m.id, titulo: m.titulo, linha: m.linha }));
  const quando = `${IGREJA.cultoDia}, ${IGREJA.cultoHora}`;
  /* na página da mensagem o culto já está no chapéu: a linha fica com quem pregou e o dia */
  const linha = inicio ? atual.linha : [atual.pregador, atual.data].filter(Boolean).join(' · ');
  return (
    <>
      <section className={'tv-palco s-grao ' + (inicio ? 'inicio' : 'mensagem')} aria-labelledby={inicio ? 't-tv' : 't-tv-nome'}>
        <div className="s-in">
          <div className="tv-col">
            <header className="tv-cab">
              <div className="tv-cab-t">
                <Chapeu forte={IGREJA.canalNome} resto={inicio ? quando : (atual.culto ?? quando)} />
                {inicio && <Vozes as="h1" id="t-tv" className="s-h2 tv-titulo" it="de domingo">A mensagem de domingo</Vozes>}
              </div>
              {inicio && <p className="s-lead"><UmaLinha semFim texto={`Ao vivo todo ${IGREJA.cultoDia.toLowerCase()}, às ${IGREJA.cultoHora}, e pra ver de novo quando quiser.`} /></p>}
            </header>
            <AoVivo />
            <Player key={atual.id} id={atual.id} titulo={atual.titulo} />
            <div className="tv-legenda">
              <div className="tv-legenda-t">
                {inicio && <p className="s-selo">A mais recente</p>}
                <Vozes as={inicio ? 'h2' : 'h1'} id="t-tv-nome" className="tv-nome">{atual.titulo}</Vozes>
                {/* o separador gruda nas duas palavras vizinhas: se a linha quebrar, o ponto não sobra numa ponta */}
                {linha && <p className="tv-linha">{pontos(linha)}</p>}
              </div>
              <div className="s-acoes">
                <Pil href={CANAL.inscrever} fora tom="vidro">Inscrever-se no canal</Pil>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="s-faixa papel s-grao tv-lista" aria-labelledby="t-tv-lista">
        <div className="s-in">
          <div className="tv-lista-cab s-rev">
            <Vozes id="t-tv-lista" className="s-h2 menor" it="de novo">Pra ver de novo</Vozes>
            <a className="tv-todas" href={CANAL.transmissoes} target="_blank" rel="noreferrer">
              Todas no YouTube
              <svg viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="M5 11 11 5M6 5h5v5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
            </a>
          </div>
          <div className="s-rev d1"><Grade lista={grade} atual={atual.id} /></div>
        </div>
      </section>

      <Fecho titulo="Conheça a GUIA de perto" it="de perto" chapeu={<Chapeu forte="Venha nos visitar" resto={quando} />}>
        <Pil href="/como-chegar">Como chegar</Pil>
        <Pil href="/cultos" tom="vidro">Ver os cultos</Pil>
      </Fecho>
    </>
  );
}

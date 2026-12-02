/* =============================================================================
   A ABERTURA DA VIRADA · 02/12/2026 ("Atualize o site com essa IDV")

   A primeira tela de guiachurch.com/virada passa a ser a arte da identidade
   da noite (ApVirada.pdf, a primeira tela): o creme, as formas em degradê à
   esquerda (o arco borrado, a aba e o disco de borda clara), o "2027" com
   "NA GUIA" e "VIRADA", a pílula da data, o endereço e os fogos desenhados em
   traço fino nos cantos. No lugar da foto do palco, que saiu daqui (a
   identidade não tem foto na capa; as fotos seguem nos cartões e no "para
   quem é").

   O QUE É IMAGEM E O QUE É TEXTO
     · o "2027" é imagem (public/site/virada-2027.webp): o degradê por dentro
       dos algarismos entrelaçados não se refaz em CSS. Saiu da própria arte,
       com o contorno traçado e o fundo transparente, a 2x;
     · "NA GUIA" e "VIRADA" são letra de verdade, num SVG por cima da imagem,
       cada letra na posição medida na arte (a lista em `x`): crescem junto
       com o número e ficam nítidas em qualquer tela;
     · as formas e os fogos são CSS e SVG (app/(igreja)/virada/virada.css):
       nenhuma imagem de fundo, nada para baixar.

   A classe é `vr-abertura`, e não `s-heroi`: o herói da casa é uma foto
   escura com texto branco por cima, e quase toda regra dele (o escurecido, a
   sombra do texto, a foto no alto no celular) teria de ser desfeita aqui.

   Componente de servidor: o HTML nasce pronto. Só o selo sabe a hora.
   ============================================================================= */
import { VIRADA } from '@/lib/virada';
import { Pil, Sep, Seta, Vozes, ligaTexto } from '@/components/site/Blocos';
import { SeloVirada } from './Ingresso';

/* o "2027" recortado da arte: a caixa dos algarismos tem 909 x 464 na arte de
   1920 x 1080, e o arquivo grande é ela a 2x */
const MARCA = { arquivo: '/site/virada-2027.webp', pequena: '/site/virada-2027-s.webp', largura: 1818, altura: 928, caixa: '0 0 909 464' };

/* a data como a arte escreve na pílula */
const DIA = '31.DEZ';

/** Os fogos da identidade: dezesseis raios finos saindo de um ponto, que a
 *  arte deixa pela metade na borda da tela. Na abertura são do marrom da arte;
 *  nas faixas marrons (o "para quem é" e o fecho), em creme, como na tela do
 *  palco que a identidade mostra. Só enfeite: fora da árvore de acessibilidade. */
export function Raios({ className }: { className: string }) {
  const N = 16, DE = 27, ATE = 100;
  return (
    <svg className={'vr-raios ' + className} viewBox="-102 -102 204 204" aria-hidden="true" focusable="false">
      {Array.from({ length: N }, (_, i) => {
        const a = (i / N) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
        return <line key={i} x1={+(c * DE).toFixed(2)} y1={+(s * DE).toFixed(2)} x2={+(c * ATE).toFixed(2)} y2={+(s * ATE).toFixed(2)} />;
      })}
    </svg>
  );
}

export default function Abertura() {
  return (
    <section className="vr-abertura" aria-labelledby="t-vr">
      {/* a arte: só enfeite, fora da árvore de acessibilidade */}
      <div className="vr-arte" aria-hidden="true">
        <div className="vr-quadro">
          <i className="vr-f arco" /><i className="vr-f aba" /><i className="vr-f canto" /><i className="vr-f disco" />
        </div>
        <Raios className="a" /><Raios className="b" /><Raios className="c" />
      </div>

      <div className="s-in vr-abertura-in">
        <div className="vr-marca">
          <img src={MARCA.arquivo} srcSet={`${MARCA.pequena} 909w, ${MARCA.arquivo} ${MARCA.largura}w`}
               sizes="(max-width: 759px) 74vw, 560px" width={MARCA.largura} height={MARCA.altura}
               alt={`${VIRADA.nome} na GUIA`} loading="eager" decoding="async" fetchPriority="high" />
          {/* as duas palavras da arte, letra por letra onde a arte as põe */}
          <svg viewBox={MARCA.caixa} aria-hidden="true" focusable="false">
            <text x="530 590 699 762 823 871" y="74" fontSize="27.5">NAGUIA</text>
            <text x="15 93 157 232 311 386" y="438" fontSize="33">VIRADA</text>
          </svg>
        </div>

        {/* a pílula da data: na tela, como a arte; para o leitor de tela, por extenso */}
        <p className="vr-data">
          <span className="so-leitor">{`31 de dezembro, ${VIRADA.chegada}`}</span>
          <span aria-hidden="true">{DIA}</span><i aria-hidden="true" /><span aria-hidden="true">{VIRADA.chegada.toUpperCase()}</span>
        </p>

        <Vozes as="h1" id="t-vr" className="s-h1" it="transformado pela presença de Deus">Um novo ano para ser transformado pela presença de Deus</Vozes>
        <p className="s-lead">{ligaTexto('Jantar para a família, culto e fogos.')}</p>

        <div className="s-acoes centro">
          <Pil href="#reserva" className="vr-ouro vr-pulso">Garantir meu lugar <Seta /></Pil>
          {/* no celular, uma chamada só: a da reserva (a programação vem logo abaixo) */}
          <Pil href="#programacao" tom="contorno" className="so-largo">Ver a programação</Pil>
        </div>

        <SeloVirada />

        <p className="s-micro">
          <b>{VIRADA.local}</b><Sep /><span className="s-inteiro">{`${VIRADA.endereco},`}</span> <span className="s-inteiro">{VIRADA.bairro}</span>
          <span className="vr-quebra">{`Entrada franca, máximo de ${VIRADA.capacidade} inscritos.`}</span>
        </p>
      </div>
    </section>
  );
}

'use client';
/* =============================================================================
   OS FOGOS DA VIRADA · 22/11/2026 ("fogos de artifício", "mais chamativo")

   Fogos de artifício desenhados (nada de imagem gerada): um foguete sobe com
   rastro, abre em estrelas que caem com a gravidade e somem. Desde 02/12/2026
   nas cores da identidade da noite (ApVirada.pdf): o pêssego, o pêssego claro
   e o creme, sobre o marrom do cartão.

   · no cartão dos fogos, a área inteira: regiao="tudo";
   · regiao="ceu" era o céu da foto do herói (22/11). A abertura agora é a
     arte da identidade, com os fogos em traço (components/virada/Abertura.tsx),
     e não usa mais este componente; a opção fica para uma foto que volte;
   · dorme fora da tela e com a aba escondida, começa depois de a página
     assentar;
   · "menos movimento": um estouro parado, desenhado uma vez (o cartão não
     fica vazio), e nada se mexe.
   ============================================================================= */
import { useEffect, useRef } from 'react';

type Ponto = { x: number; y: number; vx: number; vy: number; vida: number; max: number; cor: string; r: number };
type Foguete = { x: number; y: number; vy: number; alvo: number; cor: string; rastro: Array<[number, number]> };

/* mais pêssego que creme: o degradê da identidade manda (#e3a97e é a ponta clara dele) */
const CORES = ['227,169,126', '227,169,126', '243,201,160', '243,201,160', '245,232,214', '255,244,230'];

export default function Fogos({ regiao = 'tudo', ritmo = 1 }: { regiao?: 'ceu' | 'tudo'; ritmo?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const cv = ref.current;
    if (!cv || typeof window.matchMedia !== 'function') return;
    const ctx = cv.getContext('2d');
    if (!ctx) return;
    const parado = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const celular = window.matchMedia('(max-width: 759px)');
    let w = 0, h = 0, raf = 0, ultimo = 0, visivel = false, comecou = false, proximo = 0;
    let pontos: Ponto[] = [];
    let foguetes: Foguete[] = [];

    /* onde os fogos abrem: frações da largura e da altura, sorteando uma faixa.
       No herói, ao lado do rosto, nunca em cima dele (22/11/2026: numa amostra
       de 16 quadros, estouros caíam na boca e na testa da foto):
       · celular (a foto em pé, rosto no meio): uma faixa de cada lado da cabeça,
         e o foguete sobe pela lateral;
       · computador (rosto à direita): o céu entre o título e a cabeça, e uma
         faixa rasa acima do cabelo, com subida curta (não cruza o rosto). */
    const faixas = (): Array<{ x0: number; x1: number; y0: number; y1: number; base: number }> => {
      if (regiao === 'tudo') return [{ x0: 0.14, x1: 0.86, y0: 0.14, y1: 0.42, base: 0.72 }];
      return celular.matches
        ? [{ x0: 0.06, x1: 0.22, y0: 0.07, y1: 0.24, base: 0.5 }, { x0: 0.78, x1: 0.94, y0: 0.07, y1: 0.24, base: 0.5 }]
        : [{ x0: 0.47, x1: 0.62, y0: 0.07, y1: 0.22, base: 0.9 }, { x0: 0.7, x1: 0.96, y0: 0.04, y1: 0.1, base: 0.2 }];
    };
    const ceu = () => { const f = faixas(); return f[Math.floor(Math.random() * f.length)]; };
    const cor = () => CORES[Math.floor(Math.random() * CORES.length)];

    const estoura = (x: number, y: number, c: string, n: number) => {
      const forca = Math.min(w, h) * (regiao === 'tudo' ? 0.0105 : 0.0075);
      for (let i = 0; i < n; i++) {
        const ang = (i / n) * Math.PI * 2 + Math.random() * 0.2;
        const v = forca * (0.55 + Math.random() * 0.5);
        const max = 55 + Math.random() * 35;
        pontos.push({ x, y, vx: Math.cos(ang) * v, vy: Math.sin(ang) * v, vida: 0, max, cor: Math.random() < 0.18 ? cor() : c, r: 1.1 + Math.random() * 1.3 });
      }
    };
    const lanca = () => {
      const a = ceu();
      const x = (a.x0 + Math.random() * (a.x1 - a.x0)) * w;
      const alvo = (a.y0 + Math.random() * (a.y1 - a.y0)) * h;
      foguetes.push({ x, y: h * a.base, vy: -(h * 0.016 + Math.random() * h * 0.006), alvo, cor: cor(), rastro: [] });
    };

    const medir = () => {
      const b = cv.getBoundingClientRect();
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      w = b.width; h = b.height;
      cv.width = Math.max(1, Math.round(w * dpr));
      cv.height = Math.max(1, Math.round(h * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (parado) desenhaParado();
    };

    /* menos movimento: um estouro só, já aberto, e mais nada */
    const desenhaParado = () => {
      ctx.clearRect(0, 0, w, h);
      if (regiao !== 'tudo') return;
      ctx.globalCompositeOperation = 'lighter';
      const cx = w / 2, cy = h * 0.4, raio = Math.min(w, h) * 0.32;
      for (let i = 0; i < 48; i++) {
        const ang = (i / 48) * Math.PI * 2;
        for (let k = 1; k <= 4; k++) {
          const d = raio * (k / 4);
          ctx.fillStyle = `rgba(${CORES[i % CORES.length]},${0.25 + k * 0.17})`;
          ctx.beginPath(); ctx.arc(cx + Math.cos(ang) * d, cy + Math.sin(ang) * d + k * k * 1.5, 1.4, 0, Math.PI * 2); ctx.fill();
        }
      }
    };

    const quadro = (t: number) => {
      raf = 0;
      if (!visivel || document.hidden) { ultimo = 0; return; }
      const dt = ultimo ? Math.min(3, (t - ultimo) / 16.67) : 1;
      ultimo = t;
      if (t >= proximo) {
        lanca();
        if (Math.random() < 0.3) lanca();
        proximo = t + (900 + Math.random() * 1500) / ritmo;
      }
      /* o rastro some devagar: um véu escuro e transparente por cima de tudo */
      ctx.globalCompositeOperation = 'destination-out';
      ctx.fillStyle = `rgba(0,0,0,${Math.min(1, 0.22 * dt)})`;
      ctx.fillRect(0, 0, w, h);
      ctx.globalCompositeOperation = 'lighter';

      foguetes = foguetes.filter(f => {
        f.y += f.vy * dt;
        f.vy *= Math.pow(0.985, dt);
        f.rastro.push([f.x, f.y]);
        if (f.rastro.length > 8) f.rastro.shift();
        for (let i = 0; i < f.rastro.length; i++) {
          const [x, y] = f.rastro[i];
          ctx.fillStyle = `rgba(${f.cor},${(i + 1) / f.rastro.length * 0.7})`;
          ctx.beginPath(); ctx.arc(x, y, 1.6, 0, Math.PI * 2); ctx.fill();
        }
        if (f.y <= f.alvo || f.vy > -1) { estoura(f.x, f.y, f.cor, celular.matches ? 34 : 52); return false; }
        return true;
      });
      pontos = pontos.filter(p => {
        p.vida += dt;
        p.vx *= Math.pow(0.975, dt);
        p.vy = p.vy * Math.pow(0.975, dt) + 0.045 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        const a = Math.max(0, 1 - p.vida / p.max);
        if (a <= 0) return false;
        const pisca = p.vida > p.max * 0.6 ? 0.55 + 0.45 * Math.sin(p.vida * 0.9) : 1;
        ctx.fillStyle = `rgba(${p.cor},${a * pisca})`;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
        return true;
      });
      raf = requestAnimationFrame(quadro);
    };
    /* ao entrar na tela, um estouro na hora (22/11/2026: no ar, o cartão dos
       fogos aparecia escuro e vazio até o primeiro foguete subir) */
    const abre = () => {
      if (pontos.length || foguetes.length || !w || !h) return;
      const a = ceu();
      estoura((a.x0 + Math.random() * (a.x1 - a.x0)) * w, (a.y0 + Math.random() * (a.y1 - a.y0)) * h, cor(), celular.matches ? 34 : 52);
    };
    const anda = () => {
      if (parado || !comecou || !visivel || document.hidden || raf) return;
      abre();
      raf = requestAnimationFrame(quadro);
    };

    const io = new IntersectionObserver(es => { visivel = es.some(e => e.isIntersecting); anda(); }, { rootMargin: '60px' });
    io.observe(cv);
    const ro = new ResizeObserver(() => medir());
    ro.observe(cv);
    const aba = () => anda();
    document.addEventListener('visibilitychange', aba);
    celular.addEventListener?.('change', medir);
    medir();
    const inicio = window.setTimeout(() => { comecou = true; cv.classList.add('vivo'); anda(); }, parado ? 0 : 700);

    return () => {
      window.clearTimeout(inicio);
      if (raf) cancelAnimationFrame(raf);
      io.disconnect();
      ro.disconnect();
      document.removeEventListener('visibilitychange', aba);
      celular.removeEventListener?.('change', medir);
    };
  }, [regiao, ritmo]);

  return <canvas ref={ref} className="vr-fogos" aria-hidden="true" />;
}

import type { Metadata, Viewport } from 'next';
import localFont from 'next/font/local';
import Balanco from '@/components/followcamp/Balanco';

/* =============================================================================
   /followcamp/balanco — O BALANÇO DO FOLLOW CAMP PARA OS LÍDERES · 30/11/2026

   O Arthur: "separar o sistema financeiro do follow para saber todos os
   pagantes" e "dar acesso para os lideres desse balanço".

   A página não traz dado nenhum do servidor: o líder entra com o e-mail, e o
   balanço vem do banco pelo login dele (fc27_balanco, migração 120), que só
   abre para e-mail da lista que a administração mantém no painel do Follow
   Camp. Fora da busca: cabeçalho em next.config.mjs e o robots.
   ============================================================================= */
const poppins = localFont({
  src: [
    { path: '../../../../public/followcamp/a/poppins-400.woff2', weight: '400', style: 'normal' },
    { path: '../../../../public/followcamp/a/poppins-600.woff2', weight: '600', style: 'normal' },
    { path: '../../../../public/followcamp/a/poppins-700.woff2', weight: '700', style: 'normal' },
    { path: '../../../../public/followcamp/a/poppins-900.woff2', weight: '900', style: 'normal' },
  ],
  variable: '--fc-poppins',
  display: 'swap',
});
const pixel = localFont({
  src: '../../../../public/followcamp/a/silkscreen-400.woff2',
  variable: '--fc-pixel',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'Balanço · Follow Camp 2027',
  description: 'O balanço das inscrições do Follow Camp 2027, para os líderes do Follow.',
  robots: { index: false, follow: false, nocache: true },
  referrer: 'no-referrer',
};

export const viewport: Viewport = {
  width: 'device-width', initialScale: 1, viewportFit: 'cover',
  themeColor: '#F32402', colorScheme: 'light dark',
};

export default function Pagina() {
  return (
    <div className={`${poppins.variable} ${pixel.variable}`}>
      <Balanco />
    </div>
  );
}

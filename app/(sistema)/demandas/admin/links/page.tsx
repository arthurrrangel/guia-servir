'use client';
/* O PAINEL DA PÁGINA DE LINKS · migração 124, 05/12/2026.
   Na Administração das Demandas, como o da Virada e o do Follow Camp: a mesma
   porta (link pessoal ou e-mail). Quem não é a administração vê a recusa da
   casca, e o banco recusa de novo (`links_*` respondem SO_ADMIN). */
import { Suspense } from 'react';
import Casca from '@/components/demandas/Casca';
import PainelLinks from '@/components/links/painel/PainelLinks';

export default function Pagina() {
  return <Suspense fallback={null}><Casca admin><PainelLinks /></Casca></Suspense>;
}

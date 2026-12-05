import '@/components/links/links.css';
import Medidor from '@/components/site/Medidor';

/* =============================================================================
   O CASCO DA PÁGINA DE LINKS · guiachurch.com/links · 05/12/2026

   A porta da bio do Instagram, no lugar do Linktree. Casco próprio, sem a
   barra e o pé do site (a página já é um menu) e sem o app/site.css: a folha
   é components/links/links.css, leve, para abrir rápido no navegador do
   Instagram. O Medidor é o mesmo do site (Vercel sem cookie; Pixel só com o
   aceite), e mora dentro do casco para a faixa de cookies achar os tokens.
   ============================================================================= */
export default function LinksLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="lk-casco">
      {children}
      <Medidor />
    </div>
  );
}

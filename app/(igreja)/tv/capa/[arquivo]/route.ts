import { NO_YOUTUBE, arquivoDaCapa } from '@/lib/site/tv';
import { umaMensagem } from '@/lib/site/tv-fonte';

/* =============================================================================
   A CAPA DE UM VÍDEO, SERVIDA PELO PRÓPRIO SITE · 30/11/2026
   guiachurch.com/tv/capa/<id>-<p|m|g>.jpg

   A página da GUIA Church TV mostra a capa de cada culto. Pedir a imagem
   direto ao YouTube faria o navegador de quem só abriu a página falar com o
   Google antes de qualquer play; e as auditorias do site, que barram tudo o
   que não é o próprio site, veriam quadros vazios. Aqui o servidor busca a
   capa e a entrega como arquivo da casa.

   · Só capa de vídeo do YouTube, de endereço fixo: o id (11 caracteres) e o
     tamanho vêm conferidos (lib/site/tv.ts, arquivoDaCapa). Não é um proxy.
   · Só capa de vídeo DO CANAL DA CASA, pela mesma conferência da página
     (lib/site/tv-fonte.ts, umaMensagem): sem isso, qualquer id do YouTube
     escrito no endereço faria o guiachurch.com servir a capa de um vídeo
     alheio. Vídeo de outro canal: 404, como a página dele.
   · Cada tamanho tenta a melhor versão e desce até a que sempre existe.
   · Nada chegou (vídeo apagado, YouTube fora): a capa neutra da casa, por
     redirecionamento e sem guardar, para a imagem certa voltar sozinha.
   · A borda guarda por uma hora e serve a antiga enquanto renova: capa
     trocada no canal aparece no site em até uma hora.
   ============================================================================= */
const NEUTRA = '/site/tv-capa.jpg';

export async function GET(_pedido: Request, { params }: { params: Promise<{ arquivo: string }> }) {
  const alvo = arquivoDaCapa((await params).arquivo);
  const nada = () => new Response('Não encontrado', { status: 404, headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'public, max-age=300' } });
  if (!alvo) return nada();
  if (!(await umaMensagem(alvo.id))) return nada();

  for (const versao of NO_YOUTUBE[alvo.tam]) {
    try {
      const r = await fetch(`https://i.ytimg.com/vi/${alvo.id}/${versao}.jpg`, { signal: AbortSignal.timeout(4000), cache: 'no-store' });
      if (!r.ok || !(r.headers.get('content-type') || '').startsWith('image/jpeg')) continue;
      const bytes = await r.arrayBuffer();
      if (bytes.byteLength < 2048) continue;   /* o "sem imagem" do YouTube tem 1 kB */
      return new Response(bytes, {
        headers: {
          'content-type': 'image/jpeg',
          'content-length': String(bytes.byteLength),
          'cache-control': 'public, max-age=3600, s-maxage=3600, stale-while-revalidate=604800',
          'x-content-type-options': 'nosniff',
        },
      });
    } catch { /* a próxima versão */ }
  }
  return new Response(null, { status: 307, headers: { location: NEUTRA, 'cache-control': 'no-store' } });
}

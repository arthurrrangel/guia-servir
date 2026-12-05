// Ícones de traço da página /links: 24×24, traço de 1,7, pontas redondas, cor do texto.
// Desenhados aqui para não depender de biblioteca (e não parecer pacote de ícones genérico).
import type { Icone as Nome } from "@/lib/links/tipos";

const TRACOS: Record<Nome | "seta" | "instagram" | "youtube" | "relogio" | "play", string[]> = {
  culto: ["M12 3v3", "M12 18v3", "M4.6 7.5l2.1 1.2", "M17.3 15.3l2.1 1.2", "M4.6 16.5l2.1-1.2", "M17.3 8.7l2.1-1.2", "M12 8a4 4 0 1 1 0 8a4 4 0 0 1 0-8z"],
  mapa: ["M12 21s-6.5-6.2-6.5-11.2a6.5 6.5 0 0 1 13 0C18.5 14.8 12 21 12 21z", "M12 7.6a2.2 2.2 0 1 1 0 4.4a2.2 2.2 0 0 1 0-4.4z"],
  porta: ["M6 21V4.8A1.8 1.8 0 0 1 7.8 3h8.4A1.8 1.8 0 0 1 18 4.8V21", "M3.5 21h17", "M14.5 12.2v.6"],
  igreja: ["M12 2.5v4", "M10.3 4.2h3.4", "M5 21v-8.5L12 7l7 5.5V21", "M3.5 21h17", "M10 21v-4a2 2 0 0 1 4 0v4"],
  tv: ["M4.8 6h14.4A1.8 1.8 0 0 1 21 7.8v9.4a1.8 1.8 0 0 1-1.8 1.8H4.8A1.8 1.8 0 0 1 3 17.2V7.8A1.8 1.8 0 0 1 4.8 6z", "M8.5 21.5h7", "M10.5 10l4 2.5l-4 2.5z"],
  follow: ["M6 6.5l5.5 5.5L6 17.5", "M12.5 6.5L18 12l-5.5 5.5"],
  foto: ["M4.8 7.5h2.6l1.4-2.2h6.4l1.4 2.2h2.6A1.8 1.8 0 0 1 21 9.3v8.9a1.8 1.8 0 0 1-1.8 1.8H4.8A1.8 1.8 0 0 1 3 18.2V9.3a1.8 1.8 0 0 1 1.8-1.8z", "M12 10.2a3.3 3.3 0 1 1 0 6.6a3.3 3.3 0 0 1 0-6.6z"],
  casa: ["M3.5 11L12 4l8.5 7", "M5.5 9.5V20h13V9.5", "M10 20v-5.5h4V20"],
  maos: ["M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.2a4.3 4.3 0 0 1 7.5 2.6C19.5 15.4 12 20 12 20z"],
  escala: ["M5.8 5h12.4A1.8 1.8 0 0 1 20 6.8v11.4a1.8 1.8 0 0 1-1.8 1.8H5.8A1.8 1.8 0 0 1 4 18.2V6.8A1.8 1.8 0 0 1 5.8 5z", "M4 9.5h16", "M8.5 3v4", "M15.5 3v4", "M9 14.3l2 2l4-4"],
  oracao: ["M12 3.5l1.6 4.9L18.5 10l-4.9 1.6L12 16.5l-1.6-4.9L5.5 10l4.9-1.6z", "M18.5 16.5l.7 2.1l2.1.7l-2.1.7l-.7 2.1l-.7-2.1l-2.1-.7l2.1-.7z"],
  oferta: ["M3 13.5h3.2l3.3 2.2h4.3a1.6 1.6 0 0 1 0 3.2H9.5", "M3 20.5h11.2l6.3-4a1.6 1.6 0 0 0-1.8-2.7l-3.9 2.4", "M15.5 3.8a2.3 2.3 0 0 1 3.4 3.1L15.5 10l-3.4-3.1a2.3 2.3 0 0 1 3.4-3.1z"],
  evento: ["M5.8 5h12.4A1.8 1.8 0 0 1 20 6.8v11.4a1.8 1.8 0 0 1-1.8 1.8H5.8A1.8 1.8 0 0 1 4 18.2V6.8A1.8 1.8 0 0 1 5.8 5z", "M4 9.5h16", "M8.5 3v4", "M15.5 3v4", "M12 12.3l1 2l2.2.3l-1.6 1.5l.4 2.2l-2-1.1l-2 1.1l.4-2.2l-1.6-1.5l2.2-.3z"],
  whatsapp: ["M4.5 19.5l1.2-3.6A7.8 7.8 0 1 1 8.6 19z", "M9.2 8.6c.2-.5.5-.6.8-.6h.5c.2 0 .4.1.5.4l.7 1.6c.1.2 0 .5-.1.6l-.5.6c.5 1 1.4 1.9 2.5 2.5l.6-.5c.2-.1.4-.2.6-.1l1.6.7c.3.1.4.3.4.5v.5c0 .3-.1.6-.6.8c-.6.3-1.6.4-3-.3a8.4 8.4 0 0 1-3.6-3.6c-.6-1.4-.6-2.4-.4-3.1z"],
  link: ["M10 14l4-4", "M8.5 11.5l-2 2a3.2 3.2 0 0 0 4.5 4.5l2-2", "M15.5 12.5l2-2a3.2 3.2 0 0 0-4.5-4.5l-2 2"],
  seta: ["M5 12h13.5", "M13 6.5l5.5 5.5l-5.5 5.5"],
  instagram: ["M7.5 3.5h9a4 4 0 0 1 4 4v9a4 4 0 0 1-4 4h-9a4 4 0 0 1-4-4v-9a4 4 0 0 1 4-4z", "M12 8.3a3.7 3.7 0 1 1 0 7.4a3.7 3.7 0 0 1 0-7.4z", "M17.2 6.9v.1"],
  youtube: ["M3.6 8.2c.1-1.4 1.2-2.5 2.6-2.6C8 5.4 10 5.3 12 5.3s4 .1 5.8.3c1.4.1 2.5 1.2 2.6 2.6c.2 1.2.2 2.5.2 3.8s0 2.6-.2 3.8c-.1 1.4-1.2 2.5-2.6 2.6c-1.8.2-3.8.3-5.8.3s-4-.1-5.8-.3c-1.4-.1-2.5-1.2-2.6-2.6c-.2-1.2-.2-2.5-.2-3.8s0-2.6.2-3.8z", "M10.3 9.3l4.6 2.7l-4.6 2.7z"],
  relogio: ["M12 3.5a8.5 8.5 0 1 1 0 17a8.5 8.5 0 0 1 0-17z", "M12 7.5V12l3 2"],
  play: ["M8 5.5v13l10.5-6.5z"],
};

export function Icone({ nome, tamanho = 22, titulo }: { nome: keyof typeof TRACOS; tamanho?: number; titulo?: string }) {
  const tracos = TRACOS[nome] ?? TRACOS.link;
  const preenchido = nome === "play";
  return (
    <svg
      className="lk-icone"
      width={tamanho}
      height={tamanho}
      viewBox="0 0 24 24"
      fill={preenchido ? "currentColor" : "none"}
      stroke={preenchido ? "none" : "currentColor"}
      strokeWidth={1.7}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden={titulo ? undefined : true}
      role={titulo ? "img" : undefined}
      aria-label={titulo}
      focusable="false"
    >
      {tracos.map((d) => (
        <path key={d} d={d} />
      ))}
    </svg>
  );
}

export type NomeIcone = keyof typeof TRACOS;

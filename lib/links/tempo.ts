// Relógio da casa: tudo o que a página decide por dia e horário usa o
// horário de Brasília, nunca o do servidor (a Vercel roda em UTC).

export const FUSO = "America/Sao_Paulo";

export type PartesSP = {
  ano: number;
  mes: number; // 1 a 12
  dia: number;
  hora: number; // 0 a 23
  minuto: number;
  diaSemana: number; // 0 = domingo ... 6 = sábado
};

const formatador = new Intl.DateTimeFormat("en-US", {
  timeZone: FUSO,
  hourCycle: "h23",
  year: "numeric",
  month: "numeric",
  day: "numeric",
  hour: "numeric",
  minute: "numeric",
  weekday: "short",
});

const DIAS: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };

export function partesSP(data: Date): PartesSP {
  const p: Record<string, string> = {};
  for (const { type, value } of formatador.formatToParts(data)) p[type] = value;
  return {
    ano: Number(p.year),
    mes: Number(p.month),
    dia: Number(p.day),
    hora: Number(p.hour),
    minuto: Number(p.minute),
    diaSemana: DIAS[p.weekday ?? "Sun"] ?? 0,
  };
}

/** Data (instante) de um horário de parede em Brasília. */
export function dataSP(ano: number, mes: number, dia: number, hora = 0, minuto = 0): Date {
  // Primeiro palpite com -03:00 e correção pelo que o fuso devolve
  // (o Brasil não tem horário de verão desde 2019, mas não dependemos disso).
  let palpite = Date.UTC(ano, mes - 1, dia, hora + 3, minuto);
  for (let i = 0; i < 2; i++) {
    const p = partesSP(new Date(palpite));
    const querido = Date.UTC(ano, mes - 1, dia, hora, minuto);
    const obtido = Date.UTC(p.ano, p.mes - 1, p.dia, p.hora, p.minuto);
    const diferenca = querido - obtido;
    if (diferenca === 0) break;
    palpite += diferenca;
  }
  return new Date(palpite);
}

/** Meia-noite (em Brasília) do dia de `data`, deslocada por `dias`. */
export function inicioDoDiaSP(data: Date, dias = 0): Date {
  const p = partesSP(data);
  return dataSP(p.ano, p.mes, p.dia + dias, 0, 0);
}

/** Dias de calendário (em Brasília) entre hoje e a data alvo. 0 = hoje. */
export function diasAte(alvo: Date, agora: Date): number {
  const a = inicioDoDiaSP(agora).getTime();
  const b = inicioDoDiaSP(alvo).getTime();
  return Math.round((b - a) / 86_400_000);
}

export function lerHora(hhmm: string): { hora: number; minuto: number } {
  const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm.trim());
  if (!m) throw new Error(`horário inválido: ${hhmm}`);
  const hora = Number(m[1]);
  const minuto = Number(m[2]);
  if (hora > 23 || minuto > 59) throw new Error(`horário inválido: ${hhmm}`);
  return { hora, minuto };
}

export function minutosDoDia(p: { hora: number; minuto: number }): number {
  return p.hora * 60 + p.minuto;
}

const NOMES_DIA = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];

export function nomeDoDia(diaSemana: number): string {
  return NOMES_DIA[((diaSemana % 7) + 7) % 7] ?? "";
}

/** "10h", "19h30" */
export function horaCurta(data: Date): string {
  const p = partesSP(data);
  return p.minuto === 0 ? `${p.hora}h` : `${p.hora}h${String(p.minuto).padStart(2, "0")}`;
}

/** "hoje, 19h", "amanhã, 10h", "sábado, 19h", "31/12, 19h30" */
export function quandoCurto(data: Date, agora: Date): string {
  const d = diasAte(data, agora);
  const hora = horaCurta(data);
  if (d === 0) return `hoje, ${hora}`;
  if (d === 1) return `amanhã, ${hora}`;
  if (d > 1 && d < 7) return `${nomeDoDia(partesSP(data).diaSemana)}, ${hora}`;
  const p = partesSP(data);
  return `${String(p.dia).padStart(2, "0")}/${String(p.mes).padStart(2, "0")}, ${hora}`;
}

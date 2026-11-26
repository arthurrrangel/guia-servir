/* =============================================================================
   119 · O CULTO EXTRA NO DIA QUE JÁ TEM CULTO — 26/11/2026

   O sábado 28/11 tem o Follow (19h, só FOTO e FILMAGEM) e o Culto das
   Mulheres (10h, FOTO Kaylane e FILMAGEM Fernanda). O app chaveia a escala
   por data, e um evento na mesma data engolia o culto do dia. Aqui se prova
   que o extra (evento COM HORA em domingo ou sábado):
     · não toca no dia: o Follow continua com o id, os postos e o recado dele;
     · vive em `S.extras`, com os postos e o recado dele;
     · sai do jeito certo na mensagem (só os postos preenchidos);
     · não mexe em evento de dia comum, nem em evento antigo sem hora.
   ============================================================================= */
import { strict as assert } from 'node:assert'
import { montarEstado } from '../lib/ponte.ts'
import { candidatosDoExtra, ehDiaDeCulto, horaCurta, msgDoExtra, postosPreenchidos, tituloDoExtra } from '../lib/culto-extra.ts'

let ok = 0
const caso = (nome, fn) => { fn(); ok++; console.log('  ok ' + nome) }

const SAB = '2026-11-28'
const QUA = '2026-12-02'
const funcoes = [
  { id: 'f-foto', nome: 'FOTO', simultanea: true, ordem: 4, ativa: true, tipos: ['domingo', 'follow'] },
  { id: 'f-film', nome: 'FILMAGEM', simultanea: true, ordem: 5, ativa: true, tipos: ['domingo', 'follow'] },
  { id: 'f-proj', nome: 'PROJEÇÃO', simultanea: true, ordem: 1, ativa: true, tipos: ['domingo', 'follow'] },
]
const vol = (id, nome) => ({ id, nome, telefone: id, ativo: true, limite_mes: 4, token: 't' + id, equipe_id: 'e1', conferido: true })
const voluntarios = [vol('nadia', 'Nadia Madeira'), vol('duda', 'Maria Eduarda'), vol('kay', 'Kaylane Brito'),
  vol('fer', 'Fernanda Alencar'), vol('malu', 'malu')]
const habilidades = [
  ['nadia', 'f-foto'], ['kay', 'f-foto'], ['malu', 'f-foto'],
  ['duda', 'f-film'], ['fer', 'f-film'], ['malu', 'f-film'],
].map(([voluntario_id, funcao_id]) => ({ voluntario_id, funcao_id, nivel: 'titular', confirmado: true }))
const esc = (culto_id, funcao_id, voluntario_id, status = 'pendente') =>
  ({ culto_id, funcao_id, voluntario_id, status, fixo: true })

const linhas = (extra = {}) => ({
  equipe: 'Mídia', config: { dados: {} }, funcoes, voluntarios, habilidades,
  cultos: [
    { id: 'c-follow', data: SAB, evento: null, inicio: null, equipe_id: null },
    { id: 'c-mulheres', data: SAB, evento: 'Culto das Mulheres', inicio: '10:00:00', equipe_id: 'e1' },
  ],
  escalacoes: [
    esc('c-follow', 'f-foto', 'nadia'), esc('c-follow', 'f-film', 'duda'),
    esc('c-mulheres', 'f-foto', 'kay'), esc('c-mulheres', 'f-film', 'fer', 'confirmado'),
  ],
  plantoes: [{ culto_id: 'c-follow', voluntario_id: 'fer' }],
  recados: [
    { culto_id: 'c-follow', equipe_id: 'e1', obs: 'Chegada até 18h.' },
    { culto_id: 'c-mulheres', equipe_id: 'e1', obs: 'Chegada até 9h.' },
  ],
  indisponibilidades: [{ voluntario_id: 'malu', data: SAB }],
  disponibilidade: [{ voluntario_id: 'kay', data: SAB, pode: true }],
  ...extra,
})

caso('domingo e sabado sao dias de culto; quarta nao', () => {
  assert.equal(ehDiaDeCulto('2026-11-28'), true)
  assert.equal(ehDiaDeCulto('2026-11-29'), true)
  assert.equal(ehDiaDeCulto('2026-12-02'), false)
})

for (const ordem of ['extra depois', 'extra antes']) {
  caso(`o Follow fica inteiro com o extra no mesmo dia (${ordem})`, () => {
    const l = linhas()
    if (ordem === 'extra antes') { l.cultos.reverse(); l.escalacoes.reverse(); l.recados.reverse() }
    const S = montarEstado(l)
    const dia = S.escalas[SAB]
    assert.equal(dia.cultoId, 'c-follow', 'o dia aponta para o culto regular, onde o salvar grava')
    assert.equal(dia.evento, undefined, 'o Follow nao vira "Culto das Mulheres"')
    assert.equal(dia.slots['FOTO'].vid, 'nadia')
    assert.equal(dia.slots['FILMAGEM'].vid, 'duda')
    assert.deepEqual(dia.plantao, ['fer'])
    assert.equal(dia.obs, 'Chegada até 18h.')
  })
}

caso('o extra mora em S.extras com os postos e o recado dele', () => {
  const S = montarEstado(linhas())
  assert.equal(S.extras?.length, 1)
  const x = S.extras[0]
  assert.equal(x.cultoId, 'c-mulheres')
  assert.equal(x.evento, 'Culto das Mulheres')
  assert.equal(x.data, SAB)
  assert.equal(x.slots['FOTO'].vid, 'kay')
  assert.equal(x.slots['FILMAGEM'].vid, 'fer')
  assert.equal(x.slots['FILMAGEM'].status, 'confirmado')
  assert.equal(x.obs, 'Chegada até 9h.')
  assert.deepEqual(x.plantao, [])
})

caso('a mensagem do extra: titulo com dia e hora, so os postos preenchidos, recado e link', () => {
  const S = montarEstado(linhas())
  const x = S.extras[0]
  assert.equal(horaCurta('10:00:00'), '10h')
  assert.equal(horaCurta('09:30'), '9h30')
  assert.equal(tituloDoExtra(x), 'Culto das Mulheres, sábado (28/11), 10h')
  assert.deepEqual(postosPreenchidos(S, x).map(f => f.nome), ['FOTO', 'FILMAGEM'])
  const m = msgDoExtra(S, x, { link: 'https://guiaservir.com/confirmar/midia', agora: new Date('2026-11-26T22:00:00Z') })
  assert.ok(m.includes('Escala do Culto das Mulheres, sábado (28/11), 10h'), m)
  assert.ok(m.includes('FOTO\nKaylane Brito (falta confirmar)'), m)
  assert.ok(m.includes('FILMAGEM\nFernanda Alencar (confirmou)'), m)
  assert.ok(!m.includes('PROJEÇÃO'), 'posto vazio nao entra na mensagem do extra')
  assert.ok(m.includes('Chegada até 9h.'), m)
  assert.ok(m.trim().endsWith('Confirma por aqui: https://guiaservir.com/confirmar/midia'), m)
})

caso('quem pode entrar num posto do extra: quem tem a funcao; quem nao pode na data fica de fora', () => {
  const S = montarEstado(linhas())
  const x = S.extras[0]
  const foto = candidatosDoExtra(S, x, 'FOTO')
  assert.deepEqual(foto.map(c => c.id), ['kay', 'nadia'], 'Kaylane (pode) primeiro; malu avisou que nao pode')
  assert.equal(foto.find(c => c.id === 'nadia').naRegular, 'FOTO', 'a Nadia aparece marcada: ja esta no Follow')
  const film = candidatosDoExtra(S, x, 'FILMAGEM')
  assert.ok(!film.some(c => c.id === 'malu'))
})

caso('evento de dia comum continua sendo o dia (regra de sempre)', () => {
  const l = linhas({
    cultos: [{ id: 'c-ev', data: QUA, evento: 'GUIA Empreendedor', inicio: '19:30:00', equipe_id: 'e1' }],
    escalacoes: [esc('c-ev', 'f-foto', 'nadia')], plantoes: [], recados: [],
  })
  const S = montarEstado(l)
  assert.equal(S.escalas[QUA].cultoId, 'c-ev')
  assert.equal(S.escalas[QUA].evento, 'GUIA Empreendedor')
  assert.equal(S.extras, undefined)
})

caso('evento antigo SEM hora num sabado (de antes da 98) continua sendo o dia', () => {
  const l = linhas({
    cultos: [{ id: 'c-velho', data: SAB, evento: 'Ensaio', inicio: null, equipe_id: 'e1' }],
    escalacoes: [esc('c-velho', 'f-foto', 'nadia')], plantoes: [], recados: [],
  })
  const S = montarEstado(l)
  assert.equal(S.escalas[SAB].cultoId, 'c-velho')
  assert.equal(S.escalas[SAB].evento, 'Ensaio')
  assert.equal(S.extras, undefined)
})

console.log(`\nculto-extra: ${ok}/${ok} casos.`)

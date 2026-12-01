require('coffeescript/register')
const test = require('./helpers/ava')
const Helper = require('hubot-test-helper')
const nock = require('nock')

const helper = new Helper('../scripts/finvox.js')
const API = 'https://api.boostr.cl'
const PATH = '/economy/indicators.json'
const sleep = m => new Promise(resolve => setTimeout(resolve, m))

const payload = {
  status: 'success',
  data: {
    dolar: { date: '2026-12-01', value: 1034.97 },
    uf: { date: '2026-12-01', value: 41446.78 },
    euro: { date: '2026-12-01', value: 1125.21 },
    utm: { date: '2026-12-01', value: 72802 },
    ipc: { date: '2026-10-01', value: 0.5 }
  }
}

const responder = () => nock(API).get(PATH).reply(200, payload)

const preguntar = async (t, texto) => {
  t.context.room.user.say('user', texto)
  await sleep(300)
  const mensajes = t.context.room.messages
  return mensajes[mensajes.length - 1][1]
}

test.beforeEach(t => {
  t.context.room = helper.createRoom({ httpd: false })
})

test.afterEach(t => t.context.room.destroy())

test.serial('finvox dolar entrega el dólar de la fuente nueva', async t => {
  responder()
  const reply = await preguntar(t, 'hubot finvox dolar')
  t.regex(reply, /^\*DOLAR\*: \$1\.035 \(01\/12\/2026\)\. /)
})

test.serial('finvox usd es alias de dolar', async t => {
  responder()
  const reply = await preguntar(t, 'hubot finvox usd')
  t.regex(reply, /^\*USD\*: \$1\.035 \(01\/12\/2026\)\. /)
})

test.serial('finvox uf formatea en pesos chilenos', async t => {
  responder()
  const reply = await preguntar(t, 'hubot finvox uf')
  t.regex(reply, /^\*UF\*: \$41\.447 \(01\/12\/2026\)\. /)
})

test.serial('finvox euro y eur entregan el euro', async t => {
  responder()
  const euro = await preguntar(t, 'hubot finvox euro')
  t.regex(euro, /^\*EURO\*: \$1\.125 \(01\/12\/2026\)\. /)

  responder()
  const eur = await preguntar(t, 'hubot finvox eur')
  t.regex(eur, /^\*EUR\*: \$1\.125 \(01\/12\/2026\)\. /)
})

test.serial('finvox ipc entrega el porcentaje', async t => {
  responder()
  const reply = await preguntar(t, 'hubot finvox ipc')
  t.regex(reply, /^\*IPC\*: 0\.5% \(01\/10\/2026\)\. /)
})

test.serial('finvox utm formatea en pesos chilenos', async t => {
  responder()
  const reply = await preguntar(t, 'hubot finvox utm')
  t.regex(reply, /^\*UTM\*: \$72\.802 \(01\/12\/2026\)\. /)
})

test.serial('finvox getonbrd calcula desde el dólar', async t => {
  responder()
  const reply = await preguntar(t, 'hubot finvox getonbrd')
  t.regex(reply, /^\*GETONBRD\*: 1₲ = \$1\.272\.854 \(01\/12\/2026\)\. /)
})

test.serial('finvox huemulcoin calcula desde el dólar', async t => {
  responder()
  const reply = await preguntar(t, 'hubot finvox huemulcoin')
  t.regex(reply, /^\*HUEMULCOIN\*: 1ℌℭ = US\$0\.97 \(01\/12\/2026\)\. /)
})

test.serial('finvox con comando desconocido muestra la ayuda', async t => {
  const reply = await preguntar(t, 'hubot finvox help')
  t.regex(reply, /^Mis comandos son:/)
  t.regex(reply, /finvox dolar\|usd/)
})

test.serial('finvox responde corto si la red falla', async t => {
  nock(API).get(PATH).replyWithError({ code: 'ETIMEDOUT', message: 'connect ETIMEDOUT' })
  const reply = await preguntar(t, 'hubot finvox dolar')
  t.regex(reply, /^Ocurrió un error: connect ETIMEDOUT/)
})

test.serial('finvox responde corto si la API devuelve HTTP 500', async t => {
  nock(API).get(PATH).reply(500, 'boom')
  const reply = await preguntar(t, 'hubot finvox dolar')
  t.is(reply, 'No pude obtener los indicadores (HTTP 500).')
})

test.serial('finvox responde corto si la API devuelve JSON inválido', async t => {
  nock(API).get(PATH).reply(200, '')
  const reply = await preguntar(t, 'hubot finvox dolar')
  t.is(reply, 'No pude leer los indicadores, intenta más tarde.')
})

test.serial('finvox responde "Sin resultados" si falta el indicador', async t => {
  nock(API).get(PATH).reply(200, { status: 'success', data: {} })
  const reply = await preguntar(t, 'hubot finvox dolar')
  t.is(reply, 'Sin resultados')
})

test.serial('finvox respeta FINVOX_TIMEOUT_MS', async t => {
  process.env.FINVOX_TIMEOUT_MS = '250'
  try {
    nock(API).get(PATH).delayConnection(1500).reply(200, payload)
    const reply = await preguntar(t, 'hubot finvox dolar')
    t.regex(reply, /^Ocurrió un error: /)
  } finally {
    delete process.env.FINVOX_TIMEOUT_MS
  }
})

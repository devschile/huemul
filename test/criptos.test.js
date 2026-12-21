require('coffeescript/register')
const test = require('./helpers/ava')
const Helper = require('hubot-test-helper')
const nock = require('nock')

const script = require('../scripts/criptos.js')
const helper = new Helper('../scripts/criptos.js')
const sleep = m => new Promise(resolve => setTimeout(resolve, m))

const API = 'https://api.coingecko.com'
const PATH = /\/api\/v3\/coins\/markets(\?.*)?$/

const coin = (id, price, change24h, change7d) => ({
  id,
  current_price: price,
  price_change_percentage_24h: change24h,
  price_change_percentage_24h_in_currency: change24h,
  price_change_percentage_7d_in_currency: change7d,
  last_updated: '2026-12-05T02:24:54.000Z'
})

const payload = [
  coin('bitcoin', 45713578, -14.79505, -27.7131),
  coin('ethereum', 1439693, 2.34567, 5.1234),
  coin('ripple', 749.41, -14.70661, -25.4135),
  coin('tron', 272.45, -6.02557, -11.963),
  coin('bitcoin-cash', 174822, -17.43066, -20.6379),
  coin('litecoin', 35171, -14.54174, -26.0747),
  coin('dash', 28743, -12.89593, -24.5332),
  coin('nano', 207.31, -3.18245, -9.4401)
]

const precios = () => nock(API).get(PATH).reply(200, payload)

const preguntar = async (t, texto) => {
  t.context.room.user.say('user', texto)
  await sleep(300)
  const mensajes = t.context.room.messages
  return mensajes[mensajes.length - 1][1]
}

test.beforeEach(t => {
  script.resetCache()
  delete process.env.CRIPTOS_CACHE_MS
  delete process.env.CRIPTOS_TIMEOUT_MS
  delete process.env.CRIPTOS_API_URL
  delete process.env.CRIPTOS_API_KEY
  nock.cleanAll()
  t.context.room = helper.createRoom({ httpd: false })
})

test.afterEach(t => {
  nock.cleanAll()
  nock.enableNetConnect()
  delete process.env.CRIPTOS_CACHE_MS
  delete process.env.CRIPTOS_TIMEOUT_MS
  delete process.env.CRIPTOS_API_URL
  delete process.env.CRIPTOS_API_KEY
  t.context.room.destroy()
})

test.serial('cripto sin parametro lista todas las monedas en CLP', async t => {
  precios()
  const reply = await preguntar(t, 'hubot cripto')

  t.true(reply.text.includes('💸 *Criptos en CLP*'))
  t.true(reply.text.includes('BTC Bitcoin: CLP $45.713.578'))
  t.true(reply.text.includes('TRX TRON: CLP $272'))
  t.true(reply.text.includes('XNO Nano: CLP $207'))
  t.true(reply.text.includes('huemul cripto btc'))

  const card = reply.attachments[0]
  t.is(card.title, '💸 Criptos en CLP')
  t.is(card.fields.length, 8)
  t.is(card.fields[0].title, 'BTC · Bitcoin')
  t.true(card.fields[0].value.includes('CLP $45.713.578'))
  t.true(card.text.includes('04/12 23:24'), card.text)
  t.is(card.footer, 'huemul cripto btc · huemul cripto help')
})

test.serial('cripto muestra la variacion de 24 h con emoji', async t => {
  precios()
  const reply = await preguntar(t, 'hubot cripto')
  const btc = reply.attachments[0].fields.find(f => f.title === 'BTC · Bitcoin')
  const eth = reply.attachments[0].fields.find(f => f.title === 'ETH · Ethereum')

  t.true(btc.value.includes('📉 -14,8%'), btc.value)
  t.true(eth.value.includes('📈 +2,3%'), eth.value)
})

test.serial('crypto y cryptos son alias del comando', async t => {
  precios()
  const crypto = await preguntar(t, 'hubot crypto')
  t.true(crypto.text.includes('Criptos en CLP'))

  precios()
  const cryptos = await preguntar(t, 'hubot cryptos')
  t.true(cryptos.text.includes('Criptos en CLP'))
})

test.serial('cripto <moneda> muestra una sola moneda', async t => {
  precios()
  const reply = await preguntar(t, 'hubot cripto btc')

  t.true(reply.text.includes('*BTC* Bitcoin: CLP $45.713.578'))
  t.true(reply.text.includes('(24 h)'))

  const card = reply.attachments[0]
  t.is(card.title, 'Bitcoin (BTC)')
  t.is(card.color, '#e01e5a')
  t.true(card.text.includes('*CLP $45.713.578*'))
  t.true(card.text.includes('📉 -14,8% en 24 h'))
  t.true(card.text.includes('📉 -27,7% en 7 días'))
})

test.serial('cripto <moneda> en alza usa card verde y flecha arriba', async t => {
  precios()
  const reply = await preguntar(t, 'hubot cripto eth')

  t.is(reply.attachments[0].color, '#2eb67d')
  t.true(reply.attachments[0].text.includes('📈 +2,3% en 24 h'))
})

test.serial('cripto acepta la sigla en mayusculas y el nombre completo', async t => {
  precios()
  const sigla = await preguntar(t, 'hubot cripto XRP')
  t.is(sigla.attachments[0].title, 'XRP (XRP)')

  precios()
  const nombre = await preguntar(t, 'hubot cripto litecoin')
  t.is(nombre.attachments[0].title, 'Litecoin (LTC)')
})

test.serial('cripto xno y nano responden con Nano', async t => {
  precios()
  const sigla = await preguntar(t, 'hubot cripto xno')
  t.is(sigla.attachments[0].title, 'Nano (XNO)')

  precios()
  const nombre = await preguntar(t, 'hubot cripto nano')
  t.is(nombre.attachments[0].title, 'Nano (XNO)')
})

test.serial('cripto help lista los comandos y monedas', async t => {
  const reply = await preguntar(t, 'hubot cripto help')

  t.true(reply.includes('*Criptos en pesos chilenos*'))
  t.true(reply.includes('`huemul cripto` - lista todas las monedas'))
  t.true(reply.includes('`btc`, `eth`, `ltc`, `bch`, `dash`, `xrp`, `trx`, `xno`'))
})

test.serial('cripto con moneda desconocida no consulta la API', async t => {
  nock.disableNetConnect()
  const reply = await preguntar(t, 'hubot cripto huemul')

  t.is(reply, 'No conozco *huemul*. Prueba `huemul cripto help` para ver las monedas disponibles.')
})

test.serial('chaucha responde sin mercado y no consulta la API', async t => {
  nock.disableNetConnect()
  const reply = await preguntar(t, 'hubot cripto chaucha')

  t.true(reply.includes('no registra transacciones desde abril de 2021'))
})

test.serial('cripto usa la api key de CoinGecko si esta configurada', async t => {
  process.env.CRIPTOS_API_KEY = 'demo123'
  const scope = nock(API).get(PATH).query(q => q.x_cg_demo_api_key === 'demo123').reply(200, payload)

  const reply = await preguntar(t, 'hubot cripto')

  t.true(reply.text.includes('Criptos en CLP'))
  t.true(scope.isDone())
  delete process.env.CRIPTOS_API_KEY
})

test.serial('criptos responde distinto ante HTTP 500', async t => {
  nock(API).get(PATH).reply(500, {})
  const reply = await preguntar(t, 'hubot cripto')

  t.is(reply, 'No pude consultar los precios (HTTP 500).')
})

test.serial('criptos responde ante JSON invalido', async t => {
  nock(API).get(PATH).reply(200, '<html>error</html>')
  const reply = await preguntar(t, 'hubot cripto')

  t.is(reply, 'El proveedor de precios respondió algo ilegible. Intenta más tarde.')
})

test.serial('criptos responde ante lista vacia', async t => {
  nock(API).get(PATH).reply(200, [])
  const reply = await preguntar(t, 'hubot cripto')

  t.is(reply, 'Sin datos de precios por ahora. Intenta más tarde.')
})

test.serial('criptos responde ante rate limit sin cache', async t => {
  nock(API).get(PATH).reply(429, {})
  const reply = await preguntar(t, 'hubot cripto')

  t.is(reply, 'CoinGecko me está limitando las consultas. Espera un minuto y prueba de nuevo.')
})

test.serial('criptos sirve cache viejo si la API falla', async t => {
  precios()
  const primera = await preguntar(t, 'hubot cripto')
  t.true(primera.text.includes('Criptos en CLP'))

  process.env.CRIPTOS_CACHE_MS = '0'
  nock(API).get(PATH).reply(429, {})
  const segunda = await preguntar(t, 'hubot cripto')

  t.true(segunda.text.includes('Criptos en CLP'))
  t.true(segunda.attachments[0].text.includes('datos de hace menos de 1 min'), segunda.attachments[0].text)
})

test.serial('criptos responde ante timeout de red', async t => {
  process.env.CRIPTOS_TIMEOUT_MS = '200'
  nock(API).get(PATH).delayConnection(1500).reply(200, payload)
  const reply = await preguntar(t, 'hubot cripto')

  t.is(reply, 'No pude consultar los precios (problema de red). Intenta de nuevo en un momento.')
})

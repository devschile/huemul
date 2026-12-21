// Description:
//   Precios de criptomonedas en pesos chilenos
//
// Dependencies:
//   numberToCLPFormater
//
// Configuration:
//   CRIPTOS_API_URL - endpoint de precios (default: https://api.coingecko.com/api/v3/coins/markets)
//   CRIPTOS_API_KEY - API key de CoinGecko (opcional, sube el limite de consultas)
//   CRIPTOS_TIMEOUT_MS - timeout de la consulta en milisegundos (default: 8000)
//   CRIPTOS_CACHE_MS - vigencia del cache en milisegundos (default: 60000)
//   CRIPTOS_STALE_MS - edad maxima del cache servido si la consulta falla (default: 900000)
//
// Commands:
//   hubot cripto - Lista todas las criptomonedas en CLP
//   hubot cripto <moneda> - Precio de una moneda (btc, eth, ltc, bch, dash, xrp, trx, xno)
//   hubot cripto help - Muestra esta ayuda
//
// Author:
//   @jorgeepunan

const CLP = require('numbertoclpformater').numberToCLPFormater

const API_URL = 'https://api.coingecko.com/api/v3/coins/markets'
const TIMEOUT_MS = 8000
const CACHE_MS = 60000
const STALE_MS = 900000

const MONEDAS = [
  { id: 'bitcoin', sigla: 'BTC', nombre: 'Bitcoin', alias: ['btc', 'bitcoin'] },
  { id: 'ethereum', sigla: 'ETH', nombre: 'Ethereum', alias: ['eth', 'ethereum'] },
  { id: 'litecoin', sigla: 'LTC', nombre: 'Litecoin', alias: ['ltc', 'litecoin'] },
  { id: 'bitcoin-cash', sigla: 'BCH', nombre: 'Bitcoin Cash', alias: ['bch', 'bitcoin-cash', 'bitcoincash'] },
  { id: 'dash', sigla: 'DASH', nombre: 'Dash', alias: ['dash'] },
  { id: 'ripple', sigla: 'XRP', nombre: 'XRP', alias: ['xrp', 'ripple'] },
  { id: 'tron', sigla: 'TRX', nombre: 'TRON', alias: ['trx', 'tron'] },
  { id: 'nano', sigla: 'XNO', nombre: 'Nano', alias: ['xno', 'nano'] }
]

const SIN_MERCADO = {
  cha: 'La *chaucha* (CHA) no registra transacciones desde abril de 2021: no hay precio al día. :chaucha:',
  chaucha: 'La *chaucha* (CHA) no registra transacciones desde abril de 2021: no hay precio al día. :chaucha:'
}

const AYUDA = [
  '*Criptos en pesos chilenos* :huemul-patitas:',
  '',
  ' * `huemul cripto` - lista todas las monedas',
  ' * `huemul cripto btc` - precio de una moneda',
  '',
  `Monedas: ${MONEDAS.map(m => `\`${m.alias[0]}\``).join(', ')}`,
  'También acepta `crypto`, `cryptos`, `cryptos btc` y `huemul cripto help`.'
].join('\n')

const AYUDA_CORTA = 'Prueba `huemul cripto help` para ver las monedas disponibles.'

const numero = value => {
  if (value === null || value === undefined || value === '') return null
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : null
}

const porcentaje = value => {
  if (!Number.isFinite(value)) return null
  const signo = value > 0 ? '+' : ''
  return `${signo}${value.toFixed(1).replace('.', ',')}%`
}

const tendencia = value => {
  if (!Number.isFinite(value) || Math.abs(value) < 0.05) return '➡️'
  return value > 0 ? '📈' : '📉'
}

const fechaSantiago = iso => {
  const date = new Date(iso)
  if (isNaN(date.getTime())) return null
  const parts = new Intl.DateTimeFormat('es-CL', {
    timeZone: 'America/Santiago',
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    hourCycle: 'h23'
  }).formatToParts(date).reduce((acc, part) => {
    acc[part.type] = part.value
    return acc
  }, {})
  const dos = value => String(value || '').padStart(2, '0')
  return `${dos(parts.day)}/${dos(parts.month)} ${dos(parts.hour)}:${dos(parts.minute)}`
}

const milisegundos = (value, fallback) => {
  if (value === undefined || value === null || value === '') return fallback
  const parsed = Number(value)
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : fallback
}

const edad = ms => (ms < 60000 ? 'menos de 1 min' : `${Math.round(ms / 60000)} min`)

const buscarMoneda = texto => MONEDAS.find(m => m.alias.includes(texto) || m.sigla.toLowerCase() === texto)

let cache = null

const normalizar = items => {
  const porId = {}
  items.forEach(item => {
    if (!item || typeof item !== 'object') return
    const precio = numero(item.current_price)
    if (precio === null || precio <= 0) return
    const cambio24h = numero(item.price_change_percentage_24h_in_currency) !== null
      ? numero(item.price_change_percentage_24h_in_currency)
      : numero(item.price_change_percentage_24h)
    const cambio7d = numero(item.price_change_percentage_7d_in_currency)
    porId[item.id] = { precio, cambio24h, cambio7d, actualizado: item.last_updated }
  })
  return porId
}

const consultar = (robot, entregar) => {
  const timeout = Number(process.env.CRIPTOS_TIMEOUT_MS) || TIMEOUT_MS
  const endpoint = process.env.CRIPTOS_API_URL || API_URL
  const ids = MONEDAS.map(m => m.id).join(',')
  const key = process.env.CRIPTOS_API_KEY
  const url = `${endpoint}?vs_currency=clp&ids=${ids}&price_change_percentage=24h,7d&sparkline=false&order=market_cap_desc${key ? `&x_cg_demo_api_key=${encodeURIComponent(key)}` : ''}`

  robot.http(url)
    .header('Accept', 'application/json')
    .header('User-Agent', 'huemul-devschile (+https://devschile.cl)')
    .timeout(timeout)
    .get()((err, response, body) => {
      if (err) {
        robot.logger.error(`criptos: error de red: ${err.message}`)
        return entregar({ tipo: 'red' })
      }
      if (!response || !response.statusCode) {
        robot.logger.error('criptos: respuesta sin status')
        return entregar({ tipo: 'red' })
      }
      if (response.statusCode === 429) return entregar({ tipo: 'limite' })
      if (response.statusCode !== 200) return entregar({ tipo: 'http', status: response.statusCode })

      let payload
      try {
        payload = JSON.parse(body)
      } catch (e) {
        robot.logger.error(`criptos: JSON invalido: ${e.message}`)
        return entregar({ tipo: 'json' })
      }
      if (!Array.isArray(payload)) return entregar({ tipo: 'json' })

      const datos = normalizar(payload)
      if (!MONEDAS.some(m => datos[m.id])) return entregar({ tipo: 'vacio' })
      entregar(null, datos)
    })
}

const leerPrecios = (robot, entregar) => {
  const ttl = milisegundos(process.env.CRIPTOS_CACHE_MS, CACHE_MS)
  const stale = milisegundos(process.env.CRIPTOS_STALE_MS, STALE_MS)
  if (cache && Date.now() - cache.fecha < ttl) {
    return entregar(null, cache.datos, 0)
  }

  consultar(robot, (err, datos) => {
    if (err) {
      if (cache && Date.now() - cache.fecha < stale) {
        return entregar(null, cache.datos, Date.now() - cache.fecha)
      }
      return entregar(err)
    }
    cache = { fecha: Date.now(), datos }
    entregar(null, datos, 0)
  })
}

const responderError = fallo => {
  if (fallo.tipo === 'red') return 'No pude consultar los precios (problema de red). Intenta de nuevo en un momento.'
  if (fallo.tipo === 'limite') return 'CoinGecko me está limitando las consultas. Espera un minuto y prueba de nuevo.'
  if (fallo.tipo === 'json') return 'El proveedor de precios respondió algo ilegible. Intenta más tarde.'
  if (fallo.tipo === 'vacio') return 'Sin datos de precios por ahora. Intenta más tarde.'
  return `No pude consultar los precios (HTTP ${fallo.status}).`
}

const actualizado = (datos, atraso) => {
  const fechas = Object.keys(datos)
    .map(id => new Date(datos[id].actualizado).getTime())
    .filter(ms => Number.isFinite(ms))
  const fecha = fechas.length ? fechaSantiago(new Date(Math.max.apply(null, fechas)).toISOString()) : null
  if (!fecha) return { corto: '', largo: '' }
  const nota = atraso ? ` (datos de hace ${edad(atraso)})` : ''
  return { corto: `${fecha}${nota}`, largo: `Actualizado ${fecha}${nota}` }
}

const lista = (datos, atraso) => {
  const cuando = actualizado(datos, atraso)
  const lineas = MONEDAS.filter(m => datos[m.id]).map(m => {
    const coin = datos[m.id]
    return `${m.sigla} ${m.nombre}: ${CLP(coin.precio, 'CLP $')} ${tendencia(coin.cambio24h)} ${porcentaje(coin.cambio24h) || ''}`.trim()
  })
  const fields = MONEDAS.filter(m => datos[m.id]).map(m => {
    const coin = datos[m.id]
    return {
      title: `${m.sigla} · ${m.nombre}`,
      value: `*${CLP(coin.precio, 'CLP $')}*  ${tendencia(coin.cambio24h)} ${porcentaje(coin.cambio24h) || 'sin variación'}`,
      short: false
    }
  })

  return {
    text: `💸 *Criptos en CLP*${cuando.corto ? ` · ${cuando.corto}` : ''}\n${lineas.join('\n')}\nPara una sola: \`huemul cripto btc\` · Ayuda: \`huemul cripto help\``,
    attachments: [{
      color: '#f2a900',
      title: '💸 Criptos en CLP',
      text: cuando.largo || 'Precios de referencia en pesos chilenos',
      fields,
      footer: 'huemul cripto btc · huemul cripto help'
    }]
  }
}

const moneda = (m, coin, atraso) => {
  const cuando = actualizado({ [m.id]: coin }, atraso)
  const cambio24h = porcentaje(coin.cambio24h)
  const cambio7d = porcentaje(coin.cambio7d)
  const detalle = [
    `*${CLP(coin.precio, 'CLP $')}*`,
    `${tendencia(coin.cambio24h)} ${cambio24h || 'sin variación'} en 24 h${cambio7d ? ` · ${tendencia(coin.cambio7d)} ${cambio7d} en 7 días` : ''}`
  ].join('\n')

  return {
    text: `*${m.sigla}* ${m.nombre}: ${CLP(coin.precio, 'CLP $')} ${tendencia(coin.cambio24h)} ${cambio24h || ''} (24 h)`.trim(),
    attachments: [{
      color: Number.isFinite(coin.cambio24h) && coin.cambio24h < 0 ? '#e01e5a' : '#2eb67d',
      title: `${m.nombre} (${m.sigla})`,
      text: detalle,
      footer: `${cuando.largo ? `${cuando.largo} · ` : ''}huemul cripto para ver todas`
    }]
  }
}

module.exports = robot => {
  robot.respond(/cr(?:i|y)pto?s?(?:\s+(.+?))?\s*$/i, msg => {
    const arg = (msg.match[1] || '').trim().toLowerCase()

    if (['help', 'ayuda', '?'].includes(arg)) return msg.send(AYUDA)
    if (arg && SIN_MERCADO[arg]) return msg.send(SIN_MERCADO[arg])

    const elegida = arg ? buscarMoneda(arg) : null
    if (arg && !elegida) return msg.send(`No conozco *${arg}*. ${AYUDA_CORTA}`)

    leerPrecios(robot, (err, datos, atraso) => {
      if (err) return msg.send(responderError(err))
      if (elegida) {
        const coin = datos[elegida.id]
        if (!coin) return msg.send(`Sin datos para *${elegida.sigla}* por ahora.`)
        return msg.send(moneda(elegida, coin, atraso))
      }
      msg.send(lista(datos, atraso))
    })
  })
}

module.exports.MONEDAS = MONEDAS
module.exports.resetCache = () => {
  cache = null
}

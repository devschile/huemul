// Description:
//   Obtiene indicadores económicos para Chile
//
// Dependencies:
//   numberToCLPFormater
//
// Configuration:
//   FINVOX_API_URL - endpoint de indicadores (default: https://api.boostr.cl/economy/indicators.json)
//   FINVOX_TIMEOUT_MS - timeout de la consulta en milisegundos (default: 8000)
//
// Commands:
//   hubot finvox help - Imprime la ayuda
//   hubot finvox dolar|usd|uf|euro|ipc|utm|huemulcoin - Obtiene el valor de la moneda seleccionada
//
// Author:
//   @jorgeepunan

const CLP = require('numbertoclpformater').numberToCLPFormater
const API_URL = process.env.FINVOX_API_URL || 'https://api.boostr.cl/economy/indicators.json'
const TIMEOUT_MS = Number(process.env.FINVOX_TIMEOUT_MS) || 8000
const mensajes = [
  'Aunque te esfuerces, seguirás siendo pobre. :poop:',
  'Los políticos ganan más que tú y más encima nos roban. Y no pueden irse presos. ¡Ánimo! :monkey:',
  'La economía seguirá mal para ti, pero no para tu AFP. :moneybag:',
  'Algún día saldrás de la clase media. Partiste a jugarte un LOTO. :alien:',
  'Todos los días suben los precios, y no tu sueldo. :money_with_wings:'
]
const indicadores = ['uf', 'dolar', 'usd', 'euro', 'eur', 'ipc', 'utm', 'getonbrd', 'huemulcoin']
const claves = {
  uf: 'uf',
  dolar: 'dolar',
  usd: 'dolar',
  euro: 'euro',
  eur: 'euro',
  ipc: 'ipc',
  utm: 'utm',
  getonbrd: 'dolar',
  huemulcoin: 'dolar'
}

const numberWithCommas = number => number.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.')

const numberSplitDecimal = number => {
  const d = Math.pow(10, 2)
  return (parseInt(number * d, 10) / d).toFixed(number)
}

module.exports = robot => {
  robot.respond(/finvox (\w+)/i, res => {
    const indicador = res.match[1].toLowerCase()

    if (!indicadores.includes(indicador)) {
      res.send(
        'Mis comandos son:\n\n * `finvox dolar|usd`\n * `finvox euro|eur`\n * `finvox uf`\n * `finvox utm`\n * `finvox ipc`\n * `finvox getonbrd`\n * `finvox huemulcoin`\n'
      )
      return false
    }

    const timeout = Number(process.env.FINVOX_TIMEOUT_MS) || TIMEOUT_MS

    robot.http(API_URL).timeout(timeout).get()((err, response, body) => {
      if (err) {
        robot.emit('error', err, res, 'finvox')
        res.send(`Ocurrió un error: ${err.message}`)
        return
      }

      if (!response || response.statusCode !== 200) {
        const status = response ? response.statusCode : 'sin respuesta'
        res.send(`No pude obtener los indicadores (HTTP ${status}).`)
        return
      }

      let payload
      try {
        payload = JSON.parse(body)
      } catch (e) {
        res.send('No pude leer los indicadores, intenta más tarde.')
        return
      }

      const data = payload && payload.data
      const item = data && data[claves[indicador]]
      const valor = item && Number(item.value)

      if (!Number.isFinite(valor)) {
        res.send('Sin resultados')
        return
      }

      let salida
      if (indicador === 'ipc') {
        salida = `${valor}%`
      } else if (indicador === 'getonbrd') {
        salida = `1₲ = $${numberWithCommas(parseInt(valor, 10) * 1231)}`
      } else if (indicador === 'huemulcoin') {
        salida = `1ℌℭ = US$${numberSplitDecimal(1000 / parseInt(valor, 10))}`
      } else {
        salida = CLP(valor)
      }

      const date = item.date || ''
      const mensaje = res.random(mensajes)
      res.send(`${indicador.toUpperCase()}: ${salida}${date ? ` (${date})` : ''}. ${mensaje}`)
    })
  })
}

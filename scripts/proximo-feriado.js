
// Description:
//   Retorna cuándo es el feriado más próximo en Chile usando feriados.devschile.cl

// Dependencies:
//   moment

// Commands:
//   hubot proximo feriado - Retorna la fecha y motivo del próximo feriado en Chile
//   hubot próximo feriado - Retorna la fecha y motivo del próximo feriado en Chile

// Author:
//   @jorgeepunan

const moment = require('moment')

const TIME_ZONE = 'America/Santiago'
const FALLBACK_TITLE = 'Feriado'
const FETCH_ERROR = 'No se pudo obtener la información de los feriados. Intenta más tarde.'
const PARSE_ERROR = 'Error al procesar la información de los feriados.'

const nerdMessages = [
  'Está tan lejos que te alcanza para que un agente reescriba todo el legacy, rompa los tests y jure que quedó listo.',
  'Falta tanto que ya le pediste a la IA que programe el feriado y ni siquiera abrió el PR.',
  'Falta tanto que tu agente se quedó sin contexto esperando este feriado.',
  'Puedes armar un plan, lanzar tres agentes en paralelo y hacer vibe coding todo el sprint: el feriado sigue sin llegar.',
  'El feriado está tan lejos que tu agente ya terminó el sprint y nadie leyó ni una línea del diff.',
  'Falta tanto que el agente dijo "listo, implementado" y ni revisó si compila.',
  '¿Pensando en vacaciones? Mejor revisa lo que dejó tu agente en el working tree, el feriado no viene pronto.',
  'El feriado está tan lejos que ya nadie escribe código a mano: ni tú, ni tu agente, ni el feriado.'
]

function humanizeMonth (month) {
  const monthNames = [
    'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
    'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'
  ]
  return monthNames[parseInt(month, 10) - 1]
}

function humanizeDay (day) {
  const dayNames = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado']
  return dayNames[day]
}

function sarcasticWeekendMessage (weekday) {
  if (weekday === 6) {
    return '¡Qué suerte! El próximo feriado es sábado. Ni un agente te va a devolver ese día, así que a descansar como cualquier otro sábado.'
  }
  if (weekday === 0) {
    return '¡Genial! El próximo feriado es domingo. Hasta la IA descansa los domingos, aunque nadie le pidió que trabajara.'
  }
  return null
}

function longWeekendMessage (weekday) {
  if (weekday === 1) {
    return 'Cae lunes: se arma fin de semana largo.'
  }
  if (weekday === 5) {
    return 'Cae viernes: se arma fin de semana largo.'
  }
  return null
}

function chileToday (now = null) {
  const instant = now === null ? moment.now() : now
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).formatToParts(new Date(instant)).reduce((acc, part) => {
    if (part.type !== 'literal') acc[part.type] = part.value
    return acc
  }, {})
  return moment(`${parts.year}-${parts.month}-${parts.day}`, 'YYYY-MM-DD')
}

function isValidHoliday (feriado) {
  if (!feriado || typeof feriado !== 'object') return false
  const mes = Number(feriado.mes)
  const dia = Number(feriado.dia)
  return Number.isInteger(mes) && mes >= 1 && mes <= 12 && Number.isInteger(dia) && dia >= 1 && dia <= 31
}

function normalizeHolidays (feriadosData) {
  const feriadosPorMes = feriadosData.feriados || {}
  const feriados = Object.values(feriadosPorMes)
    .filter(Array.isArray)
    .reduce((acc, arr) => acc.concat(arr), [])
  return feriados
    .filter(isValidHoliday)
    .map(f => {
      const mes = String(f.mes).padStart(2, '0')
      const dia = String(f.dia).padStart(2, '0')
      return {
        ...f,
        date: `${feriadosData.year}-${mes}-${dia}`,
        title: f.descripcion || FALLBACK_TITLE
      }
    })
    .filter(f => moment(f.date, 'YYYY-MM-DD', true).isValid())
    .sort((a, b) => a.date.localeCompare(b.date))
}

function holidayLabel (holiday) {
  const holidayDate = moment(holiday.date)
  const dayOfWeek = holidayDate.day()
  const humanDate = `${humanizeDay(dayOfWeek)} ${holidayDate.date()} de ${humanizeMonth(holidayDate.format('MM'))}`
  const title = holiday.irrenunciable === true ? `${holiday.title}, irrenunciable` : holiday.title
  return { holidayDate, dayOfWeek, humanDate, title }
}

function buildHolidayMessage (holidays, today, randomFn = Math.random) {
  const startOfToday = moment(today).startOf('day')
  const todaysHoliday = holidays.find(h => moment(h.date).isSame(startOfToday, 'day'))
  const nextHoliday = holidays.find(h => moment(h.date).isAfter(startOfToday, 'day'))
  const lines = []

  if (todaysHoliday) {
    const { humanDate, title } = holidayLabel(todaysHoliday)
    lines.push(`Hoy es feriado: *${humanDate}* (${title}).`)
  }

  if (!nextHoliday) {
    if (lines.length) return lines.join('\n')
    return 'No hay más feriados este año. ¡A trabajar, proletario!'
  }

  const { holidayDate, dayOfWeek, humanDate, title } = holidayLabel(nextHoliday)
  const daysDiff = holidayDate.diff(startOfToday, 'days')
  const verb = daysDiff === 1 ? 'Queda' : 'Quedan'
  let message = `El próximo feriado es el *${humanDate}* (${title}). ${verb} *${daysDiff} día${daysDiff === 1 ? '' : 's'}*.`

  const notes = []
  const longWeekend = longWeekendMessage(dayOfWeek)
  if (longWeekend) notes.push(longWeekend)
  const nextDayHoliday = holidays.find(h => moment(h.date).diff(holidayDate, 'days') === 1)
  if (nextDayHoliday) {
    const following = holidayLabel(nextDayHoliday)
    notes.push(`Y el *${following.humanDate}* (${following.title}) también es feriado.`)
  }

  if (notes.length) {
    message += `\n${notes.join('\n')}`
  } else {
    const sarcastic = sarcasticWeekendMessage(dayOfWeek)
    if (sarcastic) {
      message += `\n${sarcastic}`
    } else if (dayOfWeek >= 1 && dayOfWeek <= 5 && daysDiff > 14) {
      const randomMsg = nerdMessages[Math.floor(randomFn() * nerdMessages.length)]
      message += `\n${randomMsg}`
    }
  }

  lines.push(message)
  return lines.join('\n')
}

function buildNextHolidayMessage (feriadosData, today, randomFn = Math.random) {
  return buildHolidayMessage(normalizeHolidays(feriadosData), today, randomFn)
}

function isValidHolidaysPayload (data) {
  return Boolean(
    data &&
    typeof data === 'object' &&
    !Array.isArray(data) &&
    Number.isInteger(data.year) &&
    data.feriados &&
    typeof data.feriados === 'object' &&
    !Array.isArray(data.feriados)
  )
}

function fetchHolidays (robot, year, done) {
  robot.http(`https://feriados.devschile.cl/api/holidays/${year}`).get()(function (err, res, body) {
    if (err || res.statusCode !== 200) {
      return done(new Error('fetch'))
    }
    let feriadosData
    try {
      feriadosData = JSON.parse(body)
    } catch (e) {
      return done(new Error('parse'))
    }
    if (!isValidHolidaysPayload(feriadosData)) {
      return done(new Error('parse'))
    }
    done(null, feriadosData)
  })
}

module.exports = function (robot) {
  robot.respond(/pr(o|ó)ximo feriado/i, function (msg) {
    const today = chileToday()
    const startOfToday = today.clone().startOf('day')
    const currentYear = today.year()

    fetchHolidays(robot, currentYear, function (err, feriadosData) {
      if (err) {
        return msg.send(err.message === 'parse' ? PARSE_ERROR : FETCH_ERROR)
      }
      const holidays = normalizeHolidays(feriadosData)
      const hasUpcoming = holidays.some(h => moment(h.date).isAfter(startOfToday, 'day'))
      if (hasUpcoming) {
        return msg.send(buildHolidayMessage(holidays, today))
      }
      // No quedan feriados en el año en curso: se busca el primero del año siguiente
      fetchHolidays(robot, currentYear + 1, function (nextErr, nextData) {
        if (nextErr) {
          return msg.send(buildHolidayMessage(holidays, today))
        }
        const allHolidays = holidays.concat(normalizeHolidays(nextData))
        msg.send(buildHolidayMessage(allHolidays, today))
      })
    })
  })
}

module.exports._test = {
  humanizeMonth,
  humanizeDay,
  sarcasticWeekendMessage,
  longWeekendMessage,
  chileToday,
  isValidHoliday,
  normalizeHolidays,
  buildHolidayMessage,
  buildNextHolidayMessage,
  nerdMessages
}

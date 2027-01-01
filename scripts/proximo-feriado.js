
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

const nerdMessages = [
  'Está tan lejos que puedes terminar un sprint, refactorizar legacy y aún así no ver la luz del sol.',
  'Falta tanto que tu backlog va a crecer más rápido que tu motivación por vivir.',
  'Hay más chances de que te pidan deploy en viernes que de ver ese feriado pronto.',
  'Puedes aprender un nuevo framework, olvidarlo y aún así no llega el feriado.',
  'Falta tanto que hasta el código espagueti tiene tiempo de fermentar.',
  '¿Pensando en vacaciones? Mejor piensa en unit tests, el feriado no viene pronto.',
  'El próximo feriado está tan lejos que podrías terminar todos los tickets y aún así seguir esperando.'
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
    return '¡Qué suerte! El próximo feriado es sábado. ¡A disfrutar tu día libre proletario, como si fuera diferente a cualquier otro sábado!'
  }
  if (weekday === 0) {
    return '¡Genial! El próximo feriado es domingo. El descanso del proletario, igual que todos los domingos, ¡no te emociones mucho!'
  }
  return null
}

const FETCH_ERROR = 'No se pudo obtener la información de los feriados. Intenta más tarde.'
const PARSE_ERROR = 'Error al procesar la información de los feriados.'

function normalizeHolidays (feriadosData) {
  const feriadosPorMes = feriadosData.feriados || {}
  const feriados = Object.values(feriadosPorMes).reduce((acc, arr) => acc.concat(arr), [])
  return feriados
    .map(f => {
      const mes = String(f.mes).padStart(2, '0')
      const dia = String(f.dia).padStart(2, '0')
      return {
        ...f,
        date: `${feriadosData.year}-${mes}-${dia}`,
        title: f.descripcion
      }
    })
    .sort((a, b) => a.date.localeCompare(b.date))
}

function holidayLabel (holiday) {
  const holidayDate = moment(holiday.date)
  const dayOfWeek = holidayDate.day()
  const humanDate = `${humanizeDay(dayOfWeek)} ${holidayDate.date()} de ${humanizeMonth(holidayDate.format('MM'))}`
  return { holidayDate, dayOfWeek, humanDate }
}

function buildHolidayMessage (holidays, today, randomFn = Math.random) {
  const startOfToday = moment(today).startOf('day')
  const todaysHoliday = holidays.find(h => moment(h.date).isSame(startOfToday, 'day'))
  const nextHoliday = holidays.find(h => moment(h.date).isAfter(startOfToday, 'day'))
  const lines = []

  if (todaysHoliday) {
    const { humanDate } = holidayLabel(todaysHoliday)
    lines.push(`Hoy es feriado: *${humanDate}* (${todaysHoliday.title}).`)
  }

  if (!nextHoliday) {
    if (lines.length) return lines.join('\n')
    return 'No hay más feriados este año. ¡A trabajar, proletario!'
  }

  const { holidayDate, dayOfWeek, humanDate } = holidayLabel(nextHoliday)
  const daysDiff = holidayDate.diff(startOfToday, 'days')
  let message = `El próximo feriado es el *${humanDate}* (${nextHoliday.title}). Quedan *${daysDiff} día${daysDiff === 1 ? '' : 's'}*.`
  const sarcastic = sarcasticWeekendMessage(dayOfWeek)
  if (sarcastic) {
    message += `\n${sarcastic}`
  } else if (dayOfWeek >= 1 && dayOfWeek <= 5 && daysDiff > 14) {
    const randomMsg = nerdMessages[Math.floor(randomFn() * nerdMessages.length)]
    message += `\n${randomMsg}`
  }
  lines.push(message)
  return lines.join('\n')
}

function buildNextHolidayMessage (feriadosData, today, randomFn = Math.random) {
  return buildHolidayMessage(normalizeHolidays(feriadosData), today, randomFn)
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
    done(null, feriadosData)
  })
}

module.exports = function (robot) {
  robot.respond(/pr(o|ó)ximo feriado/i, function (msg) {
    const today = moment()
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
  normalizeHolidays,
  buildHolidayMessage,
  buildNextHolidayMessage,
  nerdMessages
}

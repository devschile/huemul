'use strict'

require('coffeescript/register')
const test = require('./helpers/ava')
const Helper = require('hubot-test-helper')
const moment = require('moment')

const helper = new Helper('../scripts/proximo-feriado.js')
const { _test } = require('../scripts/proximo-feriado.js')
const sleep = m => new Promise(resolve => setTimeout(resolve, m))

test.beforeEach(t => {
  t.context.room = helper.createRoom({ httpd: false })
  t.context.realNow = moment.now
  moment.now = () => new Date(2026, 1, 1, 12, 0, 0, 0).valueOf()
})

test.afterEach(t => {
  moment.now = t.context.realNow
  t.context.room.destroy()
})

test.serial('buildNextHolidayMessage agrega sarcasmo de fin de semana', t => {
  const feriadosData = {
    year: 2026,
    feriados: {
      '02': [
        { mes: 2, dia: 7, descripcion: 'Día de prueba' }
      ]
    }
  }
  const today = moment('2026-02-01')
  const message = _test.buildNextHolidayMessage(feriadosData, today)

  t.true(message.includes('Sábado 7 de Febrero'))
  t.true(message.includes('Día de prueba'))
  t.true(message.includes('¡Qué suerte! El próximo feriado es sábado. Ni un agente te va a devolver ese día, así que a descansar como cualquier otro sábado.'))
})

test.serial('buildNextHolidayMessage agrega sarcasmo cuando el feriado es domingo', t => {
  const feriadosData = {
    year: 2026,
    feriados: {
      '03': [
        { mes: 3, dia: 8, descripcion: 'Domingo de prueba' }
      ]
    }
  }
  const message = _test.buildNextHolidayMessage(feriadosData, moment('2026-02-01'))

  t.true(message.includes('*Domingo 8 de Marzo*'))
  t.true(message.includes('¡Genial! El próximo feriado es domingo. Hasta la IA descansa los domingos, aunque nadie le pidió que trabajara.'))
})

test.serial('buildNextHolidayMessage agrega mensaje nerd determinístico', t => {
  const feriadosData = {
    year: 2026,
    feriados: {
      '03': [
        { mes: 3, dia: 10, descripcion: 'Día de pruebas largas' }
      ]
    }
  }
  const today = moment('2026-02-01')
  const message = _test.buildNextHolidayMessage(feriadosData, today, () => 0)

  t.true(message.includes(_test.nerdMessages[0]))
  t.true(message.includes('Día de pruebas largas'))
})

test.serial('buildNextHolidayMessage avisa cuando hoy es feriado y muestra el próximo', t => {
  const feriadosData = {
    year: 2026,
    feriados: {
      '01': [{ mes: 1, dia: 1, descripcion: 'Año Nuevo' }],
      '03': [{ mes: 3, dia: 26, descripcion: 'Viernes Santo' }]
    }
  }
  const message = _test.buildNextHolidayMessage(feriadosData, moment('2026-01-01'), () => 0)

  t.false(message.includes('Quedan *0 días*'))
  t.true(message.includes('Hoy es feriado: *Jueves 1 de Enero* (Año Nuevo).'))
  t.true(message.includes('El próximo feriado es el *Jueves 26 de Marzo* (Viernes Santo). Quedan *84 días*.'))
})

test.serial('buildNextHolidayMessage ordena los feriados por fecha aunque la API venga desordenada', t => {
  const feriadosData = {
    year: 2026,
    feriados: {
      marzo: [{ mes: 3, dia: 26, descripcion: 'Viernes Santo' }],
      enero: [{ mes: 1, dia: 1, descripcion: 'Año Nuevo' }]
    }
  }
  const message = _test.buildNextHolidayMessage(feriadosData, moment('2025-12-30'), () => 0)

  t.true(message.includes('El próximo feriado es el *Jueves 1 de Enero* (Año Nuevo). Quedan *2 días*.'))
})

test.serial('no responde "Quedan 0 días" cuando hoy es feriado', async t => {
  const feriadosData = {
    year: 2026,
    feriados: {
      '01': [{ mes: 1, dia: 1, descripcion: 'Año Nuevo' }],
      '03': [{ mes: 3, dia: 26, descripcion: 'Viernes Santo' }]
    }
  }
  const requested = []
  moment.now = () => new Date(2026, 0, 1, 2, 47, 0, 0).valueOf()
  t.context.room.robot.http = (url) => ({
    get: () => (cb) => {
      requested.push(url)
      cb(null, { statusCode: 200 }, JSON.stringify(feriadosData))
    }
  })

  t.context.room.user.say('user', 'hubot proximo feriado')
  await sleep(300)

  const reply = t.context.room.messages[1][1]
  t.false(reply.includes('Quedan *0 días*'))
  t.true(reply.includes('Hoy es feriado: *Jueves 1 de Enero* (Año Nuevo).'))
  t.true(reply.includes('El próximo feriado es el *Jueves 26 de Marzo* (Viernes Santo). Quedan *84 días*.'))
  t.deepEqual(requested, ['https://feriados.devschile.cl/api/holidays/2026'])
})

test.serial('consulta el año siguiente cuando no quedan feriados en el año en curso', async t => {
  const dataByYear = {
    2026: { year: 2026, feriados: { 12: [{ mes: 12, dia: 25, descripcion: 'Navidad' }] } },
    2027: { year: 2027, feriados: { '01': [{ mes: 1, dia: 1, descripcion: 'Año Nuevo' }] } }
  }
  const requested = []
  moment.now = () => new Date(2026, 11, 26, 12, 0, 0, 0).valueOf()
  t.context.room.robot.http = (url) => ({
    get: () => (cb) => {
      requested.push(url)
      cb(null, { statusCode: 200 }, JSON.stringify(dataByYear[url.split('/').pop()]))
    }
  })

  t.context.room.user.say('user', 'hubot proximo feriado')
  await sleep(300)

  t.deepEqual(requested, [
    'https://feriados.devschile.cl/api/holidays/2026',
    'https://feriados.devschile.cl/api/holidays/2027'
  ])
  t.true(t.context.room.messages[1][1].includes('El próximo feriado es el *Viernes 1 de Enero* (Año Nuevo). Quedan *6 días*.'))
})

test.serial('cuando el último feriado del año es hoy, muestra hoy y el del año siguiente', async t => {
  const dataByYear = {
    2026: { year: 2026, feriados: { 12: [{ mes: 12, dia: 25, descripcion: 'Navidad' }] } },
    2027: { year: 2027, feriados: { '01': [{ mes: 1, dia: 1, descripcion: 'Año Nuevo' }] } }
  }
  moment.now = () => new Date(2026, 11, 25, 9, 0, 0, 0).valueOf()
  t.context.room.robot.http = (url) => ({
    get: () => (cb) => cb(null, { statusCode: 200 }, JSON.stringify(dataByYear[url.split('/').pop()]))
  })

  t.context.room.user.say('user', 'hubot proximo feriado')
  await sleep(300)

  t.deepEqual(t.context.room.messages[1], ['hubot', [
    'Hoy es feriado: *Viernes 25 de Diciembre* (Navidad).',
    'El próximo feriado es el *Viernes 1 de Enero* (Año Nuevo). Quedan *7 días*.',
    'Cae viernes: se arma fin de semana largo.'
  ].join('\n')])
})

test.serial('si falla la consulta del año siguiente mantiene el mensaje de fin de año', async t => {
  moment.now = () => new Date(2026, 11, 26, 12, 0, 0, 0).valueOf()
  t.context.room.robot.http = (url) => ({
    get: () => (cb) => {
      if (url.endsWith('/2027')) return cb(new Error('timeout'))
      cb(null, { statusCode: 200 }, JSON.stringify({ year: 2026, feriados: { 12: [{ mes: 12, dia: 25, descripcion: 'Navidad' }] } }))
    }
  })

  t.context.room.user.say('user', 'hubot proximo feriado')
  await sleep(300)

  t.deepEqual(t.context.room.messages[1], ['hubot', 'No hay más feriados este año. ¡A trabajar, proletario!'])
})

test.serial('si falla la consulta del año siguiente en feriado muestra solo el feriado de hoy', async t => {
  moment.now = () => new Date(2026, 11, 25, 9, 0, 0, 0).valueOf()
  t.context.room.robot.http = (url) => ({
    get: () => (cb) => {
      if (url.endsWith('/2027')) return cb(new Error('timeout'))
      cb(null, { statusCode: 200 }, JSON.stringify({ year: 2026, feriados: { 12: [{ mes: 12, dia: 25, descripcion: 'Navidad' }] } }))
    }
  })

  t.context.room.user.say('user', 'hubot proximo feriado')
  await sleep(300)

  t.deepEqual(t.context.room.messages[1], ['hubot', 'Hoy es feriado: *Viernes 25 de Diciembre* (Navidad).'])
})

test.serial('responde con error cuando la API responde con error', async t => {
  t.context.room.robot.http = () => ({
    get: () => (cb) => cb(null, { statusCode: 500 }, '')
  })

  t.context.room.user.say('user', 'hubot proximo feriado')
  await sleep(300)

  t.deepEqual(t.context.room.messages[1], ['hubot', 'No se pudo obtener la información de los feriados. Intenta más tarde.'])
})

test.serial('responde con error cuando la API devuelve JSON inválido', async t => {
  t.context.room.robot.http = () => ({
    get: () => (cb) => cb(null, { statusCode: 200 }, 'no es json')
  })

  t.context.room.user.say('user', 'hubot proximo feriado')
  await sleep(300)

  t.deepEqual(t.context.room.messages[1], ['hubot', 'Error al procesar la información de los feriados.'])
})

test.serial('buildNextHolidayMessage usa singular cuando falta 1 día', t => {
  const feriadosData = {
    year: 2026,
    feriados: {
      '02': [
        { mes: 2, dia: 7, descripcion: 'Día de prueba' }
      ]
    }
  }
  const message = _test.buildNextHolidayMessage(feriadosData, moment('2026-02-06'), () => 0)

  t.true(message.includes('El próximo feriado es el *Sábado 7 de Febrero* (Día de prueba). Queda *1 día*.'))
  t.false(message.includes('Quedan *1 día*'))
})

test.serial('buildNextHolidayMessage agrega fin de semana largo cuando cae lunes o viernes', t => {
  const viernes = {
    year: 2026,
    feriados: {
      4: [{ mes: 4, dia: 3, descripcion: 'Viernes de prueba' }]
    }
  }
  const lunes = {
    year: 2026,
    feriados: {
      9: [{ mes: 9, dia: 21, descripcion: 'Lunes de prueba' }]
    }
  }

  const msgViernes = _test.buildNextHolidayMessage(viernes, moment('2026-02-01'), () => 0)
  t.true(msgViernes.includes('Cae viernes: se arma fin de semana largo.'))
  t.false(msgViernes.includes(_test.nerdMessages[0]))

  const msgLunes = _test.buildNextHolidayMessage(lunes, moment('2026-02-01'), () => 0)
  t.true(msgLunes.includes('Cae lunes: se arma fin de semana largo.'))
})

test.serial('buildNextHolidayMessage marca los feriados irrenunciables', t => {
  const feriadosData = {
    year: 2026,
    feriados: {
      '01': [{ mes: 1, dia: 1, descripcion: 'Año Nuevo', irrenunciable: true }],
      5: [{ mes: 5, dia: 21, descripcion: 'Glorias Navales', irrenunciable: false }]
    }
  }
  const message = _test.buildNextHolidayMessage(feriadosData, moment('2025-12-30'), () => 0)

  t.true(message.includes('El próximo feriado es el *Jueves 1 de Enero* (Año Nuevo, irrenunciable). Quedan *2 días*.'))

  const sinMarca = _test.buildNextHolidayMessage(feriadosData, moment('2026-05-01'), () => 0)
  t.true(sinMarca.includes('(Glorias Navales).'))
  t.false(sinMarca.includes('irrenunciable'))
})

test.serial('buildNextHolidayMessage avisa si al día siguiente también es feriado', t => {
  const feriadosData = {
    year: 2026,
    feriados: {
      9: [
        { mes: 9, dia: 18, descripcion: 'Independencia Nacional', irrenunciable: true },
        { mes: 9, dia: 19, descripcion: 'Día de las Glorias del Ejército', irrenunciable: true }
      ]
    }
  }
  const message = _test.buildNextHolidayMessage(feriadosData, moment('2026-09-01'), () => 0)

  t.deepEqual(message.split('\n'), [
    'El próximo feriado es el *Viernes 18 de Septiembre* (Independencia Nacional, irrenunciable). Quedan *17 días*.',
    'Cae viernes: se arma fin de semana largo.',
    'Y el *Sábado 19 de Septiembre* (Día de las Glorias del Ejército, irrenunciable) también es feriado.'
  ])
})

test.serial('buildNextHolidayMessage ignora feriados inválidos y usa título por defecto', t => {
  const feriadosData = {
    year: 2026,
    feriados: {
      2: [
        { mes: 2, dia: 30, descripcion: 'Febrero 30' },
        { mes: 13, dia: 1, descripcion: 'Mes inválido' },
        { dia: 5, descripcion: 'Sin mes' },
        'basura'
      ],
      3: [
        { mes: 3, dia: 10 }
      ]
    }
  }
  const message = _test.buildNextHolidayMessage(feriadosData, moment('2026-02-01'), () => 0)

  t.true(message.includes('El próximo feriado es el *Martes 10 de Marzo* (Feriado). Quedan *37 días*.'))
  t.false(message.includes('Febrero 30'))
  t.false(message.includes('Mes inválido'))
})

test.serial('chileToday usa la fecha de Chile aunque el servidor esté en UTC', t => {
  t.is(_test.chileToday(Date.UTC(2027, 0, 1, 1, 0, 0)).format('YYYY-MM-DD'), '2026-12-31')
  t.is(_test.chileToday(Date.UTC(2027, 0, 1, 4, 0, 0)).format('YYYY-MM-DD'), '2027-01-01')
})

test.serial('consulta el año siguiente si el año en curso viene sin feriados', async t => {
  const dataByYear = {
    2026: { year: 2026, feriados: {} },
    2027: { year: 2027, feriados: { '01': [{ mes: 1, dia: 1, descripcion: 'Año Nuevo' }] } }
  }
  const requested = []
  moment.now = () => new Date(2026, 11, 26, 12, 0, 0, 0).valueOf()
  t.context.room.robot.http = (url) => ({
    get: () => (cb) => {
      requested.push(url)
      cb(null, { statusCode: 200 }, JSON.stringify(dataByYear[url.split('/').pop()]))
    }
  })

  t.context.room.user.say('user', 'hubot proximo feriado')
  await sleep(300)

  t.deepEqual(requested, [
    'https://feriados.devschile.cl/api/holidays/2026',
    'https://feriados.devschile.cl/api/holidays/2027'
  ])
  t.true(t.context.room.messages[1][1].includes('El próximo feriado es el *Viernes 1 de Enero* (Año Nuevo). Quedan *6 días*.'))
})

test.serial('responde con error cuando la API devuelve un payload sin formato esperado', async t => {
  t.context.room.robot.http = () => ({
    get: () => (cb) => cb(null, { statusCode: 200 }, '{}')
  })

  t.context.room.user.say('user', 'hubot proximo feriado')
  await sleep(300)

  t.deepEqual(t.context.room.messages[1], ['hubot', 'Error al procesar la información de los feriados.'])
})

test.serial('responde con el próximo feriado desde la API', async t => {
  const feriadosData = {
    year: 2026,
    feriados: {
      '02': [
        { mes: 2, dia: 7, descripcion: 'Día de prueba' }
      ]
    }
  }

  t.context.room.robot.http = () => ({
    get: () => (cb) => cb(null, { statusCode: 200 }, JSON.stringify(feriadosData))
  })

  t.context.room.user.say('user', 'hubot proximo feriado')
  await sleep(300)

  const expected = _test.buildNextHolidayMessage(feriadosData, moment())

  t.deepEqual(t.context.room.messages, [
    ['user', 'hubot proximo feriado'],
    ['hubot', expected]
  ])
})

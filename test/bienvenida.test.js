'use strict'

require('coffeescript/register')
const test = require('./helpers/ava')
const Helper = require('hubot-test-helper')

const helper = new Helper('../scripts/bienvenida.js')
const CHANNEL = 'C0TFU7ZJA'

const dmsPara = (room, userId) => ((room.robot.messagesTo || {})[userId] || []).map(([, text]) => text)
const totalDms = room => Object.keys(room.robot.messagesTo || {}).length

test.beforeEach(t => {
  t.context.room = helper.createRoom({ httpd: false, name: CHANNEL })
})
test.afterEach(t => {
  t.context.room.destroy()
})

test.serial('manda DM de bienvenida a quien entra a #comunidad', async t => {
  await t.context.room.user.enter('U0NUEVA', { name: 'nueva' })
  const mensajes = dmsPara(t.context.room, 'U0NUEVA')
  t.is(mensajes.length, 1)
  t.true(mensajes[0].includes('bienvenida a la comunidad'))
  t.true(mensajes[0].includes('https://semanario.devschile.cl'))
  t.true(mensajes[0].includes('Código de Conducta'))
})

test.serial('no manda DM a quien entra a otro canal', async t => {
  const otro = helper.createRoom({ httpd: false, name: 'C0OTRO' })
  await otro.user.enter('U0OTRO', { name: 'otro' })
  t.is(totalDms(otro), 0)
  otro.destroy()
})

test.serial('no repite la bienvenida al mismo usuario', async t => {
  await t.context.room.user.enter('U0NUEVA', { name: 'nueva' })
  await t.context.room.user.enter('U0NUEVA', { name: 'nueva' })
  t.is(dmsPara(t.context.room, 'U0NUEVA').length, 1)
})

test.serial('saluda a cada usuario nuevo por separado', async t => {
  await t.context.room.user.enter('U0UNO', { name: 'uno' })
  await t.context.room.user.enter('U0DOS', { name: 'dos' })
  t.is(dmsPara(t.context.room, 'U0UNO').length, 1)
  t.is(dmsPara(t.context.room, 'U0DOS').length, 1)
})

test.serial('se puede desactivar con HUBOT_BIENVENIDA_DISABLED=1', async t => {
  process.env.HUBOT_BIENVENIDA_DISABLED = '1'
  try {
    await t.context.room.user.enter('U0NUEVA', { name: 'nueva' })
  } finally {
    delete process.env.HUBOT_BIENVENIDA_DISABLED
  }
  t.is(totalDms(t.context.room), 0)
})

test.serial('respeta HUBOT_BIENVENIDA_CHANNEL', async t => {
  process.env.HUBOT_BIENVENIDA_CHANNEL = 'C0OTRO'
  try {
    await t.context.room.user.enter('U0NUEVA', { name: 'nueva' })
  } finally {
    delete process.env.HUBOT_BIENVENIDA_CHANNEL
  }
  t.is(totalDms(t.context.room), 0)
})

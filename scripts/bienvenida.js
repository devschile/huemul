// Description:
//   Da la bienvenida por DM a quienes entran a #comunidad
//
// Dependencies:
//   None
//
// Configuration:
//   HUBOT_BIENVENIDA_CHANNEL: id del canal que dispara la bienvenida (default: C0TFU7ZJA = #comunidad)
//   HUBOT_BIENVENIDA_DISABLED: "1" o "true" desactiva la bienvenida sin tocar código
//
// Commands:
//   None
//
// Author:
//   @jorgeepunan

const DEFAULT_CHANNEL = 'C0TFU7ZJA'
const BRAIN_KEY = 'bienvenida'

const WELCOME = [
  '¡Hola! :wave:',
  'Soy huemul, el bot de devsChile :robot_face:, y te doy la bienvenida a la comunidad.',
  '',
  'Para partir:',
  '• Preséntate en #comunidad: cuéntanos quién eres y a qué te dedicas.',
  '• En #anuncios están las novedades oficiales y en #eventos-juntas las juntas y meetups.',
  '• En #trabajos está la vitrina de pegas, y también en <https://pegas.devschile.cl|pegas.devschile.cl>.',
  '• Para dudas técnicas están #desarrollo, #frontend y #backend.',
  '',
  'Cada martes sale el Semanario con lo mejor de la semana (links, hilos y pegas): suscríbete en <https://semanario.devschile.cl|semanario.devschile.cl>.',
  '',
  'Para apoyar a la comunidad está la membresía gold en <https://gold.devschile.cl|gold.devschile.cl>. Y antes de postear, dale una mirada al Código de Conducta: <https://devschile.github.io/codigo-de-conducta/|devschile.github.io/codigo-de-conducta>.',
  '',
  'Me puedes escribir por acá o usar `huemul help` en cualquier canal. ¡Esperamos tu participación! :huemul:'
].join('\n')

const channelId = () => (process.env.HUBOT_BIENVENIDA_CHANNEL || DEFAULT_CHANNEL).trim()

const disabled = () => ['1', 'true'].includes(String(process.env.HUBOT_BIENVENIDA_DISABLED || '').toLowerCase())

const leerSaludados = robot => {
  try {
    return JSON.parse(robot.brain.get(BRAIN_KEY) || '{}') || {}
  } catch (error) {
    return {}
  }
}

const guardarSaludado = (robot, userId) => {
  const saludados = leerSaludados(robot)
  saludados[userId] = Date.now()
  robot.brain.set(BRAIN_KEY, JSON.stringify(saludados))
}

module.exports = robot => {
  robot.enter(msg => {
    if (disabled()) return
    if (msg.message.room !== channelId()) return
    const user = msg.message.user
    if (!user || !user.id) return
    if (leerSaludados(robot)[user.id]) return
    robot.messageRoom(user.id, WELCOME)
    guardarSaludado(robot, user.id)
  })
}

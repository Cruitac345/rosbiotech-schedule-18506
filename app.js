const byId = (id) => document.getElementById(id)
const storeKey = 'rosbiotech-calendar-18506-v1'
const fullDate = new Intl.DateTimeFormat('ru-RU', { dateStyle: 'long', timeZone: 'UTC' })
const dayLabel = new Intl.DateTimeFormat('ru-RU', {
  weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC',
})
const timeFormat = new Intl.DateTimeFormat('ru-RU', {
  dateStyle: 'medium', timeStyle: 'short', timeZone: 'Europe/Moscow',
})

let today
let monday
let data = null
let error = ''

function dateKey(date) {
  return date.toISOString().slice(0, 10)
}

function daysAfter(date, count) {
  const result = new Date(date)
  result.setUTCDate(result.getUTCDate() + count)
  return result
}

function currentWeek() {
  const moscowDate = new Intl.DateTimeFormat('sv-SE', {
    dateStyle: 'short', timeZone: 'Europe/Moscow',
  }).format()
  today = new Date(moscowDate + 'T00:00:00Z')
  return daysAfter(today, -((today.getUTCDay() + 6) % 7))
}

function isDate(value) {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    Number.isFinite(Date.parse(value)) && dateKey(new Date(value)) === value
}

function isTime(value) {
  return typeof value === 'string' && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value)
}

function validate(value) {
  if (!value || value.groupId !== '18506' || !Array.isArray(value.lessons)) {
    throw new Error('В JSON требуется groupId «18506» и массив lessons.')
  }
  const fields = ['type', 'teacher', 'room', 'subgroup']
  const lessons = value.lessons.map((lesson, index) => {
    if (!lesson || !isDate(lesson.date) || !isTime(lesson.start) || !isTime(lesson.end) ||
      lesson.start >= lesson.end || typeof lesson.subject !== 'string' || !lesson.subject.trim() ||
      fields.some((field) => lesson[field] != null && typeof lesson[field] !== 'string')) {
      throw new Error('Проверь поля занятия №' + (index + 1) + '.')
    }
    const clean = { date: lesson.date, start: lesson.start, end: lesson.end, subject: lesson.subject.trim() }
    for (const field of fields) {
      if (lesson[field]?.trim()) clean[field] = lesson[field].trim()
    }
    return clean
  })
  lessons.sort((a, b) => a.date.localeCompare(b.date) || a.start.localeCompare(b.start))
  const result = { groupId: '18506', lessons }
  if (typeof value.groupName === 'string' && value.groupName.trim()) result.groupName = value.groupName.trim()
  if (isDate(value.sourceUpdatedOn)) result.sourceUpdatedOn = value.sourceUpdatedOn
  if (typeof value.updatedAt === 'string' && Number.isFinite(Date.parse(value.updatedAt))) {
    result.updatedAt = new Date(value.updatedAt).toISOString()
  }
  return result
}

function element(tag, value, className) {
  const node = document.createElement(tag)
  if (value) node.textContent = value
  if (className) node.className = className
  return node
}

function currentLessons() {
  const first = dateKey(monday)
  const next = dateKey(daysAfter(monday, 7))
  return data?.lessons.filter((lesson) => first <= lesson.date && lesson.date < next) ?? []
}

function render() {
  const lessons = currentLessons()
  byId('group').textContent = 'Группа ' + (data?.groupName ?? '18506')
  byId('range').textContent = fullDate.formatRange(monday, daysAfter(monday, 6))
  const message = !data
    ? 'Расписание ещё не загружено. Источник доступен после входа в деканат.'
    : lessons.length
      ? 'Занятий в выгрузке за неделю: ' + lessons.length
      : 'В загруженной выгрузке нет записей за эту неделю.'
  const update = data?.updatedAt ? ' Данные от ' + timeFormat.format(new Date(data.updatedAt)) + ' (МСК).' : ''
  const sourceDate = data?.sourceUpdatedOn ? ' Деканат обновил расписание ' +
    fullDate.format(new Date(data.sourceUpdatedOn)) : ''
  const status = byId('status')
  status.textContent = error || message + sourceDate + update
  status.classList.toggle('error', Boolean(error))
  byId('csv').disabled = lessons.length === 0
  byId('backup').disabled = !data

  const days = []
  for (let offset = 0; offset < 7; offset += 1) {
    const date = daysAfter(monday, offset)
    const key = dateKey(date)
    const day = element('article', null, 'day')
    day.classList.toggle('current', key === dateKey(today))
    const heading = element('h3')
    const label = element('time', dayLabel.format(date))
    label.dateTime = key
    if (key === dateKey(today)) label.setAttribute('aria-current', 'date')
    heading.append(label)
    day.append(heading)
    const entries = lessons.filter((lesson) => lesson.date === key)
    if (!entries.length) day.append(element('p', data ? 'В выгрузке пусто' : 'Нет данных', 'day-empty'))
    for (const lesson of entries) {
      const item = element('div', null, 'lesson')
      item.append(element('time', lesson.start + '–' + lesson.end), element('h4', lesson.subject))
      const subgroup = lesson.subgroup ? 'п/г ' + lesson.subgroup : ''
      const details = [lesson.type, lesson.teacher, lesson.room, subgroup].filter(Boolean)
      if (details.length) item.append(element('p', details.join(' · ')))
      day.append(item)
    }
    days.push(day)
  }
  byId('week').replaceChildren(...days)
}

function download(name, content, type) {
  const link = document.createElement('a')
  link.href = URL.createObjectURL(new Blob([content], { type }))
  link.download = name
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 1500)
}

function csvCell(value) {
  const text = value ?? ''
  const safe = /^\s*[=+\-@]/.test(text) ? "'" + text : text
  return '"' + safe.replaceAll('"', '""') + '"'
}

byId('csv').addEventListener('click', () => {
  const header = ['Дата', 'Начало', 'Конец', 'Дисциплина', 'Тип', 'Преподаватель', 'Аудитория', 'Подгруппа']
  const fields = ['date', 'start', 'end', 'subject', 'type', 'teacher', 'room', 'subgroup']
  const rows = [header, ...currentLessons().map((lesson) => fields.map((field) => lesson[field]))]
  const csv = '\ufeff' + rows.map((row) => row.map(csvCell).join(';')).join('\r\n') + '\r\n'
  download('raspisanie-18506-' + dateKey(monday) + '.csv', csv, 'text/csv;charset=utf-8')
})

byId('backup').addEventListener('click', () => {
  download('raspisanie-18506.json', JSON.stringify(data, null, 2) + '\n', 'application/json')
})

byId('import').addEventListener('change', async (event) => {
  const input = event.currentTarget
  const [file] = input.files
  if (!file) return
  try {
    if (file.size > 2_000_000) throw new Error('Файл должен быть меньше 2 МБ.')
    const imported = validate(JSON.parse(await file.text()))
    localStorage.setItem(storeKey, JSON.stringify(imported))
    data = imported
    if (imported.lessons.length && !currentLessons().length) {
      const nearest = imported.lessons.find((lesson) => lesson.date >= dateKey(today)) ?? imported.lessons.at(-1)
      const date = new Date(nearest.date)
      monday = daysAfter(date, -((date.getUTCDay() + 6) % 7))
    }
    error = ''
  } catch (problem) {
    error = 'Импорт не удался. ' + problem.message
  } finally {
    input.value = ''
    render()
  }
})

byId('prev').addEventListener('click', () => { monday = daysAfter(monday, -7); render() })
byId('next').addEventListener('click', () => { monday = daysAfter(monday, 7); render() })
byId('today').addEventListener('click', () => { monday = currentWeek(); render() })

monday = currentWeek()
try {
  const saved = localStorage.getItem(storeKey)
  if (saved) data = validate(JSON.parse(saved))
} catch {
  error = 'Не удалось прочитать сохранённую выгрузку. Можно импортировать JSON повторно.'
}
render()

const isLocal = ['127.0.0.1', 'localhost'].includes(location.hostname)
if (isLocal && !data) {
  try {
    const response = await fetch('./raspisanie-18506.json')
    if (response.ok) {
      const initial = validate(await response.json())
      if (!data) {
        data = initial
        error = ''
        render()
      }
    }
  } catch {
    error = 'Не удалось открыть локальную выгрузку. Её можно импортировать из JSON.'
    render()
  }
}

if (isLocal) {
  window.addEventListener('message', (event) => {
    if (event.source !== window || event.origin !== location.origin ||
      event.data?.type !== 'rosbiotech-18506-snapshot') return
    try {
      const { snapshot } = event.data
      const { from, to } = snapshot
      const incoming = validate(snapshot)
      if (!isDate(from) || !isDate(to) || from > to || !incoming.updatedAt ||
        (data?.updatedAt && incoming.updatedAt <= data.updatedAt) ||
        incoming.lessons.some((lesson) => lesson.date < from || lesson.date > to)) return

      const remaining = data?.lessons.filter((lesson) => lesson.date < from || lesson.date > to) ?? []
      const next = validate({ ...incoming, lessons: [...remaining, ...incoming.lessons] })
      localStorage.setItem(storeKey, JSON.stringify(next))
      data = next
      error = ''
    } catch {
      error = 'Не удалось сохранить обновление из деканата.'
    }
    render()
  })
  const requestSync = () => window.postMessage({ type: 'rosbiotech-18506-request' }, location.origin)
  window.addEventListener('load', requestSync, { once: true })
  requestSync()
}

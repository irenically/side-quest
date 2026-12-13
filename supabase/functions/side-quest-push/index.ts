import { createClient } from 'npm:@supabase/supabase-js@2.120.0'
import webPush from 'npm:web-push@3.6.7'
import { timingSafeEqual } from 'node:crypto'

const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false, autoRefreshToken: false },
})
const encoder = new TextEncoder()
const allowedHost =
  /^(?:fcm\.googleapis\.com|(?:[a-z0-9-]+\.)*push\.services\.mozilla\.com|(?:[a-z0-9-]+\.)+push\.apple\.com|(?:[a-z0-9-]+\.)+notify\.windows\.com)$/
type Job = {
  device_id: string
  endpoint: string
  p256dh: string
  auth: string
  locale: 'en' | 'ru'
  attempts: number
}

type MissionJob = Job & { mission_id: string; kind: 'request' | 'scheduled' }
type BirthdayJob = Job & {
  birthday_id: string
  occurrence: string
  occasion_kind: 'birthday' | 'anniversary' | 'holiday'
}

Deno.serve(async (request) => {
  if (request.method !== 'POST') return new Response(null, { status: 405 })
  const supplied = request.headers.get('x-side-quest-worker') ?? ''
  if (!/^[A-Za-z0-9_-]{43}$/.test(supplied)) return new Response(null, { status: 401 })
  const { data: config, error: configError } = await admin.rpc('sq_push_worker_credentials')
  if (configError || !config) return new Response(null, { status: 503 })
  const expected = encoder.encode(config.workerToken)
  const actual = encoder.encode(supplied)
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual))
    return new Response(null, { status: 401 })

  const [missions, birthdays] = await Promise.all([
    admin.rpc('sq_claim_push'),
    admin.rpc('sq_claim_occasion_push'),
  ])
  const jobs = [...((missions.data ?? []) as MissionJob[]), ...((birthdays.data ?? []) as BirthdayJob[])]
  for (let i = 0; i < jobs.length; i += 8) {
    await Promise.all(
      jobs.slice(i, i + 8).map(async (job) => {
        let outcome = 'retry'
        try {
          const url = new URL(job.endpoint)
          if (
            url.protocol !== 'https:' ||
            url.port ||
            url.username ||
            url.password ||
            !allowedHost.test(url.hostname)
          )
            outcome = 'gone'
          else {
            const body =
              'birthday_id' in job
                ? {
                    birthday: {
                      ru: 'Скоро день рождения. Есть время подготовиться.',
                      en: 'A birthday is coming up. Time to get ready.',
                    },
                    anniversary: {
                      ru: 'Скоро годовщина. Есть время подготовиться.',
                      en: 'An anniversary is coming up. Time to get ready.',
                    },
                    holiday: {
                      ru: 'Скоро праздник. Есть время подготовиться.',
                      en: 'A holiday is coming up. Time to get ready.',
                    },
                  }[job.occasion_kind][job.locale]
                : job.locale === 'ru'
                  ? job.kind === 'request'
                    ? 'Тебе прислали сайд-квест.'
                    : 'Открылось задание.'
                  : job.kind === 'request'
                    ? 'You received a side quest.'
                    : 'A mission is available.'
            const payload =
              'birthday_id' in job ? { birthday: job.birthday_id, body } : { mission: job.mission_id, body }
            const response = await webPush.sendNotification(
              { endpoint: job.endpoint, keys: { p256dh: job.p256dh, auth: job.auth } },
              JSON.stringify(payload),
              {
                TTL: 900,
                timeout: 8000,
                vapidDetails: {
                  subject: config.subject,
                  publicKey: config.publicKey,
                  privateKey: config.privateKey,
                },
              },
            )
            console.info('Push provider accepted notification', response.statusCode)
            outcome = 'sent'
          }
        } catch (reason) {
          const status = (reason as { statusCode?: number }).statusCode
          console.warn('Push provider delivery error', status ?? 'network')
          if (status === 404 || status === 410) outcome = 'gone'
          else if (status && status < 500 && status !== 429) outcome = 'failed'
        }
        const common = { device: job.device_id, attempt: job.attempts, outcome }
        const { error } =
          'birthday_id' in job
            ? await admin.rpc('sq_finish_birthday_push', {
                ...common,
                birthday: job.birthday_id,
                day: job.occurrence,
              })
            : await admin.rpc('sq_finish_push', { ...common, mission: job.mission_id })
        if (error) console.error('Push job settlement failed', error.code)
      }),
    )
  }
  return Response.json({ processed: jobs.length }, { status: missions.error || birthdays.error ? 503 : 200 })
})

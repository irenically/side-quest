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
  mission_id: string
  kind: 'request' | 'scheduled'
  endpoint: string
  p256dh: string
  auth: string
  locale: 'en' | 'ru'
  attempts: number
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

  const { data, error } = await admin.rpc('sq_claim_push')
  if (error) return new Response(null, { status: 503 })
  const jobs = data as Job[]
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
              job.locale === 'ru'
                ? job.kind === 'request'
                  ? 'Тебе прислали сайд-квест.'
                  : 'Открылось задание.'
                : job.kind === 'request'
                  ? 'You received a side quest.'
                  : 'A mission is available.'
            await webPush.sendNotification(
              { endpoint: job.endpoint, keys: { p256dh: job.p256dh, auth: job.auth } },
              JSON.stringify({ mission: job.mission_id, body }),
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
            outcome = 'sent'
          }
        } catch (reason) {
          const status = (reason as { statusCode?: number }).statusCode
          if (status === 404 || status === 410) outcome = 'gone'
          else if (status && status < 500 && status !== 429) outcome = 'failed'
        }
        const { error } = await admin.rpc('sq_finish_push', {
          device: job.device_id,
          mission: job.mission_id,
          attempt: job.attempts,
          outcome,
        })
        if (error) console.error('Push job settlement failed', error.code)
      }),
    )
  }
  return Response.json({ processed: jobs.length })
})

import { describe, expect, it } from 'vitest'
import {
  addMission,
  achievements,
  achievementCount,
  achievementProgress,
  canNotify,
  changeRapportConsent,
  rapportScore,
  initialize,
  materialize,
  offerSurprise,
  operate,
  organizeMission,
  status,
  visible,
  type Mission,
} from './game'

describe('mission permissions and rewards', () => {
  it('accepts a partner request and awards XP once', () => {
    const game = initialize()
    expect(operate(game, 'coffee', 'complete')).toBe(game)
    const accepted = operate(game, 'coffee', 'accept')
    const completed = operate(accepted, 'coffee', 'complete')
    expect(completed.awards).toMatchObject([
      { player: 'nova', xp: 100, category: 'relationship', contact: 'jax' },
    ])
    expect(operate(completed, 'coffee', 'complete')).toBe(completed)
    expect(achievementCount(completed, achievements[0])).toBe(1)
  })
  it('declines without a penalty and hides private missions', () => {
    const game = initialize()
    expect(operate(game, 'coffee', 'decline').awards).toEqual([])
    expect(
      visible(
        game.missions.find((m) => m.id === 'water')!,
        'jax',
      ),
    ).toBe(false)
    expect(operate({ ...game, player: 'jax' }, 'water', 'complete').awards).toEqual([])
  })
  it('completes shared care once for the crew', () => {
    const game = operate(initialize(), 'boss', 'complete')
    expect(operate({ ...game, player: 'jax' }, 'boss', 'complete').awards).toHaveLength(1)
  })
  it('awards every co-op participant after the last contribution', () => {
    const first = operate(initialize(), 'crime', 'complete')
    expect(first.awards).toHaveLength(0)
    const final = operate({ ...first, player: 'jax' }, 'crime', 'complete')
    expect(final.awards.map((a) => a.player)).toEqual(['nova', 'jax'])
    expect(operate(final, 'crime', 'complete')).toBe(final)
  })
  it('honors release and deadline independently from preferred time', () => {
    const mission: Mission = {
      ...initialize().missions[0],
      state: 'available',
      release: '2027-01-05T17:00Z',
      preferred: '2027-01-05T17:30Z',
      deadline: '2027-01-05T20:00Z',
    }
    expect(status(mission, new Date('2027-01-05T16:55Z'))).toBe('upcoming')
    expect(status(mission, new Date('2027-01-05T18:00Z'))).toBe('available')
    expect(status(mission, new Date('2027-01-05T20:00Z'))).toBe('expired')
    expect(status({ ...mission, deadline: undefined }, new Date('2027-01-06T20:00Z'))).toBe('available')
  })
  it('respects overnight quiet hours and the pause preference', () => {
    const g = initialize()
    expect(canNotify(g, '23:10')).toBe(false)
    expect(canNotify(g, '06:30')).toBe(false)
    expect(canNotify(g, '12:00')).toBe(true)
    expect(canNotify({ ...g, settings: { ...g.settings, paused: true } }, '12:00')).toBe(false)
  })
})
describe('recurrence', () => {
  const game = initialize()
  const template: Mission = {
    ...game.templates[0],
    id: 'repeat',
    timezone: 'America/New_York',
    recurrence: 'daily',
    release: '2027-03-13T00:00:00Z',
    reset: '02:30',
  }
  it('creates one initial occurrence and preserves it through catch-up', () => {
    const now = new Date('2027-03-13T12:00Z')
    const added = addMission(
      { ...game, templates: [] },
      { ...template, release: undefined, reset: undefined },
      now,
    )
    const same = materialize(added, new Date('2027-03-13T23:00Z'))
    expect(same.missions.filter((m) => m.template === template.id)).toHaveLength(1)
  })
  it('uses local wall time through the spring daylight-saving gap', () => {
    const result = materialize({ ...game, templates: [template] }, new Date('2027-03-15T12:00Z'))
    const occurrences = result.missions.filter((x) => x.template === 'repeat')
    expect(occurrences.map((x) => x.release)).toEqual([
      '2027-03-13T07:30:00Z',
      '2027-03-14T07:30:00Z',
      '2027-03-15T06:30:00Z',
    ])
    expect(materialize(result, new Date('2027-03-15T12:00Z'))).toBe(result)
  })
  it('creates one occurrence during the fall overlap', () => {
    const t = { ...template, reset: '01:30', release: '2027-11-07T00:00:00Z' }
    const result = materialize({ ...game, templates: [t] }, new Date('2027-11-07T12:00Z'))
    expect(result.missions.filter((x) => x.template === 'repeat').map((x) => x.release)).toEqual([
      '2027-11-07T05:30:00Z',
    ])
  })
  it('keeps weekly and custom weekday series independent', () => {
    const w: Mission = { ...template, recurrence: 'weekly', release: '2027-03-13T00:00:00Z' }
    const c: Mission = { ...template, id: 'custom', recurrence: 'custom', weekdays: [2, 4] }
    const result = materialize({ ...game, templates: [w, c] }, new Date('2027-03-26T12:00Z'))
    expect(result.missions.filter((x) => x.template === 'repeat').map((x) => x.occurrence)).toEqual([
      '2027-03-19',
      '2027-03-26',
    ])
    expect(result.missions.filter((x) => x.template === 'custom').map((x) => x.occurrence)).toEqual([
      '2027-03-16',
      '2027-03-18',
      '2027-03-23',
      '2027-03-25',
    ])
  })
})

describe('achievement collection', () => {
  it('counts the player’s completed quests and earned XP by category', () => {
    let game = operate(operate(initialize(), 'coffee', 'accept'), 'coffee', 'complete')
    game = operate(game, 'boss', 'complete')
    const count = (id: string, player = game.player) =>
      achievementProgress({ ...game, player }).find((item) => item.id === id)?.count
    expect(count('request-first')).toBe(1)
    expect(count('relationship-xp')).toBe(100)
    expect(count('pet-first')).toBe(1)
    expect(count('variety')).toBe(2)
    expect(count('thousand')).toBe(160)
    expect(count('thousand', 'jax')).toBe(0)
  })

  it('counts unique map locations and pets from the award ledger', () => {
    let game = initialize()
    const record = (id: string, point: [number, number]) => {
      game = addMission(
        game,
        {
          id,
          title: id,
          description: '',
          category: 'self',
          xp: 50,
          place: 'map',
          point,
          owner: 'nova',
          assigned: ['nova'],
          state: 'available',
        },
        new Date(),
      )
      game = operate(game, id, 'complete')
    }
    record('first visit', [25, 54])
    record('second visit', [25, 54])
    record('third visit', [25.2, 54])
    const awards = achievementProgress(game)
    expect(awards.find((item) => item.id === 'map-ten')?.count).toBe(3)
    expect(awards.find((item) => item.id === 'map-three')?.count).toBe(2)
    expect(awards.find((item) => item.id === 'pet-two')?.count).toBe(0)
  })
})

describe('directional game affinity', () => {
  const now = new Date('2027-01-06T12:00:00Z')
  const closes = new Date('2027-01-07T12:00:00Z')
  const withDeadline = () => {
    const game = initialize()
    return {
      ...game,
      missions: game.missions.map((mission) =>
        mission.id === 'coffee' ? { ...mission, deadline: closes.toISOString() } : mission,
      ),
    }
  }
  const enableBoth = (game = withDeadline()) => {
    const first = changeRapportConsent({ ...game, player: 'jax' }, 'nova', true, now)
    return changeRapportConsent({ ...first, player: 'nova' }, 'jax', true, now)
  }
  it('awards the requester’s direction and decays toward 50 without changing XP', () => {
    const accepted = operate(withDeadline(), 'coffee', 'accept', now)
    const completed = operate(accepted, 'coffee', 'complete', now)
    expect(rapportScore(completed, 'jax', 'nova', now)).toBe(58)
    expect(rapportScore(completed, 'nova', 'jax', now)).toBe(50)
    expect(rapportScore(completed, 'jax', 'nova', new Date(+now + 7 * 86400000))).toBe(54)
    expect(completed.awards[0].xp).toBe(100)
    expect(operate(completed, 'coffee', 'complete', now)).toBe(completed)
    expect(rapportScore(operate(initialize(), 'boss', 'complete'), 'jax', 'nova')).toBe(58)
    expect(rapportScore(operate(initialize(), 'water', 'complete'), 'jax', 'nova')).toBe(50)
  })
  it('requires mutual consent and penalizes only an explicit decline or accepted deadline', () => {
    const one = changeRapportConsent(withDeadline(), 'jax', true, now)
    expect(rapportScore(operate(one, 'coffee', 'decline', now), 'jax', 'nova', now)).toBe(50)
    const both = enableBoth()
    const declined = operate(both, 'coffee', 'decline', now)
    expect(rapportScore(declined, 'jax', 'nova', now)).toBe(46)
    expect(declined.awards).toEqual([])
    expect(rapportScore(declined, 'jax', 'nova', new Date(+now + 7 * 86400000))).toBe(48)
    const accepted = operate(both, 'coffee', 'accept', now)
    expect(rapportScore(both, 'jax', 'nova', closes)).toBe(50)
    expect(rapportScore(accepted, 'jax', 'nova', now)).toBe(50)
    expect(rapportScore(accepted, 'jax', 'nova', closes)).toBe(44)
    expect(rapportScore(changeRapportConsent(accepted, 'jax', false, now), 'jax', 'nova', closes)).toBe(50)
    expect(
      rapportScore(operate({ ...accepted, player: 'jax' }, 'coffee', 'cancel', now), 'jax', 'nova', closes),
    ).toBe(50)
    const completed = operate(accepted, 'coffee', 'complete', now)
    expect(completed.rapportEvents?.map((event) => event.kind)).toEqual(['completed'])
  })
})

it('keeps the co-op surprise secret and credits its organizer independently of participation', () => {
  const game = initialize()
  const mission = {
    ...game.missions.find((item) => item.id === 'crime')!,
    organizer: 'nova',
    owner: 'nova',
    private: true,
  }
  const hidden = { ...game, missions: [mission] }
  expect(visible(mission, 'jax')).toBe(false)
  expect(operate(hidden, mission.id, 'complete')).toBe(hidden)
  expect(organizeMission({ ...hidden, player: 'jax' }, mission.id, 'reveal').missions[0].private).toBe(true)
  const ready = organizeMission(hidden, mission.id, 'organize')
  expect(ready.awards).toMatchObject([{ player: 'nova', xp: 50, kind: 'organization' }])
  expect(organizeMission(ready, mission.id, 'organize')).toBe(ready)
  const shared = organizeMission(ready, mission.id, 'reveal')
  expect(visible(shared.missions[0], 'jax')).toBe(true)
  const first = operate(shared, mission.id, 'complete')
  const both = operate({ ...first, player: 'jax' }, mission.id, 'complete')
  expect(both.awards.map((award) => [award.player, award.xp])).toEqual([
    ['nova', 50],
    ['nova', 150],
    ['jax', 150],
  ])
  expect(achievementCount({ ...both, player: 'nova' }, achievements[0])).toBe(1)
})

it('releases a single private surprise on the opt-in player’s clock, with no penalty for skipping', () => {
  const game = initialize()
  const start = new Date('2027-01-06T11:00Z')
  const early = new Date(+start - 1)
  expect(offerSurprise(game, start, 'UTC')).toBe(game)
  const enabled = { ...game, surpriseOptIns: { nova: true } }
  expect(offerSurprise(enabled, early, 'UTC')).toBe(enabled)
  const released = offerSurprise(enabled, start, 'UTC')
  const mission = released.missions.find((item) => item.surprise)!
  expect(mission.title).toBe('Kindness in the Wild')
  expect(visible(mission, 'jax')).toBe(false)
  expect(mission.point).toBeUndefined()
  expect(offerSurprise(released, new Date(+start + 3600000), 'UTC')).toBe(released)
  const skipped = operate(released, mission.id, 'cancel', start)
  expect(skipped.awards).toEqual([])
  expect(skipped.rapportEvents).toEqual([])
  expect(offerSurprise(skipped, start, 'UTC')).toBe(skipped)
  const deadline = new Date(+start + 86400000)
  expect(status(mission, deadline)).toBe('expired')
  expect(offerSurprise(enabled, deadline, 'UTC')).toBe(enabled)
  const completed = operate(released, mission.id, 'complete', start)
  expect(completed.awards[0].xp).toBe(45)
  expect(operate(completed, mission.id, 'complete', start)).toBe(completed)
})

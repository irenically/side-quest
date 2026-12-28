import { supabase } from './supabase'

export type Crew = { id: string; name: string }

export async function loadCrew(userId: string): Promise<Crew | null> {
  const { data: membership, error } = await supabase.from('crew_members')
    .select('crew_id').eq('player_id', userId).maybeSingle()
  if (error) throw error
  if (!membership) return null
  const { data, error: crewError } = await supabase.from('crews')
    .select('id,name').eq('id', membership.crew_id).single()
  if (crewError) throw crewError
  return data
}

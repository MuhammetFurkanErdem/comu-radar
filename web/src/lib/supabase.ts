import { createClient } from '@supabase/supabase-js'
import type { Club, RadarEvent, RawEventRow } from '../types/event'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL?.trim()
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim()

if (!supabaseUrl || !supabaseAnonKey) {
  throw new Error(
    'VITE_SUPABASE_URL ve VITE_SUPABASE_ANON_KEY ortam değişkenleri /web/.env dosyasında tanımlı olmalıdır.'
  )
}

export const supabase = createClient(supabaseUrl, supabaseAnonKey)

function normalizeEventRow(row: RawEventRow): RadarEvent {
  const clubData = Array.isArray(row.clubs) ? (row.clubs[0] ?? null) : row.clubs

  return {
    id: row.id,
    club_id: row.club_id,
    post_id: row.post_id,
    post_url: row.post_url,
    title: row.title?.trim() || 'İsimsiz Etkinlik',
    description: row.description?.trim() || null,
    event_date: row.event_date,
    location: row.location?.trim() || null,
    registration_url: row.registration_url?.trim() || null,
    image_url: row.image_url?.trim() || null,
    raw_caption: row.raw_caption?.trim() || null,
    posted_at: row.posted_at,
    club: clubData
      ? {
          name: clubData.name,
          instagram_handle: clubData.instagram_handle,
        }
      : null,
  }
}

export async function fetchEventsWithClubs(): Promise<RadarEvent[]> {
  const { data, error } = await supabase
    .from('events')
    .select('*, clubs(name, instagram_handle)')
    .order('event_date', { ascending: true, nullsFirst: false })

  if (error) {
    throw new Error(error.message)
  }

  return ((data ?? []) as RawEventRow[]).map(normalizeEventRow)
}

export async function fetchClubs(): Promise<Club[]> {
  const { data, error } = await supabase
    .from('clubs')
    .select('id, name, instagram_handle, is_active')
    .order('name', { ascending: true })

  if (error) {
    throw new Error(error.message)
  }

  return (data ?? []) as Club[]
}

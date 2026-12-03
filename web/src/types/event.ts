export interface Club {
  id: string
  name: string
  instagram_handle: string
  is_active?: boolean
}

export interface ClubSummary {
  name: string
  instagram_handle: string
}

export interface RawEventRow {
  id: string
  club_id: string
  post_id: string
  post_url: string | null
  title: string | null
  description: string | null
  event_date: string | null
  location: string | null
  registration_url: string | null
  image_url: string | null
  raw_caption: string | null
  posted_at: string | null
  clubs: ClubSummary | ClubSummary[] | null
}

export interface RadarEvent {
  id: string
  club_id: string
  post_id: string
  post_url: string | null
  title: string
  description: string | null
  event_date: string | null
  location: string | null
  registration_url: string | null
  image_url: string | null
  raw_caption: string | null
  posted_at: string | null
  club: ClubSummary | null
}

export type EventTab = 'upcoming' | 'past'

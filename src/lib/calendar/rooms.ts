import { supabase } from '../supabase'
import { conflicts, minutes, rooms, type Room, type RoomDay } from '../../../supabase/functions/_shared/roomTimes'

export async function roomAction<T>(body: Record<string,unknown>): Promise<T> {
  const {data,error} = await supabase.functions.invoke('studio-rooms',{body})
  if (error || !data || data.error) throw new Error(data?.error || 'Unable to reach the studio calendar. Try again.')
  return data as T
}
export function roomDay(date:string, invite?:string) {
  return roomAction<RoomDay>({action:'day',date,invite})
}

export async function googleWarning(date:string, room:string, start:string, end:string) {
  if (!rooms.some(r=>r===room)) return null
  const day = await roomDay(date)
  if (!day.google) throw new Error('Google Calendar unavailable')
  const hits = day.busy.filter(block=>block.source==='google' && conflicts(block,room as Room,minutes(start),minutes(end)))
  if (!hits.length) return null
  return hits.some(b=>b.room!=='Unassigned') ? 'Google Calendar shows this studio as busy.' :
    'Google Calendar is busy at this time with no room listed. Check the room with staff.'
}

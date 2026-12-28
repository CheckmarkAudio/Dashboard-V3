import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../../lib/supabase'
import { useToast } from '../Toast'

export function useInboxPins(userId?: string) {
  const client = useQueryClient()
  const {toast} = useToast()
  const queryKey = ['dm-pins',userId]
  const pins = useQuery({
    queryKey, enabled: !!userId,
    queryFn: async () => {
      const {data,error} = await supabase.from('dm_pins').select('channel_id')
        .eq('user_id',userId!).order('pinned_at',{ascending:false})
      if (error) throw error
      return data.map(row=>row.channel_id as string)
    },
  })
  const change = useMutation({
    mutationFn: async ({id,pinned}:{id:string;pinned:boolean}) => {
      const table = supabase.from('dm_pins')
      const {error} = await (pinned ? table.delete().eq('channel_id',id).eq('user_id',userId!) : table.insert({channel_id:id}))
      if (error) throw error
    },
    onSuccess: (_, {id,pinned}) => {
      client.setQueryData<string[]>(queryKey, (prev=[]) => pinned ? prev.filter(key=>key!==id) : [id,...prev.filter(key=>key!==id)])
    },
    onError: () => toast('Could not update pins. Try again.', 'error'),
    onSettled: () => client.invalidateQueries({queryKey}),
  })
  return {ids:pins.data ?? [], busy:pins.isPending || change.isPending, toggle:change.mutate}
}

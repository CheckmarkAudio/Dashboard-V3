import {useQuery} from '@tanstack/react-query'
import {fetchMyTaskRequests,taskRequestKeys} from '../lib/queries/taskRequests'
import {fetchMyOutgoingPendingReassignRequests,taskReassignKeys} from '../lib/queries/taskReassign'

/** Use the same member-scoped data for counts, the list and Today. */
export function useMemberRequests(owner: string) {
  const options = {enabled:!!owner,refetchInterval:60000,staleTime:10000}
  const requests=useQuery({
    queryKey:[...taskRequestKeys.mine(),owner],
    queryFn:()=>fetchMyTaskRequests(200),...options,
  })
  const moves=useQuery({
    queryKey:[...taskReassignKeys.outgoing(),owner],
    queryFn:fetchMyOutgoingPendingReassignRequests,...options,
  })
  const pending=(requests.data??[]).filter(r=>r.status==='pending')
  const transfers=(moves.data??[]).filter(r=>r.direction==='transfer')
  const waiting=new Set([...pending.map(r=>r.target_task_id||''),...transfers.map(r=>r.task_id)])
  return {requests,moves,pending,transfers,waiting}
}

import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query'

import {
  api,
  type Affected,
  apiAll,
  type AvailabilityBlock,
  type BlockInput,
  type Me,
} from '../../shared/api/client'
import { today } from '../../shared/dates'
import { BOOKINGS_KEY } from '../bookings/bookings'

const BLOCKS_KEY = ['availability-blocks']

/** Los bloqueos vigentes y próximos; los que ya terminaron no se muestran. */
export function useBlocks(me: Me) {
  const from = today(me.company.timezone)
  return useQuery({
    queryKey: [...BLOCKS_KEY, from],
    queryFn: () => apiAll<AvailabilityBlock>('/availability-blocks', { from }),
  })
}

/** Un bloqueo también cambia qué reservas quedan afectadas. */
const refresh = (client: QueryClient) =>
  Promise.all([
    client.invalidateQueries({ queryKey: BLOCKS_KEY }),
    client.invalidateQueries({ queryKey: BOOKINGS_KEY }),
  ])

export function useCreateBlock(me: Me) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (body: BlockInput) =>
      api<Affected>('POST', '/availability-blocks', { body, csrf: me.csrf_token }),
    onSuccess: () => refresh(client),
  })
}

export function useDeleteBlock(me: Me) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (id: string) =>
      api('DELETE', `/availability-blocks/${id}`, { csrf: me.csrf_token }),
    // También si falló: otra persona pudo quitarlo antes.
    onSettled: () => refresh(client),
  })
}

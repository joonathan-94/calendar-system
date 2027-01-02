import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import {
  api,
  apiAll,
  type AvailabilityBlock,
  type BlockInput,
  type Me,
} from '../../shared/api/client'
import { today } from '../../shared/dates'

const BLOCKS_KEY = ['availability-blocks']

/** Los bloqueos vigentes y próximos; los que ya terminaron no se muestran. */
export function useBlocks(me: Me) {
  const from = today(me.company.timezone)
  return useQuery({
    queryKey: [...BLOCKS_KEY, from],
    queryFn: () => apiAll<AvailabilityBlock>('/availability-blocks', { from }),
  })
}

export function useCreateBlock(me: Me) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (body: BlockInput) =>
      api('POST', '/availability-blocks', { body, csrf: me.csrf_token }),
    onSuccess: () => client.invalidateQueries({ queryKey: BLOCKS_KEY }),
  })
}

export function useDeleteBlock(me: Me) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (id: string) =>
      api('DELETE', `/availability-blocks/${id}`, { csrf: me.csrf_token }),
    // También si falló: otra persona pudo quitarlo antes.
    onSettled: () => client.invalidateQueries({ queryKey: BLOCKS_KEY }),
  })
}

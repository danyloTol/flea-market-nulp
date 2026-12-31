import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { getFavoriteIds, setFavorite } from '../api/favorites'
import { useAuth } from '../context/AuthContext'

type Favorites = {
  token: string
  ids: Set<string> | null
  pending: Set<string>
  error?: string
}

export function useFavorites() {
  const { token } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [state, setState] = useState<Favorites | null>(null)
  const [retry, setRetry] = useState(0)
  const controller = useRef<AbortController | null>(null)
  const current = state?.token === token ? state : null

  useEffect(() => {
    const request = new AbortController()
    controller.current = request
    const { signal } = request
    if (token) {
      getFavoriteIds(token, AbortSignal.any([signal, AbortSignal.timeout(20000)])).then(
        ids => {
          if (!signal.aborted) setState({ token, ids, pending: new Set() })
        },
        () => {
          if (!signal.aborted) setState({ token, ids: null, pending: new Set(), error: 'Не вдалося завантажити обране.' })
        },
      )
    }
    return () => request.abort()
  }, [token, retry])

  async function toggle(id: string) {
    if (!token) {
      const next = location.pathname + location.search
      navigate('/login?next=' + encodeURIComponent(next))
      return
    }
    const signal = controller.current?.signal
    if (!signal || signal.aborted || !current?.ids || current.pending.has(id)) return
    const save = !current.ids.has(id)
    setState(prev => prev && { ...prev, pending: new Set(prev.pending).add(id), error: undefined })
    let failed = false
    try {
      await setFavorite(token, id, save, AbortSignal.any([signal, AbortSignal.timeout(15000)]))
    } catch {
      failed = true
    }
    if (signal.aborted) return
    setState(prev => {
      if (!prev?.ids || prev.token !== token) return prev
      const pending = new Set(prev.pending)
      pending.delete(id)
      if (failed) return { ...prev, pending, error: 'Не вдалося змінити обране. Спробуйте ще раз.' }
      const ids = new Set(prev.ids)
      if (save) ids.add(id)
      else ids.delete(id)
      return { ...prev, ids, pending }
    })
  }

  return {
    toggle,
    has: (id: string) => current?.ids?.has(id) ?? false,
    disabled: (id: string) => Boolean(token && (!current?.ids || current.pending.has(id))),
    error: current?.error,
    reload: current?.ids ? undefined : () => {
      setState(null)
      setRetry(value => value + 1)
    },
  }
}

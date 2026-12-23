import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useLocation } from 'react-router-dom'

export type SceneName =
  | 'start'
  | 'problem'
  | 'vault'
  | 'tranches'
  | 'proof'
  | 'vote'
  | 'freeze'
  | 'refund'
  | 'treasury'
  | 'security'
  | 'network'
  | 'live'
  | 'next'

type WorldGlobal = {
  init: (canvas: HTMLCanvasElement) => Promise<void>
  destroy?: () => void
  goScene: (name: SceneName, instant?: boolean) => void
  setTranches: (t1: number, t2: number) => void
  setDim: (dim: number) => void
  setVoteMood: (approveFrac: number, vetoFrac: number) => void
  hold?: boolean
}

declare global {
  interface Window {
    THREE?: unknown
    GL?: unknown
    World?: WorldGlobal
  }
}

type WorldCtx = {
  ready: boolean
  activeScene: SceneName
  paused: boolean
  setScene: (name: SceneName, dim?: number) => void
  setTranches: (t1Frac: number, t2Frac: number) => void
  setDim: (dim: number) => void
  setVoteMood: (approveFrac: number, vetoFrac: number) => void
  togglePause: () => void
}

const WorldContext = createContext<WorldCtx | null>(null)

function loadScriptOnce(src: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const existing = document.querySelector(`script[src="${src}"]`) as HTMLScriptElement | null
    if (existing) {
      if (existing.dataset.loaded === '1') return resolve()
      existing.addEventListener('load', () => resolve(), { once: true })
      existing.addEventListener('error', () => reject(new Error(`Failed to load ${src}`)), { once: true })
      return
    }
    const s = document.createElement('script')
    s.src = src
    s.async = false
    s.onload = () => {
      s.dataset.loaded = '1'
      resolve()
    }
    s.onerror = () => reject(new Error(`Failed to load ${src}`))
    document.body.appendChild(s)
  })
}

let bootPromise: Promise<WorldGlobal | null> | null = null
function ensureWorldScripts(): Promise<WorldGlobal | null> {
  if (window.World) return Promise.resolve(window.World)
  if (!bootPromise) {
    bootPromise = loadScriptOnce('/gl/three.bundle.js')
      .then(() => loadScriptOnce('/gl/shaders.js'))
      .then(() => loadScriptOnce('/gl/world.js'))
      .then(() => window.World ?? null)
      .catch((e) => {
        console.warn('SparkWorld WebGL scripts unavailable, using CSS fallback:', e)
        return null
      })
  }
  return bootPromise
}

function defaultSceneForPath(pathname: string): { scene: SceneName; dim: number } {
  if (pathname === '/') return { scene: 'start', dim: 0 }
  if (pathname.startsWith('/create')) return { scene: 'tranches', dim: 0.16 }
  if (pathname.startsWith('/admin')) return { scene: 'treasury', dim: 0.2 }
  if (pathname.startsWith('/dashboard')) return { scene: 'network', dim: 0.28 }
  if (pathname.startsWith('/campaign/')) return { scene: 'vault', dim: 0.3 }
  return { scene: 'start', dim: 0.25 }
}

export function SparkWorldProvider({ children }: { children: ReactNode }) {
  const { pathname } = useLocation()
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const [ready, setReady] = useState(false)
  const [failed, setFailed] = useState(false)
  const [paused, setPaused] = useState(false)
  const [override, setOverride] = useState<{ path: string; scene: SceneName } | null>(null)
  const activeScene = override && override.path === pathname ? override.scene : defaultSceneForPath(pathname).scene

  const desiredRef = useRef<{ scene: SceneName; dim: number; t1: number; t2: number; y: number; n: number }>({
    ...defaultSceneForPath(pathname),
    t1: 0.28,
    t2: 0.35,
    y: 0.25,
    n: 0.1,
  })

  useEffect(() => {
    const def = defaultSceneForPath(pathname)
    desiredRef.current.scene = def.scene
    desiredRef.current.dim = def.dim
    if (window.World) {
      window.World.goScene(def.scene)
      window.World.setDim(def.dim)
    }
  }, [pathname])

  useEffect(() => {
    let cancelled = false
    const canvas = canvasRef.current
    if (!canvas) return

    ensureWorldScripts().then((world) => {
      if (cancelled || !world || !canvasRef.current) {
        if (!cancelled && !world) setFailed(true)
        return
      }
      try {
        world.goScene(desiredRef.current.scene, true)
        world.setDim(desiredRef.current.dim)
        world.setTranches(desiredRef.current.t1, desiredRef.current.t2)
        world.setVoteMood(desiredRef.current.y, desiredRef.current.n)
        world
          .init(canvasRef.current)
          .then(() => {
            if (!cancelled) setReady(true)
          })
          .catch(() => {
            if (!cancelled) setFailed(true)
          })
      } catch (e) {
        console.warn('SparkWorld init failed:', e)
        if (!cancelled) setFailed(true)
      }
    })

    return () => {
      cancelled = true
    }
  }, [])

  const setScene = useCallback(
    (name: SceneName, dim?: number) => {
      const sameScene = desiredRef.current.scene === name
      const sameDim = dim === undefined || desiredRef.current.dim === dim
      if (sameScene && sameDim) return
      desiredRef.current.scene = name
      if (dim !== undefined) desiredRef.current.dim = dim
      if (!sameScene) {
        setOverride((prev) => (prev?.path === pathname && prev.scene === name ? prev : { path: pathname, scene: name }))
      }
      if (window.World) {
        if (!sameScene) window.World.goScene(name)
        if (dim !== undefined) window.World.setDim(dim)
      }
    },
    [pathname],
  )

  const setTranches = useCallback((t1Frac: number, t2Frac: number) => {
    desiredRef.current.t1 = t1Frac
    desiredRef.current.t2 = t2Frac
    window.World?.setTranches(t1Frac, t2Frac)
  }, [])

  const setDim = useCallback((dim: number) => {
    desiredRef.current.dim = dim
    window.World?.setDim(dim)
  }, [])

  const setVoteMood = useCallback((approveFrac: number, vetoFrac: number) => {
    desiredRef.current.y = approveFrac
    desiredRef.current.n = vetoFrac
    window.World?.setVoteMood(approveFrac, vetoFrac)
  }, [])

  const togglePause = useCallback(() => {
    setPaused((prev) => {
      const next = !prev
      if (window.World) window.World.hold = next
      return next
    })
  }, [])

  const value = useMemo(
    () => ({ ready, activeScene, paused, setScene, setTranches, setDim, setVoteMood, togglePause }),
    [ready, activeScene, paused, setScene, setTranches, setDim, setVoteMood, togglePause],
  )

  return (
    <WorldContext.Provider value={value}>
      <div className={`gl-stage ${ready ? 'gl-stage--ready' : ''} ${failed ? 'gl-stage--flat' : ''}`} aria-hidden="true">
        <canvas ref={canvasRef} id="spark-gl" />
        <div className="gl-stage__fallback" />
      </div>
      {children}
    </WorldContext.Provider>
  )
}

export function useWorld() {
  const ctx = useContext(WorldContext)
  if (!ctx) {
    return {
      ready: false,
      activeScene: 'start' as SceneName,
      paused: false,
      setScene: () => {},
      setTranches: () => {},
      setDim: () => {},
      setVoteMood: () => {},
      togglePause: () => {},
    }
  }
  return ctx
}

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useLocation } from 'react-router-dom'
import { IntroOverlay } from './IntroOverlay'
import { FreezeOverlay } from './FreezeOverlay'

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

export type FreezeSplashInfo = {
  campaignTitle: string
  protectedSol: string
  protectedPct: number
  reason: 'veto' | 'ghost' | 'frozen'
}

type WorldGlobal = {
  init: (canvas: HTMLCanvasElement) => Promise<void>
  destroy?: () => void
  goScene: (name: SceneName, instant?: boolean) => void
  setIntro: (on: boolean, instant?: boolean) => void
  replayIntro: () => void
  triggerFreeze: () => void
  setFreezeSplash: (on: boolean) => void
  setTranches: (t1: number, t2: number) => void
  setDim: (dim: number) => void
  setVoteMood: (approveFrac: number, vetoFrac: number) => void
  setFrostPreview: (v: number) => void
  pulse: (hex?: string, power?: number) => void
  fire: (attackIndex: number) => void
  onattack?: ((attackIndex: number) => void) | null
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
  introOpen: boolean
  freezeOpen: boolean
  setScene: (name: SceneName, dim?: number) => void
  setTranches: (t1Frac: number, t2Frac: number) => void
  setDim: (dim: number) => void
  setVoteMood: (approveFrac: number, vetoFrac: number) => void
  setFrostPreview: (v: number) => void
  pulse: (hex?: string, power?: number) => void
  fireAttack: (attackIndex: number) => void
  onAttack: (cb: ((attackIndex: number) => void) | null) => void
  togglePause: () => void
  replayIntro: () => void
  dismissIntro: () => void
  triggerFreezeSplash: (info: FreezeSplashInfo) => void
  dismissFreezeSplash: () => void
}

const WorldContext = createContext<WorldCtx | null>(null)
const INTRO_SEEN_KEY = 'spark_intro_seen_v2'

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
    bootPromise = Promise.all([
      loadScriptOnce('/gl/three.bundle.js')
        .then(() => loadScriptOnce('/gl/shaders.js'))
        .then(() => loadScriptOnce('/gl/world.js')),
      // Preload Geologica 900 before creating the 3D SPARK wordmark canvas texture
      Promise.race([
        document.fonts?.load('900 80px Geologica', 'SPARK').catch(() => undefined) ?? Promise.resolve(),
        new Promise((r) => setTimeout(r, 1200)),
      ]),
    ])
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
  if (pathname.startsWith('/security')) return { scene: 'security', dim: 0.06 }
  if (pathname.startsWith('/admin')) return { scene: 'treasury', dim: 0.18 }
  if (pathname.startsWith('/dashboard')) return { scene: 'network', dim: 0.24 }
  if (pathname.startsWith('/campaign/')) return { scene: 'vault', dim: 0.28 }
  return { scene: 'start', dim: 0.2 }
}

function shouldAutoIntro(pathname: string): boolean {
  if (pathname !== '/') return false
  try {
    return sessionStorage.getItem(INTRO_SEEN_KEY) !== '1'
  } catch {
    return true
  }
}

export function SparkWorldProvider({ children }: { children: ReactNode }) {
  const { pathname } = useLocation()
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const [ready, setReady] = useState(false)
  const [failed, setFailed] = useState(false)
  const [paused, setPaused] = useState(false)
  const [introOpen, setIntroOpen] = useState<boolean>(() => shouldAutoIntro(pathname))
  const [introRunId, setIntroRunId] = useState(0)
  const [freezeInfo, setFreezeInfo] = useState<FreezeSplashInfo | null>(null)
  const [freezeRunId, setFreezeRunId] = useState(0)
  const [override, setOverride] = useState<{ path: string; scene: SceneName } | null>(null)

  const activeScene = override && override.path === pathname ? override.scene : defaultSceneForPath(pathname).scene

  const desiredRef = useRef<{
    scene: SceneName
    dim: number
    t1: number
    t2: number
    y: number
    n: number
    intro: boolean
    freezeSplash: boolean
  }>({
    ...defaultSceneForPath(pathname),
    t1: 0.28,
    t2: 0.35,
    y: 0.25,
    n: 0.1,
    intro: shouldAutoIntro(pathname),
    freezeSplash: false,
  })

  const attackCbRef = useRef<((attackIndex: number) => void) | null>(null)
  const claimedPathRef = useRef<string>('')

  // Lock page scroll while a full-screen cinematic overlay (Intro or Freeze Splash) is open.
  useEffect(() => {
    const locked = introOpen || freezeInfo !== null
    document.body.classList.toggle('overlay-lock', locked)
    return () => document.body.classList.remove('overlay-lock')
  }, [introOpen, freezeInfo])

  // Sync default scene when route changes WITHOUT clobbering child pages that already claimed a dynamic scene!
  useEffect(() => {
    window.World?.setFrostPreview(0)
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior })

    if (pathname !== '/' && desiredRef.current.intro) {
      desiredRef.current.intro = false
      window.World?.setIntro(false)
    }
    if (!pathname.startsWith('/campaign/') && desiredRef.current.freezeSplash) {
      desiredRef.current.freezeSplash = false
      window.World?.setFreezeSplash(false)
    }
    // If a child page (CampaignDetails / Explore / Security) already set a specific scene for this exact route, respect it!
    if (claimedPathRef.current === pathname) return

    const def = defaultSceneForPath(pathname)
    desiredRef.current.scene = def.scene
    desiredRef.current.dim = def.dim
    if (window.World && !desiredRef.current.freezeSplash) {
      window.World.goScene(def.scene)
      window.World.setDim(def.dim)
    }
  }, [pathname])

  // Boot Three.js WebGL living world once.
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
        world.setIntro(desiredRef.current.intro, true)
        world.setDim(desiredRef.current.dim)
        world.setTranches(desiredRef.current.t1, desiredRef.current.t2)
        world.setVoteMood(desiredRef.current.y, desiredRef.current.n)
        world
          .init(canvasRef.current)
          .then(() => {
            if (!cancelled) {
              world.onattack = (idx: number) => attackCbRef.current?.(idx)
              setReady(true)
              // If Freeze Splash was requested before WebGL finished warming, fire it now!
              if (desiredRef.current.freezeSplash) {
                world.triggerFreeze()
              }
            }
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
      if (desiredRef.current.intro || desiredRef.current.freezeSplash) return
      claimedPathRef.current = pathname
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

  const setFrostPreview = useCallback((v: number) => {
    window.World?.setFrostPreview(v)
  }, [])

  const pulse = useCallback((hex?: string, power?: number) => {
    window.World?.pulse(hex, power)
  }, [])

  const fireAttack = useCallback((idx: number) => {
    window.World?.fire(idx)
  }, [])

  const onAttack = useCallback((cb: ((attackIndex: number) => void) | null) => {
    attackCbRef.current = cb
    if (window.World) {
      window.World.onattack = cb ? (idx: number) => attackCbRef.current?.(idx) : null
    }
  }, [])

  const togglePause = useCallback(() => {
    setPaused((prev) => {
      const next = !prev
      if (window.World) window.World.hold = next
      return next
    })
  }, [])

  const dismissIntro = useCallback(() => {
    try {
      sessionStorage.setItem(INTRO_SEEN_KEY, '1')
    } catch {}
    desiredRef.current.intro = false
    setIntroOpen(false)
    window.World?.setIntro(false)
  }, [])

  const replayIntro = useCallback(() => {
    if (paused && window.World) {
      window.World.hold = false
      setPaused(false)
    }
    desiredRef.current.freezeSplash = false
    setFreezeInfo(null)
    desiredRef.current.intro = true
    desiredRef.current.scene = 'start'
    desiredRef.current.dim = 0
    setIntroRunId((n) => n + 1)
    setIntroOpen(true)
    window.World?.replayIntro()
    window.World?.setDim(0)
  }, [paused])

  const triggerFreezeSplash = useCallback(
    (info: FreezeSplashInfo) => {
      if (paused && window.World) {
        window.World.hold = false
        setPaused(false)
      }
      claimedPathRef.current = pathname
      desiredRef.current.intro = false
      setIntroOpen(false)
      desiredRef.current.freezeSplash = true
      desiredRef.current.scene = 'freeze'
      desiredRef.current.dim = 0
      setFreezeInfo(info)
      setFreezeRunId((n) => n + 1)
      window.World?.triggerFreeze()
    },
    [paused, pathname],
  )

  const dismissFreezeSplash = useCallback(() => {
    desiredRef.current.freezeSplash = false
    desiredRef.current.scene = 'freeze'
    desiredRef.current.dim = 0.22
    setFreezeInfo(null)
    window.World?.setFreezeSplash(false)
    window.World?.setDim(0.22)
  }, [])

  const showIntro = introOpen && pathname === '/'
  const showFreeze = freezeInfo !== null && pathname.startsWith('/campaign/')

  const value = useMemo(
    () => ({
      ready,
      activeScene,
      paused,
      introOpen: showIntro,
      freezeOpen: showFreeze,
      setScene,
      setTranches,
      setDim,
      setVoteMood,
      setFrostPreview,
      pulse,
      fireAttack,
      onAttack,
      togglePause,
      replayIntro,
      dismissIntro,
      triggerFreezeSplash,
      dismissFreezeSplash,
    }),
    [
      ready,
      activeScene,
      paused,
      showIntro,
      showFreeze,
      setScene,
      setTranches,
      setDim,
      setVoteMood,
      setFrostPreview,
      pulse,
      fireAttack,
      onAttack,
      togglePause,
      replayIntro,
      dismissIntro,
      triggerFreezeSplash,
      dismissFreezeSplash,
    ],
  )

  return (
    <WorldContext.Provider value={value}>
      <div className={`gl-stage ${ready ? 'gl-stage--ready' : ''} ${failed ? 'gl-stage--flat' : ''}`} aria-hidden="true">
        <canvas ref={canvasRef} id="spark-gl" />
        <div className="gl-stage__fallback" />
      </div>
      {children}
      {showIntro && <IntroOverlay key={introRunId} ready={ready || failed} onEnter={dismissIntro} />}
      {showFreeze && freezeInfo && <FreezeOverlay key={freezeRunId} info={freezeInfo} onContinue={dismissFreezeSplash} />}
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
      introOpen: false,
      freezeOpen: false,
      setScene: () => {},
      setTranches: () => {},
      setDim: () => {},
      setVoteMood: () => {},
      setFrostPreview: () => {},
      pulse: () => {},
      fireAttack: () => {},
      onAttack: () => {},
      togglePause: () => {},
      replayIntro: () => {},
      dismissIntro: () => {},
      triggerFreezeSplash: () => {},
      dismissFreezeSplash: () => {},
    }
  }
  return ctx
}

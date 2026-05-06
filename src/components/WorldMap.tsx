'use client'

import { useEffect, useRef, useState } from 'react'
import * as PIXI from 'pixi.js'
import { getNeighborIds } from '@/engine/map'
import type { HexTile, WorldState } from '@/engine/world'

interface WorldMapProps {
  world: WorldState | null
  selectedCivId: string | null
  onSelectCivilization: (civilizationId: string | null) => void
  variant?: 'default' | 'tv'
}

interface HoverState {
  tile: HexTile
  x: number
  y: number
}

interface DragState {
  active: boolean
  lastX: number
  lastY: number
}

const EDGE_MAP: Record<string, [number, number]> = {
  '1:0': [5, 0],
  '-1:0': [2, 3],
  '0:1': [4, 5],
  '0:-1': [1, 2],
  '1:-1': [0, 1],
  '-1:1': [3, 4],
}

function hexToPixel(q: number, r: number, size: number, offsetX: number, offsetY: number) {
  const x = size * 1.5 * q + offsetX
  const y = size * Math.sqrt(3) * (r + q / 2) + offsetY
  return { x, y }
}

function getHexPoints(x: number, y: number, size: number) {
  return Array.from({ length: 6 }, (_, index) => {
    const angle = ((60 * index + 30) * Math.PI) / 180
    return {
      x: x + size * Math.cos(angle),
      y: y + size * Math.sin(angle),
    }
  })
}

function terrainColor(terrain: HexTile['terrain']) {
  switch (terrain) {
    case 'plains':
      return 0x5a7d3a
    case 'forest':
      return 0x23513a
    case 'mountain':
      return 0x5c5f6f
    case 'coast':
      return 0x1f4c6d
    case 'desert':
      return 0x9a7743
  }
}

function hexToNumber(hex: string) {
  return Number.parseInt(hex.replace('#', ''), 16)
}

export function WorldMap({
  world,
  selectedCivId,
  onSelectCivilization,
  variant = 'default',
}: WorldMapProps) {
  const hostRef = useRef<HTMLDivElement | null>(null)
  const appRef = useRef<PIXI.Application | null>(null)
  const mapLayerRef = useRef<PIXI.Container | null>(null)
  const mapBoundsRef = useRef<PIXI.Rectangle | null>(null)
  const pulseRef = useRef<((ticker: PIXI.Ticker) => void) | null>(null)
  const dragStateRef = useRef<DragState>({ active: false, lastX: 0, lastY: 0 })
  const cameraRef = useRef({
    scale: 1,
    tx: 0,
    ty: 0,
    fitScale: 1,
    minScale: 0.2,
    maxScale: 6,
  })
  const userAdjustedCameraRef = useRef(false)
  const [hoverState, setHoverState] = useState<HoverState | null>(null)
  const [appReady, setAppReady] = useState(false)
  const [zoomPercent, setZoomPercent] = useState(100)
  const [isDragging, setIsDragging] = useState(false)

  useEffect(() => {
    if (!hostRef.current || appRef.current) {
      return
    }

    const app = new PIXI.Application()
    let cancelled = false

    void app.init({
      backgroundAlpha: 0,
      antialias: true,
      resizeTo: hostRef.current,
    }).then(() => {
      if (cancelled) {
        app.destroy(true, { children: true, texture: true })
        return
      }

      hostRef.current?.appendChild(app.canvas)
      appRef.current = app
      mapLayerRef.current = new PIXI.Container()
      app.stage.addChild(mapLayerRef.current)
      setAppReady(true)
    })

    return () => {
      cancelled = true
      setAppReady(false)
      if (appRef.current === app) {
        app.destroy(true, { children: true, texture: true })
      }
      appRef.current = null
      mapLayerRef.current = null
      mapBoundsRef.current = null
      dragStateRef.current = { active: false, lastX: 0, lastY: 0 }
    }
  }, [])

  function clamp(value: number, min: number, max: number) {
    return Math.min(max, Math.max(min, value))
  }

  function updateZoomPercent() {
    const camera = cameraRef.current
    const relative = (camera.scale / Math.max(0.0001, camera.fitScale)) * 100
    setZoomPercent(Math.round(relative))
  }

  function applyCameraTransform() {
    const mapLayer = mapLayerRef.current
    const camera = cameraRef.current

    if (!mapLayer) {
      return
    }

    mapLayer.scale.set(camera.scale)
    mapLayer.position.set(camera.tx, camera.ty)
    updateZoomPercent()
  }

  function fitCameraToMap(recenter: boolean) {
    const app = appRef.current
    const bounds = mapBoundsRef.current
    const camera = cameraRef.current

    if (!app || !bounds || bounds.width <= 0 || bounds.height <= 0) {
      return
    }

    const viewportWidth = app.renderer.width
    const viewportHeight = app.renderer.height
    const padding = 28
    const fitScale = Math.min(
      (viewportWidth - padding * 2) / bounds.width,
      (viewportHeight - padding * 2) / bounds.height,
    )

    camera.fitScale = fitScale
    camera.minScale = Math.max(0.1, fitScale * 0.45)
    camera.maxScale = Math.max(camera.minScale + 0.5, fitScale * 8)

    if (recenter) {
      camera.scale = fitScale
      camera.tx = viewportWidth / 2 - (bounds.x + bounds.width / 2) * fitScale
      camera.ty = viewportHeight / 2 - (bounds.y + bounds.height / 2) * fitScale
    } else {
      camera.scale = clamp(camera.scale, camera.minScale, camera.maxScale)
    }

    applyCameraTransform()
  }

  function zoomAt(screenX: number, screenY: number, factor: number) {
    const mapLayer = mapLayerRef.current
    const camera = cameraRef.current

    if (!mapLayer) {
      return
    }

    const previousScale = camera.scale
    const nextScale = clamp(previousScale * factor, camera.minScale, camera.maxScale)

    if (Math.abs(nextScale - previousScale) < 0.0001) {
      return
    }

    const worldX = (screenX - camera.tx) / previousScale
    const worldY = (screenY - camera.ty) / previousScale

    camera.scale = nextScale
    camera.tx = screenX - worldX * nextScale
    camera.ty = screenY - worldY * nextScale
    userAdjustedCameraRef.current = true

    applyCameraTransform()
  }

  function resetCamera() {
    userAdjustedCameraRef.current = false
    fitCameraToMap(true)
  }

  useEffect(() => {
    if (!hostRef.current || !appReady) {
      return
    }

    const host = hostRef.current
    const allowPrimaryDrag = variant === 'tv'

    const handleWheel = (event: WheelEvent) => {
      if (!appRef.current) {
        return
      }

      event.preventDefault()
      const rect = host.getBoundingClientRect()
      const x = event.clientX - rect.left
      const y = event.clientY - rect.top
      const factor = Math.exp(-event.deltaY * 0.0018)

      zoomAt(x, y, factor)
    }

    const handlePointerDown = (event: PointerEvent) => {
      const primaryDrag = allowPrimaryDrag && event.button === 0
      const alternateDrag = event.button === 1 || event.button === 2 || event.shiftKey

      if (!primaryDrag && !alternateDrag) {
        return
      }

      dragStateRef.current = {
        active: true,
        lastX: event.clientX,
        lastY: event.clientY,
      }
      setIsDragging(true)
      event.preventDefault()
    }

    const handlePointerMove = (event: PointerEvent) => {
      if (!dragStateRef.current.active) {
        return
      }

      const deltaX = event.clientX - dragStateRef.current.lastX
      const deltaY = event.clientY - dragStateRef.current.lastY

      dragStateRef.current.lastX = event.clientX
      dragStateRef.current.lastY = event.clientY

      cameraRef.current.tx += deltaX
      cameraRef.current.ty += deltaY
      userAdjustedCameraRef.current = true
      applyCameraTransform()
    }

    const handlePointerUp = () => {
      dragStateRef.current.active = false
      setIsDragging(false)
    }

    const handleContextMenu = (event: MouseEvent) => {
      if (dragStateRef.current.active || allowPrimaryDrag) {
        event.preventDefault()
      }
    }

    host.addEventListener('wheel', handleWheel, { passive: false })
    host.addEventListener('pointerdown', handlePointerDown)
    host.addEventListener('contextmenu', handleContextMenu)
    window.addEventListener('pointermove', handlePointerMove)
    window.addEventListener('pointerup', handlePointerUp)
    window.addEventListener('pointercancel', handlePointerUp)

    return () => {
      host.removeEventListener('wheel', handleWheel)
      host.removeEventListener('pointerdown', handlePointerDown)
      host.removeEventListener('contextmenu', handleContextMenu)
      window.removeEventListener('pointermove', handlePointerMove)
      window.removeEventListener('pointerup', handlePointerUp)
      window.removeEventListener('pointercancel', handlePointerUp)
    }
  }, [appReady, variant])

  useEffect(() => {
    if (!hostRef.current || !appReady) {
      return
    }

    const observer = new ResizeObserver(() => {
      fitCameraToMap(!userAdjustedCameraRef.current)
    })

    observer.observe(hostRef.current)

    return () => observer.disconnect()
  }, [appReady, world, variant])

  useEffect(() => {
    const app = appRef.current
    const mapLayer = mapLayerRef.current

    if (!app || !mapLayer || !appReady || !world) {
      return
    }

    if (pulseRef.current) {
      app.ticker.remove(pulseRef.current)
      pulseRef.current = null
    }

    mapLayer.removeChildren()

    const size = window.innerWidth < 768 ? 13 : 17
    const offsetX = size * 1.6
    const offsetY = size * 1.6
    const tileIndex = new Map(world.map.map((tile) => [tile.id, tile]))
    const warBorders: PIXI.Graphics[] = []

    for (const tile of world.map) {
      const position = hexToPixel(tile.q, tile.r, size, offsetX, offsetY)
      const points = getHexPoints(position.x, position.y, size)
      const controller = tile.controlledBy ? world.civilizations[tile.controlledBy] : null
      const fillColor = controller ? hexToNumber(controller.color) : terrainColor(tile.terrain)

      const tileGraphic = new PIXI.Graphics()
      tileGraphic.poly(points.flatMap((point) => [point.x, point.y])).fill({
        color: fillColor,
        alpha: controller ? 0.72 : 0.92,
      })

      if (selectedCivId && controller?.id === selectedCivId) {
        tileGraphic.poly(points.flatMap((point) => [point.x, point.y])).stroke({
          color: 0xf5d18c,
          alpha: 0.9,
          width: 2,
        })
      }

      tileGraphic.eventMode = 'static'
      tileGraphic.cursor = variant === 'tv' ? 'default' : controller ? 'pointer' : 'default'
      if (variant !== 'tv') {
        tileGraphic.on('pointertap', () => onSelectCivilization(controller?.id ?? null))
      }
      tileGraphic.on('pointermove', (event: PIXI.FederatedPointerEvent) => {
        setHoverState({
          tile,
          x: event.globalX,
          y: event.globalY,
        })
      })
      tileGraphic.on('pointerout', () => setHoverState(null))
      mapLayer.addChild(tileGraphic)

      for (const neighborId of getNeighborIds(tile.id)) {
        const neighbor = tileIndex.get(neighborId)

        if (!neighbor || neighbor.id < tile.id || neighbor.controlledBy === tile.controlledBy) {
          continue
        }

        const deltaKey = `${neighbor.q - tile.q}:${neighbor.r - tile.r}`
        const edge = EDGE_MAP[deltaKey]

        if (!edge) {
          continue
        }

        const border = new PIXI.Graphics()
        const [startIndex, endIndex] = edge
        const start = points[startIndex]
        const end = points[endIndex]
        const isWarBorder =
          tile.controlledBy &&
          neighbor.controlledBy &&
          world.civilizations[tile.controlledBy]?.military.atWarWith.includes(neighbor.controlledBy)

        border.moveTo(start.x, start.y)
        border.lineTo(end.x, end.y)
        border.stroke({
          color: isWarBorder ? 0xff6771 : 0xf5d18c,
          alpha: isWarBorder ? 0.9 : 0.55,
          width: isWarBorder ? 2.4 : 1.5,
        })
        mapLayer.addChild(border)

        if (isWarBorder) {
          warBorders.push(border)
        }
      }
    }

    const pulse = (ticker: PIXI.Ticker) => {
      const alpha = 0.45 + Math.sin(ticker.lastTime / 180) * 0.35
      for (const border of warBorders) {
        border.alpha = alpha
      }
    }

    pulseRef.current = pulse
    app.ticker.add(pulse)
    mapBoundsRef.current = mapLayer.getLocalBounds().rectangle
    fitCameraToMap(!userAdjustedCameraRef.current)

    return () => {
      if (pulseRef.current) {
        app.ticker.remove(pulseRef.current)
        pulseRef.current = null
      }
    }
  }, [world, selectedCivId, onSelectCivilization, appReady])

  const isTv = variant === 'tv'
  const viewportCursor = isDragging ? 'cursor-grabbing' : isTv ? 'cursor-grab' : 'cursor-default'

  return (
    <section
      className={`panel-surface relative self-start ${isTv ? 'tv-panel rounded-[30px] p-3 md:p-5' : 'rounded-[32px] p-4'}`}
    >
      <div className="mb-3 flex items-center justify-between gap-3">
        <div>
          <p className="text-xs uppercase tracking-[0.2em] text-mist/55">
            {isTv ? 'Live territorial theatre' : 'Territorial theatre'}
          </p>
          <h2 className="mt-1 font-display text-xl font-semibold">World Map</h2>
        </div>
        <p className="font-mono text-xs text-mist/60">PIXI - 20x20 hex grid</p>
      </div>

      <div
        ref={hostRef}
        className={`data-grid relative overflow-hidden rounded-[26px] border border-white/10 bg-midnight/80 ${isTv ? 'h-[56vh] md:h-[74vh]' : 'h-[520px] md:h-[640px]'} ${viewportCursor}`}
      />

      <div className="pointer-events-none absolute right-5 top-[84px] z-20 flex flex-col gap-2">
        <div className="pointer-events-auto flex flex-col overflow-hidden rounded-xl border border-white/12 bg-midnight/88 shadow-glow">
          <button
            className="px-3 py-2 text-sm text-mist transition hover:bg-white/10"
            onClick={() => {
              const app = appRef.current
              if (!app) {
                return
              }
              zoomAt(app.renderer.width / 2, app.renderer.height / 2, 1.18)
            }}
            type="button"
          >
            +
          </button>
          <button
            className="border-t border-white/12 px-3 py-2 text-sm text-mist transition hover:bg-white/10"
            onClick={() => {
              const app = appRef.current
              if (!app) {
                return
              }
              zoomAt(app.renderer.width / 2, app.renderer.height / 2, 1 / 1.18)
            }}
            type="button"
          >
            -
          </button>
          <button
            className="border-t border-white/12 px-3 py-2 text-xs font-mono text-mist/80 transition hover:bg-white/10"
            onClick={resetCamera}
            type="button"
          >
            reset
          </button>
        </div>
        <div className="rounded-full border border-white/12 bg-midnight/88 px-3 py-1 text-center font-mono text-xs text-mist/80">
          {zoomPercent}%
        </div>
      </div>

      {isTv ? (
        <p className="mt-3 font-mono text-[11px] text-mist/55">
          Mouse wheel: zoom | Shift + drag: pan | BotÃ£o direito + drag: pan | Reset: enquadra o mapa
        </p>
      ) : null}

      {hoverState && world ? (
        <div
          className="pointer-events-none absolute z-10 max-w-[220px] rounded-2xl border border-white/10 bg-midnight/95 px-3 py-2 text-xs text-mist shadow-glow"
          style={{ left: hoverState.x + 12, top: hoverState.y + 12 }}
        >
          <p className="font-mono text-bronze">{hoverState.tile.id}</p>
          <p className="mt-1 capitalize">{hoverState.tile.terrain}</p>
          <p className="mt-1 text-mist/75">
            Controller:{' '}
            {hoverState.tile.controlledBy
              ? world.civilizations[hoverState.tile.controlledBy]?.name ?? hoverState.tile.controlledBy
              : 'Neutral'}
          </p>
          <p className="mt-1 text-mist/70">
            Bonus F:{hoverState.tile.resourceBonus.food ?? 0} G:{hoverState.tile.resourceBonus.gold ?? 0} M:
            {hoverState.tile.resourceBonus.military ?? 0}
          </p>
        </div>
      ) : null}
    </section>
  )
}

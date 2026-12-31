import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import Box from '@mui/material/Box'
import { ThemeProvider, useTheme } from '@mui/material/styles'
import CameraswitchIcon from '@mui/icons-material/Cameraswitch'
import HomeOutlinedIcon from '@mui/icons-material/HomeOutlined'
import WeekendOutlinedIcon from '@mui/icons-material/WeekendOutlined'
import AutoAwesomeMosaicOutlinedIcon from '@mui/icons-material/AutoAwesomeMosaicOutlined'
import RoofingIcon from '@mui/icons-material/Roofing'
import LightModeIcon from '@mui/icons-material/LightMode'
import WbTwilightIcon from '@mui/icons-material/WbTwilight'
import DarkModeIcon from '@mui/icons-material/DarkMode'
import useMediaQuery from '@mui/material/useMediaQuery'
import Typography from '@mui/material/Typography'
import Paper from '@mui/material/Paper'
import Button from '@mui/material/Button'
import IconButton from '@mui/material/IconButton'
import Tooltip from '@mui/material/Tooltip'
import RestartAltIcon from '@mui/icons-material/RestartAlt'
import Snackbar from '@mui/material/Snackbar'
import Alert from '@mui/material/Alert'
import { useDrawingState } from '../drawing/useDrawingState'
import { takesLoft } from '../drawing/building3d'
import { findNodeAt, findWallAt } from '../drawing/geometry'
import type { FixtureKind, Point } from '../drawing/types'
import { PlanEditor } from '../sheet/PlanEditor'
import { HouseRequestDialog } from '../ui/HouseRequestDialog'
import { LeadFormDialog } from '../ui/LeadFormDialog'
import { CanvasContextMenu, type ContextTarget } from '../ui/CanvasContextMenu'
import { CatalogDock } from '../ui/CatalogDock'
import { useFloatingLayout } from '../ui/useFloatingLayout'
import { FloorSwitcher, PanelAction } from '../ui/FloorSwitcher'
import { RoomPicker } from '../ui/RoomPicker'
import { RoomSets } from '../ui/RoomSets'
import { nameFor } from '../drawing/roomSets'
import { loftHeadroom } from '../drawing/building3d'
import { firstRoom, houseRooms, type HouseRoom } from '../ui/houseRooms'
import { FIXED_PANEL } from '../ui/panelFit'
import { TOOLBAR } from '../ui/toolbarSpace'
import { wallTypeById } from '../drawing/wallTypes'
import { isHinged } from '../drawing/state'
import { findOpeningAt, placeOpenings } from '../drawing/openings'
import { findFixtureAt, fixtureSpec, isOnRoof } from '../drawing/fixtures'
import { pointInPolygon } from '../drawing/rooms'
import { RoomNameDialog } from '../ui/RoomNameDialog'
import { PlanNameDialog } from '../ui/PlanNameDialog'
import { Scene3DLoading } from '../ui/Scene3DLoading'
import { useSeo } from '../seo/useSeo'
import { buildTheme } from '../theme/theme'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { planRepository } from '../plans/localStorageRepository'
import type { Building3DOptions, PieceView, ShownPiece, WallEditing, WallLook } from '../scene3d/Scene3D'
import { DEFAULT_FINISH, type HouseFinish } from '../drawing/houseStyle'
import { WALL_FINISH } from '../drawing/materials'
import { roomColour } from '../drawing/wallEdit'

/**
 * three.js + r3f + drei is ~570 kB of the designer's chunk, and it is only needed
 * once someone actually switches to the 3D view. Splitting it here means opening
 * /design loads the 2D editor alone; the 3D engine downloads on the first click
 * of the "3D" toggle.
 */
const Scene3D = lazy(() => import('../scene3d/Scene3D').then((m) => ({ default: m.Scene3D })))
import ToggleButton from '@mui/material/ToggleButton'
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup'
import { CanvasToolbar } from '../ui/CanvasToolbar'
import { DRAW_TOOL, SELECT_TOOL, type ToolMode } from '../drawing/tools'
import { estimatePrice } from '../pricing/estimate'
import { PLACEHOLDER_PRICE_CONFIG, loadPriceConfig } from '../pricing/config'
import type { MaterialGrade } from '../pricing/types'
import { leadRepository } from '../leads/localStorageRepository'
import type { LeadContact } from '../leads/types'
import { PlanGallery } from '../ui/PlanGallery'
import { HousePrice } from '../ui/HousePrice'
import { AreaSummary } from '../ui/AreaSummary'
import { EstimatePanel } from '../ui/EstimatePanel'
import { asWished, houseItems, NO_WISHES, totalOf, type HouseItem, type Wishes } from '../ui/houseItems'
import { clearArea } from '../ui/panelFit'
import { useCatalog } from '../catalog/CatalogProvider'
import { usePlanFiles } from '../ui/usePlanFiles'
import { PLAN_TEMPLATES, fixturePlace, templateFloors } from '../drawing/templates'
import { useAuth } from '../auth/AuthProvider'
import type { DrawingState } from '../drawing/types'

/** The sheet by night is the dark theme's, whatever the site itself is in. */
const NIGHT_THEME = buildTheme('dark')

/** What a sample plan goes back to unless it says otherwise. */
const SITE_DEFAULTS = { raise: 'low', curtains: true, yard: 'gravel' } as const

export function DesignerPage() {
  const { t } = useTranslation()
  const siteTheme = useTheme()
  const { requireAuth } = useAuth()
  const { planId, templateId } = useParams<{ planId?: string; templateId?: string }>()
  /** The kind of piece a product page sent the visitor to look at. */
  const wanted = useSearchParams()[0].get('show')
  const navigate = useNavigate()
  // /design is in the sitemap, so Google is actively invited here — but the page
  // carried index.html's site-wide title and no canonical, which made it a
  // duplicate of the home page. It is not prerendered (three.js), so this is the
  // only place the head gets set.
  //
  // A SAVED plan is a different matter: `/design/<uuid>` is somebody's working
  // document, so it is `noindex`. Without that every plan anyone saved and
  // shared would become its own thin, near-duplicate page of the designer.
  useSeo({
    title: t('app.seoTitle'),
    description: t('app.seoDesc'),
    // A saved plan (`/design/<uuid>`) and a sample-template link
    // (`/design/t/<id>`) are both near-duplicates of the designer at `/design`,
    // which is the one indexed; keep the variants out of the index.
    index: planId === undefined && templateId === undefined,
  })
  const {
    state,
    floors,
    floorPlans,
    floorCount,
    activeFloor,
    selectFloor,
    addFloor,
    removeFloor,
    floorBelow,
    roomArea,
    totalArea,
    floorAreas,
    rooms,
    exteriorWallIds,
    addWall,
    beginNodeDrag,
    updateNodePosition,
    finalizeNodeMove,
    removeWall,
    removeNode,
    copyWall,
    clearAll,
    placeOpening,
    removeOpening,
    hangDoor,
    applyTemplate,
    placeFixture,
    updateFixturePosition,
    finalizeFixtureMove,
    turnFixture,
    removeFixture,
    dragWallBy,
    finalizeWallMove,
    nameRoom,
    furnishRoom,
    paintWall,
    resetWallFinishes,
    paintWalls,
    clearPaint,
    paintRoom,
    slide,
    finishSlide,
    placeOpeningFree,
    undo,
    redo,
    canUndo,
    canRedo,
  } = useDrawingState()

  const [grade, setGrade] = useState<MaterialGrade>('standard')
  const [formOpen, setFormOpen] = useState(false)
  const [sendingPhoto, setSendingPhoto] = useState(false)
  const [sent, setSent] = useState(false)
  const [contextTarget, setContextTarget] = useState<ContextTarget | null>(null)
  const [tool, setTool] = useState<ToolMode>(SELECT_TOOL)
  /**
   * Looking or decorating. With no menu open a drag only moves the view, so a
   * visitor turning the house round cannot come away with a sofa shifted; the
   * ตกแต่ง menu is the one way in, and shutting it the way out.
   */
  const [editing, setEditing] = useState(false)
  const [dockOpen, setDockOpen] = useState(false)
  /** Bumped to open the wall colours from a press on a wall. */
  const [paintToken, setPaintToken] = useState(0)
  const [noRoom, setNoRoom] = useState(false)
  const [fitToken, setFitToken] = useState(0)
  const [renaming, setRenaming] = useState(false)
  const [planName, setPlanName] = useState('')
  const [naming, setNaming] = useState(false)
  const [planMissing, setPlanMissing] = useState(false)
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved' | 'failed'>('idle')
  /** What Delete would remove. Cleared by Escape, a click on empty ground,
      or the piece itself going away. */
  const [selectedFixtureId, setSelectedFixtureId] = useState<string | null>(null)
  // A sample-template link opens straight in 3D — the reader followed it to
  // "see the house", not to edit a plan.
  const [view, setView] = useState<'plan' | 'three'>(templateId || planId ? 'three' : 'plan')
  /**
   * 3D only: the top storey to build, or null for the whole house. Separate
   * from the floor being edited — looking at the ground floor in 3D must not
   * change which plan the next edit lands on.
   */
  const [shownFloor, setShownFloor] = useState<number | null>(null)
  /**
   * 3D only: the room being looked into, null from outside. Kept as a spot in
   * it, so it is still the same room after its walls have been moved.
   */
  const [insideAt, setInsideAt] = useState<{ level: number; at: Point; token: number } | null>(null)
  const [shownPiece, setShownPiece] = useState<ShownPiece | null>(null)
  /** The piece the price menu is on: the camera is with it. */
  const [piece, setPiece] = useState<PieceView | null>(null)
  /** The room somebody was in before going to a piece. */
  const roomBefore = useRef<typeof insideAt>(null)
  const canvasRef = useRef<HTMLDivElement>(null)
  /** With furniture or without, and which pieces. Kept off the plan: it is what to buy, not where things stand. */
  const [wishes, setWishes] = useState<Wishes>(NO_WISHES)
  /** False until the 3D view has drawn a frame; the loading cover reads it. */
  const [sceneReady, setSceneReady] = useState(false)
  const [building3d, setBuilding3d] = useState<Building3DOptions>({
    ...DEFAULT_FINISH,
    insideColor: WALL_FINISH.plaster.defaultColor,
    showRoof: true,
    furniture: true,
    scenery: true,
    // The reference render's cabin stands clear of the ground with steps up
    // to it, sheers behind the glazing and sconces at the door — on by
    // default because that is what a knock-down house here looks like.
    ...SITE_DEFAULTS,
    wallLights: true,
    fence: false,
    night: false,
  })
  /** Bumped by the reset button; the 3D camera goes back on each change. */
  const [resetToken, setResetToken] = useState(0)
  const cancelDrawingRef = useRef<(() => boolean) | null>(null)
  /** Filled in by PlanEditor, so the toolbar's zoom buttons can drive it. */
  const zoomRef = useRef<((factor: number) => void) | null>(null)
  /** In 3D: a drag slides the picture instead of turning round the house. */
  const [panning, setPanning] = useState(false)
  /** The same for the 3D camera. */
  const zoom3dRef = useRef<((factor: number) => void) | null>(null)

  // Never leave the cover up for ever. If the first frame does not arrive —
  // WebGL refused, the context was lost, the tab was in the background the
  // whole time — hiding the canvas hides the evidence too.
  useEffect(() => {
    if (view !== 'three' || sceneReady) return
    const timer = window.setTimeout(() => setSceneReady(true), 8000)
    return () => window.clearTimeout(timer)
  }, [view, sceneReady])

  // Pull the 3D engine down while the customer is still drawing, and draw its
  // surface patterns ahead of time. Measured on the live site: 241 kB gzip
  // (920 kB parsed) plus ~1.5 s of pattern drawing, all of it on the click.
  // Doing it on idle costs a visit that never opens 3D one background
  // download, and turns the click itself into roughly nothing.
  useEffect(() => {
    let cancelled = false

    const warm = () => {
      if (cancelled) return
      void import('../scene3d/Scene3D')
        .then((module) => {
          if (!cancelled) module.warmDefaultPatterns()
        })
        .catch(() => {
          /* the view loads normally on click if this never ran */
        })
    }

    // Deliberately after the editor has settled, never competing with it.
    const idle = window.requestIdleCallback
    if (idle) {
      const handle = idle(warm, { timeout: 6000 })
      return () => {
        cancelled = true
        window.cancelIdleCallback?.(handle)
      }
    }

    const timer = window.setTimeout(warm, 2500)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [])

  const priceConfig = useMemo(() => loadPriceConfig(), [])
  // Across every storey, not just the one on screen: the quote is for the
  // house. Counting the active floor's doors would under-price a two-storey
  // house by exactly the floor you happened not to be looking at.
  const openingCounts = useMemo(() => {
    const all = floorPlans.flatMap((floor) => floor.state.openings)
    return {
      door: all.filter((o) => o.kind === 'door').length,
      window: all.filter((o) => o.kind === 'window').length,
    }
  }, [floorPlans])
  const estimate = useMemo(
    () => estimatePrice(totalArea, grade, priceConfig, openingCounts),
    [totalArea, grade, priceConfig, openingCounts],
  )

  const usingPlaceholderRates = useMemo(
    () =>
      JSON.stringify(priceConfig.pricePerSqm) ===
      JSON.stringify(PLACEHOLDER_PRICE_CONFIG.pricePerSqm),
    [priceConfig],
  )

  const handleContextMenu = useCallback(
    (point: Point, screen: { x: number; y: number }) => {
      const fixture = findFixtureAt(state.fixtures, point)
      const opening = fixture ? null : findOpeningAt(placeOpenings(state, exteriorWallIds), point)
      const node = fixture || opening ? null : findNodeAt(state, point)
      const wall = fixture || opening || node ? null : findWallAt(state, point)
      const room = rooms.find((item) => pointInPolygon(point, item.polygon))
      const existingLabel = room
        ? state.roomLabels.find((item) => pointInPolygon(item, room.polygon))
        : undefined

      setContextTarget({
        screen,
        point,
        nodeId: node?.id ?? null,
        wallId: wall?.id ?? null,
        openingId: opening?.id ?? null,
        fixtureId: fixture?.id ?? null,
        roomLabelId: existingLabel?.id ?? null,
        roomLabelName: existingLabel ? existingLabel.name : '',
        insideRoom: room !== undefined,
      })
    },
    [state, exteriorWallIds, rooms],
  )

  /** Set while the roof is off only so that a piece can be put inside. */
  const roofLifted = useRef(false)
  const putRoofBack = useCallback(() => {
    if (!roofLifted.current) return
    roofLifted.current = false
    setBuilding3d((current) => ({ ...current, showRoof: true }))
  }, [])

  /** Back to just looking: nothing armed, nothing selected, the menu shut. */
  const stopEditing = useCallback(() => {
    cancelDrawingRef.current?.()
    putRoofBack()
    setTool(SELECT_TOOL)
    setSelectedFixtureId(null)
    setContextTarget(null)
    setDockOpen(false)
    setEditing(false)
  }, [putRoofBack])

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      // Don't hijack shortcuts while the user is typing in the lead form.
      const target = e.target as HTMLElement | null
      if (target && /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)) return

      if (e.key === 'Escape') {
        // A dialog or menu closes itself on Escape; that press is not ours.
        if (!editing || document.querySelector('.MuiModal-root:not([aria-hidden=true])')) return
        // One step back at a time: the wall, the tool, the selection, the mode.
        if (cancelDrawingRef.current?.()) return
        if (tool.type !== 'select') setTool(SELECT_TOOL)
        else if (selectedFixtureId) setSelectedFixtureId(null)
        else stopEditing()
        return
      }

      // Everything below changes the plan.
      if (!editing) return

      // Delete removes the selected piece. Backspace too, because half of
      // everyone reaches for that one; neither fires while a field has
      // focus, which the guard above already covers.
      if (e.key === 'Delete' || e.key === 'Backspace') {
        if (!selectedFixtureId) return
        e.preventDefault()
        removeFixture(selectedFixtureId)
        setSelectedFixtureId(null)
        return
      }

      const modifier = e.metaKey || e.ctrlKey
      if (!modifier || e.key.toLowerCase() !== 'z') return

      e.preventDefault()
      if (e.shiftKey) redo()
      else undo()
    }

    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [undo, redo, removeFixture, selectedFixtureId, editing, tool, stopEditing])

  const { products, source } = useCatalog()
  const allRooms = useMemo(() => houseRooms(floorPlans), [floorPlans])
  const tiles = useMemo(
    // The seed only stands in for the shop when it cannot be reached.
    () => houseItems(floorPlans, allRooms, source === 'supabase' ? products : [], building3d.roof === 'flat'),
    [floorPlans, allRooms, products, source, building3d.roof],
  )
  const wishedFloors = useMemo(() => asWished(floorPlans, tiles, wishes), [floorPlans, tiles, wishes])

  const handleSubmit = async (contact: LeadContact) => {
    // What was asked for: the pieces wanted, in the colours chosen.
    const asked = wishedFloors.map((floor) => floor.state)
    const { count, price, unpriced } = totalOf(tiles, wishes)
    await leadRepository.create({
      contact,
      // Snapshot so later edits to the canvas don't mutate what was sent.
      // `plan` stays the ground floor for anything already reading leads;
      // `floors` carries the whole house.
      plan: structuredClone(asked[0]),
      floors: structuredClone(asked),
      grade,
      estimate: estimate && { ...estimate, furniture: wishes.furnished ? { count, price, unpriced } : null },
    })
    setFormOpen(false)
    setSent(true)
  }

  // A plan arrives either as a template id (sidebar) or a full state (gallery
  // card / uploaded file); both funnel through here so loading behaves the same.
  /**
   * Opening `/design/<id>` loads that plan — floors AND the finishes it was
   * last seen in, because a house reopened in the plaster-and-tile defaults
   * is not the house that was saved.
   *
   * Keyed on the id alone: re-running this on every render would stamp the
   * stored plan back over whatever is being drawn. `loadedId` guards the
   * case where someone saves, edits, and the effect would otherwise reload.
   */
  const loadedId = useRef<string | null>(null)
  useEffect(() => {
    if (!planId || loadedId.current === planId) return
    let cancelled = false
    loadedId.current = planId
    void planRepository
      .get(planId)
      .then((plan) => {
        if (cancelled || !plan) {
          // A link to a plan this browser has never seen. Say so rather than
          // showing an empty sheet that looks like the plan was lost.
          if (!cancelled && !plan) setPlanMissing(true)
          return
        }
        applyTemplate(plan.floors)
        setWishes(NO_WISHES)
        if (plan.options) {
          setBuilding3d((current) => ({ ...current, ...(plan.options as Partial<Building3DOptions>) }))
        }
        setPlanName(plan.name)
        setTool(SELECT_TOOL)
        setFitToken((n) => n + 1)
      })
      .catch(() => setPlanMissing(true))
    return () => {
      cancelled = true
      // Or the second run React makes in development finds it already loaded.
      loadedId.current = null
    }
  }, [planId, applyTemplate])

  /**
   * `/design/t/<id>` opens a built-in template for anyone — no auth, no plan
   * fetch. Applied once per id. The template carries the finish it is meant to
   * be seen in, and the view already opened in 3D (above).
   */
  const appliedTemplate = useRef<string | null>(null)
  useEffect(() => {
    if (!templateId || appliedTemplate.current === templateId) return
    appliedTemplate.current = templateId
    const template = PLAN_TEMPLATES.find((item) => item.id === templateId)
    if (!template) {
      // A sample we no longer have: old links land where the others are picked.
      setView('plan')
      navigate('/design', { replace: true })
      return
    }
    const storeys = templateFloors(template)
    applyTemplate(storeys)
    setWishes(NO_WISHES)
    if (template.finish) setBuilding3d((current) => ({ ...current, ...SITE_DEFAULTS, ...DEFAULT_FINISH, ...template.finish }))
    const place = wanted ? fixturePlace(storeys, wanted) : null
    if (place) {
      const { level, fixture } = place
      const { group } = fixtureSpec(fixture.kind)
      const flat = (template.finish ?? DEFAULT_FINISH).roof === 'flat'
      setShownPiece({ level, id: fixture.id })
      if (!isOnRoof(fixture.kind, level === storeys.length - 1, flat) && group !== 'outdoor' && group !== 'garden') {
        // Look down into the storey it is on.
        if (level < storeys.length - 1) setShownFloor(level)
        roofLifted.current = true
        setBuilding3d((current) => ({ ...current, showRoof: false }))
      }
    }
    setTool(SELECT_TOOL)
    setFitToken((n) => n + 1)
  }, [templateId, wanted, applyTemplate, navigate])

  const handleSave = async (name: string) => {
    const id = planId ?? crypto.randomUUID()
    setSaveState('saving')
    try {
      await planRepository.save({
        id,
        name,
        floors: structuredClone(floors),
        // A roof off only to put a chair in is not how the house was left.
        options: { ...building3d, showRoof: building3d.showRoof || roofLifted.current },
      })
      setPlanName(name)
      setSaveState('saved')
      // The URL becomes the plan's own address, replacing rather than
      // pushing: the editor you were already in is not a place to go back to.
      if (!planId) navigate(`/design/${id}`, { replace: true })
    } catch {
      setSaveState('failed')
    }
  }

  /** A house just picked opens as a house; the drawing is one button away. */
  const showHouse = () => {
    setInsideAt(null)
    setPiece(null)
    roomBefore.current = null
    setWishes(NO_WISHES)
    // Looking into the last house, not a choice about this one.
    if (shownPiece) {
      putRoofBack()
      setResetToken((n) => n + 1)
    }
    roofLifted.current = false
    setShownPiece(null)
    setShownFloor(null)
    if (view === 'three') return
    setSceneReady(false)
    setView('three')
  }

  const handleLoadPlanState = (next: DrawingState | DrawingState[], finish?: HouseFinish) => {
    applyTemplate(next)
    // A sample plan carries the finishes it is meant to be seen in.
    if (finish) setBuilding3d((current) => ({ ...current, ...SITE_DEFAULTS, ...DEFAULT_FINISH, ...finish }))
    setTool(SELECT_TOOL)
    cancelDrawingRef.current?.()
    setFitToken((n) => n + 1)
    showHouse()
  }

  const planFiles = usePlanFiles(floors, handleLoadPlanState)

  // Gone when the plan no longer has a room there: that is outside again.
  const room =
    (insideAt &&
      allRooms.find((one) => one.level === insideAt.level && pointInPolygon(insideAt.at, one.room.polygon))) ??
    null

  const goInside = ({ level, room: { polygon, centroid }, name }: HouseRoom) => {
    setPiece(null)
    const label = name && floorPlans[level].state.roomLabels.find((one) => pointInPolygon(one, polygon))
    setInsideAt((now) => ({
      level,
      at: label ? { x: label.x, y: label.y } : centroid,
      token: (now?.token ?? 0) + 1,
    }))
  }
  /** Goes to a piece of the house, and back to where the visitor was. */
  const lookAt = (item: HouseItem | null) => {
    if (!item) {
      if (!piece) return
      setPiece(null)
      setInsideAt(roomBefore.current)
      return
    }
    if (!piece) roomBefore.current = insideAt
    if (view !== 'three') {
      setSceneReady(false)
      setView('three')
    }
    const { level, fixture } = item
    setPiece((now) => ({
      level,
      fixture,
      token: (now?.token ?? 0) + 1,
      clear: () => canvasRef.current && clearArea(canvasRef.current),
    }))
    setShownFloor(null)
    if (item.room) setInsideAt((now) => ({ level, at: { x: fixture.x, y: fixture.y }, token: (now?.token ?? 0) + 1 }))
    else {
      setInsideAt(null)
      // Panels and condensers go with the roof.
      if (level > 0) setBuilding3d((current) => (current.showRoof ? current : { ...current, showRoof: true }))
    }
  }

  /** Goes up each time the room sets are asked for from the view card. */
  const [setsToken, setSetsToken] = useState(0)
  const inRoof = room !== null && building3d.roof === 'loft' && floors.length > 1 && room.level === floors.length - 1
  const loftPlan = inRoof && room ? floorPlans[room.level] : null
  const roomHeadroom = useMemo(
    () => (loftPlan ? loftHeadroom(loftPlan, building3d.pitch) : undefined),
    [loftPlan, building3d.pitch],
  )
  /** Bathrooms and the garage are what they are, and a cupboard holds nothing. */
  const takesSets = room !== null && room.place !== 'bathroom' && room.name !== 'rooms.garage' && room.room.area >= 4

  const goOutside = () => {
    setPiece(null)
    setInsideAt(null)
    // Off to look at a piece or put one in, not because it was asked for.
    putRoofBack()
    setShownFloor(null)
  }

  // Picking a wall type arms draw mode with that thickness.
  // Cutting the stack short is all it takes to look at the lower storeys on
  // their own: the eaves height and the roof footprint are both derived from
  // the floors handed in, so the roof drops onto whatever is now the top.
  const topShown = room ? room.level : shownFloor
  const shownFloors = useMemo(
    () => (topShown === null ? wishedFloors : wishedFloors.slice(0, topShown + 1)),
    [wishedFloors, topShown],
  )
  // Derived, never written to the options: the roof is not off, the visitor
  // is indoors, and leaving puts everything back by itself.
  const shownOptions = useMemo(() => (room ? { ...building3d, showRoof: false } : building3d), [building3d, room])
  const roomPolygon = room?.room.polygon
  const roomLevel = room?.level
  const roomToken = insideAt?.token
  const insideView = useMemo(
    () =>
      roomPolygon && roomLevel !== undefined && roomToken !== undefined
        ? { level: roomLevel, polygon: roomPolygon, token: roomToken }
        : null,
    [roomPolygon, roomLevel, roomToken],
  )

  // Below this the dock is most of the width, and there is nowhere to move a
  // menu to: they stay docked.
  const roomy = useMediaQuery('(min-width: 720px)', { noSsr: true })
  // Too short for the toolbar to stand above the dock, so it starts lying down.
  const short = useMediaQuery(TOOLBAR.short, { noSsr: true })
  // A phone on its side has no height for the storeys under the toolbar.
  const cramped = useMediaQuery('(max-height: 440px)', { noSsr: true }) && !roomy
  const panels = useFloatingLayout()
  const layout = roomy ? panels : undefined

  /** Arms what was picked; on a phone the menu then gets out of its way. */
  const pickTool = (next: ToolMode) => {
    setTool(next)
    if (!roomy && next.type !== 'select') setDockOpen(false)
  }

  /** In 3D a piece for indoors needs the roof off, and a panel needs it on. */
  const pickFixture = (kind: FixtureKind | null) => {
    pickTool(kind ? { type: 'fixture', kind } : SELECT_TOOL)
    if (!kind || view !== 'three') return
    const { group } = fixtureSpec(kind)
    const outdoors = kind === 'solar' || group === 'garden' || group === 'outdoor'
    if (room) {
      if (outdoors) goOutside()
      return
    }
    if (kind === 'solar') {
      roofLifted.current = false
      setBuilding3d((current) => ({ ...current, showRoof: true }))
    } else if (!outdoors && building3d.showRoof) {
      roofLifted.current = true
      setBuilding3d((current) => ({ ...current, showRoof: false }))
    }
  }

  /**
   * How the walls looked at each point of the undo history. The house's own
   * finish is not part of the plan, so painting all of it at once would
   * otherwise be the one change undo could not take back.
   */
  const looks = useRef(new WeakMap<object, WallLook>())
  const repainted = useRef<WallLook | null>(null)
  useEffect(() => {
    const next = repainted.current
    repainted.current = null
    if (next) {
      looks.current.set(floors, next)
      return
    }
    const then = looks.current.get(floors)
    if (then) setBuilding3d((current) => ({ ...current, ...then }))
  }, [floors])

  const paintHouse = (face: 'outside' | 'inside', patch: Partial<WallLook>) => {
    const { wall, wallColor, insideColor } = building3d
    const now = { wall, wallColor, insideColor }
    looks.current.set(floors, now)
    repainted.current = { ...now, ...patch }
    setBuilding3d((current) => ({ ...current, ...patch }))
    clearPaint(face)
  }

  const wallEditing: WallEditing = {
    armed: tool.type === 'paint' || tool.type === 'opening' ? tool.type : null,
    onPaint: ({ level, exterior, face, wallId }, ids) => {
      if (tool.type !== 'paint') return
      const { color, material } = tool.finish
      const now = floors[level]?.walls.find((wall) => wall.id === wallId)?.finish
      selectFloor(level)
      if (exterior) paintWalls(ids, face === 'outside' ? { color, material } : { insideColor: color })
      else if (face === 'outside') paintWalls(ids, { color, material: 'paint' })
      else {
        // The other side of a room's wall keeps the colour it shows now.
        paintWalls(ids, {
          insideColor: color,
          color: now?.color ?? now?.insideColor ?? building3d.insideColor,
          material: now?.material ?? 'paint',
        })
      }
    },
    onOpening: ({ level, wallId, at }) => {
      if (tool.type !== 'opening') return
      if (placeOpeningFree(level, wallId, at, tool.width, tool.kind, tool)) setTool(SELECT_TOOL)
      else setNoRoom(true)
    },
    onDoor:
      tool.type === 'opening' && isHinged(tool)
        ? (openingId, level) => {
            selectFloor(level)
            hangDoor(openingId, tool)
          }
        : undefined,
    onSlideStart: (level) => {
      selectFloor(level)
      beginNodeDrag()
    },
    onSlide: slide,
    onSlideEnd: finishSlide,
    onRemove: (kind, id, level) => {
      selectFloor(level)
      if (kind === 'wall') removeWall(id)
      else removeOpening(id)
    },
    onPickColour: () => {
      setPaintToken((n) => n + 1)
      setDockOpen(true)
    },
  }

  const placeIn3d = (kind: FixtureKind, at: Point, level: number) => {
    selectFloor(level)
    placeFixture(kind, at)
    // It would not be seen in a house asked for with nothing in it.
    setWishes((now) => (now.furnished ? now : { ...now, furnished: true }))
    // One at a time here: the next thing wanted is to move or turn it.
    setTool(SELECT_TOOL)
  }

  const handleSelectWallType = (id: string) => {
    pickTool({ type: 'draw', wallTypeId: id, thickness: wallTypeById(id).thickness })
  }

  const viewToggle = (
    <Box sx={{ display: 'flex', gap: 1, '& > *': { bgcolor: 'background.paper' } }}>
      <ToggleButtonGroup
        exclusive
        size="small"
        value={view}
        onChange={(_, next: 'plan' | 'three' | null) => {
          if (!next) return
          // Scene3D unmounts when the view leaves 3D, so coming back draws
          // from scratch and the cover has to come back with it.
          if (next === 'three') setSceneReady(false)
          setView(next)
        }}
      >
        <ToggleButton value="plan">{t('view.plan')}</ToggleButton>
        <ToggleButton value="three">{t('view.three')}</ToggleButton>
      </ToggleButtonGroup>

      {/* The mood of the drawing, not the site's theme (that is in the
          header): it is saved with the plan like any other finish. */}
      <ToggleButtonGroup
        exclusive
        size="small"
        aria-label={t('view.time')}
        value={building3d.night ? (building3d.dusk ? 'dusk' : 'night') : 'day'}
        onChange={(_, next: 'day' | 'dusk' | 'night' | null) => {
          if (next) setBuilding3d((current) => ({ ...current, night: next !== 'day', dusk: next === 'dusk' }))
        }}
      >
        <ToggleButton value="day" aria-label={t('view.day')}>
          <Tooltip title={t('view.day')}>
            <LightModeIcon fontSize="small" />
          </Tooltip>
        </ToggleButton>
        <ToggleButton value="dusk" aria-label={t('view.dusk')}>
          <Tooltip title={t('view.dusk')}>
            <WbTwilightIcon fontSize="small" />
          </Tooltip>
        </ToggleButton>
        <ToggleButton value="night" aria-label={t('view.night')}>
          <Tooltip title={t('view.night')}>
            <DarkModeIcon fontSize="small" />
          </Tooltip>
        </ToggleButton>
      </ToggleButtonGroup>
    </Box>
  )

  // Which storey is on the sheet. On the canvas, not in the dock: it decides
  // what the canvas IS, not what you are about to place.
  const floorSwitcher = (row: boolean) => (
    <FloorSwitcher
      row={row}
      editable={editing}
      count={floorCount}
      active={activeFloor}
      onSelect={selectFloor}
      // Nothing drawn below: both starts are the same empty sheet.
      choose={state.walls.length > 0}
      onAdd={(start) => {
        addFloor(start)
        setFitToken((n) => n + 1)
        setInsideAt(null)
        setShownFloor(null) // in 3D, show the storey just added
      }}
      onRemove={removeFloor}
      mode={view === 'three' ? '3d' : '2d'}
      shown={topShown !== null && topShown < floorCount ? topShown : null}
      onShow={(level) => {
        if (!room) return setShownFloor(level)
        if (level === null) return goOutside()
        const first = firstRoom(allRooms.filter((one) => one.level === level))
        if (first) goInside(first)
      }}
    />
  )

  /** Back to the usual view: of the room, or of the house. */
  const resetCamera = () => {
    if (room) setInsideAt((now) => now && { ...now, token: now.token + 1 })
    else setResetToken((n) => n + 1)
  }

  const toolbar = (row?: boolean) => (
    <CanvasToolbar
      row={row}
      floors={cramped ? undefined : floorSwitcher}
      tool={view === 'plan' && editing ? tool : undefined}
      onSelectTool={(type) => setTool(type === 'draw' ? DRAW_TOOL : SELECT_TOOL)}
      camera={view === 'plan' ? undefined : { slide: panning, onChange: setPanning }}
      onUndo={undo}
      onRedo={redo}
      onFit={() => (view === 'plan' ? setFitToken((n) => n + 1) : resetCamera())}
      fitLabel={view === 'plan' ? undefined : t('view.reset')}
      // Named once, on the first save; after that it just saves.
      onSave={() => (planId && planName ? void handleSave(planName) : setNaming(true))}
      files={planFiles}
      saving={saveState === 'saving'}
      onZoom={(factor) => (view === 'plan' ? zoomRef : zoom3dRef).current?.(factor)}
      canUndo={editing && canUndo}
      canRedo={editing && canRedo}
    />
  )

  const sheetTheme = building3d.night ? NIGHT_THEME : siteTheme

  // Themed with the sheet, not the page: it is written straight onto it.
  const hint = (
    <ThemeProvider theme={sheetTheme}>
    <Typography variant="caption" component="p" sx={{ color: 'text.primary' }}>
      {(editing ? [tool.type === 'draw' ? 'hint' : 'hint2', 'zoomHint'] : ['lookHint', 'lookHint2']).map((key) => (
        <span key={key} style={{ display: 'block' }}>
          {t(`canvas.${key}`)}
        </span>
      ))}
    </Typography>
    </ThemeProvider>
  )

  /** Pieces can be picked up: decorating, with nothing in hand. */
  const arranging = editing && tool.type !== 'fixture'

  /** Over the 3D view, so it brings its own background. */
  const hint3d = (
    <Typography
      variant="caption"
      component="p"
      sx={{ width: 'fit-content', px: 1.25, py: 0.5, borderRadius: 4, color: '#fff', bgcolor: 'rgba(20,24,28,0.55)' }}
    >
      {editing && tool.type === 'fixture'
        ? t(tool.kind === 'solar' ? 'interact.placeRoof' : floorCount > 1 && fixtureSpec(tool.kind).group !== 'garden' ? 'interact.placeOn' : 'interact.place', {
            n: shownFloors.length,
          })
        : t(
            panning && tool.type !== 'paint' && tool.type !== 'opening'
              ? 'interact.slide'
              : !editing
              ? 'interact.hint'
              : tool.type === 'paint'
                ? room
                  ? 'inside.paint'
                  : 'interact.paint'
                : tool.type === 'opening'
                  ? isHinged(tool)
                    ? 'interact.placeDoor'
                    : 'interact.placeOpening'
                  : 'interact.arrange',
          )}
    </Typography>
  )

  return (
    <Box
      sx={{
        display: 'flex',
        flexDirection: 'column',
        flexGrow: 1,
        minHeight: 0,
        // The page never scrolls (the owner's call): everything, the plan
        // gallery included, sits on or over the drawing. `clip`, because a
        // `hidden` box can still be scrolled by focus or a drag selection,
        // which carries every menu off the edge with no way back.
        overflow: 'clip',
      }}
    >
      <Box sx={{ display: 'flex', flexGrow: 1, minHeight: 0 }}>
      <Box ref={canvasRef} sx={{ position: 'relative', flexGrow: 1, minWidth: 0 }}>
      {/* Fixed, like the toolbar (the owner's call), and over the movable
          panels, so neither can be buried under one. */}
      <Paper
        {...FIXED_PANEL}
        elevation={3}
        sx={{
          position: 'absolute',
          top: 12,
          left: 12,
          zIndex: layout ? 5 : 2,
          p: 0.5,
          borderRadius: 2,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'flex-start',
        }}
      >
        <Typography variant="subtitle2" sx={{ px: 0.75, py: 0.25 }}>
          {t('view.title')}
        </Typography>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
          {viewToggle}
          {layout?.customised && (
            <Tooltip title={t('panels.reset')}>
              <IconButton size="small" onClick={layout.reset} aria-label={t('panels.reset')}>
                <RestartAltIcon fontSize="small" />
              </IconButton>
            </Tooltip>
          )}
        </Box>
        {view === 'three' && (
          <>
            {allRooms.length > 0 && (
              <ToggleButtonGroup
                exclusive
                size="small"
                aria-label={t('inside.title')}
                value={room ? 'inside' : 'outside'}
                onChange={(_, next: 'outside' | 'inside' | null) => {
                  if (next === 'outside') goOutside()
                  const first = firstRoom(allRooms)
                  if (next === 'inside' && first) goInside(first)
                }}
                sx={{ my: 0.5, '& .MuiToggleButton-root': { py: 0.5, gap: 0.5 } }}
              >
                <ToggleButton value="outside">
                  <HomeOutlinedIcon sx={{ fontSize: 18 }} />
                  {t('inside.outside')}
                </ToggleButton>
                <ToggleButton value="inside">
                  <WeekendOutlinedIcon sx={{ fontSize: 18 }} />
                  {t('inside.inside')}
                </ToggleButton>
              </ToggleButtonGroup>
            )}
            {room ? (
              <>
                <RoomPicker rooms={allRooms} current={room.key} onPick={goInside} line={!roomy} />
                {takesSets && (
                  <PanelAction
                    icon={<AutoAwesomeMosaicOutlinedIcon sx={{ fontSize: 18 }} />}
                    label={t('sets.title')}
                    onClick={() => {
                      stopEditing()
                      setPiece(null)
                      setDockOpen(true)
                      setEditing(true)
                      setSetsToken((n) => n + 1)
                    }}
                  />
                )}
              </>
            ) : (
            <PanelAction
              icon={<RoofingIcon sx={{ fontSize: 18 }} />}
              label={t('building3d.cutaway')}
              pressed={!building3d.showRoof}
              onClick={() => setBuilding3d((current) => ({ ...current, showRoof: !current.showRoof }))}
            />
            )}
            {/* On a phone the toolbar's own button does, and leaves the house room. */}
            {roomy && (
              <PanelAction
                icon={<CameraswitchIcon sx={{ fontSize: 18 }} />}
                label={t('view.reset')}
                onClick={resetCamera}
              />
            )}
          </>
        )}
        {cramped && floorSwitcher(true)}
      </Paper>

      {view === 'three' ? (
        <>
          <Suspense fallback={null}>
            <Scene3D
              floors={shownFloors}
              options={shownOptions}
              inside={insideView}
              resetToken={resetToken}
              slide={panning}
              shown={shownPiece}
              piece={piece}
              houseToken={fitToken}
              edit={editing ? wallEditing : undefined}
              zoomRef={zoom3dRef}
              onReady={() => setSceneReady(true)}
              // The same three calls the 2D editor uses, so a drag in either
              // view is one undo step and the two stay in step with no extra
              // state between them.
              // With a piece in hand a press sets it down, wherever it is.
              placing={editing && tool.type === 'fixture' ? tool.kind : null}
              onPlace={placeIn3d}
              onFixtureTurn={editing ? turnFixture : undefined}
              onFixtureRemove={editing ? removeFixture : undefined}
              onFixtureDragStart={
                arranging
                  ? (level) => {
                      selectFloor(level)
                      beginNodeDrag()
                    }
                  : undefined
              }
              onFixtureDrag={arranging ? updateFixturePosition : undefined}
              onFixtureDrop={arranging ? finalizeFixtureMove : undefined}
            />
          </Suspense>
          {/* One cover for the whole wait — the chunk download AND the first
              frame. The Suspense fallback alone ended at the download, which
              is why the canvas sat blank afterwards. */}
          {!layout && (
            // Under the view card: the menus take the whole foot of a phone.
            <Box sx={{ position: 'absolute', top: (cramped ? 188 : 166) + (takesSets ? 28 : 0), left: 12, right: 12, pointerEvents: 'none' }}>{!piece && hint3d}</Box>
          )}
          {!sceneReady && <Scene3DLoading state={state} />}
        </>
      ) : (
      <ThemeProvider theme={sheetTheme}>
      <PlanEditor
        state={state}
        underlay={floorBelow}
        title={floorCount > 1 ? t('floors.planOf', { n: activeFloor + 1 }) : undefined}
        upper={activeFloor > 0}
        rooms={rooms}
        exteriorWallIds={exteriorWallIds}
        addWall={addWall}
        beginNodeDrag={beginNodeDrag}
        updateNodePosition={updateNodePosition}
        finalizeNodeMove={finalizeNodeMove}
        onContextMenu={handleContextMenu}
        cancelRef={cancelDrawingRef}
        zoomRef={zoomRef}
        selectedFixtureId={selectedFixtureId}
        onPick={setSelectedFixtureId}
        tool={tool}
        fitToken={fitToken}
        placeOpening={placeOpening}
        placeFixture={placeFixture}
        updateFixturePosition={updateFixturePosition}
        finalizeFixtureMove={finalizeFixtureMove}
        dragWallBy={dragWallBy}
        finalizeWallMove={finalizeWallMove}
        paintWall={paintWall}
        readOnly={!editing}
      />

      {!layout && (
        <Box sx={{ position: 'absolute', bottom: 16, left: 16, maxWidth: '55%', pointerEvents: 'none' }}>
          {hint}
        </Box>
      )}
      </ThemeProvider>
      )}

      {layout && (
        <Box
          {...FIXED_PANEL}
          sx={{
            position: 'absolute',
            top: TOOLBAR.top,
            right: 12,
            zIndex: 5,
          }}
        >
          {toolbar(short)}
        </Box>
      )}
      {layout && (
        <PlanGallery
          grade={grade}
          onSendPhoto={() => setSendingPhoto(true)}
          layout={layout}
          hint={view === 'plan' ? hint : hint3d}
          currentFloors={floors}
          onLoadPlan={handleLoadPlanState}
          onOpenSaved={showHouse}
        />
      )}

      {/* Everything you can pick, in one panel over the bottom-right corner
          of the drawing — the build-mode catalogue the owner asked for. It
          replaces a 232px sidebar and a 288px column that together took
          520px off the width of the house itself. */}
      <CatalogDock
        view={view}
        open={dockOpen}
        onClose={stopEditing}
        editing={editing}
        onFold={() => setDockOpen(false)}
        onCategory={(edits) => {
          stopEditing()
          setDockOpen(true)
          setEditing(edits)
          // An empty sheet has nothing to pick up, only walls to draw.
          if (edits && state.walls.length === 0) setTool(DRAW_TOOL)
        }}
        // On a phone it would stand on the piece being looked at.
        toolbar={!layout && !piece ? toolbar() : null}
        layout={layout}
        tool={tool}
        onSelectWallType={handleSelectWallType}
        onSelectOpening={(next) => pickTool(next ? { type: 'opening', ...next } : SELECT_TOOL)}
        onSelectFixture={pickFixture}
        onSelectPaint={(paint) => pickTool(paint ? { type: 'paint', ...paint } : SELECT_TOOL)}
        onPaintHouse={paintHouse}
        paintToken={paintToken}
        onResetPaint={() => {
          resetWallFinishes()
          setTool(SELECT_TOOL)
        }}
        roomSetsToken={setsToken}
        roomSets={
          view !== 'three' || allRooms.length === 0 ? null : room ? (
            takesSets && (
              <RoomSets
                key={`sets:${room.key}`}
                room={room}
                state={floors[room.level]}
                below={floors[room.level - 1]}
                headroom={roomHeadroom}
                headroomKey={inRoof ? building3d.pitch : ''}
                onPick={(set, pieces) => {
                  const kitchen = floors[room.level].fixtures.some(
                    (f) => f.kind === 'kitchen' && pointInPolygon(f, room.room.polygon),
                  )
                  setTool(SELECT_TOOL)
                  furnishRoom(room.level, room.room, pieces, set && nameFor(set, room.name, kitchen))
                  // On a phone the menu stands on the room it has just changed.
                  if (!roomy) setDockOpen(false)
                }}
                onUndo={canUndo ? undo : undefined}
              />
            )
          ) : (
            <Button
              size="small"
              variant="outlined"
              startIcon={<AutoAwesomeMosaicOutlinedIcon />}
              onClick={() => {
                const first = firstRoom(allRooms)
                if (first) goInside(first)
              }}
              sx={{ alignSelf: 'flex-start' }}
            >
              {t('sets.enter')}
            </Button>
          )
        }
        room={
          view === 'three' && room
            ? {
                key: room.key,
                place: room.place,
                color: roomColour(
                  floors[room.level],
                  room.room.nodeIds,
                  floorPlans[room.level].exteriorWallIds,
                  building3d.insideColor,
                ),
                onPaint: (hex) => {
                  selectFloor(room.level)
                  paintRoom(room.room.nodeIds, hex, building3d.insideColor)
                },
              }
            : null
        }
        options={building3d}
        onOptionsChange={(next) => {
          // A change to the roof is made to be seen.
          const roof = (['roof', 'pitch', 'eaves', 'roofMaterial', 'roofColor'] as const).some(
            (key) => next[key] !== building3d[key],
          )
          if (room && roof) goOutside()
          setBuilding3d((current) => ({ ...next, showRoof: current.showRoof }))
        }}
        summary={
          <HousePrice
            // Another house starts from its price.
            key={fitToken}
            estimate={estimate}
            tiles={tiles}
            wishes={wishes}
            onWish={setWishes}
            onLook={lookAt}
            onSubmit={() => requireAuth(() => setFormOpen(true))}
            details={
              <>
                <AreaSummary
                  bare
                  area={roomArea}
                  floorAreas={floorAreas}
                  activeFloor={activeFloor}
                  roomCount={rooms.length}
                  wallCount={state.walls.length}
                />
                <EstimatePanel
                  bare
                  grade={grade}
                  onGradeChange={setGrade}
                  estimate={estimate}
                  usingPlaceholderRates={usingPlaceholderRates}
                />
              </>
            }
          />
        }
        loftable={takesLoft(floorPlans)}
      />
      </Box>
      </Box>

      {!layout && (
        <PlanGallery grade={grade} onSendPhoto={() => setSendingPhoto(true)} currentFloors={floors} onLoadPlan={handleLoadPlanState} onOpenSaved={showHouse} />
      )}

      {planFiles.element}

      <CanvasContextMenu
        target={contextTarget}
        onClose={() => setContextTarget(null)}
        onDeleteOpening={removeOpening}
        onDeleteFixture={(id) => {
          removeFixture(id)
          setSelectedFixtureId((current) => (current === id ? null : current))
        }}
        onRotateFixture={turnFixture}
        onRenameRoom={() => setRenaming(true)}
        onDeleteWall={removeWall}
        onDeleteNode={removeNode}
        onCopyWall={copyWall}
        onUndo={undo}
        onRedo={redo}
        onClearAll={clearAll}
        canUndo={canUndo}
        canRedo={canRedo}
        hasGeometry={state.walls.length > 0}
      />

      <PlanNameDialog
        open={naming}
        initialName={planName || t('plans.defaultName')}
        onClose={() => setNaming(false)}
        onSave={(name) => void handleSave(name)}
      />

      <RoomNameDialog
        open={renaming}
        initialName={
          contextTarget?.roomLabelName.startsWith('rooms.')
            ? t(contextTarget.roomLabelName)
            : (contextTarget?.roomLabelName ?? '')
        }
        onClose={() => setRenaming(false)}
        onSave={(name) => {
          if (!contextTarget) return
          nameRoom(contextTarget.point, name, contextTarget.roomLabelId ?? undefined)
        }}
      />

      <HouseRequestDialog open={sendingPhoto} onClose={() => setSendingPhoto(false)} />

      <LeadFormDialog
        open={formOpen}
        onClose={() => setFormOpen(false)}
        onSubmit={handleSubmit}
        hasEstimate={estimate !== null}
      />

      <Snackbar open={noRoom} autoHideDuration={4000} onClose={() => setNoRoom(false)}>
        <Alert severity="info" onClose={() => setNoRoom(false)}>
          {t('interact.noRoom')}
        </Alert>
      </Snackbar>

      <Snackbar open={sent} autoHideDuration={5000} onClose={() => setSent(false)}>
        <Alert severity="success" onClose={() => setSent(false)}>
          {t('lead.success')}
        </Alert>
      </Snackbar>

      <Snackbar
        open={saveState === 'saved' || saveState === 'failed'}
        autoHideDuration={4000}
        onClose={() => setSaveState('idle')}
      >
        <Alert
          severity={saveState === 'failed' ? 'error' : 'success'}
          onClose={() => setSaveState('idle')}
        >
          {t(saveState === 'failed' ? 'plans.saveFailed' : 'plans.saved')}
        </Alert>
      </Snackbar>

      {/* A link to a plan this browser has never seen. Said out loud, or an
          empty sheet reads as "the plan was lost". */}
      <Snackbar open={planMissing} autoHideDuration={8000} onClose={() => setPlanMissing(false)}>
        <Alert severity="warning" onClose={() => setPlanMissing(false)}>
          {t('plans.notFound')}
        </Alert>
      </Snackbar>
    </Box>
  )
}

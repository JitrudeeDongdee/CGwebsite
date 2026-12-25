import { useCallback, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import ButtonBase from '@mui/material/ButtonBase'
import FormControlLabel from '@mui/material/FormControlLabel'
import Paper from '@mui/material/Paper'
import Stack from '@mui/material/Stack'
import Switch from '@mui/material/Switch'
import Tooltip from '@mui/material/Tooltip'
import Typography from '@mui/material/Typography'
import StraightenIcon from '@mui/icons-material/Straighten'
import SensorDoorIcon from '@mui/icons-material/SensorDoor'
import YardIcon from '@mui/icons-material/Yard'
import ChairIcon from '@mui/icons-material/Chair'
import VillaIcon from '@mui/icons-material/Villa'
import RoofingIcon from '@mui/icons-material/Roofing'
import FormatPaintIcon from '@mui/icons-material/FormatPaint'
import StairsIcon from '@mui/icons-material/Stairs'
import CalculateIcon from '@mui/icons-material/Calculate'
import BrushIcon from '@mui/icons-material/Brush'
import OpenInFullIcon from '@mui/icons-material/OpenInFull'
import CloseFullscreenIcon from '@mui/icons-material/CloseFullscreen'

import { WALL_TYPES } from '../drawing/wallTypes'
import { FloatingPanel } from './FloatingPanel'
import { RailButton } from './RailButton'
import { TOOLBAR } from './toolbarSpace'
import type { FloatingLayout } from './useFloatingLayout'
import { OPENING_PRESETS } from '../drawing/openings'
import { FIXTURE_CATALOG, type FixtureSpec } from '../drawing/fixtures'
import { HOUSE_STYLES } from '../drawing/houseStyle'
import {
  EAVES_DEPTHS,
  ROOF_PITCHES,
  ROOF_SHAPES,
  type EavesDepth,
  type RoofPitch,
} from '../drawing/roof'
import {
  FRAME_MATERIALS,
  FRAME_SURFACE,
  ROOF_COLORS,
  ROOF_FINISH,
  ROOF_MATERIALS,
  WALL_COLORS,
  WALL_FINISH,
  WALL_MATERIALS,
  type ColorOption,
  type WallMaterial,
} from '../drawing/materials'
import type { FixtureKind, OpeningKind, WallFinish } from '../drawing/types'
import type { ToolMode } from '../drawing/tools'
import type { Building3DOptions, WallLook } from '../scene3d/Scene3D'
import type { MaterialGrade, PriceEstimate } from '../pricing/types'
import { FixturePreview, OpeningPreview, WallTypePreview } from './ItemPreview'
import { MaterialPreview } from './MaterialPreview'
import { PieceMenu } from './PieceMenu'
import type { Place } from './pieceSearch'
import { RoofShapePreview } from './RoofPreview'
import { DockSection, Swatch, SwatchGrid, SWATCH_SMALL } from './Swatch'
import { AreaSummary } from './AreaSummary'
import { EstimatePanel } from './EstimatePanel'

/**
 * The catalogue dock.
 *
 * Everything you can pick now lives in ONE panel pinned to the bottom-right
 * corner, the way a build-mode catalogue does (the owner named The Sims 4).
 * What it replaces: a 232px tool sidebar on the left and a 288px info column
 * on the right, which between them took 520px off a fixed-height layout and
 * squeezed the house — the thing the customer came to look at — into whatever
 * was left. Now the drawing runs the full width and the catalogue sits over
 * one corner of it, so nothing of the plan is permanently hidden.
 *
 * A rail of category icons, then that category's tiles. Pressing the open
 * category collapses the dock back to the rail, so the house can always be
 * cleared in one click without losing the way back.
 */

type TabId =
  | 'walls'
  | 'openings'
  | 'furniture'
  | 'garden'
  | 'stairs'
  | 'paint'
  | 'style'
  | 'roof'
  | 'surfaces'
  | 'summary'

interface Tab {
  id: TabId
  labelKey: string
  Icon: typeof StraightenIcon
}

const PLAN_TABS: Tab[] = [
  { id: 'walls', labelKey: 'dock.walls', Icon: StraightenIcon },
  { id: 'openings', labelKey: 'dock.openings', Icon: SensorDoorIcon },
  { id: 'stairs', labelKey: 'dock.stairs', Icon: StairsIcon },
  { id: 'furniture', labelKey: 'dock.furniture', Icon: ChairIcon },
  { id: 'garden', labelKey: 'dock.garden', Icon: YardIcon },
  { id: 'paint', labelKey: 'dock.paint', Icon: BrushIcon },
  { id: 'summary', labelKey: 'dock.summary', Icon: CalculateIcon },
]

const THREE_TABS: Tab[] = [
  { id: 'style', labelKey: 'dock.style', Icon: VillaIcon },
  { id: 'furniture', labelKey: 'dock.furniture', Icon: ChairIcon },
  { id: 'garden', labelKey: 'dock.garden', Icon: YardIcon },
  { id: 'stairs', labelKey: 'dock.stairs', Icon: StairsIcon },
  { id: 'roof', labelKey: 'dock.roof', Icon: RoofingIcon },
  { id: 'surfaces', labelKey: 'dock.surfaces', Icon: FormatPaintIcon },
  { id: 'openings', labelKey: 'dock.openings', Icon: SensorDoorIcon },
  { id: 'summary', labelKey: 'dock.summary', Icon: CalculateIcon },
]

const BIG_KEY = 'cg:designer-dock-big'

/** Reads a remembered choice; blocked site data throws, so every read is wrapped. */
function remembered(key: string, fallback: boolean) {
  try {
    const saved = localStorage.getItem(key)
    if (saved === 'yes') return true
    if (saved === 'no') return false
  } catch {
    /* fall through to the default */
  }
  return fallback
}

function remember(key: string, value: boolean) {
  try {
    localStorage.setItem(key, value ? 'yes' : 'no')
  } catch {
    /* the choice just will not survive a reload */
  }
}

export interface OpeningTool {
  kind: OpeningKind
  width: number
  /**
   * The preset's own flags, carried through. They were being DROPPED here,
   * so a full-height window placed from the palette came out as an ordinary
   * one — only templates, which bypass the palette, ever got it right.
   */
  tall?: boolean
  sliding?: boolean
  fullWall?: boolean
  open?: boolean
  garage?: boolean
  height?: number
  labelKey?: string
}

interface CatalogDockProps {
  /** The top storey would fit inside the roof. */
  loftable: boolean
  /** The canvas toolbar, laid out against the dock's left edge. */
  toolbar?: ReactNode
  /** Set when there is room for the dock to be a movable panel of its own. */
  layout?: FloatingLayout
  view: 'plan' | 'three'
  /** Whether a category is showing. The page owns it: just looking shuts it. */
  open: boolean
  onClose: () => void
  /** Shut, but still decorating: a phone folds the menu to show the plan. */
  editing: boolean
  onFold: () => void
  /** A category was opened. `edits` is false for the price, which only informs. */
  onCategory: (edits: boolean) => void
  /** 2D: what is armed right now. */
  tool: ToolMode
  onSelectWallType: (id: string) => void
  onSelectOpening: (tool: OpeningTool | null) => void
  onSelectFixture: (kind: FixtureKind | null) => void
  /** Arms the brush with a finish, or disarms it with null. */
  onSelectPaint: (paint: { finish: WallFinish; face: 'outside' | 'inside' } | null) => void
  onResetPaint: () => void
  /** Repaints one side of the whole house, over anything painted wall by wall. */
  onPaintHouse: (face: 'outside' | 'inside', patch: Partial<WallLook>) => void
  /** Changes when a wall was pressed to be painted: shows the colours for one wall. */
  paintToken: number
  /** 3D: the room being looked into, which the menus then start from. */
  room?: { key: string; place: Place | null; color: string | null; onPaint: (hex: string) => void } | null
  /** 3D: the house's finishes. */
  options: Building3DOptions
  onOptionsChange: (options: Building3DOptions) => void
  /** Summary tab. */
  area: number | null
  floorAreas: (number | null)[]
  activeFloor: number
  roomCount: number
  wallCount: number
  grade: MaterialGrade
  onGradeChange: (grade: MaterialGrade) => void
  estimate: PriceEstimate | null
  onSubmitLead: () => void
  usingPlaceholderRates: boolean
}

/** The colour variants of whatever material is selected above them. */
function ColorRow({
  label,
  value,
  colors,
  onChange,
}: {
  label: string
  value: string
  colors: readonly ColorOption[]
  onChange: (hex: string) => void
}) {
  const { t } = useTranslation()

  return (
    <DockSection label={label}>
      <SwatchGrid>
        {colors.map((option) => (
          <Swatch
            key={option.id}
            size={SWATCH_SMALL}
            label={t(`building3d.color.${option.id}`)}
            color={option.hex}
            selected={value.toLowerCase() === option.hex.toLowerCase()}
            onClick={() => onChange(option.hex)}
          />
        ))}
      </SwatchGrid>
    </DockSection>
  )
}

/** A row of word-only choices (pitch, eaves, storeys) kept visually quiet. */
function PillRow<T extends string | number>({
  label,
  value,
  values,
  render,
  onChange,
}: {
  label: string
  value: T
  values: readonly T[]
  render: (item: T) => string
  onChange: (next: T) => void
}) {
  return (
    <DockSection label={label}>
      <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5 }}>
        {values.map((item) => {
          const selected = item === value
          return (
            <ButtonBase
              key={String(item)}
              onClick={() => onChange(item)}
              aria-pressed={selected}
              sx={{
                px: 1.25,
                py: 0.5,
                borderRadius: 1.5,
                fontFamily: 'inherit',
                fontSize: 12,
                border: 1,
                borderColor: selected ? 'primary.main' : 'divider',
                bgcolor: selected ? 'action.selected' : 'transparent',
                color: selected ? 'primary.main' : 'text.primary',
                fontWeight: selected ? 600 : 400,
              }}
            >
              {render(item)}
            </ButtonBase>
          )
        })}
      </Box>
    </DockSection>
  )
}

export function CatalogDock({
  toolbar,
  layout,
  view,
  open,
  onClose,
  editing,
  onFold,
  onCategory,
  tool,
  onSelectWallType,
  onSelectOpening,
  onSelectFixture,
  onSelectPaint,
  onResetPaint,
  onPaintHouse,
  paintToken,
  room,
  options,
  onOptionsChange,
  area,
  floorAreas,
  activeFloor,
  roomCount,
  wallCount,
  grade,
  onGradeChange,
  estimate,
  onSubmitLead,
  usingPlaceholderRates,
  loftable,
}: CatalogDockProps) {
  const { t } = useTranslation()
  const [tab, setTab] = useState<TabId>('walls')
  const [paintFace, setPaintFace] = useState<'outside' | 'inside'>('outside')
  const [pickedMaterial, setPaintMaterial] = useState<WallMaterial | null>(null)
  // A colour alone keeps the wall the material it already is.
  const paintMaterial = pickedMaterial ?? options.wall
  /** 3D: whether a colour goes on the whole house or on the wall pressed. */
  const [scope, setScope] = useState<'house' | 'room' | 'wall'>('house')
  const [asked, setAsked] = useState(paintToken)
  if (asked !== paintToken) {
    setAsked(paintToken)
    setTab('surfaces')
    setScope('wall')
  }
  const [wasIn, setWasIn] = useState(room?.key)
  if (wasIn !== room?.key) {
    setWasIn(room?.key)
    if (room) {
      setScope('room')
      // Somebody already busy in a menu keeps it.
      if (!open) setTab('furniture')
    } else if (scope === 'room') setScope('house')
  }
  /** Expanded: a full-height column down the side instead of a corner box. */
  const [big, setBigState] = useState<boolean>(() => remembered(BIG_KEY, false))

  const setBig = useCallback((next: boolean) => {
    setBigState(next)
    remember(BIG_KEY, next)
  }, [])

  const tabs = view === 'three' ? THREE_TABS : PLAN_TABS
  // The tab sets differ by view, so the remembered tab may not exist in the
  // one now on screen — fall back rather than render an empty panel.
  const active = tabs.some((item) => item.id === tab) ? tab : tabs[0].id

  const set = (patch: Partial<Building3DOptions>) => onOptionsChange({ ...options, ...patch })

  const activeOpeningLabel = tool.type === 'opening' ? tool.labelKey : null
  const activeOpening = tool.type === 'opening'
  const activeFixture = tool.type === 'fixture' ? tool.kind : null
  const activeWallTypeId = tool.type === 'draw' ? tool.wallTypeId : null

  const side = open && big

  const fixtureSwatch = (spec: FixtureSpec) => (
    <Swatch
      key={spec.kind}
      label={t(spec.labelKey)}
      caption={t(spec.labelKey)}
      hint={`${spec.width}×${spec.depth} m`}
      selected={activeFixture === spec.kind}
      onClick={() => onSelectFixture(activeFixture === spec.kind ? null : spec.kind)}
    >
      <FixturePreview kind={spec.kind} />
    </Swatch>
  )

  // In 3D the wall pressed says which side is meant.
  const brushFace = view === 'three' ? 'outside' : paintFace
  const brush = (
    <>
      {brushFace === 'outside' && (
        <DockSection label={t('building3d.wallMaterial')}>
          <SwatchGrid>
            {WALL_MATERIALS.map((material) => (
              <Swatch
                key={material}
                label={t(`building3d.wallMat.${material}`)}
                caption={t(`building3d.wallMat.${material}`)}
                selected={tool.type === 'paint' && paintMaterial === material}
                onClick={() => {
                  setPaintMaterial(material)
                  // Picking the finish is enough: it comes in its own colour.
                  onSelectPaint({
                    face: brushFace,
                    finish: { material, color: WALL_FINISH[material].defaultColor },
                  })
                }}
              >
                <MaterialPreview
                  pattern={WALL_FINISH[material].pattern}
                  color={WALL_FINISH[material].defaultColor}
                />
              </Swatch>
            ))}
          </SwatchGrid>
        </DockSection>
      )}

      <DockSection label={t('paint.pickColor')}>
        <SwatchGrid>
          {WALL_COLORS.map((option) => {
            const armed =
              tool.type === 'paint' &&
              tool.face === brushFace &&
              tool.finish.color?.toLowerCase() === option.hex.toLowerCase()
            return (
              <Swatch
                key={option.id}
                size={SWATCH_SMALL}
                label={t(`building3d.color.${option.id}`)}
                color={option.hex}
                selected={armed}
                onClick={() =>
                  onSelectPaint(
                    armed
                      ? null
                      : {
                          face: brushFace,
                          finish: {
                            color: option.hex,
                            material: brushFace === 'outside' ? paintMaterial : undefined,
                          },
                        },
                  )
                }
              />
            )
          })}
        </SwatchGrid>
      </DockSection>
    </>
  )

  const openTab = (id: typeof active) => {
    setTab(id)
    onCategory(id !== 'summary')
  }

  const controls = (
    <>
      <Tooltip title={t(big ? 'dock.shrink' : 'dock.expand')}>
        <ButtonBase
          onClick={() => {
              setBig(!big)
              // Both sizes have a place of their own.
              layout?.place('dock', null)
            }}
          aria-label={t(big ? 'dock.shrink' : 'dock.expand')}
          sx={{
            borderRadius: '50%',
            p: 0.5,
            color: 'text.secondary',
            display: { xs: 'none', sm: 'inline-flex' },
          }}
        >
          {big ? (
            <CloseFullscreenIcon sx={{ fontSize: 16 }} />
          ) : (
            <OpenInFullIcon sx={{ fontSize: 16 }} />
          )}
        </ButtonBase>
      </Tooltip>
      {/* In words: shutting the menu is also what stops the editing. */}
      <Button size="small" onClick={onClose} sx={{ minWidth: 0, px: 1, py: 0.25 }}>
        {t(active === 'summary' ? 'dock.close' : 'dock.done')}
      </Button>
    </>
  )

  /** The menu's own name. An open dock with no room for a line of it says it inline. */
  const heading = (
    <Stack
      direction="row"
      sx={{
        flexShrink: 0,
        alignItems: 'center',
        justifyContent: open ? 'flex-start' : 'center',
        px: open ? 1.5 : 0.5,
        py: 0.5,
        ...(!layout && { '@media (max-height: 440px)': { display: 'none' } }),
      }}
    >
      {open ? (
        <>
          <Typography variant="subtitle2" noWrap sx={{ flexGrow: 1 }}>
            {t('dock.title')}
          </Typography>
          {controls}
        </>
      ) : (
        <ButtonBase
          onClick={() => (editing ? onClose() : openTab(active === 'summary' ? tabs[0].id : active))}
          sx={{ borderRadius: 1, px: 0.75, py: 0.25, '&:hover': { bgcolor: 'action.hover' } }}
        >
          <Typography variant="subtitle2" noWrap>
            {t('dock.title')}
            {editing && (
              <Box component="span" sx={{ color: 'primary.main' }}>{` · ${t('dock.done')}`}</Box>
            )}
          </Typography>
        </ButtonBase>
      )}
    </Stack>
  )

  const dock = (
    <Paper
      elevation={layout ? 0 : 8}
      sx={{
        display: 'flex',
        flexDirection: { xs: 'column-reverse', sm: open || layout ? 'row' : 'column-reverse' },
        // Must shrink inside a movable panel, or the categories run past its
        // edge and are cut off instead of scrolling.
        flexShrink: layout ? 1 : 0,
        overflow: 'hidden',
        width: { xs: '100%', sm: 'auto' },
        borderRadius: 2,
        ...(layout && { minHeight: 0, borderRadius: 0, '[data-sized=true] &': { flexGrow: 1 } }),
        ...(layout && side && { flexGrow: 1 }),
        ...(!layout && side && {
          alignSelf: 'stretch',
          width: { xs: '100%', sm: '33.333%' },
          minWidth: { sm: 360 },
          // On a phone it takes the height the toolbar leaves.
          flex: { xs: '1 1 0', sm: '0 0 auto' },
          minHeight: 0,
          borderRadius: 0,
          borderLeft: { sm: 1 },
          borderColor: 'divider',
        }),
      }}
    >
      {/* The category rail: a column beside the panel on a desktop, a bar
          under it on a phone, where a vertical rail would eat the width. */}
      <Stack
        direction={{ xs: 'row', sm: 'column' }}
        sx={{
          flexShrink: 0,
          bgcolor: 'action.hover',
          borderRight: { sm: 1 },
          borderTop: { xs: 1, sm: 0 },
          borderColor: { xs: 'divider', sm: 'divider' },
          p: 0.5,
          gap: 0.25,
          overflowY: { sm: 'auto' },
        }}
      >
        {tabs.map(({ id, labelKey, Icon }) => (
          <RailButton
            key={id}
            label={t(labelKey)}
            Icon={Icon}
            tight={tabs.length > 7}
            selected={open && id === active}
            onClick={() => {
              // Pressing the open category puts the house back in full
              // view; pressing any other one switches to it.
              // There is no room beside the menu on a phone, so there it folds.
              if (open && id === active) (layout || !editing ? onClose : onFold)()
              else openTab(id)
            }}
          />
        ))}
      </Stack>
      {!layout && !open && heading}

      {open && (
        <Box
          key={active} // a new category starts at its top
          sx={{
            width: big ? 'auto' : { xs: 'auto', sm: 312 },
            flexGrow: big ? 1 : 0,
            // On a small phone, leave room above for the toolbar and the
            // storey buttons.
            maxHeight: big || layout
              ? 'none'
              : { xs: 'min(40vh, calc(100vh - 440px))', sm: 'min(56vh, 430px)' },
            overflowY: 'auto',
            p: 1.5,
            '[data-sized=true] &': { width: 'auto', minWidth: 0, flexGrow: 1 },
          }}
        >
          <Stack direction="row" sx={{ alignItems: 'center', mb: 1 }}>
            <Typography variant="subtitle2" sx={{ flexGrow: 1 }}>
              {!layout && `${t('dock.title')} · `}
              {t(tabs.find((item) => item.id === active)!.labelKey)}
            </Typography>
            {!layout && controls}
          </Stack>

          <Stack spacing={2}>
            {active === 'walls' && (
              <DockSection label={t('wallTypes.title')} hint={t('wallTypes.hint')}>
                <SwatchGrid>
                  {WALL_TYPES.map((wallType) => (
                    <Swatch
                      key={wallType.id}
                      label={t(wallType.labelKey)}
                      caption={t(wallType.labelKey)}
                      hint={
                        wallType.thickness
                          ? `${(wallType.thickness * 100).toFixed(0)} cm`
                          : t('wallTypes.autoHint')
                      }
                      selected={activeWallTypeId === wallType.id}
                      onClick={() => onSelectWallType(wallType.id)}
                    >
                      <Box sx={{ transform: 'scale(1.4)' }}>
                        <WallTypePreview thickness={wallType.thickness} />
                      </Box>
                    </Swatch>
                  ))}
                </SwatchGrid>
              </DockSection>
            )}

            {active === 'openings' && (
              <DockSection
                label={t('openings.title')}
                hint={t(
                  view === 'three'
                    ? 'openings.hint3d'
                    : activeOpening
                      ? 'openings.placeHint'
                      : 'openings.hint',
                )}
              >
                <SwatchGrid>
                  {OPENING_PRESETS.map((preset) => {
                    // Keyed on the label, not kind+width: two presets can
                    // share both and differ only by a flag.
                    const selected = activeOpeningLabel === preset.labelKey
                    return (
                      <Swatch
                        key={preset.labelKey}
                        label={t(preset.labelKey)}
                        caption={t(preset.labelKey)}
                        selected={selected}
                        onClick={() =>
                          onSelectOpening(
                            selected
                              ? null
                              : {
                                  kind: preset.kind,
                                  width: preset.width,
                                  tall: preset.tall,
                                  sliding: preset.sliding,
                                  fullWall: preset.fullWall,
                                  open: preset.open,
                                  garage: preset.garage,
                                  height: preset.height,
                                  labelKey: preset.labelKey,
                                },
                          )
                        }
                      >
                        <Box sx={{ transform: 'scale(1.4)' }}>
                          <OpeningPreview kind={preset.kind} width={preset.width} />
                        </Box>
                      </Swatch>
                    )
                  })}
                </SwatchGrid>
              </DockSection>
            )}

            {active === 'stairs' && (
              <DockSection label={t('stairs.title')} hint={t('stairs.hint')}>
                <SwatchGrid>
                  {FIXTURE_CATALOG.filter((spec) => spec.group === 'stairs' && !spec.retired).map(fixtureSwatch)}
                </SwatchGrid>
              </DockSection>
            )}

            {(active === 'furniture' || active === 'garden') && (
              <PieceMenu
                key={active === 'garden' ? 'garden' : (room?.key ?? 'house')}
                garden={active === 'garden'}
                start={active === 'garden' ? null : room?.place}
                swatch={fixtureSwatch}
              />
            )}

            {active === 'paint' && (
              <>
                <Typography variant="caption" color="text.secondary">
                  {t('paint.hint')}
                </Typography>

                {/* Which face the brush writes. Inside and outside are kept
                    apart because they always are: a brick elevation does not
                    mean a brick living room. */}
                <PillRow
                  label={t('paint.face')}
                  value={paintFace}
                  values={['outside', 'inside'] as const}
                  render={(item) => t(`paint.${item}`)}
                  onChange={setPaintFace}
                />

                {brush}

                {tool.type === 'paint' && (
                  <Typography variant="caption" color="primary" sx={{ fontWeight: 600 }}>
                    {t('paint.armed')}
                  </Typography>
                )}

                <Button size="small" variant="outlined" onClick={onResetPaint}>
                  {t('paint.reset')}
                </Button>
              </>
            )}

            {active === 'style' && (
              <>
                <DockSection label={t('building3d.style')}>
                  <SwatchGrid>
                    {HOUSE_STYLES.map((style) => (
                      <Swatch
                        key={style.id}
                        label={t(style.labelKey)}
                        caption={t(style.labelKey)}
                        // A style is a jump, not a toggle: every control below
                        // stays live afterwards, so none of them is "the"
                        // current style and nothing here reads as selected.
                        selected={false}
                        onClick={() => set(style.finish)}
                        color={style.finish.wallColor}
                      >
                        <MaterialPreview
                          pattern={WALL_FINISH[style.finish.wall ?? options.wall].pattern}
                          color={style.finish.wallColor ?? options.wallColor}
                        />
                      </Swatch>
                    ))}
                  </SwatchGrid>
                </DockSection>

                <PillRow
                  label={t('building3d.raise')}
                  value={options.raise}
                  values={['none', 'low', 'high'] as const}
                  render={(item) => t(`building3d.raiseOpt.${item}`)}
                  onChange={(raise) => set({ raise })}
                />
                <PillRow
                  label={t('building3d.yard')}
                  value={options.yard ?? 'gravel'}
                  values={['gravel', 'lawn'] as const}
                  render={(item) => t(`building3d.yards.${item}`)}
                  onChange={(yard) => set({ yard })}
                />

                <Stack>
                  <FormControlLabel
                    control={
                      <Switch
                        size="small"
                        checked={options.furniture}
                        onChange={(event) => set({ furniture: event.target.checked })}
                      />
                    }
                    label={<Typography variant="body2">{t('building3d.furniture')}</Typography>}
                    sx={{ mr: 0 }}
                  />
                  <FormControlLabel
                    control={
                      <Switch
                        size="small"
                        checked={options.scenery}
                        onChange={(event) => set({ scenery: event.target.checked })}
                      />
                    }
                    label={<Typography variant="body2">{t('building3d.scenery')}</Typography>}
                    sx={{ mr: 0 }}
                  />
                  {(
                    [
                      ['curtains', 'building3d.curtains'],
                      ['wallLights', 'building3d.wallLights'],
                      ['fence', 'building3d.fence'],
                    ] as const
                  ).map(([key, labelKey]) => (
                    <FormControlLabel
                      key={key}
                      control={
                        <Switch
                          size="small"
                          checked={options[key]}
                          onChange={(event) => set({ [key]: event.target.checked })}
                        />
                      }
                      label={<Typography variant="body2">{t(labelKey)}</Typography>}
                      sx={{ mr: 0 }}
                    />
                  ))}
                </Stack>
              </>
            )}

            {active === 'roof' && (
              <>
                <DockSection label={t('building3d.roofShape')}>
                  <SwatchGrid>
                    {ROOF_SHAPES.filter((shape) => shape !== 'loft' || loftable || options.roof === 'loft').map((shape) => (
                      <Swatch
                        key={shape}
                        label={t(`building3d.roof.${shape}`)}
                        caption={t(`building3d.roof.${shape}`)}
                        selected={options.roof === shape}
                        onClick={() => set(shape === 'loft' ? { roof: shape, pitch: 'alpine' } : { roof: shape })}
                      >
                        <RoofShapePreview shape={shape} />
                      </Swatch>
                    ))}
                  </SwatchGrid>
                </DockSection>

                {options.roof !== 'flat' && (
                  <PillRow<RoofPitch>
                    label={t('building3d.pitch')}
                    value={options.pitch}
                    // A low one leaves no room to stand in under it.
                    values={options.roof === 'loft' ? ROOF_PITCHES.filter((p) => p === 'steep' || p === 'alpine') : ROOF_PITCHES}
                    render={(item) => t(`building3d.pitches.${item}`)}
                    onChange={(pitch) => set({ pitch })}
                  />
                )}

                <PillRow<EavesDepth>
                  label={t('building3d.eaves')}
                  value={options.eaves}
                  values={EAVES_DEPTHS}
                  render={(item) => t(`building3d.eavesOpt.${item}`)}
                  onChange={(eaves) => set({ eaves })}
                />

                <DockSection label={t('building3d.roofMaterial')}>
                  <SwatchGrid>
                    {ROOF_MATERIALS.map((material) => (
                      <Swatch
                        key={material}
                        label={t(`building3d.roofMat.${material}`)}
                        caption={t(`building3d.roofMat.${material}`)}
                        selected={options.roofMaterial === material}
                        onClick={() =>
                          set({
                            roofMaterial: material,
                            // The colour this finish usually comes in; the row
                            // below can still override it.
                            roofColor: ROOF_FINISH[material].defaultColor,
                          })
                        }
                      >
                        <MaterialPreview
                          pattern={ROOF_FINISH[material].pattern}
                          color={
                            options.roofMaterial === material
                              ? options.roofColor
                              : ROOF_FINISH[material].defaultColor
                          }
                        />
                      </Swatch>
                    ))}
                  </SwatchGrid>
                </DockSection>

                <ColorRow
                  label={t('building3d.roofColor')}
                  value={options.roofColor}
                  colors={ROOF_COLORS}
                  onChange={(roofColor) => set({ roofColor })}
                />
              </>
            )}

            {active === 'surfaces' && (
              <>
                <PillRow
                  label={t('paint.scope')}
                  value={scope}
                  values={room ? (['room', 'wall', 'house'] as const) : (['house', 'wall'] as const)}
                  render={(item) => t(`paint.${item}`)}
                  onChange={(next) => {
                    setScope(next)
                    if (tool.type === 'paint') onSelectPaint(null)
                  }}
                />

                {scope === 'room' && room && (
                  <ColorRow
                    label={t('paint.roomColor')}
                    value={room.color ?? ''}
                    colors={WALL_COLORS}
                    onChange={room.onPaint}
                  />
                )}

                {scope === 'wall' && (
                  <>
                    <Typography variant="caption" color={tool.type === 'paint' ? 'primary' : 'text.secondary'}>
                      {t(tool.type === 'paint' ? 'paint.armed3d' : 'paint.hint3d')}
                    </Typography>
                    {brush}
                    <Button size="small" variant="outlined" onClick={onResetPaint}>
                      {t('paint.reset')}
                    </Button>
                  </>
                )}

                {scope === 'house' && (
                <>
                <DockSection label={t('building3d.wallMaterial')}>
                  <SwatchGrid>
                    {WALL_MATERIALS.map((material) => (
                      <Swatch
                        key={material}
                        label={t(`building3d.wallMat.${material}`)}
                        caption={t(`building3d.wallMat.${material}`)}
                        selected={options.wall === material}
                        onClick={() =>
                          onPaintHouse('outside', {
                            wall: material,
                            wallColor: WALL_FINISH[material].defaultColor,
                          })
                        }
                      >
                        <MaterialPreview
                          pattern={WALL_FINISH[material].pattern}
                          color={
                            options.wall === material
                              ? options.wallColor
                              : WALL_FINISH[material].defaultColor
                          }
                        />
                      </Swatch>
                    ))}
                  </SwatchGrid>
                </DockSection>

                <ColorRow
                  label={t('paint.outsideColor')}
                  value={options.wallColor}
                  colors={WALL_COLORS}
                  onChange={(wallColor) => onPaintHouse('outside', { wallColor })}
                />

                <ColorRow
                  label={t('paint.insideColor')}
                  value={options.insideColor}
                  colors={WALL_COLORS}
                  onChange={(insideColor) => onPaintHouse('inside', { insideColor })}
                />

                <DockSection label={t('building3d.frameMaterial')}>
                  <SwatchGrid>
                    {FRAME_MATERIALS.map((material) => (
                      <Swatch
                        key={material}
                        label={t(`building3d.frameMat.${material}`)}
                        caption={t(`building3d.frameMat.${material}`)}
                        selected={options.frame === material}
                        onClick={() => set({ frame: material })}
                        // A frame finish is a colour, so the tile is that
                        // colour — no pattern to draw.
                        color={FRAME_SURFACE[material].color}
                      />
                    ))}
                  </SwatchGrid>
                </DockSection>

                </>
                )}

                <Typography variant="caption" color="text.secondary">
                  {t('building3d.note')}
                </Typography>
              </>
            )}

            {active === 'summary' && (
              <>
                <AreaSummary
                  bare
                  area={area}
                  floorAreas={floorAreas}
                  activeFloor={activeFloor}
                  roomCount={roomCount}
                  wallCount={wallCount}
                />
                <EstimatePanel
                  bare
                  grade={grade}
                  onGradeChange={onGradeChange}
                  estimate={estimate}
                  onSubmit={onSubmitLead}
                  usingPlaceholderRates={usingPlaceholderRates}
                />
              </>
            )}
          </Stack>
        </Box>
      )}
    </Paper>
  )

  if (layout) {
    return (
      <FloatingPanel
        id="dock"
        layout={layout}
        min={{ w: 240, h: 180 }}
        collapsed={!open}
        defaults={
          // Expanded, a column down the right-hand side, a third of the width:
          // the customer asked for a bigger catalogue "ข้างๆ", beside the
          // house, not on it. Otherwise a box in the corner, short enough to
          // leave the toolbar above it.
          side
            ? {
                top: 0,
                // Beside the toolbar where that stands, under it where it lies.
                right: TOOLBAR.beside,
                bottom: 0,
                width: '33.333%',
                minWidth: 360,
                [`@media ${TOOLBAR.short}`]: { top: TOOLBAR.under, right: 0 },
              }
            : {
                right: 12,
                bottom: 12,
                maxHeight: `min(56vh, 430px, ${TOOLBAR.dockUnderStanding})`,
                [`@media ${TOOLBAR.short}`]: {
                  maxHeight: `min(56vh, 430px, ${TOOLBAR.dockUnderLying})`,
                },
              }
        }
      >
        {heading}
        {dock}
      </FloatingPanel>
    )
  }

  return (
    // A row (a column on a phone): the toolbar, then the dock. Laid out
    // together so the bar always stands against the dock, whatever width the
    // dock is at. The row itself lets the pointer through to the drawing.
    <Box
      sx={{
        position: 'absolute',
        zIndex: 3,
        display: 'flex',
        flexDirection: { xs: 'column', sm: 'row' },
        justifyContent: 'flex-end',
        alignItems: 'flex-end',
        gap: 1,
        pointerEvents: 'none',
        '& > *': { pointerEvents: 'auto' },
        ...(side
          ? { inset: 0 }
          : {
              left: { xs: 8, sm: 12 },
              right: { xs: 8, sm: 12 },
              bottom: { xs: 8, sm: 12 },
            }),
      }}
    >
      {toolbar && (
        <Box sx={{ flexShrink: 0, ...(side && { mb: { sm: 1.5 }, mr: { xs: 1, sm: 0 } }) }}>
          {toolbar}
        </Box>
      )}
      {dock}
    </Box>
  )
}

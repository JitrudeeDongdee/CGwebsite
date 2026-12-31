import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import Alert from '@mui/material/Alert'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import ButtonBase from '@mui/material/ButtonBase'
import Chip from '@mui/material/Chip'
import Dialog from '@mui/material/Dialog'
import DialogActions from '@mui/material/DialogActions'
import DialogContent from '@mui/material/DialogContent'
import DialogTitle from '@mui/material/DialogTitle'
import IconButton from '@mui/material/IconButton'
import Link from '@mui/material/Link'
import MenuItem from '@mui/material/MenuItem'
import Stack from '@mui/material/Stack'
import TextField from '@mui/material/TextField'
import Typography from '@mui/material/Typography'
import AddPhotoAlternateOutlinedIcon from '@mui/icons-material/AddPhotoAlternateOutlined'
import CheckCircleOutlineIcon from '@mui/icons-material/CheckCircleOutlineOutlined'
import CloseIcon from '@mui/icons-material/Close'
import { trackLead } from '../analytics/ga'
import { CONTACT_CHANNELS, contactHref, contactValue } from '../content/contact'
import { houseRequests, requestsReachTheTeam } from '../houseRequests/repository'
import { shrinkPhoto } from '../houseRequests/shrinkPhoto'
import { MAX_PHOTOS, type HouseRequestInput } from '../houseRequests/types'

const PHONE = CONTACT_CHANNELS.find((channel) => channel.kind === 'phone')

const EMPTY: HouseRequestInput = {
  name: '',
  phone: '',
  lineId: '',
  storeys: '',
  bedrooms: '',
  bathrooms: '',
  size: '',
  budget: '',
  note: '',
}

const COUNTS = {
  storeys: ['1', '2'],
  bedrooms: ['1', '2', '3', '4', '5+'],
  bathrooms: ['1', '2', '3', '4+'],
} as const

type Photo = { blob: Blob; url: string }

interface HouseRequestDialogProps {
  open: boolean
  onClose: () => void
}

/**
 * Takes a photo of a house somebody likes, with what they need and how to reach
 * them, and queues it for the team. Nothing is built on the spot, and the form
 * says so.
 */
export function HouseRequestDialog({ open, onClose }: HouseRequestDialogProps) {
  const { t } = useTranslation()
  const picker = useRef<HTMLInputElement>(null)
  const [photos, setPhotos] = useState<Photo[]>([])
  const [form, setForm] = useState(EMPTY)
  const [errors, setErrors] = useState<{ photos?: string; name?: string; phone?: string }>({})
  const [over, setOver] = useState(false)
  const [state, setState] = useState<'filling' | 'sending' | 'failed' | 'sent'>('filling')
  const sending = state === 'sending'

  const set = (field: keyof HouseRequestInput, value: string) => {
    setForm((now) => ({ ...now, [field]: value }))
    setErrors((now) => ({ ...now, [field]: undefined }))
  }

  const add = async (files: Iterable<Blob>) => {
    const read = await Promise.allSettled([...files].map(shrinkPhoto))
    const good = read.flatMap((one) => (one.status === 'fulfilled' ? [one.value] : []))
    const room = MAX_PHOTOS - photos.length
    setErrors((now) => ({
      ...now,
      photos:
        good.length < read.length
          ? t('request.badPhoto')
          : good.length > room
            ? t('request.tooMany', { count: MAX_PHOTOS })
            : undefined,
    }))
    const kept = good.slice(0, room).map((blob) => ({ blob, url: URL.createObjectURL(blob) }))
    setPhotos((now) => [...now, ...kept].slice(0, MAX_PHOTOS))
  }

  const drop = (photo: Photo) => {
    URL.revokeObjectURL(photo.url)
    setPhotos((now) => now.filter((one) => one !== photo))
    setErrors((now) => ({ ...now, photos: undefined }))
  }

  // A picture copied from a chat or a page can be pasted straight in.
  const latest = useRef(add)
  useEffect(() => {
    latest.current = add
  })
  useEffect(() => {
    if (!open || state === 'sent') return
    const paste = (event: ClipboardEvent) => {
      const files = [...(event.clipboardData?.files ?? [])].filter(({ type }) => type.startsWith('image/'))
      if (files.length > 0) void latest.current(files)
    }
    window.addEventListener('paste', paste)
    return () => window.removeEventListener('paste', paste)
  }, [open, state])

  const send = async () => {
    const found = {
      photos: photos.length === 0 ? t('request.needPhoto') : undefined,
      name: form.name.trim() ? undefined : t('lead.required'),
      phone: !form.phone.trim()
        ? t('lead.required')
        : form.phone.replace(/\D/g, '').length < 9
          ? t('lead.invalidPhone')
          : undefined,
    }
    setErrors(found)
    if (found.photos || found.name || found.phone) return
    setState('sending')
    try {
      const trimmed = Object.fromEntries(
        Object.entries(form).map(([field, value]) => [field, value.trim()]),
      ) as unknown as HouseRequestInput
      await houseRequests.create(
        trimmed,
        photos.map(({ blob }) => blob),
      )
      // After it is stored, never on the press.
      trackLead('house_photo')
      photos.forEach(({ url }) => URL.revokeObjectURL(url))
      setPhotos([])
      setForm(EMPTY)
      setState('sent')
    } catch (error) {
      console.error('[house request] could not send:', error)
      setState('failed')
    }
  }

  const close = () => {
    if (sending) return
    // What they typed stays for next time, unless it has gone.
    if (state !== 'filling') setState('filling')
    onClose()
  }

  const text = (field: keyof HouseRequestInput, limit: number, extra?: object) => (
    <TextField
      label={t(`request.${field}`)}
      value={form[field]}
      onChange={(event) => set(field, event.target.value)}
      disabled={sending}
      fullWidth
      slotProps={{ htmlInput: { maxLength: limit } }}
      {...extra}
    />
  )

  return (
    <Dialog open={open} onClose={close} maxWidth="sm" fullWidth>
      <DialogTitle sx={{ pr: 7 }}>
        {t('request.title')} <Chip size="small" label={t('request.trial')} sx={{ ml: 0.5 }} />
        <IconButton onClick={close} disabled={sending} aria-label={t('dock.close')} sx={{ position: 'absolute', right: 12, top: 12 }}>
          <CloseIcon />
        </IconButton>
      </DialogTitle>

      {state === 'sent' ? (
        <>
          <DialogContent>
            <Stack spacing={1.5} role="status" sx={{ alignItems: 'center', textAlign: 'center', py: 3 }}>
              <CheckCircleOutlineIcon color="success" sx={{ fontSize: 56 }} />
              <Typography variant="h2" sx={{ fontSize: 20, fontWeight: 600 }}>
                {t('request.sent')}
              </Typography>
              <Typography color="text.secondary">{t(requestsReachTheTeam ? 'request.next' : 'request.localOnly')}</Typography>
            </Stack>
          </DialogContent>
          <DialogActions sx={{ px: 3, pb: 2.5 }}>
            <Button fullWidth size="large" variant="contained" onClick={close}>
              {t('request.back')}
            </Button>
          </DialogActions>
        </>
      ) : (
        <>
          <DialogContent>
            <Typography variant="body2" color="text.secondary">
              {t('request.lead')}
            </Typography>

            <input
              ref={picker}
              type="file"
              accept="image/*"
              multiple
              hidden
              onChange={(event) => {
                // Read before clearing: the list empties with the field.
                const files = [...(event.target.files ?? [])]
                event.target.value = ''
                void add(files)
              }}
            />
            <Box
              onDragOver={(event) => {
                event.preventDefault()
                setOver(true)
              }}
              onDragLeave={() => setOver(false)}
              onDrop={(event) => {
                event.preventDefault()
                setOver(false)
                if (!sending) void add(event.dataTransfer.files)
              }}
              sx={{ mt: 2, display: 'grid', gap: 1, gridTemplateColumns: photos.length === 0 ? '1fr' : 'repeat(3, minmax(0, 1fr))' }}
            >
              {photos.map((photo, i) => (
                <Box key={photo.url} sx={{ position: 'relative', aspectRatio: '4 / 3' }}>
                  <Box
                    component="img"
                    src={photo.url}
                    alt={t('request.photoN', { n: i + 1 })}
                    sx={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: 1.5, display: 'block' }}
                  />
                  <IconButton
                    size="small"
                    onClick={() => drop(photo)}
                    disabled={sending}
                    aria-label={t('request.removePhoto', { n: i + 1 })}
                    sx={{
                      position: 'absolute',
                      top: 4,
                      right: 4,
                      color: '#fff',
                      bgcolor: 'rgba(0,0,0,.6)',
                      '&:hover': { bgcolor: 'rgba(0,0,0,.8)' },
                    }}
                  >
                    <CloseIcon fontSize="small" />
                  </IconButton>
                </Box>
              ))}
              {photos.length < MAX_PHOTOS && (
                <ButtonBase
                  onClick={() => picker.current?.click()}
                  disabled={sending}
                  sx={{
                    ...(photos.length === 0 ? { minHeight: 170 } : { aspectRatio: '4 / 3' }),
                    flexDirection: 'column',
                    gap: 0.5,
                    p: 1,
                    textAlign: 'center',
                    borderRadius: 1.5,
                    border: '2px dashed',
                    borderColor: errors.photos ? 'error.main' : over ? 'primary.main' : 'divider',
                    bgcolor: over ? 'action.hover' : undefined,
                  }}
                >
                  <AddPhotoAlternateOutlinedIcon color="primary" sx={{ fontSize: photos.length === 0 ? 40 : 26 }} />
                  <Typography sx={{ fontWeight: 600, fontSize: photos.length === 0 ? 16 : 12.5 }}>
                    {t(photos.length === 0 ? 'request.choose' : 'request.more')}
                  </Typography>
                  {photos.length === 0 && (
                    <Typography variant="body2" color="text.secondary">
                      {t('request.photoHint', { count: MAX_PHOTOS })}
                    </Typography>
                  )}
                </ButtonBase>
              )}
            </Box>
            {errors.photos && (
              <Typography variant="body2" color="error" role="alert" sx={{ mt: 0.75 }}>
                {errors.photos}
              </Typography>
            )}

            <Typography variant="subtitle2" sx={{ mt: 2.5, mb: 1.5 }}>
              {t('request.wants')}
            </Typography>
            <Stack spacing={2}>
              <Box sx={{ display: 'grid', gap: 1, gridTemplateColumns: 'repeat(3, minmax(0, 1fr))' }}>
                {(['storeys', 'bedrooms', 'bathrooms'] as const).map((field) => (
                  <TextField
                    key={field}
                    select
                    label={t(`request.${field}`)}
                    value={form[field]}
                    onChange={(event) => set(field, event.target.value)}
                    disabled={sending}
                    fullWidth
                    slotProps={{ select: { displayEmpty: true, renderValue: (value) => String(value || '–') }, inputLabel: { shrink: true } }}
                  >
                    <MenuItem value="">{t('request.unsure')}</MenuItem>
                    {COUNTS[field].map((count) => (
                      <MenuItem key={count} value={count}>
                        {count}
                      </MenuItem>
                    ))}
                  </TextField>
                ))}
              </Box>
              <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' } }}>
                {text('size', 120, { placeholder: t('request.sizeHint') })}
                {text('budget', 120, { placeholder: t('request.budgetHint') })}
              </Box>
              {text('note', 2000, { multiline: true, minRows: 2, placeholder: t('request.noteHint') })}
            </Stack>

            <Typography variant="subtitle2" sx={{ mt: 2.5, mb: 1.5 }}>
              {t('request.contact')}
            </Typography>
            <Stack spacing={2}>
              {text('name', 120, { required: true, error: Boolean(errors.name), helperText: errors.name, autoComplete: 'name' })}
              <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' } }}>
                {text('phone', 40, {
                  required: true,
                  type: 'tel',
                  error: Boolean(errors.phone),
                  helperText: errors.phone,
                  autoComplete: 'tel',
                })}
                {text('lineId', 80)}
              </Box>
            </Stack>

            {requestsReachTheTeam ? (
              <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 2 }}>
                {t('request.privacy')}{' '}
                <Link href="/privacy" target="_blank" rel="noopener">
                  {t('lead.privacyLink')}
                </Link>
              </Typography>
            ) : (
              <Alert severity="info" variant="outlined" sx={{ mt: 2 }}>
                {t('request.localOnly')}
              </Alert>
            )}
            {state === 'failed' && (
              <Alert severity="error" sx={{ mt: 2 }}>
                {t('lead.failed')}{' '}
                {PHONE && (
                  <Link href={contactHref(PHONE)} color="inherit" sx={{ whiteSpace: 'nowrap' }}>
                    {contactValue(PHONE, 'th')}
                  </Link>
                )}
              </Alert>
            )}
          </DialogContent>
          <DialogActions sx={{ px: 3, pb: 2.5 }}>
            <Button fullWidth size="large" variant="contained" disabled={sending} onClick={() => void send()}>
              {t(sending ? 'lead.sending' : 'request.send')}
            </Button>
          </DialogActions>
        </>
      )}
    </Dialog>
  )
}

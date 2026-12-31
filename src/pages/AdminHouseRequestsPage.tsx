import { useEffect, useState } from 'react'
import Alert from '@mui/material/Alert'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import CircularProgress from '@mui/material/CircularProgress'
import Dialog from '@mui/material/Dialog'
import DialogActions from '@mui/material/DialogActions'
import DialogContent from '@mui/material/DialogContent'
import DialogTitle from '@mui/material/DialogTitle'
import Link from '@mui/material/Link'
import MenuItem from '@mui/material/MenuItem'
import Paper from '@mui/material/Paper'
import Stack from '@mui/material/Stack'
import TextField from '@mui/material/TextField'
import Typography from '@mui/material/Typography'
import RefreshIcon from '@mui/icons-material/Refresh'
import { explain } from '../admin/client'
import { houseRequests, requestsReachTheTeam } from '../houseRequests/repository'
import { REQUEST_STATUSES, type HouseRequest, type RequestStatus } from '../houseRequests/types'

const STATUS: Record<RequestStatus, string> = {
  new: 'รอทำ',
  building: 'กำลังทำ',
  done: 'เสร็จแล้ว',
  declined: 'ไม่ทำ',
}

const when = (iso: string) => new Date(iso).toLocaleString('th-TH', { dateStyle: 'medium', timeStyle: 'short' })

function wants(row: HouseRequest): string {
  return [
    row.storeys && `${row.storeys} ชั้น`,
    row.bedrooms && `${row.bedrooms} ห้องนอน`,
    row.bathrooms && `${row.bathrooms} ห้องน้ำ`,
    row.size && `ขนาด ${row.size}`,
    row.budget && `งบ ${row.budget}`,
  ]
    .filter(Boolean)
    .join(' · ')
}

/** Only a web address becomes a link; the field is free text. */
const isLink = (value: string) => /^https?:\/\//.test(value)

function RequestCard({
  row,
  onChange,
  onRemove,
}: {
  row: HouseRequest
  onChange: (change: Partial<Pick<HouseRequest, 'status' | 'houseUrl'>>) => void
  onRemove: () => void
}) {
  const [link, setLink] = useState(row.houseUrl)
  return (
    <Paper
      elevation={0}
      sx={{ p: 2.5, borderRadius: 3, border: 1, borderColor: row.status === 'new' ? 'secondary.main' : 'divider' }}
    >
      <Box sx={{ display: 'grid', gap: 2.5, gridTemplateColumns: { xs: '1fr', md: '300px 1fr' } }}>
        <Box sx={{ display: 'grid', gap: 1, gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', alignContent: 'start' }}>
          {row.photos.map((photo, i) => (
            <Link
              key={photo}
              href={photo}
              target="_blank"
              rel="noopener noreferrer"
              sx={{ gridColumn: i === 0 ? '1 / -1' : undefined, lineHeight: 0 }}
            >
              <Box
                component="img"
                src={photo}
                alt={`รูปบ้านที่ลูกค้าส่งมา รูปที่ ${i + 1}`}
                sx={{ width: '100%', aspectRatio: '4 / 3', objectFit: 'cover', borderRadius: 1.5 }}
              />
            </Link>
          ))}
        </Box>
        <Box sx={{ minWidth: 0 }}>
          <Stack direction="row" sx={{ justifyContent: 'space-between', gap: 2, flexWrap: 'wrap' }}>
            <Box sx={{ minWidth: 0 }}>
              <Typography sx={{ fontWeight: 600, overflowWrap: 'anywhere' }}>{row.name}</Typography>
              <Typography variant="caption" color="text.secondary">
                {when(row.createdAt)}
              </Typography>
            </Box>
            <TextField
              select
              size="small"
              label="สถานะ"
              value={row.status}
              onChange={(event) => onChange({ status: event.target.value as RequestStatus })}
              sx={{ minWidth: 130 }}
            >
              {REQUEST_STATUSES.map((status) => (
                <MenuItem key={status} value={status}>
                  {STATUS[status]}
                </MenuItem>
              ))}
            </TextField>
          </Stack>
          <Typography sx={{ mt: 1 }}>
            <Link href={`tel:${row.phone.replace(/[^0-9+]/g, '')}`} underline="hover">
              {row.phone}
            </Link>
            {row.lineId && ` · LINE ${row.lineId}`}
          </Typography>
          <Typography sx={{ mt: 1.5, fontWeight: 600, overflowWrap: 'anywhere' }}>
            {wants(row) || 'ไม่ได้ระบุจำนวนห้องหรือขนาด'}
          </Typography>
          {row.note && (
            <Typography sx={{ mt: 0.5, whiteSpace: 'pre-line', overflowWrap: 'anywhere' }}>{row.note}</Typography>
          )}
          <Stack direction="row" spacing={1} sx={{ mt: 2, alignItems: 'center' }}>
            <TextField
              size="small"
              fullWidth
              label="ลิงก์บ้านที่ทำเสร็จ"
              value={link}
              onChange={(event) => setLink(event.target.value)}
              slotProps={{ htmlInput: { maxLength: 500 } }}
            />
            <Button disabled={link.trim() === row.houseUrl} onClick={() => onChange({ houseUrl: link.trim() })}>
              บันทึก
            </Button>
          </Stack>
          <Stack direction="row" sx={{ mt: 1, justifyContent: 'space-between' }}>
            {isLink(row.houseUrl) ? (
              <Button size="small" href={row.houseUrl} target="_blank" rel="noopener noreferrer">
                เปิดดูบ้าน
              </Button>
            ) : (
              <span />
            )}
            <Button size="small" color="error" onClick={onRemove}>
              ลบคำขอ
            </Button>
          </Stack>
        </Box>
      </Box>
    </Paper>
  )
}

/** The queue of house photos customers sent from the designer. */
export function AdminHouseRequestsPage() {
  const [rows, setRows] = useState<HouseRequest[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [removing, setRemoving] = useState<HouseRequest | null>(null)

  const load = async () => {
    setLoading(true)
    try {
      setRows(await houseRequests.list())
      setError(null)
    } catch (e) {
      setError(explain(e as { message?: string; code?: string }, 'โหลดคิวรูปบ้าน').message)
    } finally {
      setLoading(false)
    }
  }
  useEffect(() => {
    void load()
  }, [])

  const change = async (row: HouseRequest, what: Partial<Pick<HouseRequest, 'status' | 'houseUrl'>>) => {
    try {
      await houseRequests.update(row.id, what)
      setRows((list) => list.map((one) => (one.id === row.id ? { ...one, ...what } : one)))
      setError(null)
    } catch (e) {
      setError(explain(e as { message?: string; code?: string }, 'บันทึก').message)
    }
  }

  const remove = async (row: HouseRequest) => {
    setRemoving(null)
    try {
      await houseRequests.remove(row.id)
      setRows((list) => list.filter((one) => one.id !== row.id))
      setError(null)
    } catch (e) {
      setError(explain(e as { message?: string; code?: string }, 'ลบคำขอ').message)
    }
  }

  const waiting = rows.filter((row) => row.status === 'new').length

  return (
    <Box sx={{ flexGrow: 1, overflowY: 'auto' }}>
      <Box sx={{ maxWidth: 1000, mx: 'auto', px: 3, py: 4 }}>
        <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between', gap: 2, flexWrap: 'wrap' }}>
          <Box>
            <Typography variant="h1" sx={{ fontSize: { xs: 24, md: 30 }, fontWeight: 600 }}>
              รูปบ้านจากลูกค้า
            </Typography>
            <Typography sx={{ mt: 0.5, color: 'text.secondary' }}>
              {loading ? 'กำลังโหลด…' : `${rows.length} หลัง · รอทำ ${waiting}`}
            </Typography>
          </Box>
          <Button onClick={() => void load()} startIcon={<RefreshIcon />} disabled={loading}>
            รีเฟรช
          </Button>
        </Stack>

        {!requestsReachTheTeam && (
          <Alert severity="info" sx={{ mt: 2 }}>
            เว็บทดลองในเครื่อง: เห็นเฉพาะรูปที่ส่งจากเบราว์เซอร์นี้
          </Alert>
        )}
        {error && (
          <Alert severity="error" sx={{ mt: 2 }}>
            {error}
          </Alert>
        )}

        {loading ? (
          <Box sx={{ display: 'grid', placeItems: 'center', py: 6 }}>
            <CircularProgress size={22} />
          </Box>
        ) : (
          <Stack spacing={1.5} sx={{ mt: 2.5 }}>
            {rows.length === 0 && !error && (
              <Typography color="text.secondary" sx={{ py: 3 }}>
                ยังไม่มีลูกค้าส่งรูปบ้านมา
              </Typography>
            )}
            {rows.map((row) => (
              <RequestCard
                key={row.id}
                row={row}
                onChange={(what) => void change(row, what)}
                onRemove={() => setRemoving(row)}
              />
            ))}
          </Stack>
        )}
      </Box>

      <Dialog open={removing !== null} onClose={() => setRemoving(null)}>
        <DialogTitle>ลบคำขอของ {removing?.name}?</DialogTitle>
        <DialogContent>รูปและข้อมูลติดต่อจะหายถาวร กู้คืนไม่ได้</DialogContent>
        <DialogActions>
          <Button onClick={() => setRemoving(null)}>ยกเลิก</Button>
          <Button color="error" onClick={() => removing && void remove(removing)}>
            ลบถาวร
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  )
}

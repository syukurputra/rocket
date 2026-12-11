'use client'

import { useEffect, useState } from 'react'

import Alert from '@mui/material/Alert'
import Button from '@mui/material/Button'
import Card from '@mui/material/Card'
import CardHeader from '@mui/material/CardHeader'
import Chip from '@mui/material/Chip'
import CircularProgress from '@mui/material/CircularProgress'
import Dialog from '@mui/material/Dialog'
import DialogActions from '@mui/material/DialogActions'
import DialogContent from '@mui/material/DialogContent'
import DialogContentText from '@mui/material/DialogContentText'
import DialogTitle from '@mui/material/DialogTitle'
import IconButton from '@mui/material/IconButton'
import MenuItem from '@mui/material/MenuItem'
import Table from '@mui/material/Table'
import TableBody from '@mui/material/TableBody'
import TableCell from '@mui/material/TableCell'
import TableContainer from '@mui/material/TableContainer'
import TableHead from '@mui/material/TableHead'
import TableRow from '@mui/material/TableRow'
import TextField from '@mui/material/TextField'
import Tooltip from '@mui/material/Tooltip'
import Typography from '@mui/material/Typography'

import AppSnackbar, { useSnackbar } from '@/src/components/AppSnackbar'
import { apiFetchClient } from '@/src/utils/apiFetchClient'

type Keadaan = 'aktif' | 'nonaktif' | 'undangan-terkirim' | 'undangan-kedaluwarsa'

type Pengguna = {
  id: string
  nama: string
  email: string
  aktif: boolean
  verifikasi: boolean
  role: { id: string; nama: string } | null
  pemilik: boolean
  diriSendiri: boolean
  keadaan: Keadaan
  diundangPada: string | null
  bergabungPada: string
}

type Peran = { id: string; nama: string }

/**
 * Rupa tiap keadaan akun.
 *
 * Undangan kedaluwarsa dibedakan dari yang masih menunggu: keduanya sama-sama
 * "belum masuk", tapi yang satu masih bisa ditunggu dan yang satu lagi harus
 * dikirim ulang.
 */
const RUPA: Record<Keadaan, { label: string; warna: 'success' | 'secondary' | 'warning' | 'error' }> = {
  aktif: { label: 'Aktif', warna: 'success' },
  nonaktif: { label: 'Nonaktif', warna: 'secondary' },
  'undangan-terkirim': { label: 'Menunggu undangan', warna: 'warning' },
  'undangan-kedaluwarsa': { label: 'Undangan kedaluwarsa', warna: 'error' }
}

const tanggal = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' }) : '—'

/**
 * Pengaturan pengguna sebuah usaha.
 *
 * Orang ditambahkan lewat undangan email, bukan dengan dibuatkan akun beserta
 * kata sandinya: dengan begitu kata sandi hanya pernah diketahui pemiliknya
 * sendiri, dan pemilik usaha tidak perlu menyampaikan kata sandi lewat
 * saluran yang tidak aman.
 */
const CompanyUsers = () => {
  const [daftar, setDaftar] = useState<Pengguna[]>([])
  const [peran, setPeran] = useState<Peran[]>([])
  const [bolehKelola, setBolehKelola] = useState(false)
  const [memuat, setMemuat] = useState(true)
  const [sibuk, setSibuk] = useState(false)

  const [bukaUndang, setBukaUndang] = useState(false)
  const [undangEmail, setUndangEmail] = useState('')
  const [undangRoleId, setUndangRoleId] = useState('')
  const [hapus, setHapus] = useState<Pengguna | null>(null)

  const { snack, showSnack, closeSnack } = useSnackbar()

  const muat = async () => {
    try {
      setMemuat(true)

      const [pengguna, role] = await Promise.all([
        apiFetchClient<{ data: Pengguna[]; bolehKelola: boolean }>('/api/company/users'),
        apiFetchClient<{ data: Peran[] }>('/api/role')
      ])

      setDaftar(pengguna.data ?? [])
      setBolehKelola(Boolean(pengguna.bolehKelola))
      setPeran(role.data ?? [])
    } catch (error) {
      console.error('Gagal memuat pengguna usaha:', error)
      showSnack('Gagal memuat daftar pengguna', 'error')
    } finally {
      setMemuat(false)
    }
  }

  useEffect(() => {
    muat()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const mulaiUndang = () => {
    setUndangEmail('')
    setUndangRoleId(peran.find(p => p.nama.trim().toLowerCase() !== 'super admin')?.id ?? peran[0]?.id ?? '')
    setBukaUndang(true)
  }

  const kirimUndangan = async () => {
    try {
      setSibuk(true)
      await apiFetchClient('/api/user/invite', {
        method: 'POST',
        body: JSON.stringify({ email: undangEmail.trim(), roleId: undangRoleId })
      })
      showSnack('Undangan terkirim. Orangnya akan menerima email berisi tautan pendaftaran.', 'success')
      setBukaUndang(false)
      await muat()
    } catch (error: any) {
      showSnack(error?.message || 'Gagal mengirim undangan', 'error')
    } finally {
      setSibuk(false)
    }
  }

  const ubah = async (p: Pengguna, isi: { roleId?: string; aktif?: boolean }) => {
    try {
      setSibuk(true)
      await apiFetchClient(`/api/company/users/${p.id}`, { method: 'PATCH', body: JSON.stringify(isi) })
      await muat()
    } catch (error: any) {
      showSnack(error?.message || 'Gagal memperbarui pengguna', 'error')
    } finally {
      setSibuk(false)
    }
  }

  const jalankanHapus = async () => {
    if (!hapus) return

    try {
      setSibuk(true)
      await apiFetchClient(`/api/company/users/${hapus.id}`, { method: 'DELETE' })
      showSnack('Pengguna dihapus', 'success')
      setHapus(null)
      await muat()
    } catch (error: any) {
      showSnack(error?.message || 'Gagal menghapus pengguna', 'error')
      setHapus(null)
    } finally {
      setSibuk(false)
    }
  }

  const emailSah = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(undangEmail.trim())

  return (
    <>
      <Card>
        <CardHeader
          title='Pengguna Usaha'
          subheader='Orang yang bisa masuk ke usaha ini. Pendaftar pertama adalah pemiliknya dan tidak bisa diubah.'
          action={
            bolehKelola ? (
              <Button
                variant='contained'
                startIcon={<i className='tabler-user-plus' />}
                onClick={mulaiUndang}
                disabled={peran.length === 0}
              >
                Undang Pengguna
              </Button>
            ) : null
          }
        />

        {!memuat && !bolehKelola ? (
          <Alert severity='info' className='mli-6 mbe-6'>
            Anda bisa melihat daftarnya, tapi hanya pemilik usaha atau Super Admin yang boleh mengubahnya.
          </Alert>
        ) : null}

        {!memuat && bolehKelola && peran.length === 0 ? (
          <Alert severity='warning' className='mli-6 mbe-6'>
            Belum ada peran yang bisa diberikan. Buat dulu perannya di Setting &gt; Role.
          </Alert>
        ) : null}

        {memuat ? (
          <div className='flex justify-center plb-10'>
            <CircularProgress />
          </div>
        ) : (
          <TableContainer>
            <Table>
              <TableHead>
                <TableRow>
                  <TableCell>Nama</TableCell>
                  <TableCell>Email</TableCell>
                  <TableCell>Peran</TableCell>
                  <TableCell>Keadaan</TableCell>
                  <TableCell>Bergabung</TableCell>
                  {bolehKelola ? <TableCell align='right'>Aksi</TableCell> : null}
                </TableRow>
              </TableHead>
              <TableBody>
                {daftar.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={bolehKelola ? 6 : 5} align='center'>
                      <Typography color='text.secondary' className='plb-6'>
                        Belum ada pengguna lain di usaha ini.
                      </Typography>
                    </TableCell>
                  </TableRow>
                ) : (
                  daftar.map(p => (
                    <TableRow key={p.id} hover>
                      <TableCell>
                        <div className='flex items-center gap-2'>
                          <Typography color='text.primary' className='font-medium'>
                            {p.nama}
                          </Typography>
                          {p.pemilik ? <Chip size='small' variant='tonal' color='primary' label='Pemilik' /> : null}
                          {p.diriSendiri && !p.pemilik ? <Chip size='small' variant='tonal' label='Anda' /> : null}
                        </div>
                      </TableCell>
                      <TableCell>{p.email}</TableCell>
                      <TableCell>
                        {/* Peran pemilik dikunci di server; di sini cukup
                            ditampilkan sebagai teks supaya tidak tampak bisa
                            diklik padahal akan ditolak. */}
                        {bolehKelola && !p.pemilik ? (
                          <TextField
                            select
                            size='small'
                            value={p.role?.id ?? ''}
                            onChange={e => ubah(p, { roleId: e.target.value })}
                            disabled={sibuk}
                            sx={{ minInlineSize: 160 }}
                          >
                            {peran.map(r => (
                              <MenuItem key={r.id} value={r.id}>
                                {r.nama}
                              </MenuItem>
                            ))}
                          </TextField>
                        ) : (
                          (p.role?.nama ?? '—')
                        )}
                      </TableCell>
                      <TableCell>
                        <Chip
                          size='small'
                          variant='tonal'
                          color={RUPA[p.keadaan].warna}
                          label={RUPA[p.keadaan].label}
                        />
                      </TableCell>
                      <TableCell>
                        {p.keadaan.startsWith('undangan')
                          ? `Diundang ${tanggal(p.diundangPada)}`
                          : tanggal(p.bergabungPada)}
                      </TableCell>
                      {bolehKelola ? (
                        <TableCell align='right'>
                          {p.pemilik ? (
                            <Typography variant='body2' color='text.disabled'>
                              —
                            </Typography>
                          ) : (
                            <>
                              <Tooltip title={p.aktif ? 'Nonaktifkan' : 'Aktifkan'}>
                                <span>
                                  <IconButton
                                    size='small'
                                    disabled={sibuk}
                                    onClick={() => ubah(p, { aktif: !p.aktif })}
                                  >
                                    <i className={p.aktif ? 'tabler-user-off' : 'tabler-user-check'} />
                                  </IconButton>
                                </span>
                              </Tooltip>
                              <Tooltip title='Hapus'>
                                <span>
                                  <IconButton
                                    size='small'
                                    color='error'
                                    disabled={sibuk || p.diriSendiri}
                                    onClick={() => setHapus(p)}
                                  >
                                    <i className='tabler-trash' />
                                  </IconButton>
                                </span>
                              </Tooltip>
                            </>
                          )}
                        </TableCell>
                      ) : null}
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </TableContainer>
        )}
      </Card>

      <Dialog open={bukaUndang} onClose={() => setBukaUndang(false)} maxWidth='sm' fullWidth>
        <DialogTitle>Undang Pengguna</DialogTitle>
        <DialogContent className='flex flex-col gap-5 pbs-2'>
          <DialogContentText>
            Orang yang diundang akan menerima email berisi tautan untuk menetapkan kata sandinya sendiri. Tautannya
            berlaku tujuh hari.
          </DialogContentText>
          <TextField
            label='Email'
            type='email'
            value={undangEmail}
            onChange={e => setUndangEmail(e.target.value)}
            placeholder='nama@contoh.com'
            fullWidth
          />
          <TextField
            select
            label='Peran'
            value={undangRoleId}
            onChange={e => setUndangRoleId(e.target.value)}
            helperText='Menentukan menu apa saja yang bisa dibukanya. Diatur di Setting > Role.'
            fullWidth
          >
            {peran.map(r => (
              <MenuItem key={r.id} value={r.id}>
                {r.nama}
              </MenuItem>
            ))}
          </TextField>
        </DialogContent>
        <DialogActions>
          <Button color='secondary' onClick={() => setBukaUndang(false)} disabled={sibuk}>
            Batal
          </Button>
          <Button variant='contained' onClick={kirimUndangan} disabled={sibuk || !emailSah || undangRoleId === ''}>
            Kirim Undangan
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog open={hapus !== null} onClose={() => setHapus(null)} maxWidth='xs' fullWidth>
        <DialogTitle>Hapus pengguna?</DialogTitle>
        <DialogContent>
          <DialogContentText>
            {hapus?.nama} ({hapus?.email}) akan kehilangan akses ke usaha ini. Kalau dia sudah pernah mencatat data,
            hapus akan ditolak — nonaktifkan saja.
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button color='secondary' onClick={() => setHapus(null)} disabled={sibuk}>
            Batal
          </Button>
          <Button variant='contained' color='error' onClick={jalankanHapus} disabled={sibuk}>
            Hapus
          </Button>
        </DialogActions>
      </Dialog>

      <AppSnackbar snack={snack} onClose={closeSnack} />
    </>
  )
}

export default CompanyUsers

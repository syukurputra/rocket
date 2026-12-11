import prisma from '@/src/libs/prisma'
import type { AuthenticatedUser } from '@/src/libs/auth-middleware'

/**
 * Siapa yang boleh mengatur pengguna sebuah usaha.
 *
 * Dua jalan, bukan satu:
 *
 * 1. Pemilik usaha — akun yang mendaftarkan usahanya. Dikenali dari
 *    `invitedById` yang kosong dan tanggal daftar paling awal, bukan dari nama
 *    perannya: nama peran bisa diubah sendiri lewat Setting > Role, dan kalau
 *    izinnya bersandar pada nama itu, pemilik bisa mengunci dirinya sendiri
 *    keluar hanya dengan mengganti tulisan "Super Admin".
 * 2. Siapa pun yang perannya bernama "Super Admin" — supaya pemilik bisa
 *    melimpahkan pekerjaannya tanpa harus menyerahkan akunnya.
 */

/** Nama peran yang dianggap setara pemilik. */
export const PERAN_SUPER_ADMIN = 'super admin'

/**
 * Pemilik usaha: akun pertama yang dibuat di usaha itu dan bukan hasil
 * undangan. null kalau usahanya tidak punya satu pun akun semacam itu —
 * mungkin pada data lama yang dirapikan dari luar aplikasi.
 */
export async function pemilikUsaha(companyId: string): Promise<{ id: string; email: string } | null> {
  return prisma.user.findFirst({
    where: { companyId, invitedById: null },
    orderBy: { createdAt: 'asc' },
    select: { id: true, email: true }
  })
}

/** true kalau [user] boleh melihat dan mengubah daftar pengguna usahanya. */
export async function bolehKelolaPengguna(user: AuthenticatedUser): Promise<boolean> {
  if (!user.companyId) return false
  if ((user.role?.nama ?? '').trim().toLowerCase() === PERAN_SUPER_ADMIN) return true

  const pemilik = await pemilikUsaha(user.companyId)

  return pemilik?.id === user.id
}

/**
 * Penjaga route handler. Mengembalikan null kalau boleh lewat, atau pesan
 * penolakannya kalau tidak.
 *
 * Dikembalikan sebagai nilai, bukan dilempar: route di proyek ini menyusun
 * NextResponse-nya sendiri dan tidak punya penerjemah galat terpusat.
 */
export async function tolakKelolaPengguna(user: AuthenticatedUser): Promise<string | null> {
  if (!user.companyId) return 'Akun Anda belum terhubung dengan usaha mana pun.'

  return (await bolehKelolaPengguna(user)) ? null : 'Hanya pemilik usaha atau Super Admin yang boleh mengatur pengguna.'
}

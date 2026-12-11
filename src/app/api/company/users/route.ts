import type { NextRequest } from 'next/server'
import { NextResponse } from 'next/server'

import prisma from '@/src/libs/prisma'
import { withAuth, type AuthContext } from '@/src/libs/auth-middleware'
import { bolehKelolaPengguna, pemilikUsaha } from '@/src/libs/kepemilikanUsaha'

/**
 * Daftar pengguna satu usaha, untuk halaman Setting > Usaha.
 *
 * Berdiri sendiri dari `/api/user` yang dipakai admin platform: yang ini
 * selalu terkunci pada usaha penggunanya sendiri — tidak ada cabang "kalau
 * super platform, tampilkan semua" — dan ikut membawa keadaan undangan serta
 * penanda siapa pemiliknya, yang tidak dibutuhkan halaman sebelah.
 */
async function handleGet(_request: NextRequest, { user }: AuthContext) {
  try {
    if (!user.companyId) {
      return NextResponse.json({ message: 'Akun Anda belum terhubung dengan usaha mana pun.' }, { status: 400 })
    }

    const [daftar, pemilik, boleh] = await Promise.all([
      prisma.user.findMany({
        where: { companyId: user.companyId },
        orderBy: { createdAt: 'asc' },
        select: {
          id: true,
          name: true,
          username: true,
          email: true,
          status: true,
          verifikasi: true,
          createdAt: true,
          invitationToken: true,
          invitationExpiry: true,
          invitedAt: true,
          role: { select: { id: true, nama: true } }
        }
      }),
      pemilikUsaha(user.companyId),
      bolehKelolaPengguna(user)
    ])

    const sekarang = Date.now()

    return NextResponse.json({
      data: daftar.map(u => {
        // Undangan yang belum diterima masih memegang tokennya. Kedaluwarsa
        // dipisahkan dari "menunggu" supaya yang perlu dikirim ulang terlihat.
        const menunggu = u.invitationToken !== null
        const lewat = menunggu && u.invitationExpiry !== null && u.invitationExpiry.getTime() < sekarang

        return {
          id: u.id,
          nama: u.name || u.username,
          email: u.email,
          aktif: u.status,
          verifikasi: u.verifikasi,
          role: u.role,
          pemilik: u.id === pemilik?.id,
          diriSendiri: u.id === user.id,
          keadaan: lewat ? 'undangan-kedaluwarsa' : menunggu ? 'undangan-terkirim' : u.status ? 'aktif' : 'nonaktif',
          diundangPada: u.invitedAt,
          bergabungPada: u.createdAt
        }
      }),

      // Dikirim bersama datanya supaya layar tidak perlu menebak sendiri dari
      // nama peran — aturannya satu, dan tempatnya di server.
      bolehKelola: boleh,
      message: 'Data pengguna berhasil diambil'
    })
  } catch (error) {
    console.error('Get company users error:', error)

    return NextResponse.json({ message: 'Terjadi kesalahan server' }, { status: 500 })
  }
}

export const GET = withAuth(handleGet)

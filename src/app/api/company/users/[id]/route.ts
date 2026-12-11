import type { NextRequest } from 'next/server'
import { NextResponse } from 'next/server'

import prisma from '@/src/libs/prisma'
import { withAuth, type AuthContext } from '@/src/libs/auth-middleware'
import { pemilikUsaha, tolakKelolaPengguna } from '@/src/libs/kepemilikanUsaha'

type Params = { id: string }

/**
 * Memastikan baris yang disentuh benar-benar milik usaha pemanggilnya.
 *
 * Tanpa ini, id dari usaha lain bisa diketik langsung ke alamatnya — penjaga
 * izin hanya menjawab "boleh mengelola", bukan "boleh mengelola yang ini".
 */
async function ambilSasaran(id: string, companyId: string) {
  const sasaran = await prisma.user.findUnique({
    where: { id },
    select: { id: true, companyId: true, email: true, status: true }
  })

  return sasaran && sasaran.companyId === companyId ? sasaran : null
}

async function handlePatch(request: NextRequest, { user, params }: AuthContext & { params: Params }) {
  try {
    const tolak = await tolakKelolaPengguna(user)

    if (tolak) return NextResponse.json({ message: tolak }, { status: 403 })

    const sasaran = await ambilSasaran(params.id, user.companyId!)

    if (!sasaran) return NextResponse.json({ message: 'Pengguna tidak ditemukan di usaha Anda.' }, { status: 404 })

    const pemilik = await pemilikUsaha(user.companyId!)

    const body = await request.json()
    const { roleId, aktif } = body as { roleId?: string; aktif?: boolean }

    // Pemilik usaha tidak boleh diturunkan atau dinonaktifkan oleh siapa pun,
    // termasuk dirinya sendiri: satu klik keliru akan menyisakan usaha tanpa
    // seorang pun yang bisa mengatur penggunanya.
    if (sasaran.id === pemilik?.id) {
      return NextResponse.json({ message: 'Pemilik usaha tidak bisa diubah peran atau statusnya.' }, { status: 400 })
    }

    const data: { roleId?: string; status?: boolean } = {}

    if (typeof roleId === 'string' && roleId !== '') {
      const role = await prisma.role.findUnique({ where: { id: roleId }, select: { id: true, companyId: true } })

      if (!role || role.companyId !== user.companyId) {
        return NextResponse.json({ message: 'Peran tidak dikenal di usaha Anda.' }, { status: 400 })
      }

      data.roleId = role.id
    }

    if (typeof aktif === 'boolean') data.status = aktif

    if (Object.keys(data).length === 0) {
      return NextResponse.json({ message: 'Tidak ada yang diubah.' }, { status: 400 })
    }

    await prisma.user.update({ where: { id: sasaran.id }, data })

    return NextResponse.json({ message: 'Pengguna berhasil diperbarui' })
  } catch (error) {
    console.error('Update company user error:', error)

    return NextResponse.json({ message: 'Terjadi kesalahan server' }, { status: 500 })
  }
}

async function handleDelete(_request: NextRequest, { user, params }: AuthContext & { params: Params }) {
  try {
    const tolak = await tolakKelolaPengguna(user)

    if (tolak) return NextResponse.json({ message: tolak }, { status: 403 })

    const sasaran = await ambilSasaran(params.id, user.companyId!)

    if (!sasaran) return NextResponse.json({ message: 'Pengguna tidak ditemukan di usaha Anda.' }, { status: 404 })

    const pemilik = await pemilikUsaha(user.companyId!)

    if (sasaran.id === pemilik?.id) {
      return NextResponse.json({ message: 'Pemilik usaha tidak bisa dihapus.' }, { status: 400 })
    }

    if (sasaran.id === user.id) {
      return NextResponse.json({ message: 'Anda tidak bisa menghapus akun Anda sendiri.' }, { status: 400 })
    }

    await prisma.user.delete({ where: { id: sasaran.id } })

    return NextResponse.json({ message: 'Pengguna berhasil dihapus' })
  } catch (error) {
    console.error('Delete company user error:', error)

    // Pengguna yang sudah pernah mencatat data memegang relasi ke mana-mana;
    // menghapusnya ditolak database, dan itu memang yang diinginkan. Yang
    // perlu dilakukan pemilik adalah menonaktifkannya.
    return NextResponse.json(
      { message: 'Pengguna ini sudah punya data tercatat, jadi tidak bisa dihapus. Nonaktifkan saja.' },
      { status: 409 }
    )
  }
}

export const PATCH = withAuth<Params>(handlePatch)
export const DELETE = withAuth<Params>(handleDelete)

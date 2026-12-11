import Grid from '@mui/material/Grid2'

import CompanySettings from '@views/apps/setting/company/CompanySettings'
import CompanyUsers from '@views/apps/setting/company/CompanyUsers'

const CompanyPage = async () => {
  return (
    <Grid container spacing={6}>
      <Grid size={{ xs: 12 }}>
        <CompanySettings />
      </Grid>

      {/* Pengguna ditaruh di halaman yang sama, bukan menu tersendiri: izin
          menu diatur per peran, dan menu baru tidak otomatis diberikan ke
          usaha yang sudah terdaftar — pemiliknya justru tidak akan melihatnya. */}
      <Grid size={{ xs: 12 }}>
        <CompanyUsers />
      </Grid>
    </Grid>
  )
}

export default CompanyPage

/**
 * Telin NIT Operational Report Intelligence Dashboard
 * Standard References & Regulatory Index
 * 
 * Daftar rujukan resmi standar internasional dan regulasi industri telekomunikasi/data center
 * yang digunakan untuk validasi metrik operasional.
 */

export interface StandardReference {
  id: string;
  title: string;
  publisher: string;
  edition: string;
  year: number;
  purpose: string;
  officialUrl?: string;
  applicableFields: string[];
  guidelineSummary: string;
}

export const STANDARD_REFERENCES: Record<string, StandardReference> = {
  'ASHRAE_TC99': {
    id: 'ASHRAE_TC99',
    title: 'Thermal Guidelines for Data Processing Environments',
    publisher: 'ASHRAE Technical Committee 9.9',
    edition: '5th Edition',
    year: 2021,
    purpose: 'Rekomendasi suhu dan kelembaban lingkungan ruang server & NMS data hall',
    officialUrl: 'https://www.ashrae.org/technical-resources/bookstore/thermal-guidelines-for-data-processing-environments',
    applicableFields: ['env.kauditan.temp', 'env.manado.temp', 'env.humidity'],
    guidelineSummary: 'Recommended Class A1: Suhu 18°C–27°C, Dew Point 5.5°C–15°C, Kelembaban Maksimum 60% RH. Batas Allowable: 15°C–32°C.'
  },
  'ITU_T_G650_3': {
    id: 'ITU_T_G650_3',
    title: 'Test methods for installed single-mode optical fibre cable links',
    publisher: 'International Telecommunication Union (ITU-T)',
    edition: 'Series G',
    year: 2017,
    purpose: 'Metode pengujian dan batas daya optik transmisi kabel serat optik bawah laut',
    officialUrl: 'https://www.itu.int/rec/T-REC-G.650.3/en',
    applicableFields: ['seaUs.tx', 'seaUs.rx', 'igg.tx', 'igg.rx'],
    guidelineSummary: 'Rentang margin optik tautan transmisi kabel laut harus menjaga OSNR dan daya terima (RX) di atas ambang sensitivitas detektor.'
  },
  'ISO_IEC_22237_4': {
    id: 'ISO_IEC_22237_4',
    title: 'Information technology — Data centre facilities and infrastructures — Part 4: Environmental control',
    publisher: 'ISO / IEC',
    edition: '1st Edition',
    year: 2021,
    purpose: 'Spesifikasi kontrol lingkungan, pendingin presisi (PAC), dan toleransi kegagalan HVAC',
    applicableFields: ['env.pac', 'env.humidity'],
    guidelineSummary: 'Menetapkan kelas ketersediaan pendingin N+1 untuk fasilitas telekomunikasi kritis tingkat tinggi.'
  },
  'ISO_IEC_30134_2': {
    id: 'ISO_IEC_30134_2',
    title: 'Information technology — Data centres key performance indicators — Part 2: Power usage effectiveness (PUE)',
    publisher: 'ISO / IEC',
    edition: '2nd Edition',
    year: 2018,
    purpose: 'Metodologi pengukuran PUE dan kepatuhan boundary energi',
    applicableFields: ['power.pue'],
    guidelineSummary: 'PUE hanya sah dihitung jika batas pengukuran mencakup input energi total fasilitas dan energi peralatan IT murni secara terpisah.'
  },
  'ANSI_TIA_942_C': {
    id: 'ANSI_TIA_942_C',
    title: 'Telecommunications Infrastructure Standard for Data Centers',
    publisher: 'Telecommunications Industry Association (TIA)',
    edition: 'Revision C',
    year: 2024,
    purpose: 'Standar keandalan kelistrikan (Rated 3/4), genset, dan redundansi kabel transmisi',
    applicableFields: ['power.pln', 'power.rectifier', 'power.generator'],
    guidelineSummary: 'Memerlukan sistem cadangan daya otonom minimum 72 jam bahan bakar solar pada lokasi pendaratan kabel transmisi berjarak jauh.'
  }
};

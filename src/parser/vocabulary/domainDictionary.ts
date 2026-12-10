/**
 * Telin NIT Operational Report Intelligence Dashboard
 * Domain Vocabulary Dictionary
 * 
 * Kamus istilah domain resmi operasional telekomunikasi kapal kabel laut & Cable Landing Station (CLS).
 */

export interface DomainTerm {
  canonical: string;
  category: 'SYSTEM' | 'LOCATION' | 'EQUIPMENT' | 'METRIC' | 'UNIT' | 'STATUS';
  synonyms: string[];
  description: string;
}

export const DOMAIN_DICTIONARY: Record<string, DomainTerm> = {
  'SEA-US': {
    canonical: 'SEA-US',
    category: 'SYSTEM',
    synonyms: ['sea-us', 'seaus', 'sea us', 's e a - u s', 'sea_us'],
    description: 'South East Asia - United States submarine cable system landing at CLS Kauditan'
  },
  'BIFROST': {
    canonical: 'BIFROST',
    category: 'SYSTEM',
    synonyms: ['bifrost', 'b i f r o s t', 'bifrost pfe'],
    description: 'Bifrost submarine cable system transiting through Kauditan Cable Landing Station'
  },
  'IGG': {
    canonical: 'IGG',
    category: 'SYSTEM',
    synonyms: ['igg', 'i g g', 'indonesia global gateway'],
    description: 'Indonesia Global Gateway optical backbone system connecting Manado to Batam/Dumai'
  },
  'DWDM': {
    canonical: 'DWDM',
    category: 'EQUIPMENT',
    synonyms: ['dwdm', 'd w d m', 'dwdm transponder', 'dwdm nms'],
    description: 'Dense Wavelength Division Multiplexing optical transmission system'
  },
  'PFE': {
    canonical: 'PFE',
    category: 'EQUIPMENT',
    synonyms: ['pfe', 'p f e', 'p.f.e', 'power feed equipment', 'power feeding equipment'],
    description: 'Power Feed Equipment providing constant current to submarine cable repeaters'
  },
  'KAUDITAN': {
    canonical: 'Kauditan',
    category: 'LOCATION',
    synonyms: ['kauditan', 'k a u d i t a n', 'cls kauditan', 'cls kdt', 'stasiun kauditan'],
    description: 'Cable Landing Station (CLS) Kauditan, Minahasa Utara, Sulawesi Utara'
  },
  'MANADO': {
    canonical: 'Manado',
    category: 'LOCATION',
    synonyms: ['manado', 'm a n a d o', 'cls manado', 'dc manado', 'dc mdo', 'manado minahasa'],
    description: 'Telin Manado Data Center and CLS Manado Minahasa facility'
  },
  'DAVAO': {
    canonical: 'Davao',
    category: 'LOCATION',
    synonyms: ['davao', 'd a v a o', 'dvo', 'davao l1', 'davao l2'],
    description: 'Davao, Philippines landing terminal segment of SEA-US'
  },
  'GUAM': {
    canonical: 'Guam',
    category: 'LOCATION',
    synonyms: ['guam', 'g u a m', 'gum', 'guam l1', 'guam l2'],
    description: 'Guam, USA landing terminal segment of SEA-US'
  },
  'BMH': {
    canonical: 'BMH',
    category: 'LOCATION',
    synonyms: ['bmh', 'b m h', 'beach manhole', 'manhole pantai'],
    description: 'Beach Manhole transition point where submarine cable enters terrestrial route'
  },
  'OSP': {
    canonical: 'OSP',
    category: 'EQUIPMENT',
    synonyms: ['osp', 'o s p', 'outside plant', 'jalur kabel darat'],
    description: 'Outside Plant terrestrial cable infrastructure, handholes, and route markers'
  },
  'RECTIFIER': {
    canonical: 'Rectifier',
    category: 'EQUIPMENT',
    synonyms: ['rectifier', 'rect', 'penyearah', 'r e c t i f i e r'],
    description: '-48V / 53.5V DC Power Rectifier module system supplying telecom equipment'
  },
  'UPS': {
    canonical: 'UPS',
    category: 'EQUIPMENT',
    synonyms: ['ups', 'u p s', 'uninterruptible power supply'],
    description: 'Uninterruptible Power Supply AC backup system for servers and critical loads'
  },
  'ATS': {
    canonical: 'ATS',
    category: 'EQUIPMENT',
    synonyms: ['ats', 'a t s', 'automatic transfer switch'],
    description: 'Automatic Transfer Switch panel between PLN utility grid and Genset'
  },
  'APAR': {
    canonical: 'APAR',
    category: 'EQUIPMENT',
    synonyms: ['apar', 'a p a r', 'fire extinguisher', 'alat pemadam api ringan'],
    description: 'Alat Pemadam Api Ringan (dry chemical / CO2 fire extinguishers)'
  },
  'PAC': {
    canonical: 'PAC',
    category: 'EQUIPMENT',
    synonyms: ['pac', 'p a c', 'precision air conditioning', 'ac nms', 'pendingin presisi'],
    description: 'Precision Air Conditioning unit maintaining temperature and humidity in data hall'
  },
  'TEMPERATURE': {
    canonical: 'Temperature',
    category: 'METRIC',
    synonyms: ['temperature', 'temperatur', 'tempereture', 'temp', 'temp.', 'tmp', 'suhu', 't e m p e r a t u r e'],
    description: 'Ambient / room temperature in degrees Celsius'
  },
  'HUMIDITY': {
    canonical: 'Humidity',
    category: 'METRIC',
    synonyms: ['humidity', 'kelembaban', 'kelembaban udara', 'hum', 'rh', 'h u m i d i t y'],
    description: 'Relative humidity percentage (% RH)'
  },
  'TX_POWER': {
    canonical: 'TX Power',
    category: 'METRIC',
    synonyms: ['tx', 'tx power', 'transmit power', 'daya pancar'],
    description: 'Optical transmission output power in dBm'
  },
  'RX_POWER': {
    canonical: 'RX Power',
    category: 'METRIC',
    synonyms: ['rx', 'rx power', 'receive power', 'daya terima'],
    description: 'Optical reception input power in dBm'
  }
};

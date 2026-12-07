import { DISTRICTS, type District } from './delivery.js';

/**
 * Thanas / upazilas per district (checkout "Select Thana", optional). Dhaka lists the
 * metropolitan thanas customers write as their area, then the district's upazilas.
 */
export const THANAS: Readonly<Record<string, readonly string[]>> = {
  dhaka: [
    'Adabor',
    'Badda',
    'Banani',
    'Bangshal',
    'Bhashantek',
    'Bhatara',
    'Cantonment',
    'Chawkbazar',
    'Dakshinkhan',
    'Darus Salam',
    'Demra',
    'Dhanmondi',
    'Gendaria',
    'Gulshan',
    'Hazaribagh',
    'Jatrabari',
    'Kadamtali',
    'Kafrul',
    'Kalabagan',
    'Kamrangirchar',
    'Khilgaon',
    'Khilkhet',
    'Kotwali',
    'Lalbagh',
    'Mirpur',
    'Mohammadpur',
    'Motijheel',
    'Mugda',
    'New Market',
    'Pallabi',
    'Paltan',
    'Ramna',
    'Rampura',
    'Sabujbagh',
    'Shah Ali',
    'Shahbagh',
    'Shahjahanpur',
    'Sher-e-Bangla Nagar',
    'Shyampur',
    'Sutrapur',
    'Tejgaon',
    'Tejgaon Industrial Area',
    'Turag',
    'Uttara East',
    'Uttara West',
    'Uttarkhan',
    'Vatara',
    'Wari',
    'Airport',
    'Hatirjheel',
    'Rupnagar',
    'Bimanbandar',
    'Dhamrai',
    'Dohar',
    'Keraniganj',
    'Nawabganj',
    'Savar',
    'Ashulia',
  ],
  faridpur: [
    'Alfadanga',
    'Bhanga',
    'Boalmari',
    'Charbhadrasan',
    'Faridpur Sadar',
    'Madhukhali',
    'Nagarkanda',
    'Sadarpur',
    'Saltha',
  ],
  gazipur: ['Gazipur Sadar', 'Kaliakair', 'Kaliganj', 'Kapasia', 'Sreepur', 'Tongi'],
  gopalganj: ['Gopalganj Sadar', 'Kashiani', 'Kotalipara', 'Muksudpur', 'Tungipara'],
  kishoreganj: [
    'Austagram',
    'Bajitpur',
    'Bhairab',
    'Hossainpur',
    'Itna',
    'Karimganj',
    'Katiadi',
    'Kishoreganj Sadar',
    'Kuliarchar',
    'Mithamain',
    'Nikli',
    'Pakundia',
    'Tarail',
  ],
  madaripur: ['Dasar', 'Kalkini', 'Madaripur Sadar', 'Rajoir', 'Shibchar'],
  manikganj: [
    'Daulatpur',
    'Ghior',
    'Harirampur',
    'Manikganj Sadar',
    'Saturia',
    'Shivalaya',
    'Singair',
  ],
  munshiganj: ['Gazaria', 'Lohajang', 'Munshiganj Sadar', 'Sirajdikhan', 'Sreenagar', 'Tongibari'],
  narayanganj: [
    'Araihazar',
    'Bandar',
    'Fatullah',
    'Narayanganj Sadar',
    'Rupganj',
    'Siddhirganj',
    'Sonargaon',
  ],
  narsingdi: ['Belabo', 'Monohardi', 'Narsingdi Sadar', 'Palash', 'Raipura', 'Shibpur'],
  rajbari: ['Baliakandi', 'Goalanda', 'Kalukhali', 'Pangsha', 'Rajbari Sadar'],
  shariatpur: ['Bhedarganj', 'Damudya', 'Gosairhat', 'Naria', 'Shariatpur Sadar', 'Zajira'],
  tangail: [
    'Basail',
    'Bhuapur',
    'Delduar',
    'Dhanbari',
    'Ghatail',
    'Gopalpur',
    'Kalihati',
    'Madhupur',
    'Mirzapur',
    'Nagarpur',
    'Sakhipur',
    'Tangail Sadar',
  ],
  bandarban: [
    'Alikadam',
    'Bandarban Sadar',
    'Lama',
    'Naikhongchhari',
    'Rowangchhari',
    'Ruma',
    'Thanchi',
  ],
  brahmanbaria: [
    'Akhaura',
    'Ashuganj',
    'Bancharampur',
    'Bijoynagar',
    'Brahmanbaria Sadar',
    'Kasba',
    'Nabinagar',
    'Nasirnagar',
    'Sarail',
  ],
  chandpur: [
    'Chandpur Sadar',
    'Faridganj',
    'Haimchar',
    'Hajiganj',
    'Kachua',
    'Matlab Dakshin',
    'Matlab Uttar',
    'Shahrasti',
  ],
  chattogram: [
    'Anwara',
    'Banshkhali',
    'Boalkhali',
    'Chandanaish',
    'Fatikchhari',
    'Hathazari',
    'Karnaphuli',
    'Lohagara',
    'Mirsharai',
    'Patiya',
    'Rangunia',
    'Raozan',
    'Sandwip',
    'Satkania',
    'Sitakunda',
    'Agrabad',
    'Bakalia',
    'Bayazid',
    'Chandgaon',
    'Chawkbazar',
    'Double Mooring',
    'EPZ',
    'Halishahar',
    'Khulshi',
    'Kotwali',
    'Pahartali',
    'Panchlaish',
    'Patenga',
    'Bandar',
  ],
  'coxs-bazar': [
    'Chakaria',
    "Cox's Bazar Sadar",
    'Eidgaon',
    'Kutubdia',
    'Maheshkhali',
    'Pekua',
    'Ramu',
    'Teknaf',
    'Ukhia',
  ],
  cumilla: [
    'Barura',
    'Brahmanpara',
    'Burichang',
    'Chandina',
    'Chauddagram',
    'Cumilla Adarsha Sadar',
    'Cumilla Sadar Dakshin',
    'Daudkandi',
    'Debidwar',
    'Homna',
    'Laksam',
    'Lalmai',
    'Meghna',
    'Monohorgonj',
    'Muradnagar',
    'Nangalkot',
    'Titas',
  ],
  feni: ['Chhagalnaiya', 'Daganbhuiyan', 'Feni Sadar', 'Fulgazi', 'Parshuram', 'Sonagazi'],
  khagrachhari: [
    'Dighinala',
    'Guimara',
    'Khagrachhari Sadar',
    'Lakshmichhari',
    'Mahalchhari',
    'Manikchhari',
    'Matiranga',
    'Panchhari',
    'Ramgarh',
  ],
  lakshmipur: ['Kamalnagar', 'Lakshmipur Sadar', 'Raipur', 'Ramganj', 'Ramgati'],
  noakhali: [
    'Begumganj',
    'Chatkhil',
    'Companiganj',
    'Hatiya',
    'Kabirhat',
    'Noakhali Sadar',
    'Senbagh',
    'Sonaimuri',
    'Subarnachar',
  ],
  rangamati: [
    'Baghaichhari',
    'Barkal',
    'Belaichhari',
    'Juraichhari',
    'Kaptai',
    'Kawkhali',
    'Langadu',
    'Naniarchar',
    'Rajasthali',
    'Rangamati Sadar',
  ],
  bogura: [
    'Adamdighi',
    'Bogura Sadar',
    'Dhunat',
    'Dhupchanchia',
    'Gabtali',
    'Kahaloo',
    'Nandigram',
    'Sariakandi',
    'Shajahanpur',
    'Sherpur',
    'Shibganj',
    'Sonatala',
  ],
  chapainawabganj: ['Bholahat', 'Chapainawabganj Sadar', 'Gomastapur', 'Nachole', 'Shibganj'],
  joypurhat: ['Akkelpur', 'Joypurhat Sadar', 'Kalai', 'Khetlal', 'Panchbibi'],
  naogaon: [
    'Atrai',
    'Badalgachhi',
    'Dhamoirhat',
    'Manda',
    'Mohadevpur',
    'Naogaon Sadar',
    'Niamatpur',
    'Patnitala',
    'Porsha',
    'Raninagar',
    'Sapahar',
  ],
  natore: ['Bagatipara', 'Baraigram', 'Gurudaspur', 'Lalpur', 'Naldanga', 'Natore Sadar', 'Singra'],
  pabna: [
    'Atgharia',
    'Bera',
    'Bhangura',
    'Chatmohar',
    'Faridpur',
    'Ishwardi',
    'Pabna Sadar',
    'Santhia',
    'Sujanagar',
  ],
  rajshahi: [
    'Bagha',
    'Bagmara',
    'Boalia',
    'Charghat',
    'Durgapur',
    'Godagari',
    'Mohanpur',
    'Paba',
    'Puthia',
    'Rajpara',
    'Shah Makhdum',
    'Tanore',
    'Motihar',
  ],
  sirajganj: [
    'Belkuchi',
    'Chauhali',
    'Kamarkhanda',
    'Kazipur',
    'Raiganj',
    'Shahjadpur',
    'Sirajganj Sadar',
    'Tarash',
    'Ullahpara',
  ],
  bagerhat: [
    'Bagerhat Sadar',
    'Chitalmari',
    'Fakirhat',
    'Kachua',
    'Mollahat',
    'Mongla',
    'Morrelganj',
    'Rampal',
    'Sarankhola',
  ],
  chuadanga: ['Alamdanga', 'Chuadanga Sadar', 'Damurhuda', 'Jibannagar'],
  jashore: [
    'Abhaynagar',
    'Bagherpara',
    'Chaugachha',
    'Jhikargachha',
    'Jashore Sadar',
    'Keshabpur',
    'Manirampur',
    'Sharsha',
  ],
  jhenaidah: [
    'Harinakunda',
    'Jhenaidah Sadar',
    'Kaliganj',
    'Kotchandpur',
    'Maheshpur',
    'Shailkupa',
  ],
  khulna: [
    'Batiaghata',
    'Dacope',
    'Daulatpur',
    'Dighalia',
    'Dumuria',
    'Khalishpur',
    'Khan Jahan Ali',
    'Khulna Sadar',
    'Koyra',
    'Paikgachha',
    'Phultala',
    'Rupsha',
    'Sonadanga',
    'Terokhada',
  ],
  kushtia: ['Bheramara', 'Daulatpur', 'Khoksa', 'Kumarkhali', 'Kushtia Sadar', 'Mirpur'],
  magura: ['Magura Sadar', 'Mohammadpur', 'Shalikha', 'Sreepur'],
  meherpur: ['Gangni', 'Meherpur Sadar', 'Mujibnagar'],
  narail: ['Kalia', 'Lohagara', 'Narail Sadar'],
  satkhira: ['Assasuni', 'Debhata', 'Kalaroa', 'Kaliganj', 'Satkhira Sadar', 'Shyamnagar', 'Tala'],
  barguna: ['Amtali', 'Bamna', 'Barguna Sadar', 'Betagi', 'Patharghata', 'Taltali'],
  barishal: [
    'Agailjhara',
    'Babuganj',
    'Bakerganj',
    'Banaripara',
    'Barishal Sadar',
    'Gaurnadi',
    'Hizla',
    'Mehendiganj',
    'Muladi',
    'Wazirpur',
  ],
  bhola: [
    'Bhola Sadar',
    'Burhanuddin',
    'Char Fasson',
    'Daulatkhan',
    'Lalmohan',
    'Manpura',
    'Tazumuddin',
  ],
  jhalokati: ['Jhalokati Sadar', 'Kathalia', 'Nalchity', 'Rajapur'],
  patuakhali: [
    'Bauphal',
    'Dashmina',
    'Dumki',
    'Galachipa',
    'Kalapara',
    'Mirzaganj',
    'Patuakhali Sadar',
    'Rangabali',
  ],
  pirojpur: [
    'Bhandaria',
    'Indurkani',
    'Kawkhali',
    'Mathbaria',
    'Nazirpur',
    'Nesarabad',
    'Pirojpur Sadar',
  ],
  habiganj: [
    'Ajmiriganj',
    'Bahubal',
    'Baniachong',
    'Chunarughat',
    'Habiganj Sadar',
    'Lakhai',
    'Madhabpur',
    'Nabiganj',
    'Shayestaganj',
  ],
  moulvibazar: [
    'Barlekha',
    'Juri',
    'Kamalganj',
    'Kulaura',
    'Moulvibazar Sadar',
    'Rajnagar',
    'Sreemangal',
  ],
  sunamganj: [
    'Bishwambarpur',
    'Chhatak',
    'Derai',
    'Dharamapasha',
    'Dowarabazar',
    'Jagannathpur',
    'Jamalganj',
    'Madhyanagar',
    'Shalla',
    'Shantiganj',
    'Sunamganj Sadar',
    'Tahirpur',
  ],
  sylhet: [
    'Balaganj',
    'Beanibazar',
    'Bishwanath',
    'Companiganj',
    'Dakshin Surma',
    'Fenchuganj',
    'Golapganj',
    'Gowainghat',
    'Jaintiapur',
    'Kanaighat',
    'Osmani Nagar',
    'Sylhet Sadar',
    'Zakiganj',
  ],
  dinajpur: [
    'Birampur',
    'Birganj',
    'Biral',
    'Bochaganj',
    'Chirirbandar',
    'Dinajpur Sadar',
    'Fulbari',
    'Ghoraghat',
    'Hakimpur',
    'Kaharole',
    'Khansama',
    'Nawabganj',
    'Parbatipur',
  ],
  gaibandha: [
    'Fulchhari',
    'Gaibandha Sadar',
    'Gobindaganj',
    'Palashbari',
    'Sadullapur',
    'Saghata',
    'Sundarganj',
  ],
  kurigram: [
    'Bhurungamari',
    'Char Rajibpur',
    'Chilmari',
    'Kurigram Sadar',
    'Nageshwari',
    'Phulbari',
    'Rajarhat',
    'Raomari',
    'Ulipur',
  ],
  lalmonirhat: ['Aditmari', 'Hatibandha', 'Kaliganj', 'Lalmonirhat Sadar', 'Patgram'],
  nilphamari: ['Dimla', 'Domar', 'Jaldhaka', 'Kishoreganj', 'Nilphamari Sadar', 'Saidpur'],
  panchagarh: ['Atwari', 'Boda', 'Debiganj', 'Panchagarh Sadar', 'Tetulia'],
  rangpur: [
    'Badarganj',
    'Gangachara',
    'Kaunia',
    'Mithapukur',
    'Pirgachha',
    'Pirganj',
    'Rangpur Sadar',
    'Taraganj',
  ],
  thakurgaon: ['Baliadangi', 'Haripur', 'Pirganj', 'Ranisankail', 'Thakurgaon Sadar'],
  jamalpur: [
    'Bakshiganj',
    'Dewanganj',
    'Islampur',
    'Jamalpur Sadar',
    'Madarganj',
    'Melandaha',
    'Sarishabari',
  ],
  mymensingh: [
    'Bhaluka',
    'Dhobaura',
    'Fulbaria',
    'Gaffargaon',
    'Gauripur',
    'Haluaghat',
    'Ishwarganj',
    'Muktagachha',
    'Mymensingh Sadar',
    'Nandail',
    'Phulpur',
    'Tarakanda',
    'Trishal',
  ],
  netrokona: [
    'Atpara',
    'Barhatta',
    'Durgapur',
    'Kalmakanda',
    'Kendua',
    'Khaliajuri',
    'Madan',
    'Mohanganj',
    'Netrokona Sadar',
    'Purbadhala',
  ],
  sherpur: ['Jhenaigati', 'Nakla', 'Nalitabari', 'Sherpur Sadar', 'Sreebardi'],
};

/** Dhaka areas customers write that aren't thana names (or that a smaller district shares). */
const DHAKA_AREAS: readonly string[] = [
  'Mirpur',
  'Mohakhali',
  'Farmgate',
  'Karwan Bazar',
  'Kawran Bazar',
  'Shyamoli',
  'Agargaon',
  'Bashundhara',
  'Baridhara',
  'Niketon',
  'Malibagh',
  'Mouchak',
  'Moghbazar',
  'Banasree',
  'Aftabnagar',
  'Basabo',
  'Mohammadpur',
  'Lalmatia',
  'Kallyanpur',
  'Gabtoli',
  'Kazipara',
  'Shewrapara',
  'Ibrahimpur',
  'Nikunja',
  'Kuril',
  'Notun Bazar',
  'Jigatola',
  'Elephant Road',
  'Azimpur',
  'Puran Dhaka',
  'Old Dhaka',
  'Sadarghat',
  'Postogola',
  'Dholaipar',
  'Uttara',
  'Diabari',
  'Abdullahpur',
  'Kakrail',
  'Segunbagicha',
  'Shantinagar',
  'Siddheswari',
  'Eskaton',
  'Hatirpool',
  'Green Road',
  'Panthapath',
  'Kathalbagan',
  'Rayer Bazar',
  'Ashkona',
  'Merul',
  'Gulistan',
  'Purana Paltan',
];

/** Words too common (or shared by several districts) to point to one district. */
const AMBIGUOUS = new Set(['sadar', 'kotwali', 'bandar', 'airport', 'cantonment']);

const norm = (s: string) =>
  s
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9ঀ-৿]+/g, ' ')
    .trim();

/** Whole-word "contains" on normalized text. */
const has = (text: string, phrase: string) => {
  const p = norm(phrase);
  return p.length > 2 && ` ${text} `.includes(` ${p} `);
};

/** Thana names that belong to only one district (so finding one names the district). */
const UNIQUE_THANAS: readonly [string, string][] = (() => {
  const seen = new Map<string, string[]>();
  for (const [district, list] of Object.entries(THANAS)) {
    for (const t of list) seen.set(norm(t), [...(seen.get(norm(t)) ?? []), district]);
  }
  return [...seen]
    .filter(([t, ds]) => ds.length === 1 && !AMBIGUOUS.has(t))
    .map(([t, ds]): [string, string] => [t, ds[0]!])
    .sort((a, b) => b[0].length - a[0].length);
})();

export interface AddressGuess {
  district: District;
  /** The thana found in the address, when it is on the district's list. */
  thana: string | null;
}

/**
 * Checkout auto-fill: the district (and thana) an address names, e.g. "House 12, Road 5,
 * Mirpur 10, Dhaka" → Dhaka / Mirpur. A district name wins; else a thana or area that belongs
 * to only one district. Null when nothing (or something ambiguous) is found.
 */
export function guessDistrict(address: string): AddressGuess | null {
  const text = norm(address);
  if (text.length < 3) return null;
  const thanaIn = (key: string) =>
    [...(THANAS[key] ?? [])]
      .sort((a, b) => b.length - a.length)
      .find((t) => !AMBIGUOUS.has(norm(t)) && has(text, t)) ?? null;

  // a district's own name (English, older spellings or Bangla); the last one written wins
  // ("Savar, Dhaka" → Dhaka), since addresses end with the district
  let best: { district: District; at: number } | null = null;
  for (const d of DISTRICTS) {
    for (const name of [d.name, d.bn, ...(d.aliases ? [d.aliases] : [])]) {
      const p = norm(name);
      if (p.length < 3) continue;
      const at = ` ${text} `.lastIndexOf(` ${p} `);
      if (at >= 0 && (!best || at > best.at)) best = { district: d, at };
    }
  }
  if (best) return { district: best.district, thana: thanaIn(best.district.key) };

  const dhaka = DISTRICTS.find((d) => d.key === 'dhaka');
  if (dhaka && DHAKA_AREAS.some((area) => has(text, area))) {
    return { district: dhaka, thana: thanaIn('dhaka') };
  }
  for (const [thana, key] of UNIQUE_THANAS) {
    if (has(text, thana)) {
      const district = DISTRICTS.find((d) => d.key === key);
      if (district) return { district, thana: thanaIn(key) };
    }
  }
  return null;
}

export interface AreaSuggestion {
  /** "Mirpur, Dhaka" */
  label: string;
  /** Area / thana typed into the address ("Mirpur"); empty for a district on its own. */
  area: string;
  district: District;
}

/** Every area customers pick from: Dhaka's areas, then each district's thanas, then districts. */
const AREA_INDEX: readonly { area: string; district: District; words: string }[] = (() => {
  const byKey = new Map(DISTRICTS.map((d) => [d.key, d]));
  const out: { area: string; district: District; words: string }[] = [];
  const seen = new Set<string>();
  const add = (area: string, district: District | undefined) => {
    const id = `${norm(area)}|${district?.key}`;
    if (!district || seen.has(id)) return;
    seen.add(id);
    out.push({ area, district, words: norm(`${area} ${district.name} ${district.bn}`) });
  };
  for (const a of DHAKA_AREAS) add(a, byKey.get('dhaka'));
  for (const [key, list] of Object.entries(THANAS)) for (const t of list) add(t, byKey.get(key));
  for (const d of DISTRICTS)
    out.push({ area: '', district: d, words: norm(`${d.name} ${d.bn} ${d.aliases ?? ''}`) });
  return out;
})();

/**
 * Checkout address suggestions for the part being typed (after the last comma), e.g.
 * "House 5, Road 2, mirp" → "Mirpur, Dhaka", "Mirpur 10, Dhaka"… Matches the start of a word,
 * English or Bangla district names. Pick one with `applyAreaSuggestion()`.
 */
export function suggestAreas(address: string, limit = 6): AreaSuggestion[] {
  const part = norm(address.split(',').at(-1) ?? '');
  if (part.length < 2) return [];
  const starts = (words: string) => words.startsWith(part) || words.includes(` ${part}`);
  const scored = AREA_INDEX.filter((e) => starts(e.words)).map((e) => ({
    e,
    // the area's own name first, then a district's name; shorter names first
    rank: norm(e.area || e.district.name).startsWith(part) ? 0 : starts(norm(e.area)) ? 1 : 2,
  }));
  scored.sort((a, b) => a.rank - b.rank || a.e.area.length - b.e.area.length);
  return scored.slice(0, limit).map(({ e }) => ({
    label: e.area ? `${e.area}, ${e.district.name}` : e.district.name,
    area: e.area,
    district: e.district,
  }));
}

/** Replaces the part being typed with the picked "Area, District" (keeps house / road before it). */
export function applyAreaSuggestion(address: string, s: AreaSuggestion): string {
  const cut = address.lastIndexOf(',');
  const before = cut >= 0 ? address.slice(0, cut + 1).trim() : '';
  return `${before ? `${before} ` : ''}${s.label}`;
}

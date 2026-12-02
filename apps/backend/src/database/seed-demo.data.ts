import type {
  ChargeLineType,
  PaymentMethod,
  RoomStatus,
  UtilityBillingMode,
} from '@rent/shared-types';

export interface SeedBuildingUtilityBlueprint {
  name: string;
  lineType: Extract<ChargeLineType, 'UTILITY' | 'SERVICE_FEE'>;
  billingMode: UtilityBillingMode;
  defaultAmountCents: number;
  unitLabel?: string;
  unitRateCents?: number;
}

export interface SeedRoomBlueprint {
  roomNumber: string;
  floor: number;
  roomType: string;
  sizeSqm: number;
  monthlyRateCents: number;
  targetStatus: RoomStatus;
  notes: string;
}

export interface SeedBuildingBlueprint {
  code: string;
  name: string;
  address: string;
  totalFloors: number;
  defaultVatEnabled: boolean;
  defaultWithholdingRateBps: number;
  notes: string;
  utilities: SeedBuildingUtilityBlueprint[];
  rooms: SeedRoomBlueprint[];
}

export interface SeedTenantBlueprint {
  fullName: string;
  phone: string;
  email: string;
  idNumber: string;
  emergencyContact: string;
}

export const DEMO_BUILDING_BLUEPRINTS: SeedBuildingBlueprint[] = [
  {
    code: 'BLD-BOLE',
    name: 'Bole Atlas Tower',
    address: 'Bole Atlas Road, Woreda 03, Addis Ababa',
    totalFloors: 5,
    defaultVatEnabled: true,
    defaultWithholdingRateBps: 200,
    notes: 'Mixed commercial retail and office tower (15% VAT + 2% WHT default).',
    utilities: [
      {
        name: 'Fiber Internet',
        lineType: 'SERVICE_FEE',
        billingMode: 'FIXED',
        defaultAmountCents: 180_000,
      },
      {
        name: 'Generator & Security',
        lineType: 'SERVICE_FEE',
        billingMode: 'FIXED',
        defaultAmountCents: 120_000,
      },
      {
        name: 'Water Supply',
        lineType: 'UTILITY',
        billingMode: 'VARIABLE',
        defaultAmountCents: 65_000,
      },
      {
        name: 'Electricity',
        lineType: 'UTILITY',
        billingMode: 'METERED',
        defaultAmountCents: 0,
        unitLabel: 'kWh',
        unitRateCents: 650,
      },
    ],
    rooms: [
      {
        roomNumber: 'G-01',
        floor: 0,
        roomType: 'Flagship Retail Shop',
        sizeSqm: 145,
        monthlyRateCents: 6_500_000,
        targetStatus: 'OCCUPIED',
        notes:
          'Street-facing double-height retail showroom with tempered glass frontage, private storage bay, and dedicated 3-phase power.',
      },
      {
        roomNumber: 'G-02',
        floor: 0,
        roomType: 'Corner Cafe Space',
        sizeSqm: 112,
        monthlyRateCents: 5_200_000,
        targetStatus: 'OCCUPIED',
        notes:
          'Corner ground-floor unit with outdoor patio apron, grease-trap plumbing rough-in, and high foot-traffic entrance.',
      },
      {
        roomNumber: '101',
        floor: 1,
        roomType: 'Showroom',
        sizeSqm: 96,
        monthlyRateCents: 4_200_000,
        targetStatus: 'OCCUPIED',
        notes:
          'Open-plan first-floor showroom overlooking Bole Atlas Road with recessed track lighting and private washroom.',
      },
      {
        roomNumber: '102',
        floor: 1,
        roomType: 'Commercial Suite',
        sizeSqm: 78,
        monthlyRateCents: 3_600_000,
        targetStatus: 'OCCUPIED',
        notes:
          'Partitioned reception plus two client consultation rooms, dual fiber drops, and elevator landing visibility.',
      },
      {
        roomNumber: '103',
        floor: 1,
        roomType: 'Retail Office',
        sizeSqm: 68,
        monthlyRateCents: 3_200_000,
        targetStatus: 'VACANT',
        notes:
          'Ready-to-occupy office with acoustic ceiling tiles, built-in kitchenette counter, and 1 reserved basement bay.',
      },
      {
        roomNumber: '201',
        floor: 2,
        roomType: 'Executive Office',
        sizeSqm: 84,
        monthlyRateCents: 3_800_000,
        targetStatus: 'OCCUPIED',
        notes:
          'South-facing corner executive suite with private glass conference room and split-unit AC pre-installed.',
      },
      {
        roomNumber: '202',
        floor: 2,
        roomType: 'Consulting Office',
        sizeSqm: 72,
        monthlyRateCents: 3_400_000,
        targetStatus: 'OCCUPIED',
        notes:
          'Quiet east-wing office configured for 8 workstations, lockable server closet, and shared pantry access.',
      },
      {
        roomNumber: '203',
        floor: 2,
        roomType: 'Studio Office',
        sizeSqm: 58,
        monthlyRateCents: 2_800_000,
        targetStatus: 'MAINTENANCE',
        notes:
          'Compact creative studio currently undergoing HVAC duct cleaning and fresh interior repainting.',
      },
      {
        roomNumber: '301',
        floor: 3,
        roomType: 'Tech Floor Wing',
        sizeSqm: 120,
        monthlyRateCents: 4_800_000,
        targetStatus: 'OCCUPIED',
        notes:
          'Half-floor open workspace with raised floor cabling trays, backup UPS tie-in, and two soundproof call booths.',
      },
      {
        roomNumber: '302',
        floor: 3,
        roomType: 'Agency Suite',
        sizeSqm: 76,
        monthlyRateCents: 3_500_000,
        targetStatus: 'OCCUPIED',
        notes:
          'Bright open studio with full-height windows, whiteboard feature wall, and private washroom.',
      },
      {
        roomNumber: '401',
        floor: 4,
        roomType: 'Penthouse Office',
        sizeSqm: 138,
        monthlyRateCents: 5_500_000,
        targetStatus: 'OCCUPIED',
        notes:
          'Top-floor skyline suite featuring wrap-around terrace access, boardroom, and private kitchenette.',
      },
      {
        roomNumber: '402',
        floor: 4,
        roomType: 'Boardroom Suite',
        sizeSqm: 88,
        monthlyRateCents: 3_900_000,
        targetStatus: 'VACANT',
        notes:
          'Vacant top-floor executive office with glazed meeting room, natural cross-ventilation, and 2 parking slots.',
      },
    ],
  },
  {
    code: 'BLD-KAZ',
    name: 'Kazanchis Business Hub',
    address: 'Guinea Conakry Street, Kazanchis, Addis Ababa',
    totalFloors: 4,
    defaultVatEnabled: true,
    defaultWithholdingRateBps: 0,
    notes: 'Modern NGO & corporate office building with VAT enabled.',
    utilities: [
      {
        name: 'Lobby & Elevator Cleaning',
        lineType: 'SERVICE_FEE',
        billingMode: 'FIXED',
        defaultAmountCents: 95_000,
      },
      {
        name: 'Municipal Water',
        lineType: 'UTILITY',
        billingMode: 'VARIABLE',
        defaultAmountCents: 50_000,
      },
      {
        name: 'Power Meter',
        lineType: 'UTILITY',
        billingMode: 'METERED',
        defaultAmountCents: 0,
        unitLabel: 'kWh',
        unitRateCents: 600,
      },
    ],
    rooms: [
      {
        roomNumber: '101',
        floor: 1,
        roomType: 'Bank Branch Space',
        sizeSqm: 132,
        monthlyRateCents: 5_800_000,
        targetStatus: 'OCCUPIED',
        notes:
          'High-security ground-level annex with reinforced strongroom partition, ATM alcove, and dual entry doors.',
      },
      {
        roomNumber: '102',
        floor: 1,
        roomType: 'Travel Agency',
        sizeSqm: 62,
        monthlyRateCents: 2_900_000,
        targetStatus: 'OCCUPIED',
        notes:
          'Front-lobby commercial unit ideal for walk-in customer desks, fitted with glazed partition and counter cabling.',
      },
      {
        roomNumber: '201',
        floor: 2,
        roomType: 'Corporate Suite',
        sizeSqm: 78,
        monthlyRateCents: 3_400_000,
        targetStatus: 'OCCUPIED',
        notes:
          'Main conference room plus three enclosed manager offices overlooking Guinea Conakry Street.',
      },
      {
        roomNumber: '202',
        floor: 2,
        roomType: 'Law Office',
        sizeSqm: 66,
        monthlyRateCents: 3_100_000,
        targetStatus: 'OCCUPIED',
        notes:
          'Sound-insulated private chambers with built-in document shelving and reception desk nook.',
      },
      {
        roomNumber: '203',
        floor: 2,
        roomType: 'Audit Office',
        sizeSqm: 56,
        monthlyRateCents: 2_700_000,
        targetStatus: 'VACANT',
        notes:
          'Vacant quiet rear-wing suite with fresh LED panel lighting, archive store room, and backup generator feed.',
      },
      {
        roomNumber: '301',
        floor: 3,
        roomType: 'NGO Country Office',
        sizeSqm: 110,
        monthlyRateCents: 4_600_000,
        targetStatus: 'OCCUPIED',
        notes:
          'Full east wing with open desk hall, program director office, kitchenette, and two restrooms.',
      },
      {
        roomNumber: '302',
        floor: 3,
        roomType: 'Clinic Annex',
        sizeSqm: 74,
        monthlyRateCents: 3_300_000,
        targetStatus: 'OCCUPIED',
        notes:
          'Washable vinyl flooring, handwash sinks in two consultation rooms, and elevator stretcher clearance.',
      },
      {
        roomNumber: '401',
        floor: 4,
        roomType: 'Executive Wing',
        sizeSqm: 92,
        monthlyRateCents: 4_100_000,
        targetStatus: 'OCCUPIED',
        notes:
          'Top-floor corner suite with private waiting lounge, abundant daylight, and acoustic glass partitions.',
      },
      {
        roomNumber: '402',
        floor: 4,
        roomType: 'Training Room',
        sizeSqm: 54,
        monthlyRateCents: 2_500_000,
        targetStatus: 'MAINTENANCE',
        notes:
          'Seminar room temporarily closed for projector ceiling mount upgrade and power outlet rewiring.',
      },
      {
        roomNumber: '403',
        floor: 4,
        roomType: 'Compact Office',
        sizeSqm: 44,
        monthlyRateCents: 2_200_000,
        targetStatus: 'VACANT',
        notes:
          'Vacant starter office for 4–5 staff, ceramic tile finish, ready for immediate key handover.',
      },
    ],
  },
  {
    code: 'BLD-PIA',
    name: 'Piassa Heritage Suites',
    address: 'Churchill Avenue, Arada Sub-City, Addis Ababa',
    totalFloors: 3,
    defaultVatEnabled: false,
    defaultWithholdingRateBps: 0,
    notes: 'Central residential & boutique studio building.',
    utilities: [
      {
        name: 'Shared Wi-Fi',
        lineType: 'SERVICE_FEE',
        billingMode: 'FIXED',
        defaultAmountCents: 100_000,
      },
      {
        name: 'Water & Sanitation',
        lineType: 'UTILITY',
        billingMode: 'VARIABLE',
        defaultAmountCents: 40_000,
      },
      {
        name: 'Sub-Meter Electricity',
        lineType: 'UTILITY',
        billingMode: 'METERED',
        defaultAmountCents: 0,
        unitLabel: 'kWh',
        unitRateCents: 500,
      },
    ],
    rooms: [
      {
        roomNumber: '1A',
        floor: 1,
        roomType: 'Bookshop Unit',
        sizeSqm: 48,
        monthlyRateCents: 2_100_000,
        targetStatus: 'OCCUPIED',
        notes:
          'Heritage street-level shop along Churchill Avenue with timber display shelving and high ceiling.',
      },
      {
        roomNumber: '1B',
        floor: 1,
        roomType: 'Pharmacy Space',
        sizeSqm: 58,
        monthlyRateCents: 2_600_000,
        targetStatus: 'OCCUPIED',
        notes:
          'Dedicated dispensary backroom, cold-storage backup socket, and bright corner street signage.',
      },
      {
        roomNumber: '2A',
        floor: 2,
        roomType: '2BR Apartment',
        sizeSqm: 76,
        monthlyRateCents: 2_400_000,
        targetStatus: 'OCCUPIED',
        notes:
          'Renovated heritage flat with hardwood parlor floor, fitted closed kitchen, and Juliet balcony.',
      },
      {
        roomNumber: '2B',
        floor: 2,
        roomType: '1BR Apartment',
        sizeSqm: 52,
        monthlyRateCents: 1_750_000,
        targetStatus: 'OCCUPIED',
        notes:
          'Cozy sunlit one-bedroom residence facing the quiet inner courtyard with built-in wardrobe.',
      },
      {
        roomNumber: '2C',
        floor: 2,
        roomType: 'Studio Suite',
        sizeSqm: 36,
        monthlyRateCents: 1_450_000,
        targetStatus: 'VACANT',
        notes:
          'Vacant boutique studio with open kitchenette, hot-water boiler, and fiber Wi-Fi access point.',
      },
      {
        roomNumber: '3A',
        floor: 3,
        roomType: '2BR Terrace',
        sizeSqm: 84,
        monthlyRateCents: 2_550_000,
        targetStatus: 'OCCUPIED',
        notes:
          'Top-floor two-bedroom apartment opening onto a private tiled terrace with mountain views.',
      },
      {
        roomNumber: '3B',
        floor: 3,
        roomType: '1BR Apartment',
        sizeSqm: 54,
        monthlyRateCents: 1_800_000,
        targetStatus: 'OCCUPIED',
        notes:
          'Quiet upper-floor apartment with cross-breeze windows, renovated shower room, and storage nook.',
      },
      {
        roomNumber: '3C',
        floor: 3,
        roomType: 'Studio Suite',
        sizeSqm: 34,
        monthlyRateCents: 1_400_000,
        targetStatus: 'MAINTENANCE',
        notes:
          'Top-floor studio currently having bathroom tiling regrouted and water pressure valve replaced.',
      },
    ],
  },
  {
    code: 'BLD-CMC',
    name: 'CMC Summit Residences',
    address: 'CMC Michael Road, Yeka Sub-City, Addis Ababa',
    totalFloors: 4,
    defaultVatEnabled: false,
    defaultWithholdingRateBps: 0,
    notes: 'Family residential apartments with compound security.',
    utilities: [
      {
        name: 'Compound Security',
        lineType: 'SERVICE_FEE',
        billingMode: 'FIXED',
        defaultAmountCents: 80_000,
      },
      {
        name: 'Water Bill',
        lineType: 'UTILITY',
        billingMode: 'VARIABLE',
        defaultAmountCents: 45_000,
      },
    ],
    rooms: [
      {
        roomNumber: '101',
        floor: 1,
        roomType: '3BR Family Apt',
        sizeSqm: 118,
        monthlyRateCents: 3_100_000,
        targetStatus: 'OCCUPIED',
        notes:
          'Spacious ground-floor three-bedroom family unit with garden veranda, maid room, and gated parking.',
      },
      {
        roomNumber: '102',
        floor: 1,
        roomType: '2BR Apartment',
        sizeSqm: 84,
        monthlyRateCents: 2_300_000,
        targetStatus: 'OCCUPIED',
        notes:
          'Bright two-bedroom apartment with open living-dining area, laundry balcony, and solar water heater.',
      },
      {
        roomNumber: '201',
        floor: 2,
        roomType: '3BR Family Apt',
        sizeSqm: 120,
        monthlyRateCents: 3_150_000,
        targetStatus: 'OCCUPIED',
        notes:
          'Second-floor three-bedroom residence with master en-suite bath, modern kitchen cabinetry, and store.',
      },
      {
        roomNumber: '202',
        floor: 2,
        roomType: '2BR Apartment',
        sizeSqm: 85,
        monthlyRateCents: 2_350_000,
        targetStatus: 'VACANT',
        notes:
          'Vacant family flat freshly painted and inspected; dual water tank backup and 1 shaded parking bay.',
      },
      {
        roomNumber: '301',
        floor: 3,
        roomType: '3BR Family Apt',
        sizeSqm: 122,
        monthlyRateCents: 3_200_000,
        targetStatus: 'OCCUPIED',
        notes:
          'Upper-floor three-bedroom apartment with quiet south exposure, spacious corridor closets, and balcony.',
      },
      {
        roomNumber: '302',
        floor: 3,
        roomType: '2BR Apartment',
        sizeSqm: 86,
        monthlyRateCents: 2_400_000,
        targetStatus: 'OCCUPIED',
        notes:
          'Well-lit two-bedroom residence overlooking the residential compound courtyard with laundry alcove.',
      },
      {
        roomNumber: '401',
        floor: 4,
        roomType: 'Penthouse 3BR',
        sizeSqm: 152,
        monthlyRateCents: 3_800_000,
        targetStatus: 'OCCUPIED',
        notes:
          'Expansive top-floor family penthouse featuring wrap-around sunset terrace and two covered parking spaces.',
      },
      {
        roomNumber: '402',
        floor: 4,
        roomType: '1BR Guest Flat',
        sizeSqm: 55,
        monthlyRateCents: 1_750_000,
        targetStatus: 'VACANT',
        notes:
          'Vacant fourth-floor one-bedroom suite with sweeping Yeka hillside view and low evening noise.',
      },
    ],
  },
];

export const DEMO_TENANT_NAMES: SeedTenantBlueprint[] = [
  {
    fullName: 'Selam Trading PLC',
    phone: '+251911204411',
    email: 'accounts@selamtrading.et',
    idNumber: 'TIN-004819221',
    emergencyContact: 'Mulugeta Bekele (+251911204400)',
  },
  {
    fullName: 'Abyssinia Roast & Cafe',
    phone: '+251911338820',
    email: 'finance@abyssiniaroast.et',
    idNumber: 'TIN-009182344',
    emergencyContact: 'Rahel Tsegaye (+251911338821)',
  },
  {
    fullName: 'Nile Horizon Logistics',
    phone: '+251912445510',
    email: 'ops@nilehorizon.et',
    idNumber: 'TIN-003881120',
    emergencyContact: 'Dawit Tesfaye (+251912445511)',
  },
  {
    fullName: 'Kidan Engineering PLC',
    phone: '+251911776622',
    email: 'admin@kidaneng.et',
    idNumber: 'TIN-007652198',
    emergencyContact: 'Yohannes Girma (+251911776623)',
  },
  {
    fullName: 'Addis Cloud Solutions',
    phone: '+251922889900',
    email: 'billing@addiscloud.et',
    idNumber: 'TIN-008812310',
    emergencyContact: 'Elias Worku (+251922889901)',
  },
  {
    fullName: 'Alemayehu & Associates Law',
    phone: '+251911554433',
    email: 'office@alemlaw.et',
    idNumber: 'ETH-ID-88412',
    emergencyContact: 'Tigist Haile (+251911554434)',
  },
  {
    fullName: 'Zemen Media Studio',
    phone: '+251913667788',
    email: 'studio@zemenmedia.et',
    idNumber: 'TIN-006123987',
    emergencyContact: 'Henok Desta (+251913667789)',
  },
  {
    fullName: 'Bole Peak Consulting',
    phone: '+251911908070',
    email: 'info@bolepeak.et',
    idNumber: 'TIN-005543219',
    emergencyContact: 'Sara Mengistu (+251911908071)',
  },
  {
    fullName: 'EthioMed Diagnostics',
    phone: '+251914112233',
    email: 'accounts@ethiomed.et',
    idNumber: 'TIN-001122990',
    emergencyContact: 'Dr. Tesfaye Hailu (+251914112234)',
  },
  {
    fullName: 'Mekdes Alemu',
    phone: '+251911456789',
    email: 'mekdes.alemu@mail.et',
    idNumber: 'ETH-ID-55102',
    emergencyContact: 'Kebede Alemu (+251911456780)',
  },
  {
    fullName: 'Awash Microfinance Branch',
    phone: '+251911678912',
    email: 'branch.kaz@awashmf.et',
    idNumber: 'TIN-002211443',
    emergencyContact: 'Tadesse Negeri (+251911678913)',
  },
  {
    fullName: 'Sheba Tours & Travel',
    phone: '+251912789012',
    email: 'bookings@shebatours.et',
    idNumber: 'TIN-006677123',
    emergencyContact: 'Bethelhem Kassahun (+251912789013)',
  },
  {
    fullName: 'Horn Relief Foundation',
    phone: '+251911880011',
    email: 'addis@hornrelief.org',
    idNumber: 'NGO-4491',
    emergencyContact: 'Samuel Desta (+251911880012)',
  },
  {
    fullName: 'Fikirte Assefa & Partners',
    phone: '+251913440099',
    email: 'audit@fikirtecpa.et',
    idNumber: 'TIN-009988112',
    emergencyContact: 'Fikirte Assefa (+251913440098)',
  },
  {
    fullName: 'Kazanchis Dental Clinic',
    phone: '+251911302010',
    email: 'care@kazdental.et',
    idNumber: 'TIN-003344551',
    emergencyContact: 'Dr. Meron Tadesse (+251911302011)',
  },
  {
    fullName: 'Amanuel Gebremariam',
    phone: '+251912990088',
    email: 'amanuel.g@mail.et',
    idNumber: 'ETH-ID-33910',
    emergencyContact: 'Hanna Gebre (+251912990089)',
  },
  {
    fullName: 'Unity Legal Chambers',
    phone: '+251911229944',
    email: 'chambers@unitylaw.et',
    idNumber: 'TIN-004455661',
    emergencyContact: 'Girma Wolde (+251911229945)',
  },
  {
    fullName: 'Arada Heritage Bookshop',
    phone: '+251911441122',
    email: 'sales@aradabooks.et',
    idNumber: 'TIN-007711223',
    emergencyContact: 'Tewodros Asfaw (+251911441123)',
  },
  {
    fullName: 'Blue Nile Pharmacy',
    phone: '+251912334455',
    email: 'rx@bluenilerx.et',
    idNumber: 'TIN-008822334',
    emergencyContact: 'Beza Tsegaye (+251912334456)',
  },
  {
    fullName: 'Abebe Kebede',
    phone: '+251911223344',
    email: 'abebe.kebede@mail.et',
    idNumber: 'ETH-ID-10293',
    emergencyContact: 'Aster Kebede (+251911223345)',
  },
  {
    fullName: 'Lidya Solomon',
    phone: '+251913556677',
    email: 'lidya.s@mail.et',
    idNumber: 'ETH-ID-20481',
    emergencyContact: 'Solomon Tekle (+251913556678)',
  },
  {
    fullName: 'Nahom Tesfaye',
    phone: '+251914667788',
    email: 'nahom.t@mail.et',
    idNumber: 'ETH-ID-30912',
    emergencyContact: 'Ruth Tesfaye (+251914667789)',
  },
  {
    fullName: 'Helen Berhane',
    phone: '+251911778899',
    email: 'helen.b@mail.et',
    idNumber: 'ETH-ID-40823',
    emergencyContact: 'Berhane Kidane (+251911778890)',
  },
  {
    fullName: 'Daniel Mekonnen',
    phone: '+251912889977',
    email: 'daniel.m@mail.et',
    idNumber: 'ETH-ID-50114',
    emergencyContact: 'Marta Mekonnen (+251912889978)',
  },
  {
    fullName: 'Kaleb Tadesse',
    phone: '+251911991122',
    email: 'kaleb.t@mail.et',
    idNumber: 'ETH-ID-60711',
    emergencyContact: 'Saba Tadesse (+251911991123)',
  },
  {
    fullName: 'Frehiwot Lemma',
    phone: '+251913119922',
    email: 'frehiwot.l@mail.et',
    idNumber: 'ETH-ID-70442',
    emergencyContact: 'Lemma Ayele (+251913119923)',
  },
  {
    fullName: 'Biniyam Hailu',
    phone: '+251914228833',
    email: 'biniyam.h@mail.et',
    idNumber: 'ETH-ID-80229',
    emergencyContact: 'Genet Hailu (+251914228834)',
  },
  {
    fullName: 'Meseret Bekele',
    phone: '+251911337744',
    email: 'meseret.b@mail.et',
    idNumber: 'ETH-ID-90118',
    emergencyContact: 'Bekele Shiferaw (+251911337745)',
  },
  {
    fullName: 'Robel Tefera',
    phone: '+251912446655',
    email: 'robel.t@mail.et',
    idNumber: 'ETH-ID-91204',
    emergencyContact: 'Tigist Tefera (+251912446656)',
  },
  {
    fullName: 'Tsion Assefa',
    phone: '+251913554422',
    email: 'tsion.a@mail.et',
    idNumber: 'ETH-ID-92418',
    emergencyContact: 'Assefa Kassa (+251913554423)',
  },
  {
    fullName: 'Eyob Negash',
    phone: '+251914663311',
    email: 'eyob.n@mail.et',
    idNumber: 'ETH-ID-93602',
    emergencyContact: 'Negash Woldemariam (+251914663312)',
  },
  {
    fullName: 'Mahlet Girma',
    phone: '+251911552200',
    email: 'mahlet.g@mail.et',
    idNumber: 'ETH-ID-94511',
    emergencyContact: 'Girma Feyisa (+251911552201)',
  },
];

export const HISTORICAL_TENANT_NAMES: SeedTenantBlueprint[] = [
  {
    fullName: 'EthioLink Courier Services',
    phone: '+251911112201',
    email: 'billing@ethiolink.et',
    idNumber: 'TIN-001928371',
    emergencyContact: 'Solomon Abate (+251911112202)',
  },
  {
    fullName: 'Tana Agro Exports',
    phone: '+251911112203',
    email: 'ops@tanaagro.et',
    idNumber: 'TIN-002938472',
    emergencyContact: 'Melaku Fantahun (+251911112204)',
  },
  {
    fullName: 'Dashen Creative Lab',
    phone: '+251911112205',
    email: 'hello@dashenlab.et',
    idNumber: 'TIN-003948573',
    emergencyContact: 'Nardos Yilma (+251911112206)',
  },
  {
    fullName: 'Yonas Kebede',
    phone: '+251911112207',
    email: 'yonas.k@mail.et',
    idNumber: 'ETH-ID-77120',
    emergencyContact: 'Hiwot Kebede (+251911112208)',
  },
  {
    fullName: 'Kalkidan Mulu',
    phone: '+251911112209',
    email: 'kalkidan.m@mail.et',
    idNumber: 'ETH-ID-77121',
    emergencyContact: 'Mulu Tesfaye (+251911112210)',
  },
  {
    fullName: 'Bruk Teshome',
    phone: '+251911112211',
    email: 'bruk.t@mail.et',
    idNumber: 'ETH-ID-77122',
    emergencyContact: 'Teshome Ayele (+251911112212)',
  },
];

export const DEMO_EXPENSE_TEMPLATES: Array<{
  title: string;
  category: string;
  vendor: string;
  minCents: number;
  maxCents: number;
}> = [
  {
    title: 'Elevator Preventive Maintenance',
    category: 'Elevator & HVAC',
    vendor: 'EthioLift Engineering',
    minCents: 650_000,
    maxCents: 1_250_000,
  },
  {
    title: 'Monthly Guard & Patrol Contract',
    category: 'Security & Cleaning',
    vendor: 'Shield Security Services',
    minCents: 800_000,
    maxCents: 1_400_000,
  },
  {
    title: 'Generator Diesel Refill',
    category: 'Utilities & Common Power',
    vendor: 'TotalEnergies Ethiopia',
    minCents: 450_000,
    maxCents: 1_100_000,
  },
  {
    title: 'Corridor & Restroom Sanitization',
    category: 'Security & Cleaning',
    vendor: 'CleanSpace Addis PLC',
    minCents: 280_000,
    maxCents: 520_000,
  },
  {
    title: 'Plumbing & Pump Servicing',
    category: 'Maintenance',
    vendor: 'Abay Mechanical Works',
    minCents: 220_000,
    maxCents: 680_000,
  },
  {
    title: 'Annual Fire Safety & Insurance Renewal',
    category: 'Insurance',
    vendor: 'Nyala Insurance S.C.',
    minCents: 900_000,
    maxCents: 1_650_000,
  },
];

export const PAYMENT_METHODS_ROTATION: PaymentMethod[] = [
  'BANK_TRANSFER',
  'MOBILE_MONEY',
  'CASH',
  'CHECK',
];

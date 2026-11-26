/* Farm Tracker - configuration. Paste your Supabase PUBLIC values below (Project settings > API).
   Never put the service-role key here. */
window.CFG = {
  SUPABASE_URL: 'https://kslltzncdzucxhjzfqdt.supabase.co/rest/v1/',
  SUPABASE_ANON_KEY: 'sb_publishable_gbmm6wlEiO3PgQGZiq2xWw_ZtvsTK-b',
  VERSION: '1.0.0',
  TZ: 'Africa/Kampala',
  CURRENCY: 'UGX',
  ACCESS_DAYS: 14,          // cached access expires after this many days without an online check
  LOCK_MINUTES: 10,         // auto-lock after inactivity (editable in Settings)
  PAGE: 20,
  species: {
    cattle: { label: 'Cattle', one: 'Cow', color: '#9D00FF', gestation: 283, breeds: ['Local', 'Ankole', 'Boran'] },
    goat:   { label: 'Goats',  one: 'Goat', color: '#C2410C', gestation: 150, breeds: ['Local', 'Mubende', 'Boer'] }
  },
  // Class thresholds in months (PDF section 3). Editable per farm in Settings.
  thresholds: {
    cattle: { calf: 12, heiferUntil: 36 },
    goat:   { kid: 6, doeling: 12 }
  },
  reminders: { vaccDays: 14, deliveryDays: 14, withdrawalDays: 7, pendingSyncHours: 24 },
  // Starter list only - the veterinary officer must confirm vaccines, diseases and schedules.
  vaccines: [
    { name: 'FMD vaccine', disease: 'Foot and mouth disease', sp: ['cattle', 'goat'] },
    { name: 'Anthrax vaccine', disease: 'Anthrax', sp: ['cattle', 'goat'] },
    { name: 'Blackleg vaccine', disease: 'Blackleg', sp: ['cattle'] },
    { name: 'LSD vaccine', disease: 'Lumpy skin disease', sp: ['cattle'] },
    { name: 'CBPP vaccine', disease: 'Contagious bovine pleuropneumonia', sp: ['cattle'] },
    { name: 'Brucellosis vaccine', disease: 'Brucellosis', sp: ['cattle'] },
    { name: 'ECF infection and treatment', disease: 'East Coast fever', sp: ['cattle'] },
    { name: 'PPR vaccine', disease: 'Peste des petits ruminants', sp: ['goat'] },
    { name: 'CCPP vaccine', disease: 'Contagious caprine pleuropneumonia', sp: ['goat'] },
    { name: 'Enterotoxaemia vaccine', disease: 'Enterotoxaemia', sp: ['goat'] }
  ],
  activityTypes: {
    vaccination: { label: 'Vaccination', icon: 'bi-shield-plus' },
    castration:  { label: 'Castration', icon: 'bi-scissors' },
    deworming:   { label: 'Deworming', icon: 'bi-bug' },
    treatment:   { label: 'Treatment', icon: 'bi-bandaid' },
    weighing:    { label: 'Weighing', icon: 'bi-speedometer2' },
    inspection:  { label: 'Inspection', icon: 'bi-clipboard2-check' },
    purchase:    { label: 'Purchase', icon: 'bi-bag-plus' },
    sale:        { label: 'Sale', icon: 'bi-cash-coin' },
    death:       { label: 'Death / loss', icon: 'bi-heartbreak' },
    transfer:    { label: 'Transfer', icon: 'bi-arrow-left-right' }
  },
  // Fields that are never merged automatically (PDF section 6)
  sensitive: ['status', 'sex', 'date_of_birth', 'mother_id', 'father_id', 'tag_number', 'tag_normalised'],
  palette: ['#272727', '#9D00FF', '#D8CFBC', '#565449', '#B7791F', '#C2410C', '#059669', '#7a766b'],
  // All user-facing strings live here so another language (for example Luganda) can be added later.
  STR: {
    appName: 'Farm Tracker', slogan: 'Know every animal. Miss nothing.',
    chips: ['Works offline', 'Cattle and goats', 'Owner and staff'],
    perks: [
      ['bi-wifi-off', 'Keeps working without signal', 'Record animals in the field. Everything syncs when you reconnect.'],
      ['bi-shield-check', 'Never miss a vaccination', 'Overdue and upcoming work is flagged on your home screen.'],
      ['bi-people', 'Owner, vet and workers', 'Each person sees and changes only what you allow.']
    ],
    quote: 'A good herd is built one careful record at a time.',
    home: 'Home', animals: 'Animals', add: 'Add', activities: 'Activities', more: 'More',
    breeding: 'Breeding', reports: 'Reports', management: 'Management', settings: 'Settings', sync: 'Sync Centre',
    overall: 'Overall', save: 'Save', cancel: 'Cancel', close: 'Close', confirm: 'Confirm',
    login: 'Log in', demo: 'Try demo mode', logout: 'Log out',
    emptyAnimals: 'No animals yet. Add your first cow or goat to get started.',
    emptyActs: 'Nothing planned. Record a vaccination or schedule your next task.',
    saved: 'Saved', savedPending: 'Saved on this device. It will sync when you are online.',
    tagReq: 'Enter the ear tag exactly as printed.', tagDup: 'This ear tag is already used by an active animal.',
    dobReq: 'Enter a date of birth or an estimated age.', dobFuture: 'Date of birth cannot be in the future.',
    sexReq: 'Choose male or female.', breedReq: 'Choose a breed.',
    noPerm: 'You do not have permission to do this. Ask the farm owner.',
    demoNote: 'Demo mode: sample data stored only on this device.'
  }
};

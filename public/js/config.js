
window.CFG = {
    SUPABASE_URL: 'https://eymodxkbjgagdmawqpki.supabase.co',
    SUPABASE_ANON_KEY: 'sb_publishable_-nz3ukei8PFlez8QU7rh9A_Oe5LCMq0',

    VERSION: '1.0.8',
    TZ: 'Africa/Kampala',
    CURRENCY: 'UGX',


    STR: {
        appName: 'Farm Tracker',
        slogan: 'A clearer picture of your herd, every day.',
        login: 'Log in',
        demo: 'Try demo mode',
        quote: 'Good records make better farm decisions.',
        chips: ['Cattle', 'Goats', 'Farm records', 'Offline ready'],
        perks: [
            ['bi-clipboard2-data', 'Know your herd', 'Keep animal profiles and important records together.'],
            ['bi-heart-pulse', 'Track animal health', 'Record treatments, vaccinations and health events.'],
            ['bi-cloud-arrow-up', 'Sync when connected', 'Work offline and sync changes when internet returns.']
        ],
        demoNote: 'Demo mode is active. Changes stay on this device.',
        noPerm: 'You do not have permission to perform this action.',
        overall: 'Overall',
        breeding: 'Breeding and offspring',
        reports: 'Reports',
        management: 'Management profile',
        settings: 'Settings',
        sync: 'Sync Centre',
        saved: 'Changes saved',
        savedPending: 'Saved on this device. It will sync when you are online.',
        emptyAnimals: 'No animals yet. Add your first animal to get started.',
        emptyActs: 'No activities recorded yet.',
        tagReq: 'Enter an ear tag.',
        tagDup: 'That ear tag is already used by an active animal.',
        sexReq: 'Choose the sex.',
        breedReq: 'Choose a breed.',
        dobReq: 'Enter a date of birth, or tick that it is an estimate.',
        dobFuture: 'Date of birth cannot be in the future.'
    },

    ACCESS_DAYS: 14,
    LOCK_MINUTES: 10,
    PAGE: 20,

    species: {
        cattle: {
            label: 'Cattle',
            one: 'Cow',
            color: '#9D00FF',
            gestation: 283,
            breeds: ['Local', 'Ankole', 'Boran']
        },

        goat: {
            label: 'Goats',
            one: 'Goat',
            color: '#C2410C',
            gestation: 150,
            breeds: ['Local', 'Mubende', 'Boer']
        }
    },

    thresholds: {
        cattle: { calf: 12, heiferUntil: 36 },
        goat: { kid: 6, doeling: 12 }
    },

    /* chart colours: 0 ink, 1 purple, 2 orange, 3 olive, 4 amber, 5 red, 6 green, 7 teal, 8 bone */
    palette: ['#272727', '#9D00FF', '#C2410C', '#7A7566', '#B7791F', '#C0392B', '#059669', '#0E7490', '#D8CFBC'],

    /* days before a task, delivery or withdrawal end that it appears under "Needs attention" */
    reminders: { vaccDays: 14, deliveryDays: 14, withdrawalDays: 7, pendingSyncHours: 24 },

    /* fields that always need a deliberate choice when two devices disagree */
    sensitive: ['status', 'sex', 'date_of_birth', 'mother_id', 'father_id', 'tag_number', 'tag_normalised', 'castrated'],

    activityTypes: {
        vaccination: { label: 'Vaccination', icon: 'bi-shield-plus' },
        deworming:   { label: 'Deworming',   icon: 'bi-bug' },
        treatment:   { label: 'Treatment',   icon: 'bi-bandaid' },
        castration:  { label: 'Castration',  icon: 'bi-scissors' },
        weighing:    { label: 'Weighing',    icon: 'bi-speedometer2' },
        inspection:  { label: 'Inspection',  icon: 'bi-clipboard2-check' },
        purchase:    { label: 'Purchase',    icon: 'bi-cart-plus' },
        sale:        { label: 'Sale',        icon: 'bi-cash-coin' },
        death:       { label: 'Death',       icon: 'bi-heartbreak' },
        transfer:    { label: 'Transfer',    icon: 'bi-arrow-left-right' }
    },

    /* Starter list only. The veterinary officer must confirm vaccines, diseases and schedules. */
    vaccines: [
        { name: 'FMD vaccine',          disease: 'Foot and mouth disease' },
        { name: 'PPR vaccine',          disease: 'Peste des petits ruminants' },
        { name: 'Anthrax vaccine',      disease: 'Anthrax' },
        { name: 'Blackquarter vaccine', disease: 'Blackquarter' },
        { name: 'LSD vaccine',          disease: 'Lumpy skin disease' },
        { name: 'CBPP vaccine',         disease: 'Contagious bovine pleuropneumonia' },
        { name: 'Brucellosis vaccine',  disease: 'Brucellosis' },
        { name: 'CCPP vaccine',         disease: 'Contagious caprine pleuropneumonia' },
        { name: 'Rabies vaccine',       disease: 'Rabies' }
    ]
};

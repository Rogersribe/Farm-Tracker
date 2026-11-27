
window.CFG = {
    SUPABASE_URL: 'https://eymodxkbjgagdmawqpki.supabase.co',
    SUPABASE_ANON_KEY: 'sb_publishable_-nz3ukei8PFlez8QU7rh9A_Oe5LCMq0',

    VERSION: '1.0.4',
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
        noPerm: 'You do not have permission to perform this action.'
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
    }
};
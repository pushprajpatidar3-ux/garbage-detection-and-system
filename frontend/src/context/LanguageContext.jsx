import { createContext, useContext, useState } from 'react';

const LanguageContext = createContext();

const TRANSLATIONS = {
  en: {
    appName: 'Garbage Detection and System',
    subtitle: 'PAN-INDIA SMART WASTE PORTAL',
    indiaBadge: '🇮🇳 All India Smart Civic & Cleanliness Network',
    loadingApp: 'Loading Garbage Detection and System...',
    login: 'Login',
    register: 'Register',
    citizen: 'Citizen',
    worker: 'Safai Karamchari',
    admin: 'Admin',
    fullName: 'Full Name',
    phone: 'Phone Number',
    ward: 'City / Ward / Zone',
    password: 'Password',
    confirmPassword: 'Confirm Password',
    createAccount: 'Create Account',
    pleaseWait: 'Please wait...',
    noAccount: "Don't have an account?",
    haveAccount: 'Already have an account?',
    logout: 'Logout',
    snap: 'Snap',
    myReports: 'My Reports',
    liveMap: 'Live Map',
    workers: 'Workers',
    profile: 'Profile',
    report: 'Report',
    enableCameraGps: 'Enable Camera & GPS',
    uploadFromGallery: 'Upload Photo (Gallery)',
    cameraPermissionTitle: 'Camera & Location Access',
    cameraPermissionDesc:
      'Allow camera and GPS access so AI can detect Dry/Wet waste and immediately notify the nearest Safai Karamchari with your exact address.',
    reviewPhoto: 'Review Garbage Photo',
    addressPlaceholder: 'Enter street / landmark (optional — auto-detected from GPS)',
    retake: 'Retake',
    analyseAndSend: 'Analyse & Notify Worker',
    analysing: 'Analysing & Notifying...',
    garbageDetected: 'Garbage Detected',
    areaClean: 'Area Looks Clean',
    aiConfidence: 'AI Confidence',
    wasteType: 'WASTE TYPE',
    category: 'CATEGORY',
    priority: 'PRIORITY',
    severity: 'Severity',
    disposalGuide: 'DISPOSAL BIN',
    directAlertSent: 'Direct Alert & Address Sent to Safai Karamchari!',
    assignedWorker: 'ASSIGNED SAFAI KARAMCHARI',
    noWorkerFree: 'Broadcasted to nearby Safai Karamcharis (all currently busy)',
    addressCaptured: 'Detected Address',
    shareAuthorities: 'Share with Authorities',
    viewMyReports: 'View All My Reports',
    reportAnother: 'Report Another Spot',
    notifications: 'Notifications',
    workerAlertsTitle: 'Safai Karamchari Direct Alerts',
    markAllRead: 'Mark all as read',
    unread: 'unread',
    noNotifications: 'No alerts yet. New garbage reports with full address appear here immediately.',
    openMap: 'Open India Live Map',
    navigate: 'Navigate',
    acceptTask: 'Accept Task',
    accepting: 'Accepting...',
    markDone: 'Mark Cleaned (Upload Proof)',
    liveRequests: 'Live Requests',
    activeJobs: 'Active Jobs',
    settings: 'Settings',
    adminDashboard: 'Admin Command Center',
    adminSubtitle: 'Pan-India Smart Waste Monitoring, Dry/Wet Segregation & Priority Analytics',
    totalReports: 'Total Reports',
    openActive: 'Open / Active',
    urgent: 'Urgent',
    completed: 'Completed',
    activeWorkers: 'Active Workers',
    dryVsWet: 'Dry vs Wet Waste Detection (Sukha vs Gila)',
    garbageCategories: 'Garbage Categories',
    helplinesTitle: 'ALL-INDIA CIVIC HELPLINES',
    registeredWorkers: 'REGISTERED SAFAI KARAMCHARIS',
    available: 'Available',
    onTask: 'On Task',
    cleaned: 'Cleaned',
    inProgress: 'In Progress',
    pending: 'Pending',
    deleteReport: 'Delete',
    accountInfo: 'ACCOUNT INFO',
    countryRegion: 'Coverage',
    allIndia: 'All India (भारत)',
    backToApp: 'Back to App',
    noReportsYet: 'No garbage reports submitted yet. Snap a photo to submit the first live report!',
    noWorkersYet: 'No Safai Karamcharis registered yet.',
  },
  hi: {
    appName: 'Garbage Detection and System',
    subtitle: 'अखिल भारतीय स्मार्ट स्वच्छता प्रणाली',
    indiaBadge: '🇮🇳 पूरे भारत के लिए स्मार्ट कचरा पहचान एवं सफाई नेटवर्क',
    loadingApp: 'Garbage Detection and System लोड हो रहा है...',
    login: 'लॉगिन',
    register: 'रजिस्टर',
    citizen: 'नागरिक',
    worker: 'सफाई कर्मचारी',
    admin: 'एडमिन',
    fullName: 'पूरा नाम',
    phone: 'मोबाइल नंबर',
    ward: 'शहर / वार्ड / क्षेत्र',
    password: 'पासवर्ड',
    confirmPassword: 'पासवर्ड की पुष्टि करें',
    createAccount: 'अकाउंट बनाएं',
    pleaseWait: 'कृपया प्रतीक्षा करें...',
    noAccount: 'अकाउंट नहीं है?',
    haveAccount: 'पहले से अकाउंट है?',
    logout: 'लॉगआउट',
    snap: 'फोटो लें',
    myReports: 'मेरी रिपोर्ट्स',
    liveMap: 'लाइव मैप',
    workers: 'कर्मचारी',
    profile: 'प्रोफाइल',
    report: 'रिपोर्ट',
    enableCameraGps: 'कैमरा और GPS चालू करें',
    uploadFromGallery: 'गैलरी से फोटो चुनें',
    cameraPermissionTitle: 'कैमरा और लोकेशन अनुमति',
    cameraPermissionDesc:
      'कैमरा और GPS की अनुमति दें ताकि AI सूखा/गीला कचरा पहचान सके और नजदीकी सफाई कर्मचारी को सीधे आपके पूरे पते के साथ सूचना भेज सके।',
    reviewPhoto: 'फोटो की जांच करें',
    addressPlaceholder: 'सड़क / लैंडमार्क लिखें (वैकल्पिक — GPS से स्वतः पता निकलेगा)',
    retake: 'दोबारा लें',
    analyseAndSend: 'जांचें और कर्मचारी को भेजें',
    analysing: 'जांच व सूचना भेजी जा रही है...',
    garbageDetected: 'कचरा पाया गया',
    areaClean: 'क्षेत्र साफ दिख रहा है',
    aiConfidence: 'AI सटीकता',
    wasteType: 'कचरे का प्रकार',
    category: 'श्रेणी',
    priority: 'प्राथमिकता',
    severity: 'गंभीरता',
    disposalGuide: 'डस्टबिन सलाह',
    directAlertSent: 'सीधी सूचना और पूरा पता सफाई कर्मचारी को भेज दिया गया है!',
    assignedWorker: 'नियुक्त सफाई कर्मचारी',
    noWorkerFree: 'सभी नजदीकी सफाई कर्मचारियों को अलर्ट भेज दिया गया है',
    addressCaptured: 'पहचाना गया पता',
    shareAuthorities: 'अधिकारियों को साझा करें',
    viewMyReports: 'मेरी सभी रिपोर्ट्स देखें',
    reportAnother: 'नई रिपोर्ट दर्ज करें',
    notifications: 'सूचनाएं',
    workerAlertsTitle: 'सफाई कर्मचारी सीधी सूचनाएं',
    markAllRead: 'सभी को पढ़ा हुआ मानें',
    unread: 'नई सूचनाएं',
    noNotifications: 'अभी कोई नई सूचना नहीं है। नई कचरा रिपोर्ट और पता तुरंत यहां दिखेगा।',
    openMap: 'भारत लाइव मैप खोलें',
    navigate: 'रास्ता देखें',
    acceptTask: 'कार्य स्वीकार करें',
    accepting: 'स्वीकार किया जा रहा है...',
    markDone: 'सफाई पूरी (प्रूफ फोटो)',
    liveRequests: 'लाइव अनुरोध',
    activeJobs: 'सक्रिय कार्य',
    settings: 'सेटिंग्स',
    adminDashboard: 'एडमिन कमांड सेंटर',
    adminSubtitle: 'पूरे भारत की स्मार्ट कचरा निगरानी, सूखा/गीला वर्गीकरण और विश्लेषण',
    totalReports: 'कुल रिपोर्ट्स',
    openActive: 'खुली / सक्रिय',
    urgent: 'अति आवश्यक',
    completed: 'सफाई पूर्ण',
    activeWorkers: 'सक्रिय कर्मचारी',
    dryVsWet: 'सूखा बनाम गीला कचरा पहचान',
    garbageCategories: 'कचरे की श्रेणियां',
    helplinesTitle: 'अखिल भारतीय नागरिक हेल्पलाइन',
    registeredWorkers: 'पंजीकृत सफाई कर्मचारी',
    available: 'उपलब्ध',
    onTask: 'कार्य पर',
    cleaned: 'साफ हो गया',
    inProgress: 'प्रगति पर',
    pending: 'लंबित',
    deleteReport: 'हटाएं',
    accountInfo: 'खाता विवरण',
    countryRegion: 'कवरेज',
    allIndia: 'संपूर्ण भारत (Pan-India)',
    backToApp: 'ऐप पर वापस जाएं',
    noReportsYet: 'अभी तक कोई कचरा रिपोर्ट दर्ज नहीं की गई है। फोटो लेकर पहली लाइव रिपोर्ट भेजें!',
    noWorkersYet: 'अभी तक कोई सफाई कर्मचारी पंजीकृत नहीं है।',
  },
};

export const getWasteTypeInfo = (wasteType, lang = 'en') => {
  const key = (wasteType || 'mixed').toLowerCase();
  if (key === 'dry') {
    return {
      key: 'dry',
      label: lang === 'hi' ? 'सूखा कचरा (Dry Waste)' : 'Dry Waste (Sukha Kachra)',
      shortLabel: lang === 'hi' ? 'सूखा कचरा' : 'Dry Waste',
      bin: lang === 'hi' ? '🔵 नीला डस्टबिन (Blue Bin)' : '🔵 Blue Bin (Recyclable)',
      color: '#1D4ED8',
      bg: '#EFF6FF',
      border: '#BFDBFE',
      icon: '📦',
    };
  }
  if (key === 'wet') {
    return {
      key: 'wet',
      label: lang === 'hi' ? 'गीला कचरा (Wet Waste)' : 'Wet Waste (Gila Kachra)',
      shortLabel: lang === 'hi' ? 'गीला कचरा' : 'Wet Waste',
      bin: lang === 'hi' ? '🟢 हरा डस्टबिन (Green Bin)' : '🟢 Green Bin (Compostable)',
      color: '#15803D',
      bg: '#F0FDF4',
      border: '#BBF7D0',
      icon: '🥬',
    };
  }
  if (key === 'hazardous') {
    return {
      key: 'hazardous',
      label: lang === 'hi' ? 'खतरनाक / ई-कचरा' : 'Hazardous / E-Waste',
      shortLabel: lang === 'hi' ? 'ई-कचरा' : 'Hazardous',
      bin: lang === 'hi' ? '🔴 लाल डस्टबिन (Special)' : '🔴 Red Bin (Special Care)',
      color: '#B91C1C',
      bg: '#FEF2F2',
      border: '#FECACA',
      icon: '🔋',
    };
  }
  return {
    key: 'mixed',
    label: lang === 'hi' ? 'मिश्रित कचरा (Mixed)' : 'Mixed Waste (Dry + Wet)',
    shortLabel: lang === 'hi' ? 'मिश्रित कचरा' : 'Mixed Waste',
    bin: lang === 'hi' ? '🟡 अलग-अलग करें' : '🟡 Segregate Dry & Wet',
    color: '#B45309',
    bg: '#FFFBEB',
    border: '#FDE68A',
    icon: '🗑️',
  };
};

export function LanguageProvider({ children }) {
  const [lang, setLangState] = useState(() => localStorage.getItem('gds_lang') || 'en');

  const setLang = (next) => {
    setLangState(next);
    localStorage.setItem('gds_lang', next);
  };

  const toggleLang = () => setLang(lang === 'en' ? 'hi' : 'en');

  const t = (key) => TRANSLATIONS[lang]?.[key] || TRANSLATIONS.en[key] || key;

  return (
    <LanguageContext.Provider value={{ lang, setLang, toggleLang, t }}>
      {children}
    </LanguageContext.Provider>
  );
}

export const useLang = () => useContext(LanguageContext);

export function LangToggle({ dark = false }) {
  const { lang, setLang } = useLang();
  return (
    <div
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        background: dark ? 'rgba(255,255,255,0.16)' : '#F3F4F6',
        border: dark ? '1px solid rgba(255,255,255,0.28)' : '1px solid #E5E7EB',
        borderRadius: '20px',
        padding: '2px',
        gap: '2px',
      }}
    >
      <button
        type="button"
        onClick={() => setLang('en')}
        style={{
          border: 'none',
          borderRadius: '16px',
          padding: '4px 9px',
          fontSize: '11px',
          fontWeight: 700,
          cursor: 'pointer',
          background: lang === 'en' ? (dark ? '#FFFFFF' : '#C1440E') : 'transparent',
          color: lang === 'en' ? (dark ? '#1A4A1A' : '#FFFFFF') : (dark ? '#FFFFFF' : '#4B5563'),
          transition: 'all 0.15s ease',
        }}
      >
        EN
      </button>
      <button
        type="button"
        onClick={() => setLang('hi')}
        style={{
          border: 'none',
          borderRadius: '16px',
          padding: '4px 9px',
          fontSize: '11px',
          fontWeight: 700,
          cursor: 'pointer',
          background: lang === 'hi' ? (dark ? '#FFFFFF' : '#C1440E') : 'transparent',
          color: lang === 'hi' ? (dark ? '#1A4A1A' : '#FFFFFF') : (dark ? '#FFFFFF' : '#4B5563'),
          transition: 'all 0.15s ease',
        }}
      >
        हिंदी
      </button>
    </div>
  );
}

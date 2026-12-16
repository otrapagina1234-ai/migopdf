export type LangCode =
  | 'es'
  | 'en'
  | 'fr'
  | 'de'
  | 'it'
  | 'pt'
  | 'nl'
  | 'sv'
  | 'pl'
  | 'ro'
  | 'bg'
  | 'tr'
  | 'ru'
  | 'ja'
  | 'ko'
  | 'zh';

export interface LanguageOption {
  code: LangCode;
  name: string;
  nativeName: string;
}

export const SUPPORTED_LANGUAGES: LanguageOption[] = [
  { code: 'es', name: 'Spanish', nativeName: 'Español' },
  { code: 'en', name: 'English', nativeName: 'English' },
  { code: 'fr', name: 'French', nativeName: 'Français' },
  { code: 'de', name: 'German', nativeName: 'Deutsch' },
  { code: 'it', name: 'Italian', nativeName: 'Italiano' },
  { code: 'pt', name: 'Portuguese', nativeName: 'Português' },
  { code: 'nl', name: 'Dutch', nativeName: 'Nederlands' },
  { code: 'sv', name: 'Swedish', nativeName: 'Svenska' },
  { code: 'pl', name: 'Polish', nativeName: 'Polski' },
  { code: 'ro', name: 'Romanian', nativeName: 'Română' },
  { code: 'bg', name: 'Bulgarian', nativeName: 'Български' },
  { code: 'tr', name: 'Turkish', nativeName: 'Türkçe' },
  { code: 'ru', name: 'Russian', nativeName: 'Русский' },
  { code: 'ja', name: 'Japanese', nativeName: '日本語' },
  { code: 'ko', name: 'Korean', nativeName: '한국어' },
  { code: 'zh', name: 'Chinese (Simplified)', nativeName: '简体中文' },
];

export interface TranslationStrings {
  appName: string;
  tagline: string;
  offlineBadge: string;
  offlineNotice: string;
  navTools: string;
  navRecent: string;
  navSettings: string;
  heroTitle: string;
  heroSubtitle: string;
  toolsHeading: string;
  recentHeading: string;
  recentEmpty: string;
  clearRecent: string;
  back: string;
  savePdf: string;
  sharePdf: string;
  saveImages: string;
  processing: string;
  doneTitle: string;
  renamePdfLabel: string;
  selectPdf: string;
  selectPdfs: string;
  selectImages: string;
  dropHint: string;
  pagesCount: string;
  moveUp: string;
  moveDown: string;
  remove: string;
  rotate: string;
  pageLabel: string;
  selectedCount: string;
  // Tool titles & descriptions
  toolMergeTitle: string;
  toolMergeDesc: string;
  toolCompressTitle: string;
  toolCompressDesc: string;
  toolSignTitle: string;
  toolSignDesc: string;
  toolImg2PdfTitle: string;
  toolImg2PdfDesc: string;
  toolSplitTitle: string;
  toolSplitDesc: string;
  toolPdf2ImgTitle: string;
  toolPdf2ImgDesc: string;
  toolWatermarkTitle: string;
  toolWatermarkDesc: string;
  // Merge
  mergeAction: string;
  mergeMinFiles: string;
  mergePageMode: string;
  mergeFileMode: string;
  // Compress
  compressLevel: string;
  compressSoft: string;
  compressBalanced: string;
  compressMax: string;
  compressAction: string;
  compressSaved: string;
  compressProHint: string;
  compressCalculating: string;
  compressOutputEst: string;
  compressMaxExplain: string;
  // Sign
  signDrawTitle: string;
  signSaveLocal: string;
  signUseSaved: string;
  signClear: string;
  signAddText: string;
  signAddDate: string;
  signTapHint: string;
  signSize: string;
  signApply: string;
  signSavedBadge: string;
  signRecentPdfs: string;
  signActionShort: string;
  signNamePlaceholder: string;
  signDefaultPrefix: string;
  signConfirmCheck: string;
  signStampLocked: string;
  // Images to PDF
  imgMargin: string;
  imgMarginNone: string;
  imgMarginNormal: string;
  imgMarginWide: string;
  imgFormat: string;
  imgFormatA4: string;
  imgFormatFit: string;
  imgConvertAction: string;
  // Split / Rotate
  splitHint: string;
  splitExtract: string;
  splitDeleteSelected: string;
  splitSelectAll: string;
  splitClearSelection: string;
  // PDF to Images
  pdf2ImgFormat: string;
  pdf2ImgConvert: string;
  download: string;
  // Watermark
  wmText: string;
  wmDefaultText: string;
  wmOpacity: string;
  wmAngle: string;
  wmSize: string;
  wmColor: string;
  wmApply: string;
  // Settings Tabs
  settingsTitle: string;
  tabGeneral: string;
  tabPro: string;
  tabApps: string;
  tabLegal: string;
  // General Settings
  langLabel: string;
  themeLabel: string;
  themeLight: string;
  themeDark: string;
  defaultCompressLabel: string;
  savedSignatureLabel: string;
  noSavedSignature: string;
  deleteSignature: string;
  resetSettings: string;
  resetDone: string;
  installApp: string;
  installIOS: string;
  // Notifications
  notifTitle: string;
  notifDesc: string;
  notifEnable: string;
  notifEnabled: string;
  notifReminderText: string;
  notifSchedule: string;
  notifDaily: string;
  notifWeekly: string;
  notifTestBtn: string;
  notifSent: string;
  notifUnsupported: string;
  // Pro & Rewards
  proTitle: string;
  proDesc: string;
  proActive: string;
  buyPro: string;
  restorePurchase: string;
  rewardsTitle: string;
  rewardsPoints: string;
  rewardsWatchAd: string;
  rewardsDailyLimit: string;
  rewardsRedeem2h: string;
  rewardsRedeem24h: string;
  compressUnlock10Pts: string;
  adFreeUntil: string;
  adSimulationTitle: string;
  adSimulationDesc: string;
  adClose: string;
  // Apps & Help
  otherAppsTitle: string;
  otherAppsDesc: string;
  otherAppsBtn: string;
  rateTitle: string;
  rateDesc: string;
  rateBtn: string;
  contactTitle: string;
  contactDesc: string;
  contactBtn: string;
  // Legal
  privacyTitle: string;
  privacyBtn: string;
  gdprTitle: string;
  gdprBtn: string;
  gdprDesc: string;
  gdprAccept: string;
  gdprEssential: string;
  versionLabel: string;
  devToolsBtn: string;
  privacyBody: string[];
  // Errors & alerts
  errLoadPdf: string;
  errNoPages: string;
  errProcess: string;
  shareSuccess: string;
  savedSuccess: string;
}

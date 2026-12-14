export type AppGroup =
  | "comm"
  | "nav"
  | "bank_il"
  | "bank_us"
  | "health_gov"
  | "daily";

export interface EssentialApp {
  id: string;
  nameHe: string;
  nameEn: string;
  group: AppGroup;
  region: "global" | "il" | "us";
  iosBundleId: string;
  androidPackage: string;
  defaultBusiness: boolean;
}

export const ESSENTIAL_APPS: EssentialApp[] = [
  // Communication & Work
  { id: "whatsapp", nameHe: "WhatsApp", nameEn: "WhatsApp", group: "comm", region: "global", iosBundleId: "net.whatsapp.WhatsApp", androidPackage: "com.whatsapp", defaultBusiness: true },
  { id: "whatsapp_biz", nameHe: "WhatsApp Business", nameEn: "WhatsApp Business", group: "comm", region: "global", iosBundleId: "net.whatsapp.WhatsAppSMB", androidPackage: "com.whatsapp.w4b", defaultBusiness: false },
  { id: "gmail", nameHe: "Gmail", nameEn: "Gmail", group: "comm", region: "global", iosBundleId: "com.google.Gmail", androidPackage: "com.google.android.gm", defaultBusiness: true },
  { id: "outlook", nameHe: "Microsoft Outlook", nameEn: "Microsoft Outlook", group: "comm", region: "global", iosBundleId: "com.microsoft.Office.Outlook", androidPackage: "com.microsoft.office.outlook", defaultBusiness: false },
  { id: "zoom", nameHe: "Zoom", nameEn: "Zoom", group: "comm", region: "global", iosBundleId: "us.zoom.videomeetings", androidPackage: "us.zoom.videomeetings", defaultBusiness: false },
  { id: "teams", nameHe: "Microsoft Teams", nameEn: "Microsoft Teams", group: "comm", region: "global", iosBundleId: "com.microsoft.skype.teams", androidPackage: "com.microsoft.teams", defaultBusiness: false },
  { id: "slack", nameHe: "Slack", nameEn: "Slack", group: "comm", region: "global", iosBundleId: "com.tinyspeck.chatlyio", androidPackage: "com.Slack", defaultBusiness: false },
  { id: "gmeet", nameHe: "Google Meet", nameEn: "Google Meet", group: "comm", region: "global", iosBundleId: "com.google.meetings", androidPackage: "com.google.android.apps.tachyon", defaultBusiness: false },
  { id: "gdrive", nameHe: "Google Drive", nameEn: "Google Drive", group: "comm", region: "global", iosBundleId: "com.google.Drive", androidPackage: "com.google.android.apps.docs", defaultBusiness: false },
  { id: "dropbox", nameHe: "Dropbox", nameEn: "Dropbox", group: "comm", region: "global", iosBundleId: "com.getdropbox.Dropbox", androidPackage: "com.dropbox.android", defaultBusiness: false },
  { id: "notion", nameHe: "Notion", nameEn: "Notion", group: "comm", region: "global", iosBundleId: "notion.id", androidPackage: "notion.id", defaultBusiness: false },
  { id: "word", nameHe: "Microsoft Word", nameEn: "Microsoft Word", group: "comm", region: "global", iosBundleId: "com.microsoft.Office.Word", androidPackage: "com.microsoft.office.word", defaultBusiness: false },
  { id: "excel", nameHe: "Microsoft Excel", nameEn: "Microsoft Excel", group: "comm", region: "global", iosBundleId: "com.microsoft.Office.Excel", androidPackage: "com.microsoft.office.excel", defaultBusiness: false },

  // Navigation & Transit
  { id: "waze", nameHe: "Waze", nameEn: "Waze", group: "nav", region: "global", iosBundleId: "com.waze.iphone", androidPackage: "com.waze", defaultBusiness: true },
  { id: "gmaps", nameHe: "Google Maps", nameEn: "Google Maps", group: "nav", region: "global", iosBundleId: "com.google.Maps", androidPackage: "com.google.android.apps.maps", defaultBusiness: false },
  { id: "moovit", nameHe: "Moovit", nameEn: "Moovit", group: "nav", region: "il", iosBundleId: "com.tranzmate.moovit", androidPackage: "com.tranzmate", defaultBusiness: true },
  { id: "pango", nameHe: "Pango (פנגו)", nameEn: "Pango Parking", group: "nav", region: "il", iosBundleId: "com.pango.pango", androidPackage: "com.unicell.pangoandroid", defaultBusiness: false },
  { id: "cellopark", nameHe: "סלופארק (Cello)", nameEn: "CelloPark", group: "nav", region: "il", iosBundleId: "com.cellopark.il", androidPackage: "com.cellopark.android", defaultBusiness: false },
  { id: "gett", nameHe: "Gett", nameEn: "Gett Taxi", group: "nav", region: "il", iosBundleId: "com.gettaxi.iphone", androidPackage: "com.gettaxi.android", defaultBusiness: false },
  { id: "ravkav", nameHe: "רב-קו אונליין", nameEn: "Rav-Kav Online", group: "nav", region: "il", iosBundleId: "com.pcentra.ravkavonline", androidPackage: "com.pcentra.ravkavonline", defaultBusiness: false },
  { id: "rail_il", nameHe: "רכבת ישראל", nameEn: "Israel Railways", group: "nav", region: "il", iosBundleId: "il.co.rail.IsraelRailways", androidPackage: "il.co.rail.android", defaultBusiness: false },
  { id: "uber", nameHe: "Uber", nameEn: "Uber", group: "nav", region: "us", iosBundleId: "com.ubercab.UberClient", androidPackage: "com.ubercab", defaultBusiness: false },
  { id: "lyft", nameHe: "Lyft", nameEn: "Lyft", group: "nav", region: "us", iosBundleId: "com.zimride.instant", androidPackage: "me.lyft.android", defaultBusiness: false },

  // Israeli Banking & Payments
  { id: "bit", nameHe: "bit (ביט)", nameEn: "bit Payments", group: "bank_il", region: "il", iosBundleId: "com.hapoalim.bit", androidPackage: "com.bnhp.payments.paymentsapp", defaultBusiness: true },
  { id: "paybox", nameHe: "PayBox (פייבוקס)", nameEn: "PayBox", group: "bank_il", region: "il", iosBundleId: "com.paybox.app", androidPackage: "com.payboxapp", defaultBusiness: true },
  { id: "poalim", nameHe: "בנק הפועלים", nameEn: "Bank Hapoalim", group: "bank_il", region: "il", iosBundleId: "il.co.bankhapoalim.Hapoalim", androidPackage: "com.ideomobile.hapoalim", defaultBusiness: true },
  { id: "leumi", nameHe: "בנק לאומי", nameEn: "Bank Leumi", group: "bank_il", region: "il", iosBundleId: "il.co.leumi.Leumi", androidPackage: "com.leumi.leumiwallet", defaultBusiness: false },
  { id: "discount", nameHe: "בנק דיסקונט", nameEn: "Discount Bank", group: "bank_il", region: "il", iosBundleId: "il.co.discountbank.Discount", androidPackage: "com.ideomobile.discount", defaultBusiness: false },
  { id: "mizrahi", nameHe: "מזרחי-טפחות", nameEn: "Mizrahi-Tefahot", group: "bank_il", region: "il", iosBundleId: "il.co.mizrahi-tefahot.Mizrahi", androidPackage: "com.mizrahi.mizrahi", defaultBusiness: false },
  { id: "fibi", nameHe: "הבנק הבינלאומי", nameEn: "First International (FIBI)", group: "bank_il", region: "il", iosBundleId: "il.co.fibi.fibi", androidPackage: "com.fibi.fibi", defaultBusiness: false },
  { id: "onezero", nameHe: "ONE ZERO", nameEn: "ONE ZERO Bank", group: "bank_il", region: "il", iosBundleId: "com.onezerobank.app", androidPackage: "com.onezerobank.app", defaultBusiness: false },
  { id: "max_il", nameHe: "max (מקס)", nameEn: "Max Credit Card", group: "bank_il", region: "il", iosBundleId: "il.co.max.app", androidPackage: "com.leumicard.app", defaultBusiness: false },
  { id: "isracard", nameHe: "ישראכרט", nameEn: "Isracard", group: "bank_il", region: "il", iosBundleId: "il.co.isracard.app", androidPackage: "com.isracard.app", defaultBusiness: false },
  { id: "cal_il", nameHe: "כאל (Cal)", nameEn: "Cal Credit Card", group: "bank_il", region: "il", iosBundleId: "il.co.cal.app", androidPackage: "com.cal.app", defaultBusiness: false },

  // US & Global Banking
  { id: "chase", nameHe: "Chase Bank", nameEn: "Chase Mobile", group: "bank_us", region: "us", iosBundleId: "com.chase", androidPackage: "com.chase.sig.android", defaultBusiness: false },
  { id: "bofa", nameHe: "Bank of America", nameEn: "Bank of America", group: "bank_us", region: "us", iosBundleId: "com.bankofamerica.BofA", androidPackage: "com.infonow.bofa", defaultBusiness: false },
  { id: "wellsfargo", nameHe: "Wells Fargo", nameEn: "Wells Fargo", group: "bank_us", region: "us", iosBundleId: "com.wf.wellsfargomobile", androidPackage: "com.wf.wellsfargomobile", defaultBusiness: false },
  { id: "citi", nameHe: "Citi Mobile", nameEn: "Citi Mobile", group: "bank_us", region: "us", iosBundleId: "com.citigroup.citimobile", androidPackage: "com.citi.citimobile", defaultBusiness: false },
  { id: "venmo", nameHe: "Venmo", nameEn: "Venmo", group: "bank_us", region: "us", iosBundleId: "net.kortina.labs.Venmo", androidPackage: "com.venmo", defaultBusiness: false },
  { id: "zelle", nameHe: "Zelle", nameEn: "Zelle", group: "bank_us", region: "us", iosBundleId: "com.zellepay.zelle", androidPackage: "com.zellepay.zelle", defaultBusiness: false },
  { id: "paypal", nameHe: "PayPal", nameEn: "PayPal", group: "bank_us", region: "global", iosBundleId: "com.yourcompany.PPClient", androidPackage: "com.paypal.android.p2pmobile", defaultBusiness: false },
  { id: "wise", nameHe: "Wise", nameEn: "Wise", group: "bank_us", region: "global", iosBundleId: "com.transferwise.Transferwise", androidPackage: "com.transferwise.android", defaultBusiness: false },

  // Health & Government
  { id: "maccabi", nameHe: "מכבי שירותי בריאות", nameEn: "Maccabi Health", group: "health_gov", region: "il", iosBundleId: "il.co.maccabi4u.Maccabi", androidPackage: "com.maccabi.maccabi4u", defaultBusiness: false },
  { id: "clalit", nameHe: "כללית", nameEn: "Clalit Health", group: "health_gov", region: "il", iosBundleId: "il.co.clalit.Clalit", androidPackage: "com.clalit.clalit", defaultBusiness: false },
  { id: "meuhedet", nameHe: "מאוחדת", nameEn: "Meuhedet Health", group: "health_gov", region: "il", iosBundleId: "il.co.meuhedet.app", androidPackage: "com.meuhedet.app", defaultBusiness: false },
  { id: "leumit", nameHe: "לאומית", nameEn: "Leumit Health", group: "health_gov", region: "il", iosBundleId: "il.co.leumit.app", androidPackage: "com.leumit.app", defaultBusiness: false },
  { id: "myvisit", nameHe: "MyVisit (זימון תורים)", nameEn: "MyVisit", group: "health_gov", region: "il", iosBundleId: "com.qnomy.myvisit", androidPackage: "com.qnomy.myvisit", defaultBusiness: false },
  { id: "israel_post", nameHe: "דואר ישראל", nameEn: "Israel Post", group: "health_gov", region: "il", iosBundleId: "il.co.israelpost.app", androidPackage: "il.co.israelpost.app", defaultBusiness: false },

  // Daily, Shopping, Jewish & Browsers
  { id: "wolt", nameHe: "Wolt", nameEn: "Wolt", group: "daily", region: "il", iosBundleId: "com.wolt.woltapp", androidPackage: "com.wolt.android", defaultBusiness: false },
  { id: "tenbis", nameHe: "תן ביס (10bis)", nameEn: "10bis", group: "daily", region: "il", iosBundleId: "il.co.10bis.app", androidPackage: "com.tenbis.app", defaultBusiness: false },
  { id: "shufersal", nameHe: "שופרסל", nameEn: "Shufersal", group: "daily", region: "il", iosBundleId: "il.co.shufersal.app", androidPackage: "com.shufersal.app", defaultBusiness: false },
  { id: "amazon", nameHe: "Amazon", nameEn: "Amazon Shopping", group: "daily", region: "us", iosBundleId: "com.amazon.Amazon", androidPackage: "com.amazon.mShop.android.shopping", defaultBusiness: false },
  { id: "doordash", nameHe: "DoorDash", nameEn: "DoorDash", group: "daily", region: "us", iosBundleId: "doordash.DoorDashConsumer", androidPackage: "com.dd.doordash", defaultBusiness: false },
  { id: "instacart", nameHe: "Instacart", nameEn: "Instacart", group: "daily", region: "us", iosBundleId: "com.instacart.client", androidPackage: "com.instacart.client", defaultBusiness: false },
  { id: "sefaria", nameHe: "ספריא (Sefaria)", nameEn: "Sefaria", group: "daily", region: "global", iosBundleId: "org.sefaria.sefaria", androidPackage: "org.sefaria.sefaria", defaultBusiness: false },
  { id: "spotify", nameHe: "Spotify", nameEn: "Spotify", group: "daily", region: "global", iosBundleId: "com.spotify.client", androidPackage: "com.spotify.music", defaultBusiness: false },
  { id: "safari", nameHe: "Safari (דפדפן מסונן)", nameEn: "Safari (Filtered)", group: "daily", region: "global", iosBundleId: "com.apple.mobilesafari", androidPackage: "com.android.chrome", defaultBusiness: true },
];

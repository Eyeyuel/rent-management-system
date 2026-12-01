import type { authEn } from '../en/auth.ts';
import type { DeepWidenString } from '../en/common.ts';

export const authAm: DeepWidenString<typeof authEn> = {
  checkingWorkspace: 'የስራ ቦታ በመፈተሽ ላይ',
  checkingWorkspaceDesc: 'የስራ ቦታ ዝግጅት በመፈተሽ ላይ...',
  connectionError: 'የግንኙነት ስህተት',
  unableToReachBackend: 'ከአካባቢያዊው ባክኤንድ ጋር መገናኘት አልተቻለም',
  startDesktopHost: 'የአካባቢያዊ ዳታቤዙን ለማስጀመር የዴስክቶፕ መተግበሪያውን ያስጀምሩ።',
  initialAdminSetup: 'የመጀመሪያ አስተዳዳሪ ማዋቀር',
  signIn: 'ግባ',
  setupDescription: 'ይህን ኮምፒውተር ለመጠበቅ የመጀመሪያውን የአስተዳዳሪ መለያ ይፍጠሩ።',
  username: 'የተጠቃሚ ስም',
  password: 'የይለፍ ቃል',
  fullName: 'ሙሉ ስም',
  adminUsername: 'የአስተዳዳሪ የተጠቃሚ ስም',
  usernameHelper: 'ፊደላት፣ ቁጥሮች፣ .፣ _ እና - (ቢያንስ 3 ቁምፊዎች)',
  passwordHelper: 'ቢያንስ 8 ቁምፊዎች',
  signingIn: 'በመግባት ላይ...',
  creatingAccount: 'መለያ በመፍጠር ላይ...',
  createAdminAccount: 'የአስተዳዳሪ መለያ ፍጠር',
  unableToSignIn: 'መግባት አልተቻለም',
  unableToCreateAdmin: 'የአስተዳዳሪ መለያ መፍጠር አልተቻለም',
};

import type { Language } from '../types';

/** Digits as typed, with Arabic and Urdu digits turned into 0-9. */
export function cleanMobile(value: string): string {
  return value
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/[^\d+]/g, '');
}

/** "typing" until the number is complete; "wrong" as soon as it can no longer become one without a country code. */
export function mobileState(value: string): 'typing' | 'complete' | 'wrong' {
  const number = cleanMobile(value);
  if (/^(05\d{8}|5\d{8}|03\d{9}|3\d{9})$/.test(number)) return 'complete';
  if (/^(0?|0?5\d{0,7}|0?3\d{0,8})$/.test(number)) return 'typing';
  return 'wrong';
}

export const passwordTexts: Record<Language, Record<string, string>> = {
  en: {
    forgot: 'Forgot your password or it does not work? Click here',
    title: 'New password', intro: 'Write the mobile number saved in your staff record. We send a link to it on WhatsApp.',
    how: 'Without country code, for example: 0512345678', match: 'The number is correct', noMatch: 'This number is not in our records',
    noCode: 'Write it without country code (without 966 or 92)', checking: 'Checking...', send: 'Send the link on WhatsApp', sending: 'Sending...',
    sent: 'The link was sent to your WhatsApp. It works for 20 minutes, once.', back: 'Back to sign in',
    limited: 'Too many tries. Please try again after some time.', failed: 'It did not work now. Please try again, or contact the office.',
    setTitle: 'Set a new password', hello: 'Welcome', newPassword: 'New password', repeat: 'Write it again', rule: 'At least 8 characters. Mix letters and numbers; not your name or 12345678.',
    different: 'The two passwords are not the same', weak: 'This password is too easy. Please choose a harder one.', save: 'Save password', saving: 'Saving...',
    done: 'Your new password is saved. You can sign in now.', expired: 'This link has expired or was used already. Please ask for a new one.', show: 'Show', hide: 'Hide',
  },
  ar: {
    forgot: 'نسيت كلمة المرور أو لا تعمل؟ اضغط هنا',
    title: 'كلمة مرور جديدة', intro: 'اكتب رقم الجوال المسجل في ملفك. نرسل إليه رابطًا على واتساب.',
    how: 'بدون رمز الدولة، مثال: 0512345678', match: 'الرقم صحيح', noMatch: 'هذا الرقم غير مسجل لدينا',
    noCode: 'اكتبه بدون رمز الدولة (بدون 966 أو 92)', checking: 'جارٍ التحقق...', send: 'إرسال الرابط على واتساب', sending: 'جارٍ الإرسال...',
    sent: 'أُرسل الرابط إلى واتساب. وهو صالح لمدة 20 دقيقة ولمرة واحدة.', back: 'العودة إلى تسجيل الدخول',
    limited: 'محاولات كثيرة. يرجى المحاولة بعد فترة.', failed: 'تعذر ذلك الآن. يرجى المحاولة مرة أخرى أو التواصل مع المكتب.',
    setTitle: 'تعيين كلمة مرور جديدة', hello: 'مرحبًا', newPassword: 'كلمة المرور الجديدة', repeat: 'اكتبها مرة أخرى', rule: '8 أحرف على الأقل. اخلط الحروف والأرقام، ولا تستخدم اسمك أو 12345678.',
    different: 'كلمتا المرور غير متطابقتين', weak: 'كلمة المرور سهلة جدًا، يرجى اختيار كلمة أصعب.', save: 'حفظ كلمة المرور', saving: 'جارٍ الحفظ...',
    done: 'تم حفظ كلمة المرور الجديدة. يمكنك تسجيل الدخول الآن.', expired: 'انتهت صلاحية الرابط أو استُخدم من قبل. يرجى طلب رابط جديد.', show: 'إظهار', hide: 'إخفاء',
  },
  ur: {
    forgot: 'پاس ورڈ بھول گئے یا نہیں لگ رہا؟ یہاں کلک کریں',
    title: 'نیا پاس ورڈ', intro: 'اپنا وہی موبائل نمبر لکھیں جو آپ کے ریکارڈ میں درج ہے۔ اسی پر واٹس ایپ میں لنک آئے گا۔',
    how: 'کنٹری کوڈ کے بغیر لکھیں، مثال: 0512345678', match: 'نمبر درست ہے', noMatch: 'یہ نمبر ہمارے ریکارڈ میں نہیں ہے',
    noCode: 'کنٹری کوڈ کے بغیر لکھیں (966 یا 92 نہ لگائیں)', checking: 'دیکھ رہے ہیں...', send: 'واٹس ایپ پر لنک بھیجیں', sending: 'بھیج رہے ہیں...',
    sent: 'لنک آپ کے واٹس ایپ پر بھیج دیا ہے۔ یہ 20 منٹ تک اور صرف ایک بار چلے گا۔', back: 'لاگ ان پر واپس جائیں',
    limited: 'بہت زیادہ کوششیں ہو گئیں۔ کچھ دیر بعد دوبارہ کوشش کریں۔', failed: 'ابھی نہیں ہو سکا۔ دوبارہ کوشش کریں یا دفتر سے رابطہ کریں۔',
    setTitle: 'نیا پاس ورڈ رکھیں', hello: 'خوش آمدید', newPassword: 'نیا پاس ورڈ', repeat: 'دوبارہ لکھیں', rule: 'کم از کم 8 حروف۔ حروف اور ہندسے ملا کر لکھیں، اپنا نام یا 12345678 نہ رکھیں۔',
    different: 'دونوں پاس ورڈ ایک جیسے نہیں ہیں', weak: 'یہ پاس ورڈ بہت آسان ہے، کوئی مشکل پاس ورڈ رکھیں۔', save: 'پاس ورڈ محفوظ کریں', saving: 'محفوظ ہو رہا ہے...',
    done: 'نیا پاس ورڈ محفوظ ہو گیا۔ اب آپ لاگ ان کر سکتے ہیں۔', expired: 'یہ لنک ختم ہو چکا ہے یا استعمال ہو چکا ہے۔ نیا لنک منگوائیں۔', show: 'دکھائیں', hide: 'چھپائیں',
  },
};

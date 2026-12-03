import { vi as validationVi, en as validationEn } from './validationMessages'
import { vi as profileCompletionVi, en as profileCompletionEn } from './profileCompletionMessages'
import { vi as lockerGroupsVi, en as lockerGroupsEn } from './lockerGroupMessages'
import { vi as syncVi, en as syncEn } from './backendSyncMessages'
import { vi as actualsVi, en as actualsEn } from './orderActualsMessages'
import { vi as ledgerVi, en as ledgerEn } from './commissionLedgerMessages'
import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'
import { AUTH_LIMITS, PROFILE_LIMITS, IMAGE_UPLOAD, OTP_CONFIG, DEFAULT_LANGUAGE, LANGUAGE_OPTIONS } from '~/utils/config/constants'
import vi from './locales/vi.json'
import en from './locales/en.json'

const resources = {
  vi: { translation: { ...vi, ...syncVi, ...actualsVi, ...ledgerVi, ...validationVi, ...profileCompletionVi, ...lockerGroupsVi } },
  en: { translation: { ...en, ...syncEn, ...actualsEn, ...ledgerEn, ...validationEn, ...profileCompletionEn, ...lockerGroupsEn } }
}

i18n.use(initReactI18next).init({
  resources,
  lng: DEFAULT_LANGUAGE,
  fallbackLng: DEFAULT_LANGUAGE,
  supportedLngs: LANGUAGE_OPTIONS.map((language) => language.value),
  interpolation: {
    escapeValue: false,
    defaultVariables: { ...AUTH_LIMITS, ...PROFILE_LIMITS, MAX_IMAGE_MB: IMAGE_UPLOAD.MAX_BYTES / 1024 / 1024, CODE_LENGTH: OTP_CONFIG.CODE_LENGTH }
  },
  react: { useSuspense: false }
})

export default i18n

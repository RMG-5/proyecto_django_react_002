import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import LanguageDetector from "i18next-browser-languagedetector";
import esCommon from "../public/locales/es/common.json";

i18n
  .use(LanguageDetector)
  .use(initReactI18next)
  .init({
    supportedLngs: ["es", "en"],
    fallbackLng: "es",
    lng: "es", // Fuerza el español como idioma inicial
    defaultNS: "common",
    resources: {
      es: {
        common: esCommon,
      },
    },
    interpolation: {
      escapeValue: false,
    },
  });

export default i18n;

import { getLocales } from "expo-localization";
import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import { en } from "./en";
import { pt } from "./pt";

const deviceLang = getLocales()[0]?.languageCode?.toLowerCase() ?? "pt";
const initialLng = deviceLang.startsWith("pt") ? "pt" : "en";

if (!i18n.isInitialized) {
  void i18n.use(initReactI18next).init({
    resources: {
      en: { translation: en },
      pt: { translation: pt },
    },
    lng: initialLng,
    fallbackLng: "en",
    interpolation: { escapeValue: false },
  });
}

export default i18n;

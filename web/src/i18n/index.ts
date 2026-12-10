import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'
import es from './locales/es.json'

// Todos los textos de la interfaz viven en locales/*.json para poder traducir más adelante.
void i18n.use(initReactI18next).init({
  resources: { es: { translation: es } },
  lng: 'es',
  fallbackLng: 'es',
  interpolation: { escapeValue: false },
})

export default i18n

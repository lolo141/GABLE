/**
 * Enlace «click to chat» de WhatsApp con el texto ya escrito. Funciona hoy sin API;
 * en la fase (f) los mensajes del chat de Gable se enviarán además por la API de WhatsApp Business.
 */
export function whatsappLink(phoneE164: string | null | undefined, text: string) {
  const digits = (phoneE164 ?? '').replace(/\D/g, '')
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`
}

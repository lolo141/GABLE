/** Marca discreta en los mensajes que el propietario ha respondido desde WhatsApp. */
export function ViaWhatsApp() {
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-1.5 py-px text-[10px] font-medium text-emerald-700 ring-1 ring-emerald-100" title="Respondido desde WhatsApp">
      <svg viewBox="0 0 24 24" className="h-2.5 w-2.5" fill="currentColor" aria-hidden><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2z" /></svg>
      vía WhatsApp
    </span>
  )
}

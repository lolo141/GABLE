import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode, SelectHTMLAttributes } from 'react'

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger'
const variants: Record<Variant, string> = {
  primary: 'bg-gable-800 text-white hover:bg-gable-700 disabled:bg-gable-800/50',
  secondary: 'bg-white text-gable-900 ring-1 ring-sand-200 hover:bg-sand-50',
  ghost: 'text-gable-800 hover:bg-gable-50',
  danger: 'text-red-700 hover:bg-red-50',
}

export function Button({ variant = 'primary', size = 'md', className = '', ...props }:
  ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: 'md' | 'lg' }) {
  const sz = size === 'lg' ? 'min-h-12 px-5 text-base' : 'min-h-10 px-4 text-sm'
  return <button className={`inline-flex items-center justify-center gap-2 rounded-lg font-medium transition disabled:cursor-not-allowed ${sz} ${variants[variant]} ${className}`} {...props} />
}

export function Field({ label, hint, children }: { label: ReactNode; hint?: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-sm font-medium text-gable-900">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-gable-700/70">{hint}</span>}
    </label>
  )
}

const inputCls = 'w-full min-h-11 rounded-lg border border-sand-200 bg-white px-3 text-base text-gable-900 outline-none focus:border-gable-700 focus:ring-2 focus:ring-gable-100'

export function Input(props: InputHTMLAttributes<HTMLInputElement>) {
  return <input className={inputCls} {...props} />
}

export function Select(props: SelectHTMLAttributes<HTMLSelectElement>) {
  return <select className={inputCls} {...props} />
}

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`rounded-xl bg-white p-5 ring-1 ring-sand-200 ${className}`}>{children}</div>
}

export function Badge({ children, tone = 'neutral' }: { children: ReactNode; tone?: 'neutral' | 'green' | 'clay' | 'gray' }) {
  const tones = {
    neutral: 'bg-gable-50 text-gable-800',
    green: 'bg-emerald-50 text-emerald-800',
    clay: 'bg-clay-100 text-clay-600',
    gray: 'bg-sand-200 text-gable-700',
  }
  return <span className={`inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium ${tones[tone]}`}>{children}</span>
}

export function Spinner() {
  return <div className="flex justify-center p-10"><div className="h-6 w-6 animate-spin rounded-full border-2 border-gable-800 border-t-transparent" /></div>
}

export function Alert({ children, tone = 'info' }: { children: ReactNode; tone?: 'info' | 'error' | 'success' }) {
  const tones = { info: 'bg-gable-50 text-gable-800', error: 'bg-red-50 text-red-800', success: 'bg-emerald-50 text-emerald-800' }
  return <div role={tone === 'error' ? 'alert' : 'status'} className={`rounded-lg px-4 py-3 text-sm ${tones[tone]}`}>{children}</div>
}

export function Avatar({ name, size = 36 }: { name: string; size?: number }) {
  const initials = name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase()).join('') || '·'
  return (
    <span className="inline-flex shrink-0 items-center justify-center rounded-full bg-gable-100 font-semibold text-gable-800"
      style={{ width: size, height: size, fontSize: size * 0.38 }}>{initials}</span>
  )
}

const LOGO_SIZES = { md: ['h-10 w-10', 'text-3xl', 'gap-2.5'], lg: ['h-14 w-14', 'text-[2.6rem]', 'gap-3'], xl: ['h-24 w-24', 'text-7xl', 'gap-5'] } as const

/** Marca Gable: icono + nombre. Sobre fondo oscuro (`light`) el icono lleva un borde para que se distinga. */
export function Logo({ light = false, size = 'lg' }: { light?: boolean; size?: keyof typeof LOGO_SIZES }) {
  const [box, text, gap] = LOGO_SIZES[size]
  return (
    <span className={`inline-flex items-center ${gap} font-display ${text} font-bold leading-none tracking-tight ${light ? 'text-white' : 'text-gable-900'}`}>
      <img src={`${import.meta.env.BASE_URL}favicon.svg`} alt="" className={`${box} rounded-[28%] ${light ? 'ring-2 ring-white/25' : 'shadow-sm'}`} />Gable
    </span>
  )
}

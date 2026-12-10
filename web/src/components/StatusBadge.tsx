import { useTranslation } from 'react-i18next'
import type { ProjectStatus } from '../lib/types'
import { Badge } from './ui'

export function StatusBadge({ status }: { status: ProjectStatus }) {
  const { t } = useTranslation()
  const tone = status === 'en_curso' ? 'green' : status === 'pausada' ? 'clay' : status === 'planificada' ? 'neutral' : 'gray'
  return <Badge tone={tone}>{t(`enums.project_status.${status}`)}</Badge>
}

import { Tag, Tooltip } from 'antd';
import { useTranslation } from 'react-i18next';
import { ACTOR_COLORS, auditActionColor, humanizeCode } from './adminUtils';
import './admin.css';

// Colour-coded, translated audit action ("DOCTOR_APPROVED" -> green "Doctor approved").
// With onClick it becomes a button that filters the list by this action.
export function AuditActionTag({ action, onClick }) {
  const { t } = useTranslation();
  const tag = (
    <Tag color={auditActionColor(action)} variant="filled" style={{ marginInlineEnd: 0, fontWeight: 500 }}>
      {t(`admin.audit.actions.${action}`, { defaultValue: humanizeCode(action) })}
    </Tag>
  );
  if (!onClick) return tag;
  return (
    <Tooltip title={t('admin.audit.filterByAction')}>
      <button type="button" className="admin-plain-button" onClick={() => onClick(action)}>
        {tag}
      </button>
    </Tooltip>
  );
}

export function ActorTag({ actorType, onClick }) {
  const { t } = useTranslation();
  const type = String(actorType || 'SYSTEM').toUpperCase();
  const tag = (
    <Tag color={ACTOR_COLORS[type] || 'default'} variant="filled" style={{ marginInlineEnd: 0 }}>
      {t(`admin.audit.actors.${type}`, { defaultValue: humanizeCode(type) })}
    </Tag>
  );
  if (!onClick) return tag;
  return (
    <Tooltip title={t('admin.audit.filterByActor')}>
      <button type="button" className="admin-plain-button" onClick={() => onClick(type)}>
        {tag}
      </button>
    </Tooltip>
  );
}

// "Doctor #5" (translated type), or a dash when the entry has no target.
export function AuditTarget({ log }) {
  const { t } = useTranslation();
  if (!log?.targetType) return '—';
  const type = t(`admin.audit.targets.${log.targetType}`, { defaultValue: log.targetType });
  return log.targetId != null ? `${type} #${log.targetId}` : type;
}

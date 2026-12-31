import { Tag, Tooltip } from 'antd';
import { WarningFilled } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import { useDayFormat } from './useDayFormat';
import { appointmentDay } from './doctorUtils';

// Red warning flag for patients who missed appointments (no-shows).
// Repeat no-shows (2 or more) get a solid red tag so they stand out.
export default function NoShowFlag({ count = 0, repeat = false, lastAt = null, style }) {
  const { t } = useTranslation();
  const { format } = useDayFormat();
  if (!count) return null;

  const label = repeat ? t('doctor.noShow.repeatFlag', { count }) : t('doctor.noShow.flag', { count });
  const tip = lastAt
    ? t('doctor.noShow.flagTipLast', { count, date: format(appointmentDay(lastAt)) })
    : t('doctor.noShow.flagTip', { count });

  return (
    <Tooltip title={tip}>
      <Tag
        color="red"
        variant={repeat ? 'solid' : 'outlined'}
        icon={<WarningFilled />}
        style={{ marginInlineEnd: 0, fontWeight: 600, ...style }}
        data-testid="no-show-flag"
      >
        {label}
      </Tag>
    </Tooltip>
  );
}

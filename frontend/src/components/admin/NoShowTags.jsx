import { Flex, Tag, Tooltip, Typography } from 'antd';
import { WarningOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import { REPEAT_NO_SHOW_THRESHOLD } from '../../services/admin';
import { isRepeatNoShow, noShowCountOf, noShowDate } from './adminUtils';

// Red warning flag for patients who repeatedly miss appointments.
export function RepeatNoShowFlag({ threshold = REPEAT_NO_SHOW_THRESHOLD }) {
  const { t } = useTranslation();
  return (
    <Tooltip title={t('admin.noShows.repeatFlagHint', { threshold })}>
      <Tag color="red" variant="solid" icon={<WarningOutlined />} style={{ marginInlineEnd: 0 }}>
        {t('admin.noShows.repeatFlag')}
      </Tag>
    </Tooltip>
  );
}

// "1 no-show" in orange, "3 no-shows" in red for repeat no-shows.
export function NoShowCountTag({ count, repeat }) {
  const { t } = useTranslation();
  return (
    <Tag color={repeat ? 'red' : 'orange'} variant="filled" style={{ marginInlineEnd: 0 }}>
      {t('admin.noShows.count', { count })}
    </Tag>
  );
}

// Count, repeat flag and the day of the latest no-show (tables, cards, drawer).
export function NoShowSummary({ patient, threshold, showFlag = true }) {
  const { t } = useTranslation();
  const count = noShowCountOf(patient);
  if (!count) return <Typography.Text type="secondary">{t('admin.noShows.none')}</Typography.Text>;
  const repeat = isRepeatNoShow(patient, threshold);
  return (
    <Flex vertical gap={4} align="flex-start">
      <Flex gap={6} wrap align="center">
        <NoShowCountTag count={count} repeat={repeat} />
        {repeat && showFlag && <RepeatNoShowFlag threshold={threshold} />}
      </Flex>
      {patient.lastNoShowAt && (
        <Typography.Text type="secondary" style={{ fontSize: 12 }}>
          {t('admin.noShows.lastShort', { date: noShowDate(patient.lastNoShowAt) })}
        </Typography.Text>
      )}
    </Flex>
  );
}

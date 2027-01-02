import { Tag, Tooltip } from 'antd';
import { ShopOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import './walkIn.css';

// Marks an appointment the clinic booked at the desk for a patient without an account.
export default function WalkInTag({ style }) {
  const { t } = useTranslation();
  return (
    <Tooltip title={t('walkIn.tagTip')}>
      <Tag icon={<ShopOutlined aria-hidden />} className="walkin-tag" style={style} data-testid="walk-in-tag">
        {t('walkIn.tag')}
      </Tag>
    </Tooltip>
  );
}

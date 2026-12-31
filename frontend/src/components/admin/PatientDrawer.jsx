import { Alert, Button, Descriptions, Drawer, Flex, Tag, Typography } from 'antd';
import { FileSearchOutlined, WarningOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import { useLanguage } from '../../hooks/useLanguage';
import DoctorAvatar from '../common/DoctorAvatar';
import StatusTag from '../common/StatusTag';
import ActionButtons from './ActionButtons';
import { NoShowSummary, RepeatNoShowFlag } from './NoShowTags';
import { isDeletedPatient, isRepeatNoShow, noShowCountOf, splitName, useIsMobile } from './adminUtils';
import { formatDate } from '../../utils/format';

export function PatientStatus({ patient }) {
  const { t } = useTranslation();
  if (isDeletedPatient(patient)) return <Tag variant="filled">{t('admin.common.deleted')}</Tag>;
  return <StatusTag status={patient?.status} />;
}

export default function PatientDrawer({ patient, open, onClose, actions = [], notice, onViewNoShows }) {
  const { t } = useTranslation();
  const isMobile = useIsMobile();
  const { isRTL } = useLanguage();
  const noShows = noShowCountOf(patient);
  const repeat = isRepeatNoShow(patient);

  return (
    <Drawer
      open={open}
      onClose={onClose}
      placement={isRTL ? 'left' : 'right'}
      title={t('admin.patients.drawerTitle')}
      size={isMobile ? '100%' : 460}
      destroyOnHidden
      footer={actions.length ? <ActionButtons items={actions} justify="flex-end" size="middle" /> : null}
    >
      {patient && (
        <Flex vertical gap={20}>
          <Flex align="center" gap={16}>
            <DoctorAvatar person={splitName(patient.name)} size={64} />
            <div style={{ minWidth: 0 }}>
              <Typography.Title level={4} style={{ margin: 0 }}>{patient.name}</Typography.Title>
              <Typography.Text type="secondary" className="text-ltr" style={{ overflowWrap: 'anywhere' }}>{patient.email}</Typography.Text>
              <Flex gap={6} wrap style={{ marginTop: 8 }}>
                <PatientStatus patient={patient} />
                {repeat && <RepeatNoShowFlag />}
              </Flex>
            </div>
          </Flex>
          {repeat && (
            <Alert
              type="error"
              showIcon
              icon={<WarningOutlined />}
              title={t('admin.patients.repeatNotice.title')}
              description={t('admin.patients.repeatNotice.description', { count: noShows })}
            />
          )}
          <Descriptions
            column={1}
            size="small"
            bordered
            items={[
              { key: 'email', label: t('admin.patients.columns.email'), children: <span className="text-ltr">{patient.email || '—'}</span> },
              { key: 'phone', label: t('admin.patients.columns.phone'), children: <span className="text-ltr">{patient.phone || '—'}</span> },
              { key: 'status', label: t('admin.patients.columns.status'), children: <PatientStatus patient={patient} /> },
              { key: 'noShows', label: t('admin.patients.fields.noShows'), children: <NoShowSummary patient={patient} showFlag={false} /> },
              { key: 'joined', label: t('admin.patients.columns.joined'), children: formatDate(patient.joined) },
              { key: 'id', label: t('admin.patients.fields.id'), children: <span className="text-ltr">#{patient.id}</span> },
            ]}
          />
          {noShows > 0 && onViewNoShows && (
            <Button icon={<FileSearchOutlined />} onClick={() => onViewNoShows(patient)} style={{ alignSelf: 'flex-start' }}>
              {t('admin.patients.viewNoShows')}
            </Button>
          )}
          {isDeletedPatient(patient) && <Alert type="info" showIcon title={t('admin.patients.deletedNotice')} />}
          {notice}
        </Flex>
      )}
    </Drawer>
  );
}

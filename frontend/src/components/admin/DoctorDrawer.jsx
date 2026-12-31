import { Descriptions, Drawer, Flex, Tag, Typography } from 'antd';
import { useTranslation } from 'react-i18next';
import { useLanguage } from '../../hooks/useLanguage';
import DoctorAvatar from '../common/DoctorAvatar';
import StatusTag from '../common/StatusTag';
import ActionButtons from './ActionButtons';
import { isDeletedDoctor, useIsMobile } from './adminUtils';
import { doctorName, formatCurrency, formatDate, formatDateTime } from '../../utils/format';
import './admin.css';

const dash = '—';

/**
 * Doctor details. mode "account" shows the registration (GET /admin/doctors);
 * mode "profile" shows the submitted public profile (GET /admin/profiles) for review.
 * actions: ActionButtons items rendered in the footer.
 */
export default function DoctorDrawer({ doctor, mode = 'account', open, onClose, actions = [], showClinic = false }) {
  const { t } = useTranslation();
  const isMobile = useIsMobile();
  const { isRTL } = useLanguage();
  const isProfile = mode === 'profile';
  const deleted = isDeletedDoctor(doctor);

  const items = doctor
    ? [
        { key: 'email', label: t('admin.doctors.fields.email'), children: <span className="text-ltr">{doctor.email || dash}</span> },
        { key: 'phone', label: t('admin.doctors.fields.phone'), children: <span className="text-ltr">{doctor.phone || dash}</span> },
        { key: 'specialisation', label: t('admin.doctors.fields.specialisation'), children: doctor.specialisation || dash },
        { key: 'experience', label: t('admin.doctors.fields.experience'), children: doctor.experience || dash },
        isProfile && {
          key: 'fee',
          label: t('admin.doctors.fields.fee'),
          children: doctor.consultationFee ? formatCurrency(doctor.consultationFee) : dash,
        },
        doctor.status && { key: 'status', label: t('admin.doctors.fields.accountStatus'), children: <StatusTag status={doctor.status} /> },
        doctor.profileStatus && {
          key: 'profileStatus',
          label: t('admin.doctors.fields.profileStatus'),
          children: <StatusTag status={doctor.profileStatus} />,
        },
        showClinic && doctor.clinic && { key: 'clinic', label: t('admin.doctors.fields.clinic'), children: doctor.clinic.name },
        { key: 'registered', label: t('admin.doctors.fields.registered'), children: formatDate(doctor.createdAt) },
        isProfile && doctor.updatedAt && {
          key: 'updated',
          label: t('admin.doctors.fields.updated'),
          children: formatDateTime(doctor.updatedAt),
        },
        { key: 'id', label: t('admin.doctors.fields.id'), children: <span className="text-ltr">#{doctor.id}</span> },
      ].filter(Boolean)
    : [];

  return (
    <Drawer
      open={open}
      onClose={onClose}
      placement={isRTL ? 'left' : 'right'}
      title={isProfile ? t('admin.doctors.drawer.profileTitle') : t('admin.doctors.drawer.accountTitle')}
      size={isMobile ? '100%' : 520}
      destroyOnHidden
      footer={actions.length ? <ActionButtons items={actions} justify="flex-end" size="middle" /> : null}
    >
      {doctor && (
        <Flex vertical gap={20}>
          <Flex align="center" gap={16}>
            <DoctorAvatar person={doctor} size={72} />
            <div style={{ minWidth: 0 }}>
              <Typography.Title level={4} style={{ margin: 0 }}>{doctorName(doctor)}</Typography.Title>
              <Typography.Text type="secondary" className="text-ltr" style={{ overflowWrap: 'anywhere' }}>{doctor.email}</Typography.Text>
              <Flex gap={6} wrap style={{ marginTop: 8 }}>
                {doctor.specialisation && <Tag color="blue" variant="filled">{doctor.specialisation}</Tag>}
                {deleted && <Tag variant="filled">{t('admin.common.deleted')}</Tag>}
              </Flex>
            </div>
          </Flex>

          <Descriptions column={1} size="small" bordered items={items} />

          {isProfile && (
            <>
              <div>
                <Typography.Title level={5}>{t('admin.doctors.fields.qualifications')}</Typography.Title>
                <div className="admin-drawer-block"><p>{doctor.qualifications || dash}</p></div>
              </div>
              <div>
                <Typography.Title level={5}>{t('admin.doctors.fields.bio')}</Typography.Title>
                <div className="admin-drawer-block"><p>{doctor.bio || dash}</p></div>
              </div>
            </>
          )}
        </Flex>
      )}
    </Drawer>
  );
}

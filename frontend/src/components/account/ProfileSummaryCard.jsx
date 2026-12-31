import { Button, Card, Flex, Tag, Typography, theme } from 'antd';
import { CalendarOutlined, EditOutlined, EnvironmentOutlined, MailOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import DoctorAvatar from '../common/DoctorAvatar';
import { formatDate, fullName } from '../../utils/format';

// Avatar, name and contact summary of the patient profile (the "My Profile" card of the old page).
export default function ProfileSummaryCard({ patient, onEdit, editing }) {
  const { t } = useTranslation();
  const { token } = theme.useToken();

  const lines = [
    { key: 'email', icon: <MailOutlined />, text: <span className="text-ltr">{patient.email}</span> },
    patient.address && { key: 'address', icon: <EnvironmentOutlined />, text: patient.address },
    patient.createdAt && {
      key: 'since',
      icon: <CalendarOutlined />,
      text: t('account.profile.memberSince', { date: formatDate(patient.createdAt, 'MMMM YYYY') }),
    },
  ].filter(Boolean);

  return (
    <Card className="surface-card" style={{ height: '100%' }}>
      <Flex vertical align="center" gap={6} style={{ textAlign: 'center' }}>
        <DoctorAvatar person={patient} size={96} style={{ fontSize: 34, marginBottom: 8 }} />
        <Typography.Title level={4} style={{ margin: 0 }}>{fullName(patient)}</Typography.Title>
        <Tag color="processing" variant="filled" style={{ marginInlineEnd: 0 }}>{t('account.profile.patientBadge')}</Tag>
      </Flex>
      <Flex vertical gap={12} style={{ marginTop: 20, paddingTop: 18, borderTop: `1px solid ${token.colorBorderSecondary}` }}>
        {lines.map((line) => (
          <Flex key={line.key} gap={10} align="start" style={{ minWidth: 0 }}>
            <span style={{ color: token.colorPrimary, marginTop: 3 }}>{line.icon}</span>
            <Typography.Text type="secondary" style={{ wordBreak: 'break-word', minWidth: 0 }}>{line.text}</Typography.Text>
          </Flex>
        ))}
      </Flex>
      {!editing && (
        <Button block icon={<EditOutlined />} onClick={onEdit} style={{ marginTop: 20 }}>
          {t('account.profile.edit')}
        </Button>
      )}
    </Card>
  );
}

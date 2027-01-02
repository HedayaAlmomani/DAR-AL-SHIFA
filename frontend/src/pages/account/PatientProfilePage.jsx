import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Alert, Button, Card, Col, ConfigProvider, Flex, Row, Skeleton, Typography } from 'antd';
import { CalendarOutlined, ClockCircleOutlined, HistoryOutlined, WarningFilled } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import ErrorState from '../../components/common/ErrorState';
import ProfileSummaryCard from '../../components/account/ProfileSummaryCard';
import PersonalInfoCard from '../../components/account/PersonalInfoCard';
import ProfileEditForm from '../../components/account/ProfileEditForm';
import AccountCard from '../../components/account/AccountCard';
import ChangePasswordCard from '../../components/account/ChangePasswordCard';
import DangerZoneCard from '../../components/account/DangerZoneCard';
import { usePatientFormat } from '../../components/patient/usePatientFormat';
import { accountApi, accountKeys } from '../../services/account';
import { formatTime } from '../../utils/format';
import { COMPACT_THEME } from '../../theme/compactTheme';
import '../../components/patient/patient.css';
import '../../components/account/patientProfile.css';

// Same two columns as the loaded page: header card and details on the left, account cards on the right.
function ProfileSkeleton() {
  return (
    <Row gutter={[16, 16]} aria-busy="true">
      <Col xs={24} lg={15} xl={16} className="patient-profile__col">
        <Card className="surface-card">
          <Skeleton avatar={{ size: 68 }} active paragraph={{ rows: 1 }} />
        </Card>
        <Card className="surface-card">
          <Skeleton active paragraph={{ rows: 5 }} />
        </Card>
      </Col>
      <Col xs={24} lg={9} xl={8} className="patient-profile__col">
        <Card className="surface-card">
          <Skeleton active paragraph={{ rows: 2 }} />
        </Card>
        <Card className="surface-card">
          <Skeleton active paragraph={{ rows: 2 }} />
        </Card>
      </Col>
    </Row>
  );
}

// Red warning when the doctor marked visits as No-Show: the count, a repeat warning (2 or more, as the
// backend flags it) and the latest missed appointments from GET /patient/profile (noShows, newest first).
function NoShowAlert({ patient }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const f = usePatientFormat();
  const count = Number(patient.noShowCount) || 0;
  if (count <= 0) return null;
  const missed = Array.isArray(patient.noShows) ? patient.noShows : [];

  return (
    <Alert
      type="error"
      showIcon
      icon={<WarningFilled />}
      style={{ marginBottom: 16 }}
      data-testid="profile-no-show-alert"
      title={t('account.noShow.title', { count })}
      description={
        <Flex vertical gap={8}>
          <span>{t('account.noShow.body')}</span>
          {patient.repeatNoShow && (
            <Typography.Text strong type="danger" data-testid="repeat-no-show-warning">
              {t('account.noShow.repeat')}
            </Typography.Text>
          )}
          {missed.length > 0 && (
            <div className="no-show-list" role="list" aria-label={t('account.noShow.listLabel')}>
              {missed.map((m) => (
                <div key={m.appointmentId} role="listitem" className="no-show-list__item">
                  <span className="icon-text"><CalendarOutlined />{f.day(m.date, 'ddd, D MMM YYYY')}</span>
                  <span className="icon-text"><ClockCircleOutlined /><span dir="ltr">{formatTime(m.time)}</span></span>
                  <Typography.Text strong>{m.doctorName}</Typography.Text>
                  {m.specialisation && <Typography.Text type="secondary">{m.specialisation}</Typography.Text>}
                </div>
              ))}
            </div>
          )}
          {count > missed.length && missed.length > 0 && (
            <Typography.Text type="secondary" style={{ fontSize: 13 }}>
              {t('account.noShow.more', { count: count - missed.length })}
            </Typography.Text>
          )}
          <div>
            <Button
              danger
              size="small"
              icon={<HistoryOutlined />}
              onClick={() => navigate('/patient/appointment-history')}
            >
              {t('account.noShow.viewHistory')}
            </Button>
          </div>
        </Flex>
      }
    />
  );
}

export default function PatientProfilePage() {
  const { t } = useTranslation();
  const [editing, setEditing] = useState(false);
  const profile = useQuery({ queryKey: accountKeys.patientProfile(), queryFn: accountApi.getPatientProfile });
  const patient = profile.data;

  let content;
  if (profile.isPending) {
    content = <ProfileSkeleton />;
  } else if (profile.isError || !patient) {
    content = (
      <Card className="surface-card">
        <ErrorState error={profile.error} title={t('account.profile.loadError')} onRetry={profile.refetch} />
      </Card>
    );
  } else {
    content = (
      <>
        <NoShowAlert patient={patient} />
        <Row gutter={[16, 16]}>
          <Col xs={24} lg={15} xl={16} className="patient-profile__col">
            <ProfileSummaryCard patient={patient} editing={editing} onEdit={() => setEditing(true)} />
            {editing ? (
              <ProfileEditForm patient={patient} onDone={() => setEditing(false)} />
            ) : (
              <PersonalInfoCard patient={patient} onEdit={() => setEditing(true)} />
            )}
          </Col>
          <Col xs={24} lg={9} xl={8} className="patient-profile__col">
            <AccountCard patient={patient} />
            <ChangePasswordCard />
            <DangerZoneCard />
          </Col>
        </Row>
      </>
    );
  }

  // No visible page title, as on the doctor profile: the header card already says whose profile
  // this is. The heading stays for screen readers, so the page still has a name.
  return (
    <div className="patient-profile">
      <h1 className="patient-profile__sr-only">{t('account.profile.title')}</h1>
      <ConfigProvider theme={COMPACT_THEME}>{content}</ConfigProvider>
    </div>
  );
}

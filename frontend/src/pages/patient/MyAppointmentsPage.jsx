import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Alert, Button, Card, Empty, Flex, Skeleton, Tabs, Typography } from 'antd';
import { CalendarOutlined, HistoryOutlined, PlusOutlined, WarningFilled } from '@ant-design/icons';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import ErrorState from '../../components/common/ErrorState';
import PageHeader from '../../components/common/PageHeader';
import AppointmentCard from '../../components/patient/AppointmentCard';
import CancelAppointmentModal from '../../components/patient/CancelAppointmentModal';
import RescheduleModal from '../../components/patient/RescheduleModal';
import { compareAppointments, isNoShow, isPast, isUpcoming, todayStr } from '../../components/patient/appointmentRules';
import { patientApi, patientKeys } from '../../services/patient';
import '../../components/patient/patient.css';

const selectAppointments = (data) => (Array.isArray(data?.appointments) ? data.appointments : []);
const CLOSED = { open: false, appointment: null };

export default function MyAppointmentsPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [tab, setTab] = useState('upcoming');
  const [reschedule, setReschedule] = useState(CLOSED);
  const [cancel, setCancel] = useState(CLOSED);

  const appointmentsQuery = useQuery({
    queryKey: patientKeys.appointments(),
    queryFn: patientApi.myAppointments,
    select: selectAppointments,
    refetchOnMount: 'always',
  });

  const today = todayStr();
  const appointments = appointmentsQuery.data;
  const { upcoming, past, noShows } = useMemo(() => {
    const all = appointments ?? [];
    return {
      // Soonest first for what is coming up, most recent first for the past.
      upcoming: all.filter((a) => isUpcoming(a, today)).sort(compareAppointments),
      past: all.filter((a) => isPast(a, today)).sort((a, b) => compareAppointments(b, a)),
      noShows: all.filter(isNoShow).length,
    };
  }, [appointments, today]);

  const list = tab === 'upcoming' ? upcoming : past;

  const tabLabel = (label, count) => (
    <span>
      {label}
      {appointmentsQuery.isSuccess && <span className="tab-count">{count}</span>}
    </span>
  );

  let content;
  if (appointmentsQuery.isPending) {
    content = (
      <Flex vertical gap={14}>
        {[0, 1, 2].map((i) => (
          <Card key={i} className="surface-card"><Skeleton active avatar paragraph={{ rows: 2 }} /></Card>
        ))}
      </Flex>
    );
  } else if (appointmentsQuery.isError) {
    content = (
      <Card className="surface-card">
        <ErrorState
          error={appointmentsQuery.error}
          title={t('patient.appointments.loadError')}
          onRetry={() => appointmentsQuery.refetch()}
        />
      </Card>
    );
  } else if (list.length === 0) {
    content = (
      <Card className="surface-card">
        <Empty
          image={Empty.PRESENTED_IMAGE_SIMPLE}
          description={
            <Flex vertical gap={2}>
              <Typography.Text strong style={{ fontSize: 16 }}>{t('patient.appointments.emptyTitle')}</Typography.Text>
              <Typography.Text type="secondary">
                {tab === 'upcoming' ? t('patient.appointments.emptyUpcoming') : t('patient.appointments.emptyPast')}
              </Typography.Text>
            </Flex>
          }
        >
          {tab === 'upcoming' && (
            <Button type="primary" icon={<PlusOutlined />} onClick={() => navigate('/doctors')}>
              {t('patient.appointments.bookCta')}
            </Button>
          )}
        </Empty>
      </Card>
    );
  } else {
    content = (
      <div className="appt-list">
        {list.map((appointment) => (
          <AppointmentCard
            key={appointment.id}
            appointment={appointment}
            today={today}
            onReschedule={(a) => setReschedule({ open: true, appointment: a })}
            onCancel={(a) => setCancel({ open: true, appointment: a })}
          />
        ))}
      </div>
    );
  }

  return (
    <>
      <PageHeader
        icon={<CalendarOutlined />}
        title={t('patient.appointments.title')}
        subtitle={t('patient.appointments.subtitle')}
        extra={
          <>
            <Button icon={<HistoryOutlined />} onClick={() => navigate('/patient/appointment-history')}>
              {t('patient.appointments.history')}
            </Button>
            <Button type="primary" icon={<PlusOutlined />} onClick={() => navigate('/doctors')}>
              {t('patient.appointments.bookCta')}
            </Button>
          </>
        }
      />

      {noShows > 0 && (
        <Alert
          type="error"
          showIcon
          icon={<WarningFilled />}
          style={{ marginBottom: 16 }}
          data-testid="no-show-summary"
          title={t('patient.noShow.summary', { count: noShows })}
          description={t('patient.noShow.summaryHint')}
          action={
            tab === 'upcoming' ? (
              <Button size="small" danger onClick={() => setTab('past')}>{t('patient.noShow.showPast')}</Button>
            ) : undefined
          }
        />
      )}

      <Tabs
        activeKey={tab}
        onChange={setTab}
        items={[
          { key: 'upcoming', label: tabLabel(t('patient.appointments.upcoming'), upcoming.length) },
          { key: 'past', label: tabLabel(t('patient.appointments.past'), past.length) },
        ]}
      />

      {content}

      <RescheduleModal
        open={reschedule.open}
        appointment={reschedule.appointment}
        onClose={() => setReschedule((s) => ({ ...s, open: false }))}
      />
      <CancelAppointmentModal
        open={cancel.open}
        appointment={cancel.appointment}
        onClose={() => setCancel((s) => ({ ...s, open: false }))}
      />
    </>
  );
}

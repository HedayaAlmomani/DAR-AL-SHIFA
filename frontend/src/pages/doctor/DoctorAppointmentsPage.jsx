import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  App, Avatar, Badge, Button, Card, DatePicker, Empty, Flex, Form, Grid, Input, Modal, Skeleton, Space, Table, Tabs,
  Tag, Typography,
} from 'antd';
import {
  CalendarOutlined, CheckOutlined, ClockCircleOutlined, CloseCircleOutlined, CloseOutlined,
  PhoneOutlined, ScheduleOutlined, SearchOutlined, ShopOutlined, WarningFilled,
} from '@ant-design/icons';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import dayjs from 'dayjs';
import PageHeader from '../../components/common/PageHeader';
import ErrorState from '../../components/common/ErrorState';
import StatusTag from '../../components/common/StatusTag';
import {
  appointmentDay, compareAppointments, displayTime, isTodayAppointment, nameInitials,
} from '../../components/doctor/doctorUtils';
import NoShowFlag from '../../components/doctor/NoShowFlag';
import { useVisitOutcome } from '../../components/doctor/useVisitOutcome';
import { doctorPortalApi, doctorPortalKeys } from '../../services/doctorPortal';
import { getErrorMessage } from '../../services/api';
import { useDayFormat } from '../../components/doctor/useDayFormat';
import { toLocalDateStr } from '../../utils/booking';
import { formatCurrency } from '../../utils/format';

const TAB_STATUSES = {
  pending: ['PENDING'],
  confirmed: ['CONFIRMED', 'PAID'],
  completed: ['COMPLETED'],
  noShow: ['MISSED'],
  cancelled: ['CANCELLED'],
};
const NEWEST_FIRST = ['completed', 'noShow', 'cancelled'];

const AVATAR_TONE = {
  COMPLETED: 'var(--app-primary)',
  CONFIRMED: '#16a34a',
  PAID: '#16a34a',
  CANCELLED: '#dc2626',
  MISSED: '#dc2626',
};

function PatientCell({ appt }) {
  const tone = AVATAR_TONE[appt.status] || 'var(--app-primary)';
  return (
    <Flex align="center" gap={12} style={{ minWidth: 0 }}>
      <Avatar size={42} style={{ background: `color-mix(in srgb, ${tone} 14%, transparent)`, color: tone, fontWeight: 700, flexShrink: 0 }}>
        {nameInitials(appt.patientName)}
      </Avatar>
      <div style={{ minWidth: 0 }}>
        <Flex align="center" gap={6} wrap>
          <Typography.Text strong>{appt.patientName}</Typography.Text>
          <NoShowFlag count={appt.noShowCount} repeat={appt.repeatNoShow} lastAt={appt.lastNoShowAt} />
        </Flex>
        {appt.patientPhone && (
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            <PhoneOutlined /> <span className="text-ltr">{appt.patientPhone}</span>
          </Typography.Text>
        )}
      </div>
    </Flex>
  );
}

function WhenCell({ appt }) {
  const { t } = useTranslation();
  const { formatDay } = useDayFormat();
  return (
    <Flex vertical gap={2}>
      <Typography.Text style={{ fontSize: 13 }}>
        <CalendarOutlined style={{ color: 'var(--app-text-secondary)' }} /> {formatDay(appt.date, 'ddd, DD MMM YYYY')}
        {isTodayAppointment(appt.date) && <Tag color="blue" variant="filled" style={{ marginInlineStart: 6 }}>{t('doctor.common.today')}</Tag>}
      </Typography.Text>
      <Typography.Text type="secondary" style={{ fontSize: 13 }}>
        <ClockCircleOutlined /> <span className="text-ltr">{displayTime(appt.time)}</span>
      </Typography.Text>
    </Flex>
  );
}

function DetailsCell({ appt }) {
  const { t } = useTranslation();
  return (
    <Flex vertical gap={2} style={{ minWidth: 0 }}>
      {appt.reason ? (
        <Typography.Text style={{ fontSize: 13 }}>{t('doctor.appointments.reasonLine', { reason: appt.reason })}</Typography.Text>
      ) : (
        <Typography.Text type="secondary" style={{ fontSize: 13 }}>{t('doctor.appointments.noReason')}</Typography.Text>
      )}
      {appt.notes && (
        <Typography.Text italic style={{ fontSize: 12, color: 'var(--app-primary)' }}>
          {t('doctor.appointments.notesLine', { notes: appt.notes })}
        </Typography.Text>
      )}
      {appt.status === 'MISSED' && (
        <Typography.Text type="danger" style={{ fontSize: 12 }}>
          <WarningFilled /> {t('doctor.noShow.didNotAttend')}
        </Typography.Text>
      )}
      {appt.rejectionReason && appt.status === 'CANCELLED' && (
        <Typography.Text type="danger" style={{ fontSize: 12 }}>
          {t('doctor.appointments.rejectionLine', { reason: appt.rejectionReason })}
        </Typography.Text>
      )}
    </Flex>
  );
}

// Payment happens at the clinic: show what is due, or how a completed visit was paid.
function PaymentTag({ appt }) {
  const { t } = useTranslation();
  if (appt.status === 'CONFIRMED') {
    return <Tag color="gold" variant="filled" icon={<ShopOutlined />}>{t('doctor.payment.payAtClinic')}</Tag>;
  }
  if (appt.payment) {
    return (
      <Tag color="green" variant="filled">
        {t('doctor.payment.paidWith', { method: t(`doctor.payment.${appt.payment.method}`), amount: formatCurrency(appt.payment.amount) })}
      </Tag>
    );
  }
  if (appt.status === 'PAID') return <Tag color="green" variant="filled">{t('doctor.payment.ONLINE_CARD')}</Tag>;
  return null;
}

function StatusCell({ appt }) {
  return (
    <Space size={4} wrap>
      <StatusTag status={appt.status} />
      <PaymentTag appt={appt} />
    </Space>
  );
}

export default function DoctorAppointmentsPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { message } = App.useApp();
  const queryClient = useQueryClient();
  const screens = Grid.useBreakpoint();
  const [tab, setTab] = useState('pending');
  const [search, setSearch] = useState('');
  const [range, setRange] = useState(null);
  const [rejecting, setRejecting] = useState(null);
  const [rejectOpen, setRejectOpen] = useState(false);
  const [visible, setVisible] = useState(10);
  const [rejectForm] = Form.useForm();

  const query = useQuery({ queryKey: doctorPortalKeys.appointments(), queryFn: doctorPortalApi.appointments });
  const appointments = useMemo(() => query.data?.appointments ?? [], [query.data]);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    const from = range?.[0] ? toLocalDateStr(range[0]) : null;
    const to = range?.[1] ? toLocalDateStr(range[1]) : null;
    return appointments.filter((a) => {
      if (term) {
        const haystack = [a.patientName, a.reason, a.notes, a.patientPhone].filter(Boolean).join(' ').toLowerCase();
        if (!haystack.includes(term)) return false;
      }
      const day = appointmentDay(a.date);
      if (from && day < from) return false;
      if (to && day > to) return false;
      return true;
    });
  }, [appointments, search, range]);

  const groups = useMemo(() => {
    const out = {};
    Object.entries(TAB_STATUSES).forEach(([key, statuses]) => {
      const list = filtered.filter((a) => statuses.includes(a.status)).sort(compareAppointments);
      out[key] = NEWEST_FIRST.includes(key) ? list.reverse() : list;
    });
    return out;
  }, [filtered]);

  // Update the cached list right away, then refresh everything that depends on appointments.
  const applyChange = (id, changes) => {
    queryClient.setQueryData(doctorPortalKeys.appointments(), (old) =>
      old ? { ...old, appointments: old.appointments.map((a) => (a.id === id ? { ...a, ...changes } : a)) } : old
    );
    queryClient.invalidateQueries({ queryKey: doctorPortalKeys.all });
  };

  const accept = useMutation({
    mutationFn: (id) => doctorPortalApi.updateStatus(id, { status: 'CONFIRMED' }),
    onSuccess: (_, id) => {
      applyChange(id, { status: 'CONFIRMED' });
      message.success(t('doctor.appointments.accepted'));
    },
    onError: (error) => message.error(getErrorMessage(error, t('doctor.appointments.acceptFailed'))),
  });

  const reject = useMutation({
    mutationFn: ({ id, reason }) => doctorPortalApi.updateStatus(id, { status: 'CANCELLED', rejectionReason: reason }),
    onSuccess: (_, { id, reason }) => {
      applyChange(id, { status: 'CANCELLED', rejectionReason: reason });
      message.success(t('doctor.appointments.rejected'));
      setRejectOpen(false);
    },
    onError: (error) => message.error(getErrorMessage(error, t('doctor.appointments.rejectFailed'))),
  });

  // Completed (paid at the clinic) / No-Show. A no-show also updates the patient's flag on every row.
  const outcome = useVisitOutcome({
    onDone: (appt, status, res) => {
      applyChange(appt.id, {
        status,
        ...(res?.payment ? { payment: { ...res.payment, paidAt: new Date().toISOString() } } : {}),
      });
      if (status === 'MISSED' && res && appt.patientId) {
        queryClient.setQueryData(doctorPortalKeys.appointments(), (old) =>
          old
            ? {
                ...old,
                appointments: old.appointments.map((a) =>
                  a.patientId === appt.patientId
                    ? { ...a, noShowCount: res.noShowCount, repeatNoShow: res.repeatNoShow, lastNoShowAt: a.lastNoShowAt || appt.date }
                    : a
                ),
              }
            : old
        );
      }
    },
  });

  const openReject = (appt) => {
    setRejecting(appt);
    setRejectOpen(true);
  };

  const renderActions = (appt, block = false) => {
    if (appt.status === 'PENDING') {
      return (
        <Flex gap={8} wrap={false} style={block ? { width: '100%' } : undefined}>
          <Button
            type="primary"
            icon={<CheckOutlined />}
            loading={accept.isPending && accept.variables === appt.id}
            disabled={accept.isPending && accept.variables !== appt.id}
            onClick={() => accept.mutate(appt.id)}
            block={block}
          >
            {t('doctor.appointments.accept')}
          </Button>
          <Button icon={<CloseOutlined />} onClick={() => openReject(appt)} block={block}>
            {t('doctor.appointments.decline')}
          </Button>
        </Flex>
      );
    }
    return outcome.renderActions(appt, { block });
  };

  const columns = [
    { title: t('doctor.common.patient'), key: 'patient', render: (_, appt) => <PatientCell appt={appt} />, width: 240 },
    { title: t('doctor.appointments.when'), key: 'when', render: (_, appt) => <WhenCell appt={appt} />, width: 210 },
    { title: t('doctor.appointments.details'), key: 'details', render: (_, appt) => <DetailsCell appt={appt} /> },
    { title: t('doctor.common.status'), key: 'status', render: (_, appt) => <StatusCell appt={appt} />, width: 150 },
    ...(['pending', 'confirmed'].includes(tab)
      ? [{ title: t('doctor.common.actions'), key: 'actions', align: 'end', render: (_, appt) => renderActions(appt), width: 320 }]
      : []),
  ];

  const EMPTY = {
    pending: { title: t('doctor.appointments.empty.pendingTitle'), text: t('doctor.appointments.empty.pendingText') },
    confirmed: { title: t('doctor.appointments.empty.confirmedTitle'), text: t('doctor.appointments.empty.confirmedText') },
    completed: { title: t('doctor.appointments.empty.completedTitle'), text: t('doctor.appointments.empty.completedText') },
    noShow: { title: t('doctor.appointments.empty.noShowTitle'), text: t('doctor.appointments.empty.noShowText') },
    cancelled: { title: t('doctor.appointments.empty.cancelledTitle'), text: t('doctor.appointments.empty.cancelledText') },
  };
  const hasFilters = !!search.trim() || !!range;
  const list = groups[tab] || [];

  const tabLabel = (key, text, color) => (
    <Flex align="center" gap={8}>
      {text}
      {groups[key]?.length > 0 && <Badge count={groups[key].length} color={color} overflowCount={99} />}
    </Flex>
  );

  const tabs = [
    { key: 'pending', label: tabLabel('pending', t('doctor.appointments.tabs.pending'), 'var(--app-primary)') },
    { key: 'confirmed', label: tabLabel('confirmed', t('doctor.appointments.tabs.confirmed'), '#16a34a') },
    { key: 'completed', label: tabLabel('completed', t('doctor.appointments.tabs.completed'), '#64748b') },
    { key: 'noShow', label: tabLabel('noShow', t('doctor.appointments.tabs.noShow'), '#dc2626') },
    { key: 'cancelled', label: tabLabel('cancelled', t('doctor.appointments.tabs.cancelled'), '#dc2626') },
  ];

  let content;
  if (query.isLoading) {
    content = <Skeleton active avatar paragraph={{ rows: 3 }} />;
  } else if (query.isError) {
    content = <ErrorState error={query.error} title={t('doctor.appointments.loadError')} onRetry={query.refetch} />;
  } else if (list.length === 0) {
    content = (
      <Empty
        style={{ padding: '40px 0' }}
        description={
          hasFilters ? (
            <Typography.Text type="secondary">{t('doctor.appointments.empty.filtered')}</Typography.Text>
          ) : (
            <>
              <Typography.Title level={5} style={{ marginBottom: 4 }}>{EMPTY[tab].title}</Typography.Title>
              <Typography.Text type="secondary">{EMPTY[tab].text}</Typography.Text>
            </>
          )
        }
      >
        {hasFilters ? (
          <Button onClick={() => { setSearch(''); setRange(null); }}>{t('doctor.appointments.clearFilters')}</Button>
        ) : (
          <Button icon={<ScheduleOutlined />} onClick={() => navigate('/doctor/schedule')}>{t('doctor.appointments.openSchedule')}</Button>
        )}
      </Empty>
    );
  } else if (screens.md) {
    content = (
      <Table
        rowKey="id"
        columns={columns}
        dataSource={list}
        scroll={{ x: 980 }}
        pagination={{ pageSize: 10, hideOnSinglePage: true, showSizeChanger: false }}
      />
    );
  } else {
    content = (
      <Flex vertical gap={12}>
        {list.slice(0, visible).map((appt) => (
          <Card key={appt.id} size="small" className="surface-card">
            <Flex justify="space-between" align="start" gap={8}>
              <PatientCell appt={appt} />
              <StatusCell appt={appt} />
            </Flex>
            <div style={{ margin: '12px 0' }}><WhenCell appt={appt} /></div>
            <DetailsCell appt={appt} />
            {renderActions(appt, true) && <div style={{ marginTop: 12 }}>{renderActions(appt, true)}</div>}
          </Card>
        ))}
        {list.length > visible && (
          <Button block onClick={() => setVisible((v) => v + 10)}>{t('common.actions.loadMore')}</Button>
        )}
      </Flex>
    );
  }

  return (
    <div>
      <PageHeader
        icon={<CalendarOutlined />}
        title={t('doctor.appointments.title')}
        subtitle={t('doctor.appointments.subtitle')}
      />

      <Card className="surface-card">
        <Flex gap={12} wrap justify="space-between" style={{ marginBottom: 8 }}>
          <Input
            allowClear
            prefix={<SearchOutlined />}
            placeholder={t('doctor.appointments.searchPlaceholder')}
            aria-label={t('doctor.appointments.searchPlaceholder')}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            style={{ width: screens.md ? 300 : '100%' }}
          />
          <DatePicker.RangePicker
            value={range}
            onChange={(v) => setRange(v)}
            allowEmpty={[true, true]}
            style={{ width: screens.md ? 300 : '100%' }}
            placeholder={[t('doctor.common.from'), t('doctor.common.to')]}
            presets={[
              { label: t('doctor.common.today'), value: [dayjs().startOf('day'), dayjs().endOf('day')] },
              { label: t('doctor.appointments.next7'), value: [dayjs().startOf('day'), dayjs().add(7, 'day').endOf('day')] },
              { label: t('doctor.appointments.last30'), value: [dayjs().subtract(30, 'day').startOf('day'), dayjs().endOf('day')] },
            ]}
          />
        </Flex>
        <Tabs activeKey={tab} onChange={(key) => { setTab(key); setVisible(10); }} items={tabs} />
        {content}
      </Card>

      <Modal
        open={rejectOpen && !!rejecting}
        onCancel={() => setRejectOpen(false)}
        afterClose={() => setRejecting(null)}
        title={
          <Flex align="center" gap={10}>
            <CloseCircleOutlined style={{ color: '#dc2626' }} />
            {t('doctor.appointments.rejectTitle')}
          </Flex>
        }
        footer={[
          <Button key="cancel" onClick={() => setRejectOpen(false)}>{t('common.actions.cancel')}</Button>,
          <Button key="submit" danger type="primary" loading={reject.isPending} onClick={() => rejectForm.submit()}>
            {t('doctor.appointments.submitRejection')}
          </Button>,
        ]}
        destroyOnHidden
      >
        {rejecting && (
          <>
            <Typography.Paragraph type="secondary">{t('doctor.appointments.rejectIntro')}</Typography.Paragraph>
            <div style={{ border: '1px solid var(--app-border)', borderRadius: 12, padding: 12, marginBottom: 16 }}>
              <PatientCell appt={rejecting} />
              <div style={{ marginTop: 8 }}><WhenCell appt={rejecting} /></div>
            </div>
            <Form
              form={rejectForm}
              layout="vertical"
              name="reject"
              preserve={false}
              onFinish={({ reason }) => reject.mutate({ id: rejecting.id, reason: reason.trim() })}
            >
              <Form.Item
                name="reason"
                label={t('doctor.appointments.rejectReason')}
                extra={t('doctor.appointments.rejectHint')}
                rules={[{ required: true, whitespace: true, message: t('doctor.appointments.rejectRequired') }]}
              >
                <Input.TextArea rows={4} maxLength={500} placeholder={t('doctor.appointments.rejectPlaceholder')} />
              </Form.Item>
            </Form>
          </>
        )}
      </Modal>
      {outcome.modal}
    </div>
  );
}

import { useMemo, useState } from 'react';
import { Alert, Button, Card, Col, DatePicker, Empty, Flex, Grid, Input, Pagination, Row, Select, Skeleton, Table, Typography } from 'antd';
import { CalendarOutlined, ClockCircleOutlined, HistoryOutlined, SearchOutlined, WarningFilled } from '@ant-design/icons';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import DoctorAvatar from '../../components/common/DoctorAvatar';
import ErrorState from '../../components/common/ErrorState';
import PageHeader from '../../components/common/PageHeader';
import StatusTag from '../../components/common/StatusTag';
import AppointmentDetailsModal from '../../components/patient/AppointmentDetailsModal';
import DateTile from '../../components/patient/DateTile';
import { AppointmentStatusTag } from '../../components/patient/NoShowFlag';
import {
  appointmentDay, compareAppointments, isHistory, isNoShow, personFromName, statusKey, todayStr,
} from '../../components/patient/appointmentRules';
import { usePatientFormat } from '../../components/patient/usePatientFormat';
import { patientApi, patientKeys } from '../../services/patient';
import { formatTime } from '../../utils/format';
import { toLocalDateStr } from '../../utils/booking';
import '../../components/patient/patient.css';

const PAGE_SIZE = 5;
const selectAppointments = (data) => (Array.isArray(data?.appointments) ? data.appointments : []);

export default function AppointmentHistoryPage() {
  const { t } = useTranslation();
  const f = usePatientFormat();
  const screens = Grid.useBreakpoint();
  const isDesktop = !!screens.md;

  const [search, setSearch] = useState('');
  const [from, setFrom] = useState(null);
  const [to, setTo] = useState(null);
  const [status, setStatus] = useState('ALL');
  const [page, setPage] = useState(1);
  const [detail, setDetail] = useState({ open: false, appointment: null });

  const query = useQuery({
    queryKey: patientKeys.appointments(),
    queryFn: patientApi.myAppointments,
    select: selectAppointments,
    refetchOnMount: 'always',
  });

  const today = todayStr();
  const appointments = query.data;
  const history = useMemo(() => (appointments ?? []).filter((a) => isHistory(a, today)), [appointments, today]);
  const noShowCount = useMemo(() => history.filter(isNoShow).length, [history]);

  const statusOptions = useMemo(() => {
    const present = [...new Set(history.map((a) => statusKey(a.status)))].sort();
    return [
      { value: 'ALL', label: t('patient.history.statusAll') },
      ...present.map((s) => ({ value: s, label: <StatusTag status={s} style={{ marginInlineEnd: 0 }} /> })),
    ];
  }, [history, t]);

  const filtered = useMemo(() => {
    const needle = search.trim().toLowerCase();
    const fromStr = from ? toLocalDateStr(from) : null;
    const toStr = to ? toLocalDateStr(to) : null;
    return history
      .filter((a) => !needle || String(a.doctorName || '').toLowerCase().includes(needle))
      .filter((a) => !fromStr || appointmentDay(a.date) >= fromStr)
      .filter((a) => !toStr || appointmentDay(a.date) <= toStr)
      .filter((a) => status === 'ALL' || statusKey(a.status) === status)
      .sort((a, b) => compareAppointments(b, a));
  }, [history, search, from, to, status]);

  const hasFilters = !!(search || from || to || status !== 'ALL');
  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const pageItems = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  const resetFilters = () => {
    setSearch('');
    setFrom(null);
    setTo(null);
    setStatus('ALL');
    setPage(1);
  };
  const openDetail = (appointment) => setDetail({ open: true, appointment });

  const emptyState = (
    <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={t('patient.history.empty')}>
      {hasFilters && <Button onClick={resetFilters}>{t('patient.history.clearFilters')}</Button>}
    </Empty>
  );

  const columns = [
    {
      title: t('patient.common.doctor'),
      key: 'doctor',
      render: (_, a) => (
        <Flex align="center" gap={12} style={{ minWidth: 0 }}>
          <DoctorAvatar person={personFromName(a.doctorName)} src={a.profilePhoto} size={36} />
          <Flex vertical style={{ minWidth: 0 }}>
            <Typography.Text strong>{a.doctorName}</Typography.Text>
            <Typography.Text type="secondary" style={{ fontSize: 12 }}>{a.specialisation}</Typography.Text>
          </Flex>
        </Flex>
      ),
    },
    { title: t('patient.common.date'), key: 'date', render: (_, a) => f.day(a.date, 'D MMM YYYY') },
    { title: t('patient.common.time'), key: 'time', render: (_, a) => <span dir="ltr">{formatTime(a.time)}</span> },
    { title: t('patient.common.status'), key: 'status', render: (_, a) => <AppointmentStatusTag appointment={a} /> },
    {
      title: <span className="patient-sr-only">{t('patient.history.view')}</span>,
      key: 'action',
      align: 'end',
      render: (_, a) => (
        <Button
          type="link"
          onClick={(e) => {
            e.stopPropagation();
            openDetail(a);
          }}
        >
          {t('patient.history.view')}
        </Button>
      ),
    },
  ];

  let body;
  if (query.isPending) {
    body = <Skeleton active paragraph={{ rows: 6 }} />;
  } else if (query.isError) {
    body = <ErrorState error={query.error} title={t('patient.history.loadError')} onRetry={() => query.refetch()} />;
  } else if (isDesktop) {
    body = (
      <Table
        className="clickable-rows"
        rowKey="id"
        columns={columns}
        dataSource={filtered}
        rowClassName={(a) => (isNoShow(a) ? 'history-row--no-show' : '')}
        scroll={{ x: 640 }}
        locale={{ emptyText: emptyState }}
        onRow={(a) => ({ onClick: () => openDetail(a) })}
        pagination={{
          current: currentPage,
          pageSize: PAGE_SIZE,
          onChange: setPage,
          showSizeChanger: false,
          hideOnSinglePage: true,
        }}
      />
    );
  } else if (filtered.length === 0) {
    body = emptyState;
  } else {
    body = (
      <Flex vertical gap={16}>
        <div className="history-cards">
          {pageItems.map((a) => (
            <button
              type="button"
              key={a.id}
              className={`history-item${isNoShow(a) ? ' history-item--no-show' : ''}`}
              onClick={() => openDetail(a)}
            >
              <DateTile date={a.date} tone="muted" />
              <Flex vertical gap={2} style={{ minWidth: 0, flex: 1 }}>
                <Typography.Text strong className="truncate">{a.doctorName}</Typography.Text>
                <Typography.Text type="secondary" className="truncate" style={{ fontSize: 12 }}>{a.specialisation}</Typography.Text>
                <Flex gap="2px 10px" wrap align="center" style={{ fontSize: 12 }}>
                  <span className="icon-text"><ClockCircleOutlined /><span dir="ltr">{formatTime(a.time)}</span></span>
                  <AppointmentStatusTag appointment={a} />
                </Flex>
                {isNoShow(a) && (
                  <Typography.Text type="danger" style={{ fontSize: 12 }}>{t('patient.noShow.explanation')}</Typography.Text>
                )}
              </Flex>
            </button>
          ))}
        </div>
        {filtered.length > PAGE_SIZE && (
          <Flex justify="center">
            <Pagination simple current={currentPage} pageSize={PAGE_SIZE} total={filtered.length} onChange={setPage} />
          </Flex>
        )}
      </Flex>
    );
  }

  return (
    <>
      <PageHeader icon={<HistoryOutlined />} title={t('patient.history.title')} subtitle={t('patient.history.subtitle')} />

      {noShowCount > 0 && (
        <Alert
          type="error"
          showIcon
          icon={<WarningFilled />}
          style={{ marginBottom: 16 }}
          data-testid="no-show-summary"
          title={t('patient.noShow.summary', { count: noShowCount })}
          description={t('patient.noShow.summaryHint')}
        />
      )}

      <Card className="surface-card">
        <Row gutter={[12, 12]} style={{ marginBottom: 16 }}>
          <Col xs={24} md={12} xl={7}>
            <Input
              allowClear
              prefix={<SearchOutlined />}
              placeholder={t('patient.history.searchPlaceholder')}
              aria-label={t('patient.history.searchPlaceholder')}
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
            />
          </Col>
          <Col xs={12} md={6} xl={4}>
            <DatePicker
              style={{ width: '100%' }}
              placeholder={t('patient.history.from')}
              aria-label={t('patient.history.from')}
              value={from}
              disabledDate={(d) => !!to && d.isAfter(to, 'day')}
              onChange={(d) => {
                setFrom(d);
                setPage(1);
              }}
            />
          </Col>
          <Col xs={12} md={6} xl={4}>
            <DatePicker
              style={{ width: '100%' }}
              placeholder={t('patient.history.to')}
              aria-label={t('patient.history.to')}
              value={to}
              disabledDate={(d) => !!from && d.isBefore(from, 'day')}
              onChange={(d) => {
                setTo(d);
                setPage(1);
              }}
            />
          </Col>
          <Col xs={16} md={12} xl={5}>
            <Select
              style={{ width: '100%' }}
              aria-label={t('patient.common.status')}
              value={status}
              options={statusOptions}
              onChange={(v) => {
                setStatus(v);
                setPage(1);
              }}
            />
          </Col>
          <Col xs={8} md={12} xl={4}>
            <Button block onClick={resetFilters}>{t('common.actions.reset')}</Button>
          </Col>
        </Row>

        {query.isSuccess && (
          <Flex wrap gap="2px 10px" style={{ marginBottom: 12, fontSize: 13 }}>
            <Typography.Text type="secondary">
              <CalendarOutlined /> {t('patient.history.showing', { count: filtered.length })}
            </Typography.Text>
            {filtered.length > 0 && <Typography.Text type="secondary">{t('patient.history.rowHint')}</Typography.Text>}
          </Flex>
        )}

        {body}
      </Card>

      <AppointmentDetailsModal
        open={detail.open}
        appointment={detail.appointment}
        onClose={() => setDetail((s) => ({ ...s, open: false }))}
      />
    </>
  );
}

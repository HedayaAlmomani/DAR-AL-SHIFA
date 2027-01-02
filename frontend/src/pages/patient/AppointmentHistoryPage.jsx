import { useMemo, useState } from 'react';
import {
  Alert, Button, Card, ConfigProvider, DatePicker, Empty, Flex, Grid, Input, Pagination, Select, Skeleton, Table,
} from 'antd';
import { CalendarOutlined, ClockCircleOutlined, HistoryOutlined, RightOutlined, SearchOutlined, WarningFilled } from '@ant-design/icons';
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
import { COMPACT_THEME } from '../../theme/compactTheme';
import '../../components/patient/patient.css';
import '../../components/patient/history.css';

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
    <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={t('patient.history.empty')} className="history__empty">
      {hasFilters && <Button onClick={resetFilters}>{t('patient.history.clearFilters')}</Button>}
    </Empty>
  );

  const columns = [
    {
      title: t('patient.common.doctor'),
      key: 'doctor',
      render: (_, a) => (
        <div className="history__doctor">
          <DoctorAvatar person={personFromName(a.doctorName)} src={a.profilePhoto} size={30} />
          <div style={{ minWidth: 0 }}>
            <span className="history__name">{a.doctorName}</span>
            <span className="history__sub">{a.specialisation}</span>
          </div>
        </div>
      ),
    },
    { title: t('patient.common.date'), key: 'date', render: (_, a) => <span className="history__cell">{f.day(a.date, 'D MMM YYYY')}</span> },
    {
      title: t('patient.common.time'),
      key: 'time',
      render: (_, a) => <span className="history__cell" dir="ltr">{formatTime(a.time)}</span>,
    },
    { title: t('patient.common.status'), key: 'status', render: (_, a) => <AppointmentStatusTag appointment={a} /> },
    {
      title: <span className="patient-sr-only">{t('patient.history.view')}</span>,
      key: 'action',
      align: 'end',
      render: (_, a) => (
        <Button
          type="link"
          className="history__view"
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
    body = <Skeleton active title={false} paragraph={{ rows: 5 }} style={{ marginTop: 12 }} />;
  } else if (query.isError) {
    body = <ErrorState error={query.error} title={t('patient.history.loadError')} onRetry={() => query.refetch()} />;
  } else if (isDesktop) {
    body = (
      <Table
        className="history__table clickable-rows"
        size="small"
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
          size: 'small',
        }}
      />
    );
  } else if (filtered.length === 0) {
    body = emptyState;
  } else {
    body = (
      <Flex vertical gap={12}>
        <div className="history-cards">
          {pageItems.map((a) => (
            <button
              type="button"
              key={a.id}
              className={`history-item${isNoShow(a) ? ' history-item--no-show' : ''}`}
              onClick={() => openDetail(a)}
            >
              <DateTile date={a.date} tone="muted" />
              <span className="history-item__main">
                <span className="history__name truncate">{a.doctorName}</span>
                <span className="history__sub truncate">{a.specialisation}</span>
                <span className="history-item__meta">
                  <span className="icon-text"><ClockCircleOutlined /><span dir="ltr">{formatTime(a.time)}</span></span>
                  <AppointmentStatusTag appointment={a} />
                </span>
                {isNoShow(a) && <span className="history-item__note">{t('patient.noShow.explanation')}</span>}
              </span>
              <RightOutlined className="history-item__chevron" aria-hidden="true" />
            </button>
          ))}
        </div>
        {filtered.length > PAGE_SIZE && (
          <Flex justify="center">
            <Pagination simple size="small" current={currentPage} pageSize={PAGE_SIZE} total={filtered.length} onChange={setPage} />
          </Flex>
        )}
      </Flex>
    );
  }

  return (
    <>
      <PageHeader icon={<HistoryOutlined />} title={t('patient.history.title')} subtitle={t('patient.history.subtitle')} />

      <ConfigProvider theme={COMPACT_THEME}>
        {noShowCount > 0 && (
          <Alert
            type="error"
            showIcon
            icon={<WarningFilled />}
            className="history__alert"
            data-testid="no-show-summary"
            title={t('patient.noShow.summary', { count: noShowCount })}
            description={t('patient.noShow.summaryHint')}
          />
        )}

        <Card className="surface-card history__card">
          <div className={`history__toolbar${isDesktop ? '' : ' is-compact'}`}>
            <Input
              allowClear
              className="history__search"
              prefix={<SearchOutlined />}
              placeholder={t('patient.history.searchPlaceholder')}
              aria-label={t('patient.history.searchPlaceholder')}
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
            />
            <DatePicker
              placeholder={t('patient.history.from')}
              aria-label={t('patient.history.from')}
              value={from}
              disabledDate={(d) => !!to && d.isAfter(to, 'day')}
              onChange={(d) => {
                setFrom(d);
                setPage(1);
              }}
            />
            <DatePicker
              placeholder={t('patient.history.to')}
              aria-label={t('patient.history.to')}
              value={to}
              disabledDate={(d) => !!from && d.isBefore(from, 'day')}
              onChange={(d) => {
                setTo(d);
                setPage(1);
              }}
            />
            <Select
              className="history__status"
              aria-label={t('patient.common.status')}
              value={status}
              options={statusOptions}
              onChange={(v) => {
                setStatus(v);
                setPage(1);
              }}
            />
            <Button onClick={resetFilters}>{t('common.actions.reset')}</Button>
          </div>

          {query.isSuccess && (
            <div className="history__meta">
              <span className="history__count">
                <CalendarOutlined /> {t('patient.history.showing', { count: filtered.length })}
              </span>
              {filtered.length > 0 && <span>{t('patient.history.rowHint')}</span>}
            </div>
          )}

          {body}
        </Card>

        <AppointmentDetailsModal
          open={detail.open}
          appointment={detail.appointment}
          onClose={() => setDetail((s) => ({ ...s, open: false }))}
        />
      </ConfigProvider>
    </>
  );
}

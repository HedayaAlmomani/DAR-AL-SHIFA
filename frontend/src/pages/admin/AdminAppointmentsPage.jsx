import { useMemo, useState } from 'react';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { Alert, Button, Card, Col, DatePicker, Flex, Row, Select, Tag, Tooltip, Typography } from 'antd';
import {
  FieldTimeOutlined, GlobalOutlined, LeftOutlined, PlusOutlined, ReloadOutlined, RightOutlined,
  ShopOutlined,
} from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import dayjs from 'dayjs';
import PageHeader from '../../components/common/PageHeader';
import ErrorState from '../../components/common/ErrorState';
import StatusTag from '../../components/common/StatusTag';
import DataView from '../../components/admin/DataView';
import PersonCell, { MetaList } from '../../components/admin/PersonCell';
import { splitName, stripDoctorPrefix, useAdminAccess } from '../../components/admin/adminUtils';
import WalkInBookingModal from '../../components/walkIn/WalkInBookingModal';
import WalkInTag from '../../components/walkIn/WalkInTag';
import { displayTime } from '../../components/doctor/doctorUtils';
import { useLanguage } from '../../hooks/useLanguage';
import { adminApi, adminKeys } from '../../services/admin';
import { toLocalDateStr } from '../../utils/booking';
import '../../components/admin/admin.css';
import '../../components/walkIn/walkIn.css';

const STATUSES = ['PENDING', 'CONFIRMED', 'PAID', 'COMPLETED', 'MISSED', 'CANCELLED'];
const WAITING = ['PENDING', 'CONFIRMED', 'PAID'];
const SOURCES = ['ONLINE', 'WALK_IN'];

// The clinic admin books walk-ins with any of the clinic's doctors.
const ADMIN_API = {
  searchPatients: adminApi.searchClinicPatients,
  slots: (doctorId, date) => adminApi.walkInSlots(doctorId, date),
  book: adminApi.bookWalkIn,
};

function FieldLabel({ htmlFor, children }) {
  return (
    <label htmlFor={htmlFor} className="admin-appts__label">
      {children}
    </label>
  );
}

function SourceTag({ source }) {
  const { t } = useTranslation();
  if (source === 'WALK_IN') return <WalkInTag />;
  return (
    <Tag icon={<GlobalOutlined aria-hidden />} variant="outlined" style={{ marginInlineEnd: 0 }}>
      {t('walkIn.admin.source.ONLINE')}
    </Tag>
  );
}

export default function AdminAppointmentsPage() {
  const { t } = useTranslation();
  const { isRTL } = useLanguage();
  const queryClient = useQueryClient();
  const access = useAdminAccess();
  const canBook = !access.isSuperAdmin;
  const [day, setDay] = useState(() => dayjs().startOf('day'));
  const [doctorId, setDoctorId] = useState(null);
  const [status, setStatus] = useState(null);
  const [source, setSource] = useState(null);
  const [bookOpen, setBookOpen] = useState(false);

  const dayStr = toLocalDateStr(day);
  const filters = { from: dayStr, to: dayStr, doctorId: doctorId ?? undefined };

  const listQuery = useQuery({
    queryKey: adminKeys.appointments(filters),
    queryFn: () => adminApi.appointments(filters),
    placeholderData: keepPreviousData,
  });
  const dayList = useMemo(() => listQuery.data?.appointments ?? [], [listQuery.data]);

  const doctorsQuery = useQuery({
    queryKey: [...adminKeys.doctors(), 'APPROVED'],
    queryFn: () => adminApi.doctorsByStatus('APPROVED'),
  });
  const doctors = useMemo(
    () =>
      (doctorsQuery.data?.doctors ?? []).map((d) => ({
        id: d.id,
        name: `${t('common.doctorPrefix')} ${d.firstName} ${d.lastName}`,
        specialisation: d.specialisation,
        bookable: d.profileStatus === 'APPROVED',
      })),
    [doctorsQuery.data, t]
  );
  const bookableDoctors = useMemo(() => doctors.filter((d) => d.bookable), [doctors]);

  const rows = useMemo(
    () => dayList.filter((a) => (!status || a.status === status) && (!source || a.source === source)),
    [dayList, status, source]
  );
  const hasFilters = !!(doctorId || status || source);

  const stats = [
    { key: 'total', value: dayList.length },
    { key: 'walkIns', value: dayList.filter((a) => a.source === 'WALK_IN').length },
    { key: 'waiting', value: dayList.filter((a) => WAITING.includes(a.status)).length },
    { key: 'completed', value: dayList.filter((a) => a.status === 'COMPLETED').length },
  ];

  const doctorLabel = (a) => `${t('common.doctorPrefix')} ${stripDoctorPrefix(a.doctorName)}`;
  const clear = () => { setDoctorId(null); setStatus(null); setSource(null); };
  const isToday = day.isSame(dayjs(), 'day');
  const PrevIcon = isRTL ? RightOutlined : LeftOutlined;
  const NextIcon = isRTL ? LeftOutlined : RightOutlined;

  // The table has a "Booked" column; phone cards show the walk-in tag by the name instead.
  const patientCell = (a, { tag = false } = {}) => (
    <PersonCell
      person={splitName(a.patientName)}
      size={32}
      title={a.patientName}
      subtitle={a.patientPhone}
      extra={tag && a.walkIn && <WalkInTag />}
    />
  );

  const columns = [
    {
      title: t('walkIn.admin.columns.time'),
      dataIndex: 'time',
      width: 110,
      render: (time) => <Typography.Text strong className="text-ltr">{displayTime(time)}</Typography.Text>,
    },
    { title: t('walkIn.admin.columns.patient'), key: 'patient', render: (_, a) => patientCell(a) },
    {
      title: t('walkIn.admin.columns.doctor'),
      key: 'doctor',
      render: (_, a) => (
        <div style={{ minWidth: 0 }}>
          <Typography.Text style={{ display: 'block' }}>{doctorLabel(a)}</Typography.Text>
          {a.specialisation && <Typography.Text type="secondary" style={{ fontSize: 12 }}>{a.specialisation}</Typography.Text>}
        </div>
      ),
    },
    {
      title: t('walkIn.admin.columns.reason'),
      dataIndex: 'reason',
      render: (reason) => (reason ? <bdi>{reason}</bdi> : <Typography.Text type="secondary">—</Typography.Text>),
    },
    { title: t('walkIn.admin.columns.status'), dataIndex: 'status', width: 120, render: (s) => <StatusTag status={s} /> },
    {
      title: t('walkIn.admin.columns.source'),
      dataIndex: 'source',
      width: 130,
      render: (s) => <SourceTag source={s} />,
    },
  ];

  const renderCard = (a) => (
    <Flex vertical gap={8}>
      <Flex justify="space-between" align="center" gap={8}>
        <Typography.Text strong className="text-ltr">{displayTime(a.time)}</Typography.Text>
        <StatusTag status={a.status} style={{ marginInlineEnd: 0 }} />
      </Flex>
      {patientCell(a, { tag: true })}
      <MetaList
        items={[
          { key: 'doctor', label: t('walkIn.admin.columns.doctor'), value: doctorLabel(a) },
          a.reason && { key: 'reason', label: t('walkIn.admin.columns.reason'), value: <bdi>{a.reason}</bdi> },
          !a.walkIn && { key: 'source', label: t('walkIn.admin.columns.source'), value: <SourceTag source={a.source} /> },
        ]}
      />
    </Flex>
  );

  return (
    <div className="admin-appts">
      <PageHeader
        icon={<FieldTimeOutlined />}
        title={t('walkIn.admin.title')}
        subtitle={t('walkIn.admin.subtitle')}
        extra={
          <>
            <Button icon={<ReloadOutlined spin={listQuery.isFetching} />} onClick={() => listQuery.refetch()}>
              {t('common.actions.refresh')}
            </Button>
            {canBook && (
              <Button type="primary" icon={<PlusOutlined />} onClick={() => setBookOpen(true)}>
                {t('walkIn.newAppointment')}
              </Button>
            )}
          </>
        }
      />

      {!canBook && <Alert type="info" showIcon className="admin-appts__note" title={t('walkIn.admin.platformNote')} />}

      <Card className="surface-card admin-appts__filters">
        <Row gutter={[12, 12]} align="bottom">
          <Col xs={24} md={10} xl={8}>
            <FieldLabel htmlFor="appts-day">{t('walkIn.admin.date')}</FieldLabel>
            <Flex gap={6}>
              <Tooltip title={t('walkIn.admin.previousDay')}>
                <Button icon={<PrevIcon />} aria-label={t('walkIn.admin.previousDay')} onClick={() => setDay((d) => d.subtract(1, 'day'))} />
              </Tooltip>
              <DatePicker
                id="appts-day"
                value={day}
                allowClear={false}
                onChange={(value) => value && setDay(value.startOf('day'))}
                style={{ flex: 1, minWidth: 0 }}
              />
              <Tooltip title={t('walkIn.admin.nextDay')}>
                <Button icon={<NextIcon />} aria-label={t('walkIn.admin.nextDay')} onClick={() => setDay((d) => d.add(1, 'day'))} />
              </Tooltip>
              <Button disabled={isToday} onClick={() => setDay(dayjs().startOf('day'))}>{t('walkIn.admin.today')}</Button>
            </Flex>
          </Col>
          <Col xs={24} sm={8} md={5} xl={6}>
            <FieldLabel htmlFor="appts-doctor">{t('walkIn.admin.columns.doctor')}</FieldLabel>
            <Select
              id="appts-doctor"
              allowClear
              value={doctorId}
              onChange={(v) => setDoctorId(v ?? null)}
              placeholder={t('walkIn.admin.allDoctors')}
              showSearch={{ optionFilterProp: 'label' }}
              options={doctors.map((d) => ({ value: d.id, label: d.name }))}
              style={{ width: '100%' }}
            />
          </Col>
          <Col xs={12} sm={8} md={4} xl={5}>
            <FieldLabel htmlFor="appts-status">{t('walkIn.admin.columns.status')}</FieldLabel>
            <Select
              id="appts-status"
              allowClear
              value={status}
              onChange={(v) => setStatus(v ?? null)}
              placeholder={t('walkIn.admin.allStatuses')}
              options={STATUSES.map((s) => ({ value: s, label: t(`common.status.${s}`) }))}
              style={{ width: '100%' }}
            />
          </Col>
          <Col xs={12} sm={8} md={5} xl={5}>
            <FieldLabel htmlFor="appts-source">{t('walkIn.admin.columns.source')}</FieldLabel>
            <Select
              id="appts-source"
              allowClear
              value={source}
              onChange={(v) => setSource(v ?? null)}
              placeholder={t('walkIn.admin.allSources')}
              options={SOURCES.map((s) => ({ value: s, label: t(`walkIn.admin.source.${s}`) }))}
              style={{ width: '100%' }}
            />
          </Col>
        </Row>

        <div className="admin-appts__stats" role="list" aria-label={t('walkIn.admin.title')}>
          {stats.map((s) => (
            <div key={s.key} className={`admin-appts__stat admin-appts__stat--${s.key}`} role="listitem">
              <span className="admin-appts__stat-value">{listQuery.isLoading ? '–' : s.value}</span>
              <span className="admin-appts__stat-label">
                {s.key === 'walkIns' && <ShopOutlined aria-hidden />} {t(`walkIn.admin.stats.${s.key}`)}
              </span>
            </div>
          ))}
        </div>
      </Card>

      <Card className="surface-card">
        {listQuery.error && !dayList.length ? (
          <ErrorState error={listQuery.error} onRetry={() => listQuery.refetch()} title={t('walkIn.admin.loadError')} />
        ) : (
          <DataView
            columns={columns}
            data={rows}
            loading={listQuery.isLoading || (listQuery.isFetching && listQuery.isPlaceholderData)}
            renderCard={renderCard}
            resetKey={JSON.stringify([dayStr, doctorId, status, source])}
            scrollX={900}
            pageSize={20}
            ariaLabel={t('walkIn.admin.title')}
            emptyText={hasFilters ? t('walkIn.admin.emptyFiltered') : t('walkIn.admin.empty')}
            emptyExtra={
              hasFilters ? (
                <Button onClick={clear}>{t('admin.common.clearFilters')}</Button>
              ) : (
                canBook && (
                  <Button type="primary" icon={<PlusOutlined />} onClick={() => setBookOpen(true)}>
                    {t('walkIn.newAppointment')}
                  </Button>
                )
              )
            }
          />
        )}
      </Card>

      {canBook && (
        <WalkInBookingModal
          open={bookOpen}
          onClose={() => setBookOpen(false)}
          api={ADMIN_API}
          doctors={bookableDoctors}
          slotsKey={adminKeys.walkInSlots}
          defaultDate={day}
          onBooked={(appt) => {
            queryClient.invalidateQueries({ queryKey: ['admin', 'appointments'] });
            queryClient.invalidateQueries({ queryKey: ['admin', 'walk-in-slots'] });
            // Show the day of the new appointment.
            setDay(dayjs(String(appt.date).slice(0, 10)).startOf('day'));
          }}
        />
      )}
    </div>
  );
}

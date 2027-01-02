import { useMemo } from 'react';
import { Alert, Button, Card, Col, Empty, Flex, Input, Row, Skeleton, Space, Typography, theme } from 'antd';
import { CalendarOutlined, FileSearchOutlined, TeamOutlined, WarningOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import DoctorAvatar from '../common/DoctorAvatar';
import ErrorState from '../common/ErrorState';
import StatCard from '../common/StatCard';
import StatusTag from '../common/StatusTag';
import DataView from './DataView';
import { MetaList } from './PersonCell';
import { NoShowCountTag, RepeatNoShowFlag } from './NoShowTags';
import {
  appointmentSortKey,
  byNoShowsDesc,
  isRepeatNoShow,
  matchesSearch,
  noShowCountOf,
  noShowDate,
  splitName,
  stripDoctorPrefix,
} from './adminUtils';
import { REPEAT_NO_SHOW_THRESHOLD } from '../../services/admin';
import WalkInTag from '../walkIn/WalkInTag';
import { getErrorMessage } from '../../services/api';
import { formatAppointmentDate, formatDateTime, formatTime } from '../../utils/format';
import './admin.css';

// Secondary line with left-to-right content (e-mail, phone) that still aligns with the page direction.
function LtrLine({ children }) {
  if (!children) return null;
  return (
    <Typography.Text type="secondary" style={{ display: 'block', fontSize: 12, overflowWrap: 'anywhere' }}>
      <span className="text-ltr">{children}</span>
    </Typography.Text>
  );
}

/**
 * The no-show report (GET /admin/no-shows): summary, repeat no-show patients and
 * every appointment a doctor marked as a no-show. `onShowPatient` opens the patient
 * in the patients tab.
 */
export default function NoShowReportPanel({ data, loading, error, onRetry, search, onSearchChange, onShowPatient }) {
  const { t } = useTranslation();
  const { token } = theme.useToken();
  const threshold = data?.threshold ?? REPEAT_NO_SHOW_THRESHOLD;

  const patients = useMemo(() => data?.patients ?? [], [data]);
  const records = useMemo(() => data?.records ?? [], [data]);
  const repeatPatients = useMemo(
    () => patients.filter((p) => isRepeatNoShow(p, threshold)).sort(byNoShowsDesc),
    [patients, threshold]
  );
  // A patient is an account or a walk-in's clinic file (no account): patientKey names either.
  const keyOf = (p) => p.patientKey ?? p.patientId;
  const repeatIds = useMemo(() => new Set(repeatPatients.map((p) => p.patientKey ?? p.patientId)), [repeatPatients]);
  const filtered = useMemo(
    () =>
      records.filter((r) =>
        matchesSearch(search, r.patientName, r.patientEmail, r.patientPhone, r.doctorName, r.specialisation, r.reason)
      ),
    [records, search]
  );

  if (error && !data) {
    return (
      <Card className="surface-card">
        <ErrorState error={error} onRetry={onRetry} title={t('admin.noShows.loadError')} />
      </Card>
    );
  }

  const summary = {
    totalNoShows: data?.summary?.totalNoShows ?? records.length,
    patients: data?.summary?.patients ?? patients.length,
    repeatNoShows: data?.summary?.repeatNoShows ?? repeatPatients.length,
  };
  const doctorLabel = (r) => (r.doctorName ? `${t('common.doctorPrefix')} ${stripDoctorPrefix(r.doctorName)}` : '—');
  const show = (patientId, name, email) => onShowPatient?.({ id: patientId, name, email });

  const stats = [
    {
      key: 'total',
      icon: <CalendarOutlined />,
      label: t('admin.noShows.summary.total'),
      value: summary.totalNoShows,
      hint: t('admin.noShows.summary.totalHint'),
      color: token.colorWarning,
    },
    {
      key: 'patients',
      icon: <TeamOutlined />,
      label: t('admin.noShows.summary.patients'),
      value: summary.patients,
      color: 'var(--app-primary)',
    },
    {
      key: 'repeat',
      icon: <WarningOutlined />,
      label: t('admin.noShows.summary.repeat'),
      value: summary.repeatNoShows,
      hint: t('admin.noShows.summary.repeatHint', { threshold }),
      color: token.colorError,
      attention: summary.repeatNoShows > 0,
    },
  ];

  const patientCell = (r) => (
    <Flex vertical gap={2} style={{ minWidth: 0 }}>
      <Flex gap={6} align="center" wrap>
        {r.walkIn ? (
          // No account to open in the patients tab.
          <Typography.Text strong style={{ overflowWrap: 'anywhere' }}>{r.patientName}</Typography.Text>
        ) : (
          <button
            type="button"
            className="admin-plain-button admin-link-text"
            onClick={() => show(r.patientId, r.patientName, r.patientEmail)}
            title={t('admin.noShows.showPatient', { name: r.patientName })}
          >
            {r.patientName}
          </button>
        )}
        {r.walkIn && <WalkInTag />}
        {repeatIds.has(keyOf(r)) && <RepeatNoShowFlag threshold={threshold} />}
      </Flex>
      <LtrLine>{r.patientEmail}</LtrLine>
      <LtrLine>{r.patientPhone}</LtrLine>
    </Flex>
  );

  const doctorCell = (r) => (
    <div style={{ minWidth: 0 }}>
      <Typography.Text style={{ display: 'block', overflowWrap: 'anywhere' }}>{doctorLabel(r)}</Typography.Text>
      {r.specialisation && (
        <Typography.Text type="secondary" style={{ fontSize: 12 }}>{r.specialisation}</Typography.Text>
      )}
    </div>
  );

  const reasonText = (r) =>
    r.reason ? (
      <Typography.Text style={{ overflowWrap: 'anywhere' }}>{r.reason}</Typography.Text>
    ) : (
      <Typography.Text type="secondary">{t('admin.noShows.noReason')}</Typography.Text>
    );

  const columns = [
    {
      title: t('admin.noShows.columns.when'),
      key: 'when',
      width: 170,
      sorter: (a, b) => appointmentSortKey(a.date, a.time).localeCompare(appointmentSortKey(b.date, b.time)),
      render: (_, r) => (
        <div>
          <Typography.Text strong style={{ display: 'block' }}>{formatAppointmentDate(r.date)}</Typography.Text>
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            <span className="text-ltr">{formatTime(r.time)}</span>
          </Typography.Text>
        </div>
      ),
    },
    { title: t('admin.noShows.columns.patient'), key: 'patient', width: 260, render: (_, r) => patientCell(r) },
    { title: t('admin.noShows.columns.doctor'), key: 'doctor', width: 200, render: (_, r) => doctorCell(r) },
    { title: t('admin.noShows.columns.reason'), key: 'reason', render: (_, r) => reasonText(r) },
    {
      title: t('admin.noShows.columns.markedAt'),
      dataIndex: 'markedAt',
      width: 170,
      sorter: (a, b) => String(a.markedAt || '').localeCompare(String(b.markedAt || '')),
      render: (v) => formatDateTime(v),
    },
  ];

  const renderCard = (r) => (
    <>
      <Flex justify="space-between" align="flex-start" gap={8}>
        {patientCell(r)}
        <StatusTag status="MISSED" />
      </Flex>
      <MetaList
        items={[
          {
            key: 'when',
            label: t('admin.noShows.columns.when'),
            value: (
              <>
                {formatAppointmentDate(r.date)} · <span className="text-ltr">{formatTime(r.time)}</span>
              </>
            ),
          },
          { key: 'doctor', label: t('admin.noShows.columns.doctor'), value: doctorCell(r) },
          { key: 'reason', label: t('admin.noShows.columns.reason'), value: reasonText(r) },
          { key: 'markedAt', label: t('admin.noShows.columns.markedAt'), value: formatDateTime(r.markedAt) },
        ]}
      />
    </>
  );

  const noRecords = !loading && !records.length;

  return (
    <Flex vertical gap={20}>
      {data && (
        <Typography.Paragraph type="secondary" style={{ margin: 0 }}>
          {t(data.clinicId ? 'admin.noShows.introClinic' : 'admin.noShows.introAll', { threshold })}
        </Typography.Paragraph>
      )}

      {error && (
        <Alert
          type="warning"
          showIcon
          title={t('admin.noShows.loadError')}
          description={getErrorMessage(error)}
          action={<Button size="small" onClick={() => onRetry()}>{t('common.actions.retry')}</Button>}
        />
      )}

      <Row gutter={[16, 16]}>
        {stats.map((s) => (
          <Col key={s.key} xs={24} sm={8}>
            <div className={s.attention ? 'admin-attention admin-attention--danger' : undefined} style={{ height: '100%' }}>
              <StatCard icon={s.icon} label={s.label} value={s.value} hint={s.hint} color={s.color} loading={loading} />
            </div>
          </Col>
        ))}
      </Row>

      {noRecords ? (
        <Card className="surface-card">
          <Empty
            image={Empty.PRESENTED_IMAGE_SIMPLE}
            description={
              <Flex vertical gap={4} align="center">
                <Typography.Text strong>{t('admin.noShows.empty')}</Typography.Text>
                <Typography.Text type="secondary">{t('admin.noShows.emptyHint')}</Typography.Text>
              </Flex>
            }
          />
        </Card>
      ) : (
        <Row gutter={[20, 20]}>
          <Col xs={24} xl={8}>
            <Card
              className="surface-card"
              style={{ height: '100%' }}
              title={
                <Space>
                  <WarningOutlined style={{ color: token.colorError }} />
                  {t('admin.noShows.repeatTitle')}
                </Space>
              }
              extra={!loading && <span className="admin-count admin-count--danger">{repeatPatients.length}</span>}
            >
              {loading ? (
                <Skeleton active avatar paragraph={{ rows: 3 }} />
              ) : !repeatPatients.length ? (
                <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={t('admin.noShows.repeatEmpty', { threshold })} />
              ) : (
                <Flex vertical gap={10} role="list" aria-label={t('admin.noShows.repeatTitle')} className="admin-noshow-list">
                  {repeatPatients.map((p) => {
                    const body = (
                      <Flex align="center" gap={12}>
                        <DoctorAvatar person={splitName(p.name)} size={40} />
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <Flex align="center" gap={6} wrap>
                            <Typography.Text strong style={{ overflowWrap: 'anywhere' }}>{p.name}</Typography.Text>
                            {p.walkIn && <WalkInTag />}
                          </Flex>
                          <LtrLine>{p.email}</LtrLine>
                          <LtrLine>{p.phone}</LtrLine>
                          {p.lastNoShowAt && (
                            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                              {t('admin.noShows.lastShort', { date: noShowDate(p.lastNoShowAt) })}
                            </Typography.Text>
                          )}
                        </div>
                        <NoShowCountTag count={noShowCountOf(p)} repeat />
                      </Flex>
                    );
                    return (
                      <div key={keyOf(p)} role="listitem">
                        {p.walkIn ? (
                          <div className="admin-noshow-item">{body}</div>
                        ) : (
                          <button
                            type="button"
                            className="admin-plain-button admin-noshow-item"
                            onClick={() => show(p.patientId, p.name, p.email)}
                            title={t('admin.noShows.showPatient', { name: p.name })}
                          >
                            {body}
                          </button>
                        )}
                      </div>
                    );
                  })}
                </Flex>
              )}
            </Card>
          </Col>
          <Col xs={24} xl={16}>
            <Card
              className="surface-card"
              title={
                <Space>
                  <FileSearchOutlined />
                  {t('admin.noShows.recordsTitle')}
                </Space>
              }
            >
              <Flex className="admin-toolbar" gap={8} wrap>
                <Input.Search
                  allowClear
                  value={search}
                  onChange={(e) => onSearchChange(e.target.value)}
                  onSearch={onSearchChange}
                  placeholder={t('admin.noShows.searchPlaceholder')}
                  aria-label={t('admin.noShows.searchPlaceholder')}
                  style={{ flex: '1 1 260px' }}
                />
              </Flex>
              <DataView
                columns={columns}
                data={filtered}
                rowKey="appointmentId"
                loading={loading}
                renderCard={renderCard}
                resetKey={search}
                scrollX={980}
                ariaLabel={t('admin.noShows.recordsTitle')}
                emptyText={t('admin.noShows.emptyFiltered')}
                emptyExtra={search && <Button onClick={() => onSearchChange('')}>{t('admin.noShows.clearSearch')}</Button>}
              />
            </Card>
          </Col>
        </Row>
      )}
    </Flex>
  );
}

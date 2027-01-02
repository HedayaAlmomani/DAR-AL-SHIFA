import { Link, useNavigate } from 'react-router-dom';
import { Alert, Button, Descriptions, Flex, Modal, Skeleton, Steps, Typography } from 'antd';
import {
  ClockCircleOutlined, CreditCardOutlined, FileTextOutlined, NodeIndexOutlined, ReloadOutlined,
} from '@ant-design/icons';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import DoctorAvatar from '../common/DoctorAvatar';
import StatusTag from '../common/StatusTag';
import PaymentMethod from '../billing/PaymentMethod';
import { patientApi, patientKeys } from '../../services/patient';
import { formatCurrency, formatTime } from '../../utils/format';
import { invoiceNumber, isNoShow, paymentTotal, personFromName, statusKey } from './appointmentRules';
import { AppointmentStatusTag, NoShowNotice } from './NoShowFlag';
import { usePatientFormat } from './usePatientFormat';
import './patient.css';
import './history.css';

// Booked -> Confirmed -> Completed, with the step where a visit was cancelled or missed (No-Show) in red.
function timelineItems(status, t) {
  const s = statusKey(status);
  const confirmed = ['CONFIRMED', 'COMPLETED', 'PAID', 'MISSED'].includes(s);
  const completed = ['COMPLETED', 'PAID'].includes(s);
  return [
    { key: 'booked', title: t('patient.history.booked'), status: 'finish' },
    s === 'CANCELLED'
      ? { key: 'confirmed', title: t('patient.history.cancelled'), status: 'error' }
      : { key: 'confirmed', title: t('patient.history.confirmed'), status: confirmed ? 'finish' : 'wait' },
    s === 'MISSED'
      ? { key: 'completed', title: t('patient.history.missed'), status: 'error' }
      : { key: 'completed', title: t('patient.history.completed'), status: completed ? 'finish' : 'wait' },
  ];
}

function Section({ icon, title, children }) {
  return (
    <section className="detail-section">
      <Typography.Title level={5} className="detail-section__title">{icon}{title}</Typography.Title>
      {children}
    </section>
  );
}

// Full details of a past appointment plus its payment (GET /payments/appointment/:id): paid at the
// clinic (cash or card) or, for older visits, online by card. A missed visit carries the red No-Show flag.
// Reasons and notes are typed text, often English: <bdi> keeps their own direction on the Arabic page.
export default function AppointmentDetailsModal({ open, appointment, onClose }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const f = usePatientFormat();

  const paymentQuery = useQuery({
    queryKey: patientKeys.appointmentPayment(appointment?.id),
    queryFn: () => patientApi.paymentForAppointment(appointment.id),
    enabled: open && !!appointment?.id,
    select: (data) => data?.payment ?? null,
    retry: false,
  });
  // 404 means the appointment was never paid.
  const notPaid = paymentQuery.isError && paymentQuery.error?.response?.status === 404;
  const payment = paymentQuery.data;
  const noShow = isNoShow(appointment);

  return (
    <Modal
      open={open}
      onCancel={onClose}
      width={560}
      centered
      destroyOnHidden
      className="history-details"
      title={t('patient.history.details')}
      footer={
        <Flex justify="flex-end" gap={8} wrap>
          {appointment?.doctorId && (
            <Button onClick={() => navigate('/appointments/book', { state: { doctorId: appointment.doctorId } })}>
              {t('patient.history.bookAgain')}
            </Button>
          )}
          {payment?.id && (
            <Button onClick={() => navigate(`/patient/billing/invoice/${payment.id}`)}>{t('patient.history.viewInvoice')}</Button>
          )}
          <Button type="primary" onClick={onClose}>{t('common.actions.close')}</Button>
        </Flex>
      }
    >
      {appointment && (
        <div style={{ paddingTop: 4 }}>
          <Flex align="center" gap={12} className="info-box info-box--primary history-details__head">
            <DoctorAvatar person={personFromName(appointment.doctorName)} src={appointment.profilePhoto} size={44} />
            <div style={{ minWidth: 0, flex: 1 }}>
              <span className="history__name">{appointment.doctorName}</span>
              <span className="history__sub">{appointment.specialisation}</span>
            </div>
            <AppointmentStatusTag appointment={appointment} style={{ marginInlineEnd: 0 }} />
          </Flex>

          {noShow && <NoShowNotice className="history-details__notice" />}

          <Section icon={<ClockCircleOutlined />} title={t('patient.history.visitDetails')}>
            <Descriptions
              column={1}
              size="small"
              colon={false}
              className="history-details__list"
              items={[
                { key: 'date', label: t('patient.common.date'), children: f.day(appointment.date, 'dddd, D MMMM YYYY') },
                { key: 'time', label: t('patient.common.time'), children: <span dir="ltr">{formatTime(appointment.time)}</span> },
                ...(appointment.reason ? [{ key: 'reason', label: t('patient.common.reason'), children: <bdi>{appointment.reason}</bdi> }] : []),
              ]}
            />
            {appointment.rejectionReason && (
              <Alert
                type="error"
                showIcon
                style={{ marginTop: 8 }}
                title={t('patient.appointments.noteFromDoctor')}
                description={<bdi>{appointment.rejectionReason}</bdi>}
              />
            )}
          </Section>

          <Section icon={<NodeIndexOutlined />} title={t('patient.history.timeline')}>
            <Steps size="small" responsive={false} titlePlacement="vertical" items={timelineItems(appointment.status, t)} />
          </Section>

          <Section icon={<FileTextOutlined />} title={t('patient.history.doctorNotes')}>
            {appointment.notes ? (
              <div className="notes-box"><bdi>{appointment.notes}</bdi></div>
            ) : (
              <Typography.Text type="secondary" italic>{t('patient.history.noNotes')}</Typography.Text>
            )}
          </Section>

          <Section icon={<CreditCardOutlined />} title={t('patient.history.paymentDetails')}>
            {paymentQuery.isLoading ? (
              <Skeleton active paragraph={{ rows: 2 }} title={false} />
            ) : payment ? (
              <Descriptions
                column={1}
                size="small"
                colon={false}
                className="history-details__list"
                items={[
                  {
                    key: 'amount',
                    label: t('patient.history.amountPaid'),
                    children: <Typography.Text strong>{formatCurrency(paymentTotal(payment))}</Typography.Text>,
                  },
                  {
                    key: 'method',
                    label: t('patient.history.paymentMethod'),
                    children: <PaymentMethod payment={payment} />,
                  },
                  { key: 'paidOn', label: t('patient.history.paidOn'), children: f.moment(payment.paidAt) },
                  { key: 'status', label: t('patient.history.paymentStatus'), children: <StatusTag status={payment.status} /> },
                  ...(payment.refundedAt
                    ? [{ key: 'refunded', label: t('patient.history.refundedOn'), children: f.moment(payment.refundedAt) }]
                    : []),
                  {
                    key: 'invoice',
                    label: t('patient.history.invoice'),
                    children: (
                      <Link to={`/patient/billing/invoice/${payment.id}`} className="text-ltr">{invoiceNumber(payment.id)}</Link>
                    ),
                  },
                ]}
              />
            ) : notPaid || !paymentQuery.isError ? (
              noShow ? (
                <Typography.Text type="secondary">{t('patient.history.noPaymentNoShow')}</Typography.Text>
              ) : (
                <Alert
                  type={statusKey(appointment.status) === 'CANCELLED' ? 'info' : 'warning'}
                  showIcon
                  title={t('patient.history.noPayment')}
                  description={t('patient.history.noPaymentHint')}
                />
              )
            ) : (
              <Alert
                type="error"
                showIcon
                title={t('patient.history.paymentLoadError')}
                action={
                  <Button size="small" icon={<ReloadOutlined />} onClick={() => paymentQuery.refetch()}>
                    {t('common.actions.retry')}
                  </Button>
                }
              />
            )}
          </Section>
        </div>
      )}
    </Modal>
  );
}

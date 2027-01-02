import { Flex, Tag, Typography } from 'antd';
import { CalendarOutlined, ClockCircleOutlined, FieldTimeOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import { PayAtClinicTag } from '../billing/PayAtClinic';
import { formatCurrency, formatTime } from '../../utils/format';
import { usePatientFormat } from './usePatientFormat';
import './patient.css';

function VisitIn({ days }) {
  const { t } = useTranslation();
  const n = Number(days);
  if (!Number.isFinite(n)) return null;
  const label = n <= 0 ? t('patient.common.today') : n === 1 ? t('patient.common.tomorrow') : t('patient.outstanding.visitIn', { count: n });
  return (
    <Tag color={n <= 1 ? 'blue' : 'default'} variant="filled" icon={<FieldTimeOutlined />}>
      {label}
    </Tag>
  );
}

// Confirmed visits from GET /appointments/outstanding: the consultation fee to pay at the clinic
// (cash or card) at each visit. Nothing is paid online, so there is no pay action.
export default function OutstandingList({ items }) {
  const f = usePatientFormat();

  return (
    <div className="due-list">
      {items.map((appt) => (
        <div key={appt.id} className="due-item" data-testid={`due-item-${appt.id}`}>
          <div className="due-item__main">
            <Typography.Text strong className="truncate"><bdi>{appt.doctorName}</bdi></Typography.Text>
            <Flex gap="2px 12px" wrap style={{ fontSize: 12 }}>
              <span className="icon-text"><CalendarOutlined />{f.day(appt.date)}</span>
              <span className="icon-text"><ClockCircleOutlined /><span dir="ltr">{formatTime(appt.time)}</span></span>
            </Flex>
            <Flex gap={6} wrap align="center">
              {/* No LTR here: in Arabic the amount reads "روبية 40.00" and must keep its own order. */}
              <Typography.Text strong>{formatCurrency(appt.totalAmount ?? appt.consultationFee)}</Typography.Text>
              <VisitIn days={appt.daysUntilVisit} />
              <PayAtClinicTag />
            </Flex>
          </div>
        </div>
      ))}
    </div>
  );
}

import { Steps } from 'antd';
import { useTranslation } from 'react-i18next';
import './patient.css';

// Progress through the booking flow: choose a time -> review -> confirmed.
export default function BookingSteps({ current, done = false }) {
  const { t } = useTranslation();
  return (
    <div className="booking-steps no-print">
      <Steps
        size="small"
        responsive={false}
        titlePlacement="vertical"
        current={current}
        status={done ? 'finish' : 'process'}
        items={[
          { title: t('patient.booking.steps.choose') },
          { title: t('patient.booking.steps.review') },
          { title: t('patient.booking.steps.done') },
        ]}
      />
    </div>
  );
}

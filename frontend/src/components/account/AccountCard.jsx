import { Card, Descriptions } from 'antd';
import { useTranslation } from 'react-i18next';
import { formatDate } from '../../utils/format';

// Account details of the patient profile: the login email (it cannot be changed) and the
// member-since date, as the doctor profile's Account card shows them.
export default function AccountCard({ patient }) {
  const { t } = useTranslation();

  return (
    <Card className="surface-card" title={t('account.profile.account')}>
      <Descriptions
        column={1}
        size="small"
        colon={false}
        className="patient-profile__details"
        items={[
          { key: 'email', label: t('account.profile.email'), children: <span className="text-ltr">{patient.email || '—'}</span> },
          {
            key: 'since',
            label: t('account.profile.memberSinceLabel'),
            children: patient.createdAt ? formatDate(patient.createdAt, 'MMMM YYYY') : '—',
          },
        ]}
      />
    </Card>
  );
}

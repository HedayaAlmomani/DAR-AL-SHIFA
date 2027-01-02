import { useState } from 'react';
import { Button } from 'antd';
import { PlusOutlined } from '@ant-design/icons';
import { useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { doctorPortalApi, doctorPortalKeys } from '../../services/doctorPortal';
import WalkInBookingModal from './WalkInBookingModal';

// The doctor books a walk-in into their own schedule.
const DOCTOR_API = {
  searchPatients: doctorPortalApi.searchClinicPatients,
  slots: (_doctor, date) => doctorPortalApi.walkInSlots(date),
  book: doctorPortalApi.bookWalkIn,
};
const slotsKey = (_doctor, date) => doctorPortalKeys.walkInSlots(date);

export default function DoctorWalkInButton({ block = false }) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);

  return (
    <>
      <Button type="primary" icon={<PlusOutlined />} block={block} onClick={() => setOpen(true)}>
        {t('walkIn.newAppointment')}
      </Button>
      <WalkInBookingModal
        open={open}
        onClose={() => setOpen(false)}
        api={DOCTOR_API}
        slotsKey={slotsKey}
        onBooked={() => queryClient.invalidateQueries({ queryKey: doctorPortalKeys.all })}
      />
    </>
  );
}

import { useEffect, useMemo, useState } from 'react';
import { Alert, Button, Empty, Flex, Skeleton, Typography } from 'antd';
import { LeftOutlined, RightOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import { useTranslation } from 'react-i18next';
import { useLanguage } from '../../hooks/useLanguage';
import { dayNameOf, isPastSlot, slotsForDate, toLocalDateStr } from '../../utils/booking';
import { useBookedSlots, useDoctorAvailability } from './useDoctorSlots';

/**
 * Week strip + time-slot grid for one doctor, driven by the doctor's weekly
 * availability and the slots already booked on the chosen day.
 *
 * value:    { date: 'YYYY-MM-DD' | null, time: '09:00 AM' | null }
 * onChange: ({ date, time }) => void
 * minDate:  first selectable day (dayjs/Date/'YYYY-MM-DD'), default today; e.g. tomorrow for reschedules.
 */
export default function SlotPicker({ doctorId, value, onChange, autoSelectFirstDay = true, excludeSlot, minDate }) {
  const { t } = useTranslation();
  const { isRTL } = useLanguage();
  const today = dayjs().startOf('day');
  const firstDay = minDate && dayjs(minDate).isAfter(today) ? dayjs(minDate).startOf('day') : today;
  const [weekStart, setWeekStart] = useState(() => (value?.date ? dayjs(value.date) : firstDay).startOf('day'));

  const { data: avail, isLoading: availLoading, isError: availError } = useDoctorAvailability(doctorId);
  const availability = useMemo(() => avail?.availability ?? [], [avail]);
  const duration = avail?.duration ?? 30;

  const days = useMemo(() => Array.from({ length: 7 }, (_, i) => weekStart.add(i, 'day')), [weekStart]);
  const isWorkingDay = (d) => availability.some((a) => a.day === dayNameOf(d));

  // Pick the first bookable day once availability arrives, like the original profile page did.
  useEffect(() => {
    if (!autoSelectFirstDay || value?.date || !availability.length) return;
    const first = Array.from({ length: 28 }, (_, i) => firstDay.add(i, 'day')).find(isWorkingDay);
    if (first) {
      setWeekStart(first.isAfter(firstDay.add(6, 'day')) ? first : firstDay);
      onChange?.({ date: toLocalDateStr(first), time: null });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [availability]);

  const selectedDate = value?.date || null;
  const { data: bookedSlots = [], isFetching: slotsLoading } = useBookedSlots(doctorId, selectedDate);
  const slots = selectedDate ? slotsForDate(availability, dayjs(selectedDate), duration) : [];
  const isTaken = (slot) => bookedSlots.includes(slot) && slot !== excludeSlot;
  const allBooked = slots.length > 0 && slots.every((s) => isTaken(s) || isPastSlot(selectedDate, s));

  const canGoBack = weekStart.isAfter(firstDay);
  const PrevIcon = isRTL ? RightOutlined : LeftOutlined;
  const NextIcon = isRTL ? LeftOutlined : RightOutlined;

  if (availLoading) return <Skeleton active paragraph={{ rows: 4 }} />;
  if (availError) return <Alert type="error" showIcon title={t('common.errors.loadFailed')} />;
  if (!availability.length) return <Empty description={t('common.booking.noSlots')} />;

  return (
    <div className="slot-picker">
      <Flex justify="space-between" align="center" style={{ marginBottom: 12 }}>
        <Typography.Text strong>{t('common.booking.selectDate')}</Typography.Text>
        <Flex align="center" gap={6}>
          <Button
            size="small"
            shape="circle"
            icon={<PrevIcon />}
            disabled={!canGoBack}
            aria-label={t('common.booking.previousWeek')}
            onClick={() => {
              const prev = weekStart.subtract(7, 'day');
              setWeekStart(prev.isBefore(firstDay) ? firstDay : prev);
            }}
          />
          <Typography.Text type="secondary" style={{ fontSize: 12, minWidth: 120, textAlign: 'center' }}>
            {days[0].format('DD MMM')} – {days[6].format('DD MMM YYYY')}
          </Typography.Text>
          <Button
            size="small"
            shape="circle"
            icon={<NextIcon />}
            aria-label={t('common.booking.nextWeek')}
            onClick={() => setWeekStart(weekStart.add(7, 'day'))}
          />
        </Flex>
      </Flex>

      <div className="slot-picker__days">
        {days.map((d) => {
          const dateStr = toLocalDateStr(d);
          const disabled = d.isBefore(firstDay) || !isWorkingDay(d);
          const selected = dateStr === selectedDate;
          return (
            <button
              type="button"
              key={dateStr}
              disabled={disabled}
              aria-pressed={selected}
              className={`slot-day${selected ? ' is-selected' : ''}${d.isSame(today) ? ' is-today' : ''}`}
              onClick={() => onChange?.({ date: dateStr, time: null })}
            >
              <span className="slot-day__name">{d.format('ddd')}</span>
              <span className="slot-day__num">{d.format('D')}</span>
            </button>
          );
        })}
      </div>

      <Typography.Text strong style={{ display: 'block', margin: '18px 0 10px' }}>
        {t('common.booking.availableSlots')}
      </Typography.Text>

      {!selectedDate ? (
        <Typography.Text type="secondary">{t('common.booking.selectDateFirst')}</Typography.Text>
      ) : slotsLoading ? (
        <Typography.Text type="secondary">{t('common.booking.loadingSlots')}</Typography.Text>
      ) : slots.length === 0 ? (
        <Typography.Text type="secondary">{t('common.booking.noSlots')}</Typography.Text>
      ) : (
        <>
          {allBooked && <Alert type="warning" showIcon title={t('common.booking.allBooked')} style={{ marginBottom: 12 }} />}
          <div className="slot-picker__grid">
            {slots.map((slot) => {
              const taken = isTaken(slot);
              const past = isPastSlot(selectedDate, slot);
              const selected = value?.time === slot;
              return (
                <button
                  type="button"
                  key={slot}
                  disabled={taken || past}
                  aria-pressed={selected}
                  className={`slot-time${selected ? ' is-selected' : ''}`}
                  onClick={() => onChange?.({ date: selectedDate, time: slot })}
                >
                  <span dir="ltr">{slot}</span>
                  {taken && <span className="slot-time__note">{t('common.booking.booked')}</span>}
                </button>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}

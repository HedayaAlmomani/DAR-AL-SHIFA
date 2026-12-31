import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button, Empty, Flex, Skeleton } from 'antd';
import { ArrowLeftOutlined, ArrowRightOutlined, LeftOutlined, ReloadOutlined, RightOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import { useLanguage } from '../../hooks/useLanguage';
import DoctorCard from './DoctorCard';
import { sortByRating, useAllDoctors } from './usePublicDoctors';
import './public.css';

const STEP = 284;

// "Our Specialist Doctors": a swipeable row of real doctors (best rated first)
// with previous/next buttons that appear only when there is more to scroll to.
export default function DoctorRail({ limit = 10 }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { isRTL } = useLanguage();
  const { data: doctors = [], isLoading, isError, refetch, isFetching } = useAllDoctors();
  const top = useMemo(() => sortByRating(doctors).slice(0, limit), [doctors, limit]);

  const trackRef = useRef(null);
  const [edges, setEdges] = useState({ atStart: true, atEnd: false });

  const updateEdges = useCallback(() => {
    const el = trackRef.current;
    if (!el) return;
    const max = el.scrollWidth - el.clientWidth;
    const pos = Math.abs(el.scrollLeft); // scrollLeft is negative in RTL
    setEdges({ atStart: pos <= 10, atEnd: pos >= max - 10 });
  }, []);

  useEffect(() => {
    const el = trackRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return undefined;
    const observer = new ResizeObserver(() => updateEdges());
    observer.observe(el);
    return () => observer.disconnect();
  }, [updateEdges, top.length]);

  const scrollByDir = (dir) => trackRef.current?.scrollBy?.({ left: dir * (isRTL ? -1 : 1) * STEP, behavior: 'smooth' });
  const PrevIcon = isRTL ? RightOutlined : LeftOutlined;
  const NextIcon = isRTL ? LeftOutlined : RightOutlined;
  const ArrowIcon = isRTL ? ArrowLeftOutlined : ArrowRightOutlined;

  let content;
  if (isLoading) {
    content = (
      <Flex gap={20} style={{ overflow: 'hidden' }} role="status" aria-busy="true" aria-label={t('public.doctorsSection.loading')}>
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="pub-rail__item pub-doc-card" style={{ padding: 16 }}>
            <Skeleton.Image active style={{ width: '100%', height: 150 }} />
            <Skeleton active paragraph={{ rows: 2 }} style={{ marginTop: 16 }} />
          </div>
        ))}
      </Flex>
    );
  } else if (isError) {
    content = (
      <Empty description={t('public.doctorsSection.loadFailed')}>
        <Button icon={<ReloadOutlined />} loading={isFetching} onClick={() => refetch()}>{t('common.actions.retry')}</Button>
      </Empty>
    );
  } else if (top.length === 0) {
    content = <Empty description={t('public.doctorsSection.empty')} />;
  } else {
    content = (
      <div className="pub-rail">
        {!edges.atStart && (
          <Button
            className="pub-rail__nav pub-rail__nav--prev"
            shape="circle"
            size="large"
            icon={<PrevIcon />}
            aria-label={t('public.doctorsSection.previous')}
            onClick={() => scrollByDir(-1)}
          />
        )}
        <div className="pub-rail__track" ref={trackRef} onScroll={updateEdges}>
          {top.map((doc) => (
            <div key={doc.id} className="pub-rail__item">
              <DoctorCard doctor={doc} compact />
            </div>
          ))}
        </div>
        {!edges.atEnd && (
          <Button
            className="pub-rail__nav pub-rail__nav--next"
            shape="circle"
            size="large"
            icon={<NextIcon />}
            aria-label={t('public.doctorsSection.next')}
            onClick={() => scrollByDir(1)}
          />
        )}
      </div>
    );
  }

  return (
    <>
      {content}
      <Flex justify="center" style={{ marginTop: 28 }}>
        <Button type="primary" size="large" shape="round" onClick={() => navigate('/doctors')}>
          {t('public.doctorsSection.viewAll')} <ArrowIcon />
        </Button>
      </Flex>
    </>
  );
}

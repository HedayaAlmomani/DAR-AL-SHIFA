import { useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Alert, Badge, Button, Card, Col, Divider, Drawer, Empty, Flex, Grid, Input, Pagination, Radio, Row, Select, Skeleton,
  Tag, Typography,
} from 'antd';
import { DownOutlined, FilterOutlined, ReloadOutlined, SearchOutlined, UpOutlined } from '@ant-design/icons';
import { Trans, useTranslation } from 'react-i18next';
import { useLanguage } from '../../hooks/useLanguage';
import PageHero from '../../components/public/PageHero';
import DoctorCard from '../../components/public/DoctorCard';
import { SPECIALTIES, specialtyLabel } from '../../components/public/specialties';
import { useAllDoctors } from '../../components/public/usePublicDoctors';
import { useBookingGuard } from '../../components/public/useBookingGuard';
import { useClinicText } from '../../components/public/clinicText';
import '../../components/public/public.css';

const PAGE_SIZE = 10;
const SORTS = ['low', 'high'];

function FilterPanel({ specialty, sort, clinic, clinicOptions, onSpecialty, onSort, onClinic, onClear }) {
  const { t } = useTranslation();
  const [specsOpen, setSpecsOpen] = useState(true);

  return (
    <>
      <Flex justify="space-between" align="center">
        <Typography.Title level={5} style={{ margin: 0 }}>
          <FilterOutlined /> {t('public.doctors.filter')}
        </Typography.Title>
        <Button type="link" onClick={onClear} style={{ paddingInline: 0 }}>{t('public.doctors.clearAll')}</Button>
      </Flex>
      <Divider style={{ margin: '14px 0' }} />

      <Button
        type="text"
        block
        aria-expanded={specsOpen}
        onClick={() => setSpecsOpen((v) => !v)}
        style={{ display: 'flex', justifyContent: 'space-between', paddingInline: 0, fontWeight: 600 }}
      >
        <span>{t('public.doctors.specialities')}</span>
        {specsOpen ? <UpOutlined /> : <DownOutlined />}
      </Button>
      {specsOpen && (
        <Radio.Group value={specialty} onChange={(e) => onSpecialty(e.target.value)} style={{ width: '100%', marginTop: 8 }}>
          <Flex vertical className="pub-filter-specs">
            <Radio value="">{t('public.doctors.allSpecialities')}</Radio>
            {SPECIALTIES.map((s) => (
              <Radio key={s.value} value={s.value}>{t(s.label)}</Radio>
            ))}
          </Flex>
        </Radio.Group>
      )}
      <Divider style={{ margin: '14px 0' }} />

      {clinicOptions.length > 1 && (
        <>
          <Typography.Text strong style={{ display: 'block', marginBottom: 10 }}>{t('public.doctors.clinic')}</Typography.Text>
          <Select
            value={clinic}
            onChange={onClinic}
            style={{ width: '100%' }}
            aria-label={t('public.doctors.clinic')}
            options={[{ value: '', label: t('public.doctors.allClinics') }, ...clinicOptions]}
          />
          <Divider style={{ margin: '14px 0' }} />
        </>
      )}

      <Typography.Text strong style={{ display: 'block', marginBottom: 10 }}>{t('public.doctors.sortByPrice')}</Typography.Text>
      <Select
        value={sort}
        onChange={onSort}
        style={{ width: '100%' }}
        aria-label={t('public.doctors.sortByPrice')}
        options={[
          { value: '', label: t('public.doctors.sortDefault') },
          { value: 'low', label: t('public.doctors.sortLow') },
          { value: 'high', label: t('public.doctors.sortHigh') },
        ]}
      />
    </>
  );
}

export default function DoctorsPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { isRTL } = useLanguage();
  const screens = Grid.useBreakpoint();
  const isDesktop = !!screens.lg;
  const ensurePatient = useBookingGuard();
  const clinicText = useClinicText();
  const [drawerOpen, setDrawerOpen] = useState(false);

  // Filters live in the URL so the home page can link here and Back/refresh keep them.
  const [params, setParams] = useSearchParams();
  const search = params.get('search') ?? '';
  const specialty = params.get('specialisation') ?? '';
  const clinic = params.get('clinic') ?? '';
  const sort = SORTS.includes(params.get('sort')) ? params.get('sort') : '';
  const requestedPage = Math.max(1, Number.parseInt(params.get('page'), 10) || 1);

  const updateParams = (changes) => {
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        Object.entries(changes).forEach(([key, value]) => {
          if (value === '' || value === null || value === undefined || (key === 'page' && value === 1)) next.delete(key);
          else next.set(key, String(value));
        });
        return next;
      },
      { replace: true }
    );
  };

  const { data: doctors = [], isLoading, isError, refetch, isFetching } = useAllDoctors();

  // Clinics that have doctors in the list (for the clinic filter).
  const clinicOptions = useMemo(() => {
    const bySlug = new Map();
    doctors.forEach((doc) => {
      if (doc.clinic?.slug && !bySlug.has(doc.clinic.slug)) bySlug.set(doc.clinic.slug, clinicText(doc.clinic));
    });
    return [...bySlug.entries()].map(([value, label]) => ({ value, label })).sort((a, b) => a.label.localeCompare(b.label));
  }, [doctors, clinicText]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = doctors.filter((doc) => {
      const matchesSearch =
        !q ||
        `${doc.firstName ?? ''} ${doc.lastName ?? ''}`.toLowerCase().includes(q) ||
        (doc.specialisation ?? '').toLowerCase().includes(q) ||
        specialtyLabel(t, doc.specialisation).toLowerCase().includes(q);
      const matchesSpecialty = !specialty || doc.specialisation === specialty;
      const matchesClinic = !clinic || doc.clinic?.slug === clinic;
      return matchesSearch && matchesSpecialty && matchesClinic;
    });
    if (sort === 'low') list.sort((a, b) => (a.consultationFee ?? 0) - (b.consultationFee ?? 0));
    if (sort === 'high') list.sort((a, b) => (b.consultationFee ?? 0) - (a.consultationFee ?? 0));
    return list;
  }, [doctors, search, specialty, clinic, sort, t]);

  const totalPages = Math.ceil(filtered.length / PAGE_SIZE);
  const page = Math.min(requestedPage, Math.max(totalPages, 1));
  const paginated = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const hasFilters = !!(search || specialty || clinic);
  const activeFilterCount = (specialty ? 1 : 0) + (sort ? 1 : 0) + (clinic ? 1 : 0);
  const clinicLabel = clinicOptions.find((o) => o.value === clinic)?.label ?? clinic;

  const clearAll = () => updateParams({ search: '', specialisation: '', clinic: '', sort: '', page: 1 });
  const changePage = (p) => {
    updateParams({ page: p });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };
  const handleBook = (doc) => {
    if (ensurePatient(`/doctors/${doc.id}`)) navigate(`/doctors/${doc.id}`);
  };

  const filterPanel = (
    <FilterPanel
      specialty={specialty}
      sort={sort}
      clinic={clinic}
      clinicOptions={clinicOptions}
      onSpecialty={(value) => updateParams({ specialisation: value, page: 1 })}
      onClinic={(value) => updateParams({ clinic: value, page: 1 })}
      onSort={(value) => updateParams({ sort: value, page: 1 })}
      onClear={clearAll}
    />
  );

  let results;
  if (isLoading) {
    results = (
      <Row gutter={[24, 24]}>
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <Col key={i} xs={24} sm={12} xl={8}>
            <Card className="surface-card" variant="borderless">
              <Skeleton.Image active style={{ width: '100%', height: 150 }} />
              <Skeleton active paragraph={{ rows: 3 }} style={{ marginTop: 16 }} />
            </Card>
          </Col>
        ))}
      </Row>
    );
  } else if (paginated.length === 0) {
    results = isError ? null : (
      <Card className="surface-card" variant="borderless">
        <Empty
          style={{ padding: '32px 0' }}
          description={
            <Flex vertical gap={4} align="center">
              <Typography.Title level={4} style={{ margin: 0 }}>{t('public.doctors.emptyTitle')}</Typography.Title>
              <Typography.Text type="secondary">
                {hasFilters ? t('public.doctors.emptyFiltered') : t('public.doctors.emptyText')}
              </Typography.Text>
            </Flex>
          }
        >
          {hasFilters && <Button type="primary" onClick={clearAll}>{t('public.doctors.clearFilters')}</Button>}
        </Empty>
      </Card>
    );
  } else {
    results = (
      <>
        <Row gutter={[24, 24]}>
          {paginated.map((doc) => (
            <Col key={doc.id} xs={24} sm={12} xl={8}>
              <DoctorCard doctor={doc} onBook={handleBook} />
            </Col>
          ))}
        </Row>
        <Pagination
          align="center"
          style={{ marginTop: 32 }}
          current={page}
          pageSize={PAGE_SIZE}
          total={filtered.length}
          onChange={changePage}
          showSizeChanger={false}
          hideOnSinglePage
        />
      </>
    );
  }

  return (
    <div className="pub-page">
      <PageHero title={t('public.doctors.title')} subtitle={t('public.doctors.subtitle')} crumbs={[{ title: t('common.nav.doctors') }]}>
        <div className="pub-search pub-doctors-search">
          <Input
            variant="borderless"
            size="large"
            allowClear
            prefix={<SearchOutlined />}
            placeholder={t('public.doctors.searchPlaceholder')}
            aria-label={t('public.doctors.searchPlaceholder')}
            value={search}
            onChange={(e) => updateParams({ search: e.target.value, page: 1 })}
            onPressEnter={() => updateParams({ page: 1 })}
          />
          <Button type="primary" size="large" shape="round" onClick={() => updateParams({ page: 1 })}>
            {t('common.actions.search')}
          </Button>
        </div>
      </PageHero>

      <section className="pub-section pub-section--tight">
        <div className="site-container">
          <Row gutter={[28, 24]}>
            {isDesktop && (
              <Col lg={7} xl={6}>
                <Card className="surface-card pub-filter-card" variant="borderless">{filterPanel}</Card>
              </Col>
            )}
            <Col xs={24} lg={17} xl={18}>
              <Flex justify="space-between" align="center" wrap gap={12} style={{ marginBottom: 16 }}>
                <Typography.Text className="pub-results-count">
                  <Trans i18nKey="public.doctors.showing" count={filtered.length} components={{ b: <b /> }} />
                </Typography.Text>
                {!isDesktop && (
                  <Button icon={<FilterOutlined />} onClick={() => setDrawerOpen(true)}>
                    {t('public.doctors.filters')}
                    {activeFilterCount > 0 && <Badge count={activeFilterCount} size="small" color="var(--app-primary)" />}
                  </Button>
                )}
              </Flex>

              {(specialty || search || sort || clinic) && (
                <Flex gap={8} wrap style={{ marginBottom: 16 }}>
                  {search && (
                    <Tag closable onClose={() => updateParams({ search: '', page: 1 })}>
                      {t('public.doctors.searchTag', { value: search })}
                    </Tag>
                  )}
                  {specialty && (
                    <Tag closable color="blue" onClose={() => updateParams({ specialisation: '', page: 1 })}>
                      {specialtyLabel(t, specialty)}
                    </Tag>
                  )}
                  {clinic && (
                    <Tag closable color="cyan" onClose={() => updateParams({ clinic: '', page: 1 })}>
                      {clinicLabel}
                    </Tag>
                  )}
                  {sort && (
                    <Tag closable onClose={() => updateParams({ sort: '', page: 1 })}>
                      {sort === 'low' ? t('public.doctors.sortLow') : t('public.doctors.sortHigh')}
                    </Tag>
                  )}
                </Flex>
              )}

              {isError && (
                <Alert
                  type="warning"
                  showIcon
                  style={{ marginBottom: 20 }}
                  title={t('public.doctors.loadFailed')}
                  action={
                    <Button size="small" icon={<ReloadOutlined />} loading={isFetching} onClick={() => refetch()}>
                      {t('common.actions.retry')}
                    </Button>
                  }
                />
              )}

              {results}
            </Col>
          </Row>
        </div>
      </section>

      {!isDesktop && (
        <Drawer
          open={drawerOpen}
          onClose={() => setDrawerOpen(false)}
          placement={isRTL ? 'left' : 'right'}
          size={320}
          title={t('public.doctors.filters')}
          footer={
            <Button type="primary" block onClick={() => setDrawerOpen(false)}>
              {t('public.doctors.showResults', { count: filtered.length })}
            </Button>
          }
        >
          {filterPanel}
        </Drawer>
      )}
    </div>
  );
}

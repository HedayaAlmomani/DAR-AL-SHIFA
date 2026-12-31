import { useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  Alert, Badge, Button, Card, Col, Divider, Drawer, Empty, Flex, Grid, Input, Pagination, Row, Select, Skeleton, Tag,
  Typography,
} from 'antd';
import {
  EnvironmentOutlined, FilterOutlined, MedicineBoxOutlined, ReloadOutlined, SearchOutlined,
} from '@ant-design/icons';
import { Trans, useTranslation } from 'react-i18next';
import { useLanguage } from '../../hooks/useLanguage';
import PageHero from '../../components/public/PageHero';
import DoctorCard from '../../components/public/DoctorCard';
import { useSpecialties } from '../../hooks/useSpecialties';
import { useBookingGuard } from '../../components/public/useBookingGuard';
import { useClinicText } from '../../components/public/clinicText';
import { JORDAN_CITIES, cityLabel, isJordanCity } from '../../components/public/cities';
import { doctorKeys, doctorsApi } from '../../services/doctors';
import { clinicKeys, clinicsApi } from '../../services/clinics';
import '../../components/public/public.css';

const PAGE_SIZE = 10;
const SORTS = ['low', 'high'];
// Type to narrow the city, clinic and speciality lists.
const SEARCHABLE = { optionFilterProp: 'label' };

// A labelled dropdown in the filter panel.
function FilterField({ id, label, children }) {
  return (
    <div className="pub-filter-field">
      <label htmlFor={id} className="pub-filter-field__label">{label}</label>
      {children}
    </div>
  );
}

function FilterPanel({ values, options, clinicsLoading, specialtiesLoading, onChange, onClear }) {
  const { t } = useTranslation();
  const { city, clinic, specialty, sort } = values;
  const noClinicsInCity = !!city && !clinicsLoading && options.clinics.length === 0;
  let allClinicsLabel = t('public.doctors.allClinics');
  if (noClinicsInCity) allClinicsLabel = t('public.doctors.noClinicsInCity');
  else if (city) allClinicsLabel = t('public.doctors.clinicsInCity', { city: options.cityName });

  return (
    <>
      <Flex justify="space-between" align="center">
        <Typography.Title level={5} style={{ margin: 0 }}>
          <FilterOutlined /> {t('public.doctors.filter')}
        </Typography.Title>
        <Button type="link" onClick={onClear} style={{ paddingInline: 0 }}>{t('public.doctors.clearAll')}</Button>
      </Flex>
      <Divider style={{ margin: '14px 0' }} />

      <Flex vertical gap={16}>
        <FilterField id="doctors-filter-city" label={t('public.doctors.city')}>
          <Select
            id="doctors-filter-city"
            value={city}
            onChange={(value) => onChange('city', value)}
            showSearch={SEARCHABLE}
            style={{ width: '100%' }}
            prefix={<EnvironmentOutlined />}
            options={[{ value: '', label: t('public.doctors.allCities') }, ...options.cities]}
          />
        </FilterField>

        <FilterField id="doctors-filter-clinic" label={t('public.doctors.clinic')}>
          <Select
            id="doctors-filter-clinic"
            value={clinic}
            onChange={(value) => onChange('clinic', value)}
            showSearch={SEARCHABLE}
            loading={clinicsLoading}
            disabled={noClinicsInCity}
            style={{ width: '100%' }}
            prefix={<MedicineBoxOutlined />}
            options={[{ value: '', label: allClinicsLabel }, ...options.clinics]}
          />
        </FilterField>

        <FilterField id="doctors-filter-speciality" label={t('public.doctors.speciality')}>
          <Select
            id="doctors-filter-speciality"
            value={specialty}
            onChange={(value) => onChange('specialisation', value)}
            showSearch={SEARCHABLE}
            loading={specialtiesLoading}
            style={{ width: '100%' }}
            options={[{ value: '', label: t('public.doctors.allSpecialities') }, ...options.specialties]}
          />
        </FilterField>

        <Divider style={{ margin: 0 }} />

        <FilterField id="doctors-filter-sort" label={t('public.doctors.sortByPrice')}>
          <Select
            id="doctors-filter-sort"
            value={sort}
            onChange={(value) => onChange('sort', value)}
            style={{ width: '100%' }}
            options={[
              { value: '', label: t('public.doctors.sortDefault') },
              { value: 'low', label: t('public.doctors.sortLow') },
              { value: 'high', label: t('public.doctors.sortHigh') },
            ]}
          />
        </FilterField>
      </Flex>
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
  const specialtyList = useSpecialties();
  const specialtyName = specialtyList.label;
  const [drawerOpen, setDrawerOpen] = useState(false);

  // Filters live in the URL so the home page can link here and Back/refresh keep them.
  const [params, setParams] = useSearchParams();
  const search = params.get('search') ?? '';
  const specialty = params.get('specialisation') ?? '';
  const clinic = params.get('clinic') ?? '';
  const city = isJordanCity(params.get('city')) ? params.get('city') : '';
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

  // City, clinic and speciality are applied by the API (GET /doctors?city=&clinic=&specialisation=);
  // the name search, price sort and paging happen here on the result.
  const apiFilters = useMemo(() => {
    const f = {};
    if (city) f.city = city;
    if (clinic) f.clinic = clinic;
    if (specialty) f.specialisation = specialty;
    return Object.keys(f).length ? f : undefined;
  }, [city, clinic, specialty]);

  const { data: doctors = [], isLoading, isError, refetch, isFetching } = useQuery({
    queryKey: doctorKeys.list(apiFilters),
    queryFn: () => (apiFilters ? doctorsApi.list(apiFilters) : doctorsApi.list()),
    select: (res) => res?.doctors ?? [],
  });

  // Clinics for the clinic dropdown, narrowed to the chosen city.
  const clinicsQuery = useQuery({ queryKey: clinicKeys.list(), queryFn: clinicsApi.list, select: (res) => res?.clinics ?? [] });
  const allClinics = useMemo(() => clinicsQuery.data ?? [], [clinicsQuery.data]);

  const options = useMemo(() => {
    const clinics = allClinics
      .filter((c) => !city || c.city === city)
      .map((c) => ({ value: c.slug, label: city ? clinicText(c) : `${clinicText(c)} (${cityLabel(t, c.city)})` }))
      .sort((a, b) => a.label.localeCompare(b.label));
    return {
      cities: JORDAN_CITIES.map((c) => ({ value: c.value, label: cityLabel(t, c.value) })),
      clinics,
      specialties: specialtyList.options,
      cityName: cityLabel(t, city),
    };
  }, [allClinics, city, clinicText, specialtyList.options, t]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = doctors.filter((doc) =>
      !q ||
      `${doc.firstName ?? ''} ${doc.lastName ?? ''}`.toLowerCase().includes(q) ||
      (doc.specialisation ?? '').toLowerCase().includes(q) ||
      specialtyName(doc.specialisation).toLowerCase().includes(q)
    );
    if (sort === 'low') list.sort((a, b) => (a.consultationFee ?? 0) - (b.consultationFee ?? 0));
    if (sort === 'high') list.sort((a, b) => (b.consultationFee ?? 0) - (a.consultationFee ?? 0));
    return list;
  }, [doctors, search, sort, specialtyName]);

  const totalPages = Math.ceil(filtered.length / PAGE_SIZE);
  const page = Math.min(requestedPage, Math.max(totalPages, 1));
  const paginated = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const hasFilters = !!(search || specialty || clinic || city);
  const activeFilterCount = [city, clinic, specialty, sort].filter(Boolean).length;
  const selectedClinic = allClinics.find((c) => c.slug === clinic) ?? doctors.find((d) => d.clinic?.slug === clinic)?.clinic;
  const clinicLabel = selectedClinic ? clinicText(selectedClinic) : clinic;

  const clearAll = () => updateParams({ search: '', city: '', clinic: '', specialisation: '', sort: '', page: 1 });
  const changeFilter = (key, value) => {
    const changes = { [key]: value, page: 1 };
    // A clinic outside the newly chosen city no longer applies.
    if (key === 'city' && value && clinic) {
      const clinicCity = allClinics.find((c) => c.slug === clinic)?.city;
      if (clinicCity && clinicCity !== value) changes.clinic = '';
    }
    updateParams(changes);
  };
  const changePage = (p) => {
    updateParams({ page: p });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };
  const handleBook = (doc) => {
    if (ensurePatient(`/doctors/${doc.id}`)) navigate(`/doctors/${doc.id}`);
  };

  const filterPanel = (
    <FilterPanel
      values={{ city, clinic, specialty, sort }}
      options={options}
      clinicsLoading={clinicsQuery.isLoading}
      specialtiesLoading={specialtyList.isLoading}
      onChange={changeFilter}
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

              {(specialty || search || sort || clinic || city) && (
                <Flex gap={8} wrap style={{ marginBottom: 16 }}>
                  {search && (
                    <Tag closable onClose={() => updateParams({ search: '', page: 1 })}>
                      {t('public.doctors.searchTag', { value: search })}
                    </Tag>
                  )}
                  {specialty && (
                    <Tag closable color="blue" onClose={() => updateParams({ specialisation: '', page: 1 })}>
                      {specialtyName(specialty)}
                    </Tag>
                  )}
                  {city && (
                    <Tag closable color="geekblue" onClose={() => updateParams({ city: '', page: 1 })}>
                      <EnvironmentOutlined /> {cityLabel(t, city)}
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

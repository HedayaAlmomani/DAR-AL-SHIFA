import { useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Alert, Button, Card, Col, Empty, Flex, Input, Row, Select, Skeleton, Tag, Typography } from 'antd';
import { EnvironmentOutlined, ReloadOutlined, SearchOutlined } from '@ant-design/icons';
import { Trans, useTranslation } from 'react-i18next';
import PageHero from '../../components/public/PageHero';
import ClinicCard from '../../components/public/ClinicCard';
import { cityLabel } from '../../components/public/cities';
import { clinicKeys, clinicsApi } from '../../services/clinics';
import '../../components/public/public.css';
import { useSpecialtyLabel } from '../../hooks/useSpecialties';

// The city filter uses the city's stored (English) name, so a link like
// ?city=Irbid works in both languages.
const cityKey = (clinic) => (clinic.city ?? '').trim();

export default function ClinicsPage() {
  const { t } = useTranslation();
  const specialtyName = useSpecialtyLabel();

  // Search and city live in the URL so Back and refresh keep them.
  const [params, setParams] = useSearchParams();
  const search = params.get('search') ?? '';
  const city = params.get('city') ?? '';

  const updateParams = (changes) => {
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        Object.entries(changes).forEach(([key, value]) => (value ? next.set(key, value) : next.delete(key)));
        return next;
      },
      { replace: true }
    );
  };

  const { data, isLoading, isError, refetch, isFetching } = useQuery({
    queryKey: clinicKeys.list(),
    queryFn: clinicsApi.list,
    select: (res) => res?.clinics ?? [],
  });
  const clinics = useMemo(() => data ?? [], [data]);

  const cityOptions = useMemo(() => {
    const byKey = new Map();
    clinics.forEach((c) => {
      const key = cityKey(c);
      if (key && !byKey.has(key)) byKey.set(key, cityLabel(t, key));
    });
    return [...byKey.entries()]
      .map(([value, label]) => ({ value, label }))
      .sort((a, b) => a.label.localeCompare(b.label));
  }, [clinics, t]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return clinics.filter((c) => {
      if (city && cityKey(c) !== city) return false;
      if (!q) return true;
      const haystack = [
        c.name, c.nameAr, c.city, cityLabel(t, c.city),
        ...(c.specialisations ?? []).flatMap((s) => [s, specialtyName(s)]),
      ];
      return haystack.some((v) => typeof v === 'string' && v.toLowerCase().includes(q));
    });
  }, [clinics, search, city, t, specialtyName]);

  const hasFilters = !!(search || city);
  const selectedCityName = cityOptions.find((o) => o.value === city)?.label ?? city;
  const clearAll = () => updateParams({ search: '', city: '' });

  let results;
  if (isLoading) {
    results = (
      <Row gutter={[24, 24]}>
        {[0, 1, 2].map((i) => (
          <Col key={i} xs={24} md={12} xl={8}>
            <Card className="surface-card" variant="borderless">
              <Skeleton avatar active paragraph={{ rows: 4 }} />
            </Card>
          </Col>
        ))}
      </Row>
    );
  } else if (filtered.length === 0) {
    results = isError ? null : (
      <Card className="surface-card" variant="borderless">
        <Empty
          style={{ padding: '32px 0' }}
          description={
            <Flex vertical gap={4} align="center">
              <Typography.Title level={4} style={{ margin: 0 }}>{t('public.clinics.emptyTitle')}</Typography.Title>
              <Typography.Text type="secondary">
                {hasFilters ? t('public.clinics.emptyFiltered') : t('public.clinics.emptyText')}
              </Typography.Text>
            </Flex>
          }
        >
          {hasFilters && <Button type="primary" onClick={clearAll}>{t('public.clinics.clearFilters')}</Button>}
        </Empty>
      </Card>
    );
  } else {
    results = (
      <Row gutter={[24, 24]}>
        {filtered.map((clinic) => (
          <Col key={clinic.id} xs={24} md={12} xl={8}>
            <ClinicCard clinic={clinic} />
          </Col>
        ))}
      </Row>
    );
  }

  return (
    <div className="pub-page">
      <PageHero title={t('public.clinics.title')} subtitle={t('public.clinics.subtitle')} crumbs={[{ title: t('common.nav.clinics') }]}>
        <div className="pub-search pub-doctors-search">
          <Input
            variant="borderless"
            size="large"
            allowClear
            prefix={<SearchOutlined />}
            placeholder={t('public.clinics.searchPlaceholder')}
            aria-label={t('public.clinics.searchPlaceholder')}
            value={search}
            onChange={(e) => updateParams({ search: e.target.value })}
          />
        </div>
      </PageHero>

      <section className="pub-section pub-section--tight">
        <div className="site-container">
          <Flex justify="space-between" align="center" wrap gap={12} style={{ marginBottom: 16 }}>
            <Typography.Text className="pub-results-count">
              <Trans i18nKey="public.clinics.showing" count={filtered.length} components={{ b: <b /> }} />
            </Typography.Text>
            {cityOptions.length > 1 && (
              <Select
                value={city}
                onChange={(value) => updateParams({ city: value })}
                style={{ minWidth: 200 }}
                aria-label={t('public.clinics.cityLabel')}
                prefix={<EnvironmentOutlined />}
                options={[{ value: '', label: t('public.clinics.allCities') }, ...cityOptions]}
              />
            )}
          </Flex>

          {hasFilters && (
            <Flex gap={8} wrap style={{ marginBottom: 16 }}>
              {search && (
                <Tag closable onClose={() => updateParams({ search: '' })}>{t('public.clinics.searchTag', { value: search })}</Tag>
              )}
              {city && (
                <Tag closable color="blue" onClose={() => updateParams({ city: '' })}>{selectedCityName}</Tag>
              )}
            </Flex>
          )}

          {isError && (
            <Alert
              type="warning"
              showIcon
              style={{ marginBottom: 20 }}
              title={t('public.clinics.loadFailed')}
              action={
                <Button size="small" icon={<ReloadOutlined />} loading={isFetching} onClick={() => refetch()}>
                  {t('common.actions.retry')}
                </Button>
              }
            />
          )}

          {results}
        </div>
      </section>
    </div>
  );
}

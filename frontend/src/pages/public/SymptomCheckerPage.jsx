import { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Trans, useTranslation } from 'react-i18next';
import { Alert, App, Button, Card, Col, Empty, Flex, Input, Row, Skeleton, Spin, Steps, Tag, Typography } from 'antd';
import {
  AlertOutlined, ArrowLeftOutlined, ArrowRightOutlined, BulbOutlined, CheckOutlined, CloseOutlined, FileSearchOutlined,
  LoadingOutlined, ProfileOutlined, ReloadOutlined, RobotOutlined, SafetyOutlined, SearchOutlined, StopOutlined,
  TeamOutlined, ThunderboltOutlined, WarningOutlined,
} from '@ant-design/icons';
import { useLanguage } from '../../hooks/useLanguage';
import { getErrorMessage } from '../../services/api';
import { publicApi } from '../../services/public';
import PageHero from '../../components/public/PageHero';
import DoctorCard from '../../components/public/DoctorCard';
import { useSpecialties } from '../../hooks/useSpecialties';
import { specialtiesApi, specialtyKeys } from '../../services/specialties';
import { useDoctorsBySpecialty } from '../../components/public/usePublicDoctors';
import { useBookingGuard } from '../../components/public/useBookingGuard';
import '../../components/public/public.css';

const MAX_SYMPTOMS = 20; // backend limit
const COMMON_SYMPTOMS = [
  { key: 'fever', label: 'public.symptoms.common.fever' },
  { key: 'dryCough', label: 'public.symptoms.common.dryCough' },
  { key: 'fatigue', label: 'public.symptoms.common.fatigue' },
  { key: 'soreThroat', label: 'public.symptoms.common.soreThroat' },
  { key: 'musclePain', label: 'public.symptoms.common.musclePain' },
  { key: 'chestPressure', label: 'public.symptoms.common.chestPressure' },
  { key: 'breath', label: 'public.symptoms.common.breath' },
  { key: 'dizziness', label: 'public.symptoms.common.dizziness' },
  { key: 'chills', label: 'public.symptoms.common.chills' },
  { key: 'headache', label: 'public.symptoms.common.headache' },
  { key: 'nausea', label: 'public.symptoms.common.nausea' },
  { key: 'backPain', label: 'public.symptoms.common.backPain' },
  { key: 'jointPain', label: 'public.symptoms.common.jointPain' },
  { key: 'rash', label: 'public.symptoms.common.rash' },
];
const URGENCY = {
  Low: { color: 'green', label: 'public.symptoms.urgency.low' },
  Medium: { color: 'gold', label: 'public.symptoms.urgency.medium' },
  High: { color: 'orange', label: 'public.symptoms.urgency.high' },
  Emergency: { color: 'red', label: 'public.symptoms.urgency.emergency' },
};

// "fever" and "FEVER" become "Fever" so the same symptom can't be added twice.
const normalize = (text) => {
  const trimmed = text.trim();
  return trimmed ? trimmed.charAt(0).toUpperCase() + trimmed.slice(1).toLowerCase() : '';
};

class AnalysisError extends Error {}

function PrivacyNote() {
  const { t } = useTranslation();
  return (
    <Alert
      type="info"
      showIcon
      icon={<SafetyOutlined />}
      title={t('public.symptoms.privacyTitle')}
      description={t('public.symptoms.privacyText')}
    />
  );
}

export default function SymptomCheckerPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { message } = App.useApp();
  const { isRTL } = useLanguage();
  const ensurePatient = useBookingGuard();
  const inputRef = useRef(null);
  const specialties = useSpecialties();
  const queryClient = useQueryClient();

  const [inputValue, setInputValue] = useState('');
  const [symptoms, setSymptoms] = useState([]);
  const [inputError, setInputError] = useState('');

  const analysis = useMutation({
    mutationFn: async (list) => {
      const data = await publicApi.analyseSymptoms(list);
      if (!data?.success || !data.analysis) throw new AnalysisError(data?.message || '');
      const result = { ...data.analysis };
      // The API answers with a speciality from the admins' list; guard against anything else.
      const known = await queryClient
        .ensureQueryData({ queryKey: specialtyKeys.list(), queryFn: specialtiesApi.list })
        .then((res) => (res?.specialties ?? []).map((s) => s.name))
        .catch(() => null);
      if (known?.length && !known.includes(result.specialisation)) result.specialisation = 'General Practice';
      return result;
    },
  });
  const result = analysis.data;
  const step = analysis.isPending ? 2 : result ? 3 : 1;
  const specialisation = result?.specialisation;
  const doctorsQuery = useDoctorsBySpecialty(specialisation);
  const doctors = doctorsQuery.data ?? [];

  const analysisError = analysis.isError
    ? analysis.error instanceof AnalysisError
      ? analysis.error.message || t('public.symptoms.failed')
      : getErrorMessage(analysis.error, t('public.symptoms.failed'))
    : '';

  const addSymptoms = (text) => {
    const parts = text.split(/[,،\n]/).map(normalize).filter(Boolean);
    if (!parts.length) {
      setInputValue('');
      return;
    }
    setSymptoms((prev) => {
      const next = [...prev];
      parts.forEach((part) => {
        if (next.length >= MAX_SYMPTOMS) return;
        if (!next.some((s) => s.toLowerCase() === part.toLowerCase())) next.push(part);
      });
      return next;
    });
    if (symptoms.length + parts.length > MAX_SYMPTOMS) message.warning(t('public.symptoms.max', { count: MAX_SYMPTOMS }));
    setInputValue('');
    setInputError('');
  };

  const removeSymptom = (symptom) => setSymptoms((prev) => prev.filter((s) => s !== symptom));

  const handleKeyDown = (e) => {
    if (e.nativeEvent?.isComposing) return;
    if (e.key === 'Enter' || e.key === ',' || e.key === '،') {
      e.preventDefault();
      addSymptoms(inputValue);
      return;
    }
    if (e.key === 'Backspace' && !inputValue && symptoms.length > 0) {
      setSymptoms((prev) => prev.slice(0, -1));
    }
  };

  const analyse = () => {
    if (symptoms.length === 0) {
      setInputError(t('public.symptoms.atLeastOne'));
      return;
    }
    setInputError('');
    analysis.mutate(symptoms);
  };

  const startOver = () => analysis.reset();

  const handleBook = (doc) => {
    if (ensurePatient(`/doctors/${doc.id}`)) navigate(`/doctors/${doc.id}`);
  };

  const BackIcon = isRTL ? ArrowRightOutlined : ArrowLeftOutlined;
  const ForwardIcon = isRTL ? ArrowLeftOutlined : ArrowRightOutlined;
  const added = symptoms.map((s) => s.toLowerCase());
  const suggestions = COMMON_SYMPTOMS.map((s) => ({ ...s, text: t(s.label) })).filter(
    (s) => !added.includes(normalize(s.text).toLowerCase())
  );
  const urgency = result ? URGENCY[result.urgency] : null;
  const specName = specialisation ? specialties.label(specialisation) : '';

  return (
    <div className="pub-page">
      <PageHero
        title={t('public.symptoms.title')}
        subtitle={t('public.symptoms.subtitle')}
        crumbs={[{ title: t('common.nav.symptomChecker') }]}
      />

      <section className="pub-section pub-section--tight">
        <div className="site-container" style={{ maxWidth: step === 3 ? 1140 : 860 }}>
          <Card className="surface-card" variant="borderless" style={{ marginBottom: 24 }}>
            <Steps
              current={step - 1}
              titlePlacement="vertical"
              responsive={false}
              size="small"
              items={[
                { title: t('public.symptoms.steps.describe'), icon: <SearchOutlined /> },
                {
                  title: t('public.symptoms.steps.analysis'),
                  icon: step === 2 ? <LoadingOutlined /> : <RobotOutlined />,
                },
                { title: t('public.symptoms.steps.results'), icon: <TeamOutlined /> },
              ]}
            />
          </Card>

          {/* Step 1: describe symptoms */}
          {step === 1 && (
            <Flex vertical gap={20}>
              <div style={{ textAlign: 'center' }}>
                <Typography.Title level={2} style={{ marginBottom: 6 }}>{t('public.symptoms.heading')}</Typography.Title>
                <Typography.Text type="secondary" style={{ fontSize: 15 }}>{t('public.symptoms.intro')}</Typography.Text>
              </div>

              <Card className="surface-card" variant="borderless">
                <Typography.Title level={5} style={{ marginTop: 0, marginBottom: 2 }}>{t('public.symptoms.descriptionTitle')}</Typography.Title>
                <Typography.Paragraph type="secondary" style={{ fontSize: 13 }}>{t('public.symptoms.descriptionHint')}</Typography.Paragraph>

                <div className="pub-symptom-box" onClick={() => inputRef.current?.focus()}>
                  {symptoms.length > 0 && (
                    <Flex gap={8} wrap style={{ marginBottom: 8 }}>
                      {symptoms.map((symptom) => (
                        <span key={symptom} className="pub-symptom-tag">
                          {symptom}
                          <button
                            type="button"
                            aria-label={t('public.symptoms.remove', { symptom })}
                            onClick={(e) => { e.stopPropagation(); removeSymptom(symptom); }}
                          >
                            <CloseOutlined />
                          </button>
                        </span>
                      ))}
                    </Flex>
                  )}
                  <Flex gap={8} align="flex-end">
                    <Input.TextArea
                      ref={inputRef}
                      variant="borderless"
                      autoSize={{ minRows: 1, maxRows: 4 }}
                      maxLength={120}
                      value={inputValue}
                      onChange={(e) => setInputValue(e.target.value)}
                      onKeyDown={handleKeyDown}
                      placeholder={symptoms.length === 0 ? t('public.symptoms.placeholder') : t('public.symptoms.placeholderMore')}
                      aria-label={t('public.symptoms.descriptionTitle')}
                    />
                    <Button disabled={!inputValue.trim()} onClick={(e) => { e.stopPropagation(); addSymptoms(inputValue); }}>
                      {t('common.actions.add')}
                    </Button>
                  </Flex>
                </div>

                <Flex justify="space-between" wrap gap={8} style={{ margin: '10px 0 18px' }}>
                  <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                    <Trans
                      i18nKey="public.symptoms.keysHint"
                      components={{ enter: <kbd className="pub-kbd" />, comma: <kbd className="pub-kbd" /> }}
                    />
                  </Typography.Text>
                  <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                    {t('public.symptoms.counter', { count: symptoms.length, max: MAX_SYMPTOMS })}
                  </Typography.Text>
                </Flex>

                {suggestions.length > 0 && (
                  <>
                    <Typography.Text strong style={{ display: 'block', marginBottom: 10, fontSize: 13 }}>
                      <BulbOutlined style={{ color: '#f59e0b' }} /> {t('public.symptoms.suggestions')}
                    </Typography.Text>
                    <Flex gap={8} wrap style={{ marginBottom: 20 }}>
                      {suggestions.map((s) => (
                        <Button key={s.key} size="small" shape="round" type="dashed" onClick={() => addSymptoms(s.text)}>
                          {`+ ${s.text}`}
                        </Button>
                      ))}
                    </Flex>
                  </>
                )}

                <Typography.Text type="secondary" style={{ display: 'block', fontSize: 12, marginBottom: 14 }}>
                  <ThunderboltOutlined /> {t('public.symptoms.timeHint')}
                </Typography.Text>

                {(inputError || analysisError) && (
                  <Alert type="error" showIcon title={inputError || analysisError} style={{ marginBottom: 14 }} />
                )}

                <Button type="primary" size="large" block icon={<RobotOutlined />} disabled={symptoms.length === 0} onClick={analyse}>
                  {t('public.symptoms.submit')}
                </Button>
              </Card>

              <PrivacyNote />
            </Flex>
          )}

          {/* Step 2: waiting for the AI */}
          {step === 2 && (
            <Flex vertical gap={20}>
              <Card className="surface-card" variant="borderless">
                <div className="pub-analysing">
                  <div className="pub-analysing__icon"><RobotOutlined /></div>
                  <Spin size="large" />
                  <Typography.Title level={3} style={{ color: 'var(--app-primary)', margin: '16px 0 6px' }}>
                    {t('public.symptoms.wait')}
                  </Typography.Title>
                  <Typography.Text type="secondary">{t('public.symptoms.timeHint')}</Typography.Text>
                </div>
              </Card>
              <PrivacyNote />
              <Flex justify="center">
                <Button type="link" icon={<BackIcon />} disabled={analysis.isPending} onClick={startOver}>
                  {t('public.symptoms.adjust')}
                </Button>
              </Flex>
            </Flex>
          )}

          {/* Step 3: results */}
          {step === 3 && result && (
            <Flex vertical gap={24}>
              <div className="gradient-banner">
                <Flex gap={8} wrap align="center" style={{ marginBottom: 12, position: 'relative', zIndex: 1 }}>
                  <Tag variant="filled" style={{ marginInlineEnd: 0, background: '#fff', color: 'var(--app-primary)', fontWeight: 600 }}>
                    <RobotOutlined /> {t('public.symptoms.recommendation')}
                  </Tag>
                  {result.confidence && (
                    <Tag variant="filled" style={{ marginInlineEnd: 0, background: 'rgba(255,255,255,0.18)', color: '#fff' }}>
                      {t('public.symptoms.confidence', { confidence: result.confidence })}
                    </Tag>
                  )}
                  {(urgency || result.urgency) && (
                    <Tag color={urgency?.color} variant="solid" style={{ marginInlineEnd: 0 }}>
                      <AlertOutlined /> {urgency ? t(urgency.label) : result.urgency}
                    </Tag>
                  )}
                </Flex>
                <Typography.Title level={3} style={{ margin: '0 0 6px', position: 'relative', zIndex: 1 }}>
                  <Trans i18nKey="public.symptoms.recommend" values={{ specialty: specName }} components={{ b: <b /> }} />
                </Typography.Title>
                <Typography.Paragraph type="secondary" style={{ position: 'relative', zIndex: 1 }}>
                  {t('public.symptoms.recommendText', { specialty: specName })}
                </Typography.Paragraph>
                <Flex gap={10} wrap style={{ position: 'relative', zIndex: 1 }}>
                  <Button shape="round" className="pub-btn-light" icon={<BackIcon />} onClick={startOver}>
                    {t('public.symptoms.adjust')}
                  </Button>
                  <Button shape="round" className="pub-btn-ghost-light" onClick={() => navigate('/doctors')}>
                    {t('public.symptoms.browseAll')} <ForwardIcon />
                  </Button>
                </Flex>
              </div>

              {result.urgency === 'Emergency' && (
                <Alert type="error" showIcon icon={<WarningOutlined />} title={t('public.symptoms.emergencyTitle')} description={t('public.symptoms.emergencyText')} />
              )}

              <Row gutter={[16, 16]}>
                <Col xs={24} md={8}>
                  <Card className="surface-card" variant="borderless" style={{ height: '100%' }}>
                    <Typography.Title level={5} style={{ marginTop: 0 }}><FileSearchOutlined /> {t('public.symptoms.conditions')}</Typography.Title>
                    {result.possibleConditions?.length ? (
                      <ul className="pub-result-list">
                        {result.possibleConditions.map((c, i) => <li key={`${c}-${i}`}>{c}</li>)}
                      </ul>
                    ) : (
                      <Typography.Text type="secondary">—</Typography.Text>
                    )}
                  </Card>
                </Col>
                <Col xs={24} md={8}>
                  <Card className="surface-card" variant="borderless" style={{ height: '100%' }}>
                    <Typography.Title level={5} style={{ marginTop: 0 }}><ProfileOutlined /> {t('public.symptoms.expect')}</Typography.Title>
                    <Typography.Paragraph style={{ margin: 0, lineHeight: 1.7 }}>{result.whatToExpect || '—'}</Typography.Paragraph>
                  </Card>
                </Col>
                <Col xs={24} md={8}>
                  <Card className="surface-card" variant="borderless" style={{ height: '100%' }}>
                    <Typography.Title level={5} style={{ marginTop: 0 }}><CheckOutlined style={{ color: '#16a34a' }} /> {t('public.symptoms.dos')}</Typography.Title>
                    <ul className="pub-check-list pub-check-list--do" style={{ marginBottom: 14 }}>
                      {(result.dos ?? []).map((d, i) => <li key={`${d}-${i}`}><CheckOutlined /> <span>{d}</span></li>)}
                    </ul>
                    <Typography.Title level={5}><StopOutlined style={{ color: '#dc2626' }} /> {t('public.symptoms.donts')}</Typography.Title>
                    <ul className="pub-check-list pub-check-list--dont">
                      {(result.donts ?? []).map((d, i) => <li key={`${d}-${i}`}><CloseOutlined /> <span>{d}</span></li>)}
                    </ul>
                  </Card>
                </Col>
              </Row>

              <div>
                <Flex align="center" gap={10} wrap>
                  <Typography.Title level={4} style={{ margin: 0 }}>{t('public.symptoms.specialists')}</Typography.Title>
                  {!doctorsQuery.isLoading && <Tag style={{ marginInlineEnd: 0 }}>{t('public.symptoms.found', { count: doctors.length })}</Tag>}
                </Flex>
                <Typography.Paragraph type="secondary" style={{ margin: '4px 0 16px' }}>
                  {t('public.symptoms.specialistsText', { specialty: specName })}
                </Typography.Paragraph>

                {doctorsQuery.isLoading ? (
                  <Row gutter={[16, 16]} role="status" aria-busy="true" aria-label={t('public.doctorsSection.loading')}>
                    {[0, 1, 2].map((i) => (
                      <Col key={i} xs={24} sm={12} lg={8}>
                        <Card className="surface-card" variant="borderless"><Skeleton active paragraph={{ rows: 4 }} /></Card>
                      </Col>
                    ))}
                  </Row>
                ) : doctorsQuery.isError ? (
                  <Alert
                    type="warning"
                    showIcon
                    title={t('public.doctors.loadFailed')}
                    action={<Button size="small" icon={<ReloadOutlined />} onClick={() => doctorsQuery.refetch()}>{t('common.actions.retry')}</Button>}
                  />
                ) : doctors.length === 0 ? (
                  <Card className="surface-card" variant="borderless">
                    <Empty
                      description={
                        <Flex vertical gap={4} align="center">
                          <Typography.Title level={5} style={{ margin: 0 }}>{t('public.symptoms.noSpecialists')}</Typography.Title>
                          <Typography.Text type="secondary">{t('public.symptoms.noSpecialistsText', { specialty: specName })}</Typography.Text>
                        </Flex>
                      }
                    >
                      <Button type="primary" shape="round" onClick={() => navigate('/doctors')}>{t('public.symptoms.browseAll')}</Button>
                    </Empty>
                  </Card>
                ) : (
                  <Row gutter={[16, 16]}>
                    {doctors.map((doc) => (
                      <Col key={doc.id} xs={24} sm={12} lg={8}>
                        <DoctorCard doctor={doc} onBook={handleBook} bookLabel={t('public.symptoms.book')} />
                      </Col>
                    ))}
                  </Row>
                )}
              </div>

              <Card className="surface-card" variant="borderless" style={{ textAlign: 'center' }}>
                <span className="pub-icon-box" style={{ marginBottom: 12 }}><SearchOutlined /></span>
                <Typography.Title level={5} style={{ marginTop: 0 }}>{t('public.symptoms.notWhatTitle')}</Typography.Title>
                <Typography.Paragraph type="secondary">{t('public.symptoms.notWhatText')}</Typography.Paragraph>
                <Flex gap={10} justify="center" wrap>
                  <Button shape="round" onClick={() => navigate('/doctors')}>{t('public.symptoms.browseAll')}</Button>
                  <Button shape="round" type="primary" ghost icon={<SearchOutlined />} onClick={startOver}>
                    {t('public.symptoms.searchAgain')}
                  </Button>
                </Flex>
              </Card>

              <Alert type="warning" showIcon title={t('public.symptoms.disclaimerTitle')} description={t('public.symptoms.disclaimer')} />
            </Flex>
          )}
        </div>
      </section>
    </div>
  );
}

import {
  AlertOctagon,
  AlertTriangle,
  ArrowRight,
  Camera,
  CheckCircle2,
  Cpu,
  Database,
  FileDown,
  FlaskConical,
  GitCompare,
  Globe,
  History,
  Languages,
  Layers,
  Lock,
  ScanLine,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Utensils,
} from 'lucide-react';
import { motion } from 'motion/react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { HeroPhoneMockup } from '../components/HeroPhoneMockup';
import { ProductImage } from '../components/ProductImage';
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
  Badge,
  Card,
  CountUpNumber,
  FadeUp,
  Progress,
  StaggerContainer,
  StaggerItem,
} from '../components/ui';
import {
  COSMETIC_DEMO_PRODUCTS,
  SUPPLEMENT_DEMO_PRODUCTS,
} from '../data/categoryMockProducts';
import { MOCK_PRODUCTS } from '../data/mockProducts';
import { ProductAnalysis, ProductCategory } from '../types/ingredient';
import { scoreProductByCategory } from '../utils/categoryScoring';

const DEMO_PRODUCTS_BY_CATEGORY: Record<ProductCategory, ProductAnalysis[]> = {
  food: MOCK_PRODUCTS.slice(0, 2),
  cosmetics: COSMETIC_DEMO_PRODUCTS.slice(0, 2),
  supplements: SUPPLEMENT_DEMO_PRODUCTS.slice(0, 2),
};

export function LandingPage() {
  const { t } = useTranslation();
  const faqItems = t('faq.items', { returnObjects: true }) as Array<{ q: string; a: string }>;
  const scanSteps = t('landing.features.scanSteps', {
    returnObjects: true,
    defaultValue: ['Camera OCR', 'Upload Label', 'Food Barcode 890*'],
  }) as string[];

  const [demoCategory, setDemoCategory] = useState<ProductCategory>('food');
  const categoryDemos = DEMO_PRODUCTS_BY_CATEGORY[demoCategory];
  const [selectedDemoId, setSelectedDemoId] = useState<string>(categoryDemos[0]?.id || '');

  const activeDemo =
    categoryDemos.find((p) => p.id === selectedDemoId) ?? categoryDemos[0];

  const handleSwitchDemoCategory = (cat: ProductCategory) => {
    setDemoCategory(cat);
    const nextFirst = DEMO_PRODUCTS_BY_CATEGORY[cat][0];
    if (nextFirst) setSelectedDemoId(nextFirst.id);
  };

  const activeScore = scoreProductByCategory(activeDemo, {
    goal: 'balanced',
    skinType: demoCategory === 'cosmetics' ? 'sensitive' : undefined,
    cosmeticAllergies:
      demoCategory === 'cosmetics' ? ['fragrance', 'sulfates'] : undefined,
  });

  const demoSafeCount = activeDemo.ingredients.filter((i) => i.safetyLevel === 'safe').length;
  const demoCautionCount = activeDemo.ingredients.filter((i) => i.safetyLevel === 'caution').length;
  const demoHarmfulCount = activeDemo.ingredients.filter((i) => i.safetyLevel === 'harmful').length;
  const demoUncertainCount = activeDemo.ingredients.filter((i) => i.safetyLevel === 'unverified').length;

  const getDemoBrandLabel = (product: ProductAnalysis) =>
    product.brand.replace(/\s*\(?Demo\)?$/i, '').trim();

  const categoryCards: Array<{
    key: ProductCategory;
    icon: typeof Utensils;
    tint: string;
    title: string;
    desc: string;
    tags: string[];
    cta: string;
  }> = [
    {
      key: 'food',
      icon: Utensils,
      tint: 'bg-[#E6F4EA] text-[#137333] border border-[#CEEAD6] dark:bg-safe-soft dark:text-safe-foreground dark:border-safe/30',
      title: t('landing.categoryCards.foodTitle', 'Food'),
      desc: t('landing.categoryCards.foodDesc'),
      tags: [
        t('landing.categoryCards.foodTag1', 'FSSAI INS (Food only)'),
        t('landing.categoryCards.foodTag2', 'Nutrition & allergens'),
      ],
      cta: t('landing.categoryCards.foodCta', 'Scan Food'),
    },
    {
      key: 'cosmetics',
      icon: Sparkles,
      tint: 'bg-[#FCE8E6] text-[#C5221F] border border-[#FAD2CF] dark:bg-harmful-soft dark:text-harmful-foreground dark:border-harmful/30',
      title: t('landing.categoryCards.cosmeticsTitle', 'Cosmetics'),
      desc: t('landing.categoryCards.cosmeticsDesc'),
      tags: [
        t('landing.categoryCards.cosmeticsTag1', 'Parabens, sulfates, scent'),
        t('landing.categoryCards.cosmeticsTag2', 'Skin type & sensitivities'),
      ],
      cta: t('landing.categoryCards.cosmeticsCta', 'Scan Cosmetics'),
    },
    {
      key: 'supplements',
      icon: FlaskConical,
      tint: 'bg-[#FEF7E0] text-[#B06000] border border-[#FEEFC3] dark:bg-caution-soft dark:text-caution-foreground dark:border-caution/30',
      title: t('landing.categoryCards.supplementsTitle', 'Supplements'),
      desc: t('landing.categoryCards.supplementsDesc'),
      tags: [
        t('landing.categoryCards.supplementsTag1', 'Caffeine & added sugar'),
        t('landing.categoryCards.supplementsTag2', 'Sweeteners per serving'),
      ],
      cta: t('landing.categoryCards.supplementsCta', 'Scan Supplements'),
    },
  ];

  const featureCards = [
    {
      icon: ScanLine,
      tint: 'bg-[#E6F2F1] text-[#1F6E68] border border-[#C5DFDC] dark:bg-[#17302E] dark:text-[#7CD0C8] dark:border-[#2E5D58]',
      title: t('landing.features.scanTitle'),
      desc: t('landing.features.scanDesc'),
      span: 'md:col-span-2',
      visual: (
        <div className="mt-6 grid grid-cols-3 gap-3">
          {scanSteps.slice(0, 3).map((step, i) => (
            <div
              key={step}
              className="rounded-xl border border-[#E5D9CC]/70 bg-[#F9F7F5] px-3.5 py-3 text-xs font-medium text-foreground dark:border-border dark:bg-secondary"
            >
              <span className="font-mono text-[10px] font-bold text-[#1F6E68] dark:text-[#7CD0C8]">0{i + 1}</span>
              <p className="mt-0.5 truncate">{step}</p>
            </div>
          ))}
        </div>
      ),
    },
    {
      icon: Database,
      tint: 'bg-[#E6F4EA] text-[#137333] border border-[#CEEAD6] dark:bg-safe-soft dark:text-safe-foreground dark:border-safe/30',
      title: t('landing.features.fssaiTitle'),
      desc: t('landing.features.fssaiDesc'),
      span: '',
      visual: (
        <div className="mt-6 flex flex-wrap gap-2">
          <Badge tone="safe">Food: 202 INS</Badge>
          <Badge tone="neutral">Cosmetics: 150 draft</Badge>
          <Badge tone="neutral">Supplements: 150 draft</Badge>
        </div>
      ),
    },
    {
      icon: AlertOctagon,
      tint: 'bg-[#FCE8E6] text-[#C5221F] border border-[#FAD2CF] dark:bg-harmful-soft dark:text-harmful-foreground dark:border-harmful/30',
      title: t('landing.features.allergyTitle'),
      desc: t('landing.features.allergyDesc'),
      span: '',
      visual: (
        <div className="mt-6 rounded-xl border border-[#FAD2CF] bg-[#FCE8E6] px-3.5 py-3 text-xs font-medium text-[#C5221F] dark:border-harmful/30 dark:bg-harmful-soft dark:text-harmful-foreground">
          {t('landing.features.allergyNote')}
        </div>
      ),
    },
    {
      icon: GitCompare,
      tint: 'bg-[#E6F2F1] text-[#1F6E68] border border-[#C5DFDC] dark:bg-[#17302E] dark:text-[#7CD0C8] dark:border-[#2E5D58]',
      title: t('landing.features.compareTitle'),
      desc: t('landing.features.compareDesc'),
      span: 'md:col-span-2',
      visual: (
        <div className="mt-6 space-y-3">
          <div className="space-y-1.5">
            <div className="flex justify-between gap-2 text-xs font-medium text-muted-foreground">
              <span className="truncate">{t('landing.features.compareRow1Label')}</span>
              <span className="shrink-0 font-mono font-bold text-[#137333] tabular-nums dark:text-safe">12 g</span>
            </div>
            <Progress value={24} indicatorClassName="bg-[#137333] dark:bg-safe" className="h-2" />
          </div>
          <div className="space-y-1.5">
            <div className="flex justify-between gap-2 text-xs font-medium text-muted-foreground">
              <span className="truncate">{t('landing.features.compareRow2Label')}</span>
              <span className="shrink-0 font-mono font-bold text-[#C5221F] tabular-nums dark:text-harmful">890 mg</span>
            </div>
            <Progress value={68} indicatorClassName="bg-[#C5221F] dark:bg-harmful" className="h-2" />
          </div>
          <div className="flex flex-wrap gap-2 pt-1 text-[11px] font-medium text-[#3C4043] dark:text-muted-foreground">
            <span className="rounded-full border border-[#DADCE0] bg-[#F1F3F4] px-3 py-1 dark:border-border dark:bg-secondary">
              {t('landing.features.compareRow1Sub')}
            </span>
            <span className="rounded-full border border-[#DADCE0] bg-[#F1F3F4] px-3 py-1 dark:border-border dark:bg-secondary">
              {t('landing.features.compareRow2Sub')}
            </span>
          </div>
        </div>
      ),
    },
    {
      icon: Languages,
      tint: 'bg-[#FEF7E0] text-[#B06000] border border-[#FEEFC3] dark:bg-caution-soft dark:text-caution-foreground dark:border-caution/30',
      title: t('landing.features.langTitle', 'English, Hindi & Marathi'),
      desc: t('landing.features.langDesc'),
      span: '',
      visual: (
        <div className="mt-6 flex items-center gap-2 text-xs font-semibold text-[#3C4043] dark:text-foreground">
          <span className="rounded-full border border-[#DADCE0] bg-[#F1F3F4] px-3 py-1.5 dark:border-border dark:bg-secondary">EN</span>
          <span className="rounded-full border border-[#DADCE0] bg-[#F1F3F4] px-3 py-1.5 dark:border-border dark:bg-secondary">हिन्दी</span>
          <span className="rounded-full border border-[#DADCE0] bg-[#F1F3F4] px-3 py-1.5 dark:border-border dark:bg-secondary">मराठी</span>
        </div>
      ),
    },
    {
      icon: FileDown,
      tint: 'bg-[#E6F2F1] text-[#1F6E68] border border-[#C5DFDC] dark:bg-[#17302E] dark:text-[#7CD0C8] dark:border-[#2E5D58]',
      title: t('landing.features.pdfTitle', 'Multi-Category PDF Reports'),
      desc: t('landing.features.pdfDesc'),
      span: 'md:col-span-2',
      visual: (
        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E5D9CC]/70 bg-[#F9F7F5] px-4 py-3 text-xs dark:border-border dark:bg-secondary">
          <span className="font-semibold text-foreground">
            {t('landing.features.pdfFile', 'LabelSense_Product_Report.pdf')}
          </span>
          <span className="text-muted-foreground">
            {t('landing.features.pdfBadge', 'Food · Cosmetics · Supplements')}
          </span>
        </div>
      ),
    },
  ];

  const howSteps = [
    { key: 'step1', icon: Camera, num: '01' },
    { key: 'step2', icon: Cpu, num: '02' },
    { key: 'step3', icon: ShieldCheck, num: '03' },
  ] as const;

  const trustItems = [
    { icon: Layers, label: t('landing.trustStrip.categories', '3 product categories') },
    { icon: History, label: t('landing.trustStrip.localHistory', 'Local scan history') },
    { icon: Globe, label: t('landing.trustStrip.languages', '3 languages') },
    { icon: CheckCircle2, label: t('landing.trustStrip.free', 'Free') },
  ];

  return (
    <div className="overflow-x-clip">
      {/* 1. Hero with dotted grid, blurred radial glow blobs, gradient keyword & tilted browser mockup */}
      <section className="relative dotted-grid-bg border-b border-border pb-14 pt-12 sm:pb-20 sm:pt-16 lg:pb-24 lg:pt-20">
        <div
          aria-hidden="true"
          className="radial-glow-emerald pointer-events-none absolute -left-24 top-0 h-[420px] w-[420px] rounded-full blur-3xl"
        />
        <div
          aria-hidden="true"
          className="radial-glow-teal pointer-events-none absolute -right-20 top-10 h-[380px] w-[380px] rounded-full blur-3xl"
        />

        <div className="relative mx-auto max-w-[1200px] px-4 sm:px-6">
          <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-12 lg:gap-12">
            <div className="lg:col-span-6">
              <motion.div
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.35 }}
              >
                <Badge tone="emerald" className="px-3.5 py-1 text-xs">
                  {t('landing.heroKicker')}
                </Badge>
              </motion.div>

              <motion.h1
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.45, delay: 0.05, ease: [0.16, 1, 0.3, 1] }}
                className="mt-5 font-display text-[38px] font-extrabold leading-[1.06] tracking-[-0.035em] text-foreground sm:text-[52px] lg:text-[64px]"
              >
                {t('landing.heroTitlePrefix', "Know what's")}{' '}
                <span className="gradient-text-brand">
                  {t('landing.heroTitleHighlight', 'really inside')}
                </span>{' '}
                {t('landing.heroTitleSuffix', 'your products.')}
              </motion.h1>

              <motion.p
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.45, delay: 0.1, ease: [0.16, 1, 0.3, 1] }}
                className="mt-5 max-w-xl text-base leading-relaxed text-muted-foreground sm:text-lg"
              >
                {t('landing.heroSubtitle')}
              </motion.p>

              <motion.div
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.45, delay: 0.16, ease: [0.16, 1, 0.3, 1] }}
                className="mt-8 flex flex-wrap items-center gap-3.5"
              >
                <Link
                  to="/scan"
                  className="bg-gradient-brand inline-flex h-12 shrink-0 items-center gap-2 whitespace-nowrap rounded-xl px-7 text-sm font-bold text-white shadow-[0_8px_22px_-4px_rgba(217,101,72,0.48)] transition-all hover:shadow-[0_12px_28px_-4px_rgba(196,83,55,0.52)] active:scale-[0.97]"
                >
                  <span>{t('landing.primaryCta', 'Scan a product')}</span>
                  <ArrowRight className="h-4 w-4" strokeWidth={2.2} aria-hidden="true" />
                </Link>
                <a
                  href="#interactive-demo"
                  className="inline-flex h-12 shrink-0 items-center gap-2 whitespace-nowrap rounded-xl border border-[#1F6E68]/35 bg-card px-7 text-sm font-bold text-[#1F6E68] card-soft-shadow transition-all hover:-translate-y-0.5 hover:border-[#1F6E68]/65 hover:bg-[#E6F2F1] active:scale-[0.97] dark:border-[#7CD0C8]/35 dark:text-[#7CD0C8] dark:hover:bg-[#17302E]"
                >
                  <span>{t('landing.secondaryCta', 'Try demo')}</span>
                </a>
              </motion.div>
            </div>

            <div className="lg:col-span-6">
              <HeroPhoneMockup />
            </div>
          </div>

          {/* 2. Honest Trust Strip */}
          <div className="mt-16 grid grid-cols-2 gap-3 rounded-2xl border border-[#E5D9CC] bg-card p-4 card-soft-shadow sm:grid-cols-4 sm:gap-4 sm:p-5 lg:mt-20 dark:border-border">
            {trustItems.map(({ icon: Icon, label }) => (
              <div
                key={label}
                className="flex items-center justify-center gap-2.5 rounded-xl bg-[#F9F7F5] px-3 py-2.5 text-xs font-semibold text-foreground sm:text-sm dark:bg-secondary"
              >
                <Icon className="h-4 w-4 shrink-0 text-[#1F6E68] dark:text-[#7CD0C8]" strokeWidth={2} aria-hidden="true" />
                <span className="truncate">{label}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 3. Three Category Cards (Food, Cosmetics, Supplements) */}
      <section
        aria-labelledby="categories-heading"
        className="mx-auto max-w-[1200px] px-4 py-14 sm:px-6 lg:py-20"
      >
        <FadeUp className="max-w-2xl">
          <p className="text-xs font-bold text-[#1F6E68] dark:text-[#7CD0C8]">
            {t('landing.categoriesKicker', 'Choose a category')}
          </p>
          <h2
            id="categories-heading"
            className="mt-2 font-display text-[30px] font-extrabold leading-tight tracking-[-0.03em] text-foreground sm:text-[40px]"
          >
            {t('landing.categoriesTitle', 'Analyze any everyday label')}
          </h2>
          <p className="mt-3 text-base leading-relaxed text-muted-foreground">
            {t('landing.categoriesSubtitle')}
          </p>
        </FadeUp>

        <StaggerContainer className="mt-10 grid grid-cols-1 gap-5 md:grid-cols-3">
          {categoryCards.map(({ key, icon: Icon, tint, title, desc, tags, cta }) => (
            <StaggerItem key={key}>
              <Link
                to={`/scan?category=${key}`}
                data-testid={`home-category-card-${key}`}
                className="group block h-full rounded-[24px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              >
                <Card
                  interactive
                  className="flex h-full flex-col justify-between p-7 transition-colors group-hover:border-[#1F6E68]/45"
                >
                  <div>
                    <div className={`flex h-12 w-12 items-center justify-center rounded-[16px] ${tint}`}>
                      <Icon className="h-6 w-6" strokeWidth={1.9} aria-hidden="true" />
                    </div>
                    <h3 className="mt-5 font-display text-2xl font-bold tracking-tight text-foreground">
                      {title}
                    </h3>
                    <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                      {desc}
                    </p>
                    <div className="mt-4 flex flex-wrap gap-1.5">
                      {tags.map((tag) => (
                        <Badge key={tag} tone="neutral" className="text-[11px]">
                          {tag}
                        </Badge>
                      ))}
                    </div>
                  </div>
                  <div className="mt-6 flex items-center gap-1.5 border-t border-border pt-4 text-sm font-bold text-[#1F6E68] dark:text-[#7CD0C8]">
                    <span>{cta}</span>
                    <ArrowRight
                      className="h-4 w-4 transition-transform group-hover:translate-x-1"
                      strokeWidth={2}
                      aria-hidden="true"
                    />
                  </div>
                </Card>
              </Link>
            </StaggerItem>
          ))}
        </StaggerContainer>
      </section>

      {/* 4. Bento Grid of 6 Feature Cards */}
      <section className="mx-auto max-w-[1200px] border-t border-border px-4 py-14 sm:px-6 lg:py-24">
        <FadeUp className="max-w-2xl">
          <p className="text-xs font-bold text-[#1F6E68] dark:text-[#7CD0C8]">
            {t('landing.featuresKicker', 'Capabilities')}
          </p>
          <h2 className="mt-2 font-display text-[30px] font-extrabold leading-tight tracking-[-0.03em] text-foreground sm:text-[40px]">
            {t('landing.featuresTitle')}
          </h2>
          <p className="mt-3 text-base leading-relaxed text-muted-foreground">
            {t('landing.featuresSubtitle')}
          </p>
        </FadeUp>

        <StaggerContainer className="mt-10 grid grid-cols-1 gap-5 md:grid-cols-3">
          {featureCards.map((item) => {
            const Icon = item.icon;
            return (
              <StaggerItem key={item.title} className={item.span}>
                <Card interactive className="flex h-full flex-col justify-between p-7">
                  <div>
                    <div
                      className={`flex h-11 w-11 items-center justify-center rounded-[14px] ${item.tint}`}
                    >
                      <Icon className="h-5 w-5" strokeWidth={1.9} aria-hidden="true" />
                    </div>
                    <h3 className="mt-5 font-display text-xl font-bold tracking-tight text-foreground">
                      {item.title}
                    </h3>
                    <p className="mt-2 max-w-xl text-sm leading-relaxed text-muted-foreground">
                      {item.desc}
                    </p>
                  </div>
                  {item.visual}
                </Card>
              </StaggerItem>
            );
          })}
        </StaggerContainer>
      </section>

      {/* 5. How It Works: 3 numbered steps with connecting line */}
      <section className="border-y border-border bg-secondary/45 py-16 lg:py-24">
        <div className="mx-auto max-w-[1200px] px-4 sm:px-6">
          <FadeUp className="mx-auto max-w-2xl text-center">
            <p className="text-xs font-bold text-[#1F6E68] dark:text-[#7CD0C8]">
              {t('landing.howKicker', 'Simple workflow')}
            </p>
            <h2 className="mt-2 font-display text-[30px] font-extrabold tracking-[-0.03em] text-foreground sm:text-[40px]">
              {t('landing.howTitle')}
            </h2>
          </FadeUp>

          <div className="relative mt-12 grid grid-cols-1 gap-6 md:grid-cols-3">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute left-[16%] right-[16%] top-12 hidden border-t-2 border-dashed border-[#1F6E68]/30 md:block"
            />
            {howSteps.map(({ key, icon: Icon, num }, idx) => (
              <FadeUp key={key} delay={idx * 0.08} className="relative">
                <Card interactive className="relative flex h-full flex-col items-center p-8 text-center">
                  <div className="relative z-10 flex h-14 w-14 items-center justify-center rounded-2xl bg-[#1F6E68] text-white shadow-[0_10px_22px_-4px_rgba(31,110,104,0.38)]">
                    <Icon className="h-6 w-6" strokeWidth={1.9} aria-hidden="true" />
                  </div>
                  <span className="mt-4 font-mono text-xs font-bold text-[#1F6E68] tabular-nums dark:text-[#7CD0C8]">
                    Step {num}
                  </span>
                  <h3 className="mt-2 font-display text-lg font-bold text-foreground">
                    {t(`landing.steps.${key}Title`)}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                    {t(`landing.steps.${key}Desc`)}
                  </p>
                </Card>
              </FadeUp>
            ))}
          </div>
        </div>
      </section>

      {/* 6. Interactive Demo: Food / Cosmetics / Supplements tabs, 2 fictional Demo products each */}
      <section
        id="interactive-demo"
        className="mx-auto max-w-[1200px] scroll-mt-24 px-4 py-14 sm:px-6 lg:py-24"
      >
        <FadeUp className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
          <div className="max-w-2xl">
            <p className="text-xs font-bold text-[#1F6E68] dark:text-[#7CD0C8]">
              {t('landing.demo.kicker', 'Interactive preview')}
            </p>
            <h2 className="mt-2 font-display text-[30px] font-extrabold tracking-[-0.03em] text-foreground sm:text-[40px]">
              {t('landing.demo.title', 'Try fictional demo products by category')}
            </h2>
          </div>
          <Link
            to={`/result/${activeDemo.id}`}
            className="inline-flex h-10 shrink-0 items-center gap-1.5 whitespace-nowrap text-sm font-bold text-[#1F6E68] dark:text-[#7CD0C8] hover:underline"
          >
            <span>{t('landing.demo.openFullReport', 'Open full report')}</span>
            <ArrowRight className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
          </Link>
        </FadeUp>

        {/* Category Tabs */}
        <div
          role="tablist"
          aria-label="Sample preview categories"
          className="mt-6 inline-flex flex-wrap gap-1 rounded-2xl border border-[#E5D9CC] bg-[#F9F7F5] p-1.5 dark:border-border dark:bg-secondary/85"
        >
          {(
            [
              { key: 'food', label: t('landing.categoryCards.foodTitle', 'Food'), icon: Utensils },
              {
                key: 'cosmetics',
                label: t('landing.categoryCards.cosmeticsTitle', 'Cosmetics'),
                icon: Sparkles,
              },
              {
                key: 'supplements',
                label: t('landing.categoryCards.supplementsTitle', 'Supplements'),
                icon: FlaskConical,
              },
            ] as const
          ).map(({ key, label, icon: Icon }) => {
            const active = demoCategory === key;
            return (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={active}
                data-testid={`demo-tab-${key}`}
                onClick={() => handleSwitchDemoCategory(key)}
                className={`inline-flex min-h-[40px] cursor-pointer items-center gap-2 rounded-xl px-4 text-sm font-semibold transition-all focus-visible:outline-2 focus-visible:outline-ring active:scale-[0.97] ${
                  active
                    ? 'border border-[#F4D1BD] bg-[#FDECE2] text-[#A44127] shadow-[0_2px_8px_rgba(43,38,35,0.06)] dark:border-[#6A3C2C] dark:bg-[#3A241C] dark:text-[#F6B49F]'
                    : 'border border-transparent text-muted-foreground hover:bg-white/80 hover:text-foreground dark:hover:bg-card/60'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" strokeWidth={1.9} aria-hidden="true" />
                <span>{label}</span>
              </button>
            );
          })}
        </div>

        <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="space-y-3 lg:col-span-5">
            {categoryDemos.map((product) => {
              const selected = product.id === activeDemo.id;
              const pScore = scoreProductByCategory(product, {
                goal: 'balanced',
                skinType: demoCategory === 'cosmetics' ? 'sensitive' : undefined,
                cosmeticAllergies:
                  demoCategory === 'cosmetics' ? ['fragrance', 'sulfates'] : undefined,
              }).score;
              return (
                <button
                  key={product.id}
                  type="button"
                  data-testid={`demo-product-${product.id}`}
                  onClick={() => setSelectedDemoId(product.id)}
                  className={`flex w-full cursor-pointer items-center gap-3.5 rounded-2xl border p-4 text-left transition-all ${
                    selected
                      ? 'border-[#1F6E68]/60 bg-card ring-2 ring-[#1F6E68]/12 card-soft-shadow'
                      : 'border-border bg-card/60 hover:border-[#1F6E68]/35 hover:bg-card'
                  }`}
                >
                  <div className="h-14 w-14 shrink-0 overflow-hidden rounded-[14px] border border-border">
                    <ProductImage
                      src={product.imageUrl}
                      alt={product.name}
                      category={product.category}
                      brand={getDemoBrandLabel(product)}
                      imageSource={product.imageSource}
                      className="h-full w-full"
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <p className="truncate text-xs font-medium text-muted-foreground">
                        {getDemoBrandLabel(product)}
                      </p>
                      <Badge tone="neutral" className="shrink-0 px-2 py-0.5 text-[10px]">
                        {t('landing.demo.demoBadge', 'Demo')}
                      </Badge>
                    </div>
                    <p className="truncate font-display text-sm font-bold text-foreground">
                      {product.name}
                    </p>
                  </div>
                  <Badge
                    tone={pScore >= 70 ? 'safe' : pScore >= 50 ? 'caution' : 'harmful'}
                    className="tabular-nums"
                  >
                    {pScore}/100
                  </Badge>
                </button>
              );
            })}
          </div>

          <Card className="p-6 sm:p-8 lg:col-span-7">
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-border pb-5">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-xs font-medium text-muted-foreground">
                    {getDemoBrandLabel(activeDemo)}
                  </p>
                  <Badge tone="neutral" className="px-2 py-0.5 text-[10px]">
                    {t('landing.demo.demoBadge', 'Demo')}
                  </Badge>
                </div>
                <h3 className="mt-1 font-display text-2xl font-bold text-foreground">
                  {activeDemo.name}
                </h3>
                <div className="mt-2.5 flex flex-wrap gap-2">
                  <Badge tone="safe" className="tabular-nums">
                    {demoSafeCount} {t('landing.demo.safe', 'Safe')}
                  </Badge>
                  <Badge tone="caution" className="tabular-nums">
                    {demoCautionCount} {t('landing.demo.caution', 'Caution')}
                  </Badge>
                  {demoHarmfulCount > 0 && (
                    <Badge tone="harmful" className="tabular-nums">
                      {demoHarmfulCount} {t('landing.demo.harmful', 'Harmful')}
                    </Badge>
                  )}
                  {demoUncertainCount > 0 && (
                    <Badge tone="unverified" className="tabular-nums">
                      {demoUncertainCount} {t('landing.demo.uncertain', 'Uncertain')}
                    </Badge>
                  )}
                </div>
              </div>
              <div className="flex flex-col items-end">
                <span className="font-display text-4xl font-extrabold text-foreground tabular-nums">
                  {activeScore.score}
                  <span className="text-lg font-semibold text-muted-foreground">/100</span>
                </span>
                <span className="text-xs text-muted-foreground">
                  {t('landing.demo.estimateScore', 'Estimate score')}
                </span>
              </div>
            </div>

            {/* Category-specific highlight box */}
            {demoCategory === 'food' && activeDemo.allergensPresent.length > 0 && (
              <div className="mt-5 flex items-center gap-2.5 rounded-[14px] border border-harmful/25 bg-harmful-soft px-4 py-3 text-xs font-medium text-harmful-foreground">
                <ShieldAlert className="h-4 w-4 shrink-0 text-harmful" strokeWidth={2} aria-hidden="true" />
                <span>
                  {t('landing.demo.detectedAllergens', 'Detected allergens:')}{' '}
                  {activeDemo.allergensPresent.join(', ')}
                </span>
              </div>
            )}

            {demoCategory === 'cosmetics' && activeDemo.cosmeticFlags && (
              <div className="mt-5 flex flex-wrap items-center gap-2 rounded-[14px] border border-border bg-secondary/75 px-4 py-3 text-xs">
                {activeDemo.cosmeticFlags.hasParabens && (
                  <Badge tone="caution">{t('landing.demo.parabensFlag', 'Parabens')}</Badge>
                )}
                {activeDemo.cosmeticFlags.hasSulfates && (
                  <Badge tone="harmful">{t('landing.demo.sulfatesFlag', 'Sulfates')}</Badge>
                )}
                {activeDemo.cosmeticFlags.hasFragrance && (
                  <Badge tone="caution">{t('landing.demo.fragranceFlag', 'Fragrance')}</Badge>
                )}
                {!activeDemo.cosmeticFlags.hasParabens &&
                  !activeDemo.cosmeticFlags.hasSulfates &&
                  !activeDemo.cosmeticFlags.hasFragrance && (
                    <Badge tone="safe">
                      {t('landing.demo.noMajorFlags', 'No parabens, sulfates, or fragrance flagged')}
                    </Badge>
                  )}
              </div>
            )}

            {demoCategory === 'supplements' && activeDemo.supplementFacts && (
              <div className="mt-5 grid grid-cols-3 gap-2.5">
                <div className="rounded-[14px] border border-border bg-secondary/75 px-3 py-2.5 text-xs">
                  <p className="text-muted-foreground">{t('landing.demo.caffeineLabel', 'Caffeine')}</p>
                  <p className="mt-0.5 font-mono font-bold text-foreground tabular-nums">
                    {activeDemo.supplementFacts.caffeineMgPerServing !== null
                      ? `${activeDemo.supplementFacts.caffeineMgPerServing} mg`
                      : t('landing.demo.notOnPack', 'Not on pack')}
                  </p>
                </div>
                <div className="rounded-[14px] border border-border bg-secondary/75 px-3 py-2.5 text-xs">
                  <p className="text-muted-foreground">{t('landing.demo.addedSugarLabel', 'Added sugar')}</p>
                  <p className="mt-0.5 font-mono font-bold text-foreground tabular-nums">
                    {activeDemo.supplementFacts.addedSugarGPerServing !== null
                      ? `${activeDemo.supplementFacts.addedSugarGPerServing} g`
                      : t('landing.demo.notOnPack', 'Not on pack')}
                  </p>
                </div>
                <div className="rounded-[14px] border border-border bg-secondary/75 px-3 py-2.5 text-xs">
                  <p className="text-muted-foreground">{t('landing.demo.sweetenersLabel', 'Sweeteners')}</p>
                  <p className="mt-0.5 truncate font-semibold text-foreground">
                    {activeDemo.supplementFacts.sweetenersDetected.length > 0
                      ? activeDemo.supplementFacts.sweetenersDetected.join(', ')
                      : 'None'}
                  </p>
                </div>
              </div>
            )}

            <p className="mt-5 text-sm leading-relaxed text-muted-foreground">
              {activeDemo.summary}
            </p>

            <div className="mt-5 flex flex-wrap gap-2">
              {activeDemo.ingredients.slice(0, 7).map((ing) => (
                <Badge
                  key={ing.id}
                  tone={
                    ing.safetyLevel === 'harmful'
                      ? 'harmful'
                      : ing.safetyLevel === 'caution'
                        ? 'caution'
                        : ing.safetyLevel === 'unverified'
                          ? 'unverified'
                          : 'safe'
                  }
                >
                  {ing.name}
                  {demoCategory === 'food' && ing.insNumber ? ` (${ing.insNumber})` : ''}
                </Badge>
              ))}
            </div>

            <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-5">
              <span className="text-xs text-muted-foreground tabular-nums">
                {demoCategory === 'food'
                  ? `${t('landing.demo.servingSize', 'Serving size:')} ${activeDemo.servingSize} · ${t('landing.demo.foodInsNote', 'Food INS reference (Food only)')}`
                  : demoCategory === 'cosmetics'
                    ? `${activeDemo.servingSize} · ${t('landing.demo.cosmeticNote', 'INCI demo · Not dermatological advice')}`
                    : `${activeDemo.servingSize} · ${t('landing.demo.supplementNote', 'Supplement demo · No medical or dosage advice')}`}
              </span>
              <Link
                to={`/result/${activeDemo.id}`}
                className="bg-gradient-brand inline-flex h-10 items-center gap-1.5 rounded-xl px-4 text-xs font-bold text-white transition-all active:scale-[0.97]"
              >
                <span>{t('landing.demo.viewFullAnalysis', 'View full analysis')}</span>
                <ArrowRight className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
              </Link>
            </div>
          </Card>
        </div>
      </section>

      {/* 7. Problem, Solution & Impact with Animated Stat Cards */}
      <section className="border-y border-border bg-secondary/45 py-16 lg:py-24">
        <div className="mx-auto max-w-[1200px] px-4 sm:px-6">
          <FadeUp className="mx-auto max-w-2xl text-center">
            <p className="text-xs font-bold text-[#1F6E68] dark:text-[#7CD0C8]">
              {t('elevation.psiKicker', 'Why we built this')}
            </p>
            <h2 className="mt-2 font-display text-[30px] font-extrabold tracking-[-0.03em] text-foreground sm:text-[40px]">
              {t('elevation.psiTitle', 'Problem, Solution & Impact')}
            </h2>
          </FadeUp>

          <StaggerContainer className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-3">
            {[
              {
                key: 'problem',
                icon: AlertTriangle,
                tint: 'bg-[#FCE8E6] text-[#C5221F] border border-[#FAD2CF] dark:bg-harmful-soft dark:text-harmful-foreground dark:border-harmful/30',
                title: t('elevation.psiProblemTitle', 'The Problem'),
                body: t('elevation.psiProblemBody'),
                stat: 3,
                suffix: '',
                statLabel: t('elevation.psiProblemStatLabel'),
              },
              {
                key: 'solution',
                icon: Sparkles,
                tint: 'bg-[#E6F2F1] text-[#1F6E68] border border-[#C5DFDC] dark:bg-[#17302E] dark:text-[#7CD0C8] dark:border-[#2E5D58]',
                title: t('elevation.psiSolutionTitle', 'Our Solution'),
                body: t('elevation.psiSolutionBody'),
                stat: 202,
                suffix: '',
                statLabel: t('elevation.psiSolutionStatLabel'),
              },
              {
                key: 'impact',
                icon: ShieldCheck,
                tint: 'bg-[#E6F4EA] text-[#137333] border border-[#CEEAD6] dark:bg-safe-soft dark:text-safe-foreground dark:border-safe/30',
                title: t('elevation.psiImpactTitle', 'Real Impact'),
                body: t('elevation.psiImpactBody'),
                stat: 3,
                suffix: '',
                statLabel: t('elevation.psiImpactStatLabel'),
              },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <StaggerItem key={item.key}>
                  <Card interactive className="flex h-full flex-col justify-between p-7">
                    <div>
                      <div className={`flex h-11 w-11 items-center justify-center rounded-[14px] ${item.tint}`}>
                        <Icon className="h-5 w-5" strokeWidth={1.9} aria-hidden="true" />
                      </div>
                      <h3 className="mt-5 font-display text-xl font-bold text-foreground">
                        {item.title}
                      </h3>
                      <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                        {item.body}
                      </p>
                    </div>
                    <div className="mt-6 border-t border-border pt-4">
                      <p className="font-display text-3xl font-extrabold text-foreground tabular-nums">
                        <CountUpNumber target={item.stat} suffix={item.suffix} />
                      </p>
                      <p className="mt-1 text-xs font-medium text-muted-foreground">
                        {item.statLabel}
                      </p>
                    </div>
                  </Card>
                </StaggerItem>
              );
            })}
          </StaggerContainer>
        </div>
      </section>

      {/* 8. Before / After Comparison Visual */}
      <section className="mx-auto max-w-[1200px] px-4 py-14 sm:px-6 lg:py-24">
        <FadeUp className="mx-auto max-w-2xl text-center">
          <p className="text-xs font-bold text-[#1F6E68] dark:text-[#7CD0C8]">
            {t('elevation.baKicker', 'Before vs after')}
          </p>
          <h2 className="mt-2 font-display text-[30px] font-extrabold tracking-[-0.03em] text-foreground sm:text-[40px]">
            {t('elevation.baTitle', 'From confusing fine print to clear answers')}
          </h2>
        </FadeUp>

        <div className="mt-10 grid grid-cols-1 gap-6 lg:grid-cols-2">
          <FadeUp>
            <Card className="h-full border-border bg-secondary/50 p-7">
              <div className="flex items-center justify-between gap-2">
                <Badge tone="neutral">{t('elevation.baBeforeLabel', 'Before · Typical back label')}</Badge>
                <span className="font-mono text-[11px] text-muted-foreground">4pt font</span>
              </div>
              <p className="mt-2 text-xs text-muted-foreground">
                {t('elevation.baBeforeSub')}
              </p>
              <div className="mt-5 rounded-[16px] border border-dashed border-border bg-card p-5 font-mono text-[11px] leading-relaxed text-muted-foreground">
                {t('elevation.baBeforeSample')}
              </div>
              <p className="mt-4 text-xs text-muted-foreground">
                {t('elevation.baBeforeNote')}
              </p>
            </Card>
          </FadeUp>

          <FadeUp delay={0.08}>
            <Card tone="emerald" className="h-full p-7">
              <div className="flex items-center justify-between gap-2">
                <Badge tone="emerald">{t('elevation.baAfterLabel', 'After · LabelSense report (Demo)')}</Badge>
                <span className="font-mono text-[11px] font-semibold text-[#1F6E68] dark:text-[#7CD0C8]">3 categories</span>
              </div>
              <p className="mt-2 text-xs text-muted-foreground">
                {t('elevation.baAfterSub')}
              </p>
              <div className="mt-5 space-y-2.5 rounded-[16px] border border-border bg-card p-5 card-soft-shadow">
                <div className="flex items-center justify-between gap-2 rounded-[12px] border border-border bg-secondary/70 px-3 py-2 text-xs">
                  <span className="font-semibold text-foreground">{t('landing.categoryCards.foodTitle', 'Food')}</span>
                  <Badge tone="caution">INS 319 · Wheat &amp; Soy</Badge>
                </div>
                <div className="flex items-center justify-between gap-2 rounded-[12px] border border-border bg-secondary/70 px-3 py-2 text-xs">
                  <span className="font-semibold text-foreground">{t('landing.categoryCards.cosmeticsTitle', 'Cosmetics')}</span>
                  <Badge tone="harmful">SLS · Parfum · Parabens</Badge>
                </div>
                <div className="flex items-center justify-between gap-2 rounded-[12px] border border-border bg-secondary/70 px-3 py-2 text-xs">
                  <span className="font-semibold text-foreground">{t('landing.categoryCards.supplementsTitle', 'Supplements')}</span>
                  <Badge tone="unverified">200 mg Caffeine · Uncertain</Badge>
                </div>
              </div>
              <p className="mt-4 text-xs text-muted-foreground">
                {t('elevation.baAfterNote')}
              </p>
            </Card>
          </FadeUp>
        </div>
      </section>

      {/* 9. Why It Matters for India */}
      <section className="border-y border-border bg-secondary/45 py-16 lg:py-24">
        <div className="mx-auto max-w-[1200px] px-4 sm:px-6">
          <FadeUp className="max-w-2xl">
            <p className="text-xs font-bold text-[#1F6E68] dark:text-[#7CD0C8]">
              {t('elevation.indiaKicker', 'Built for India')}
            </p>
            <h2 className="mt-2 font-display text-[30px] font-extrabold tracking-[-0.03em] text-foreground sm:text-[40px]">
              {t('elevation.indiaTitle', 'Why it matters for Indian households')}
            </h2>
            <p className="mt-3 text-base leading-relaxed text-muted-foreground">
              {t('elevation.indiaSubtitle')}
            </p>
          </FadeUp>

          <StaggerContainer className="mt-10 grid grid-cols-1 gap-5 md:grid-cols-3">
            {[
              {
                icon: Database,
                title: t('elevation.indiaCards.fssaiTitle'),
                body: t('elevation.indiaCards.fssaiBody'),
                tag: 'Food only · 890*',
              },
              {
                icon: Languages,
                title: t('elevation.indiaCards.langTitle'),
                body: t('elevation.indiaCards.langBody'),
                tag: 'EN · HI · MR',
              },
              {
                icon: AlertOctagon,
                title: t('elevation.indiaCards.dietTitle'),
                body: t('elevation.indiaCards.dietBody'),
                tag: 'Food · Cosmetics · Supplements',
              },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <StaggerItem key={item.tag}>
                  <Card interactive className="flex h-full flex-col justify-between p-7">
                    <div>
                      <div className="flex h-11 w-11 items-center justify-center rounded-[14px] border border-[#C5DFDC] bg-[#E6F2F1] text-[#1F6E68] dark:border-[#2E5D58] dark:bg-[#17302E] dark:text-[#7CD0C8]">
                        <Icon className="h-5 w-5" strokeWidth={1.9} aria-hidden="true" />
                      </div>
                      <h3 className="mt-5 font-display text-lg font-bold text-foreground">
                        {item.title}
                      </h3>
                      <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                        {item.body}
                      </p>
                    </div>
                    <div className="mt-5 pt-2">
                      <Badge tone="emerald">{item.tag}</Badge>
                    </div>
                  </Card>
                </StaggerItem>
              );
            })}
          </StaggerContainer>
        </div>
      </section>

      {/* 10. Built With Strip */}
      <section className="mx-auto max-w-[1200px] px-4 py-12 sm:px-6 lg:py-16">
        <p className="text-center text-xs font-semibold text-muted-foreground">
          {t('elevation.builtWithTitle')}
        </p>
        <div className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-4">
          {[
            {
              icon: Cpu,
              name: t('landing.builtWith.item1Name', 'React & TypeScript'),
              sub: t('landing.builtWith.item1Sub', 'Fast web app'),
            },
            {
              icon: Sparkles,
              name: t('landing.builtWith.item2Name', 'Gemini Vision AI'),
              sub: t('landing.builtWith.item2Sub', 'Online OCR & explanations'),
            },
            {
              icon: Database,
              name: t('landing.builtWith.item3Name', 'Local Reference Lists'),
              sub: t('landing.builtWith.item3Sub', 'Food INS · Cosmetics · Supplements'),
            },
            {
              icon: Globe,
              name: t('landing.builtWith.item4Name', 'Open Food Facts'),
              sub: t('landing.builtWith.item4Sub', 'Food barcode lookup'),
            },
          ].map(({ icon: Icon, name, sub }) => (
            <div
              key={name}
              className="flex items-center gap-3 rounded-2xl border border-border bg-card px-4 py-3.5 card-soft-shadow"
            >
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[12px] border border-[#C5DFDC] bg-[#E6F2F1] text-[#1F6E68] dark:border-[#2E5D58] dark:bg-[#17302E] dark:text-[#7CD0C8]">
                <Icon className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <p className="truncate font-display text-sm font-bold text-foreground">{name}</p>
                <p className="truncate text-[11px] text-muted-foreground">{sub}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 11. Animated Stat Counters (honest, multi-category) */}
      <section className="mx-auto max-w-[1200px] px-4 pb-14 sm:px-6 lg:pb-24">
        <StaggerContainer className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {[
            {
              target: 3,
              suffix: '',
              label: t('landing.stats.stat1Label', 'Product categories'),
              detail: t('landing.stats.stat1Detail', 'Food, Cosmetics & Supplements'),
            },
            {
              target: 202,
              suffix: '',
              label: t('landing.stats.stat2Label', 'Food INS entries'),
              detail: t('landing.stats.stat2Detail', 'For Food only'),
            },
            {
              target: 300,
              suffix: '',
              label: t('landing.stats.stat3Label', 'Cosmetics & Supplements'),
              detail: t('landing.stats.stat3Detail', '150 each · unverified draft lists'),
            },
            {
              target: 3,
              suffix: '',
              label: t('landing.stats.stat4Label', 'Indian languages'),
              detail: t('landing.stats.stat4Detail', 'English, Hindi & Marathi'),
            },
          ].map((stat) => (
            <StaggerItem key={stat.label}>
              <Card interactive className="flex h-full flex-col justify-between p-6 text-center sm:p-7">
                <p className="gradient-text-brand font-display text-4xl font-extrabold tracking-tight tabular-nums sm:text-5xl">
                  <CountUpNumber target={stat.target} suffix={stat.suffix} />
                </p>
                <div className="mt-3">
                  <p className="font-display text-sm font-bold text-foreground">{stat.label}</p>
                  <p className="mt-1 text-xs text-muted-foreground">{stat.detail}</p>
                </div>
              </Card>
            </StaggerItem>
          ))}
        </StaggerContainer>
      </section>

      {/* 12. FAQ Accordion (Radix) */}
      <section className="mx-auto max-w-[900px] px-4 pb-14 sm:px-6 lg:pb-24">
        <FadeUp className="flex flex-wrap items-baseline justify-between gap-4">
          <h2 className="font-display text-[28px] font-extrabold tracking-[-0.03em] text-foreground sm:text-[36px]">
            {t('landing.faqPreviewTitle')}
          </h2>
          <Link to="/faq" className="text-sm font-bold text-[#1F6E68] dark:text-[#7CD0C8] hover:underline">
            {t('landing.faqPreviewLink')}
          </Link>
        </FadeUp>

        <Card className="mt-6 overflow-hidden">
          <Accordion type="single" collapsible defaultValue="faq-0">
            {faqItems.slice(0, 4).map((item, idx) => (
              <AccordionItem key={item.q} value={`faq-${idx}`}>
                <AccordionTrigger>{item.q}</AccordionTrigger>
                <AccordionContent>{item.a}</AccordionContent>
              </AccordionItem>
            ))}
          </Accordion>
        </Card>
      </section>

      {/* 13. Warm Terracotta CTA Banner */}
      <section className="mx-auto max-w-[1200px] px-4 pb-16 sm:px-6 lg:pb-24">
        <FadeUp>
          <div className="bg-gradient-brand relative overflow-hidden rounded-3xl p-8 text-white shadow-[0_20px_48px_-14px_rgba(224,122,95,0.48)] sm:p-12 lg:p-14">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -right-20 -top-20 h-72 w-72 rounded-full bg-white/15 blur-3xl"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -bottom-24 left-10 h-64 w-64 rounded-full bg-[#FCEEE3]/25 blur-3xl"
            />
            <div className="relative flex flex-col items-start justify-between gap-6 md:flex-row md:items-center">
              <div className="max-w-2xl">
                <h2 className="font-display text-2xl font-extrabold tracking-tight sm:text-4xl">
                  {t('landing.demoBannerTitle')}
                </h2>
                <p className="mt-3 text-sm leading-relaxed text-white/95 sm:text-base">
                  {t('landing.demoBannerDesc')}
                </p>
              </div>
              <div className="flex flex-wrap gap-3">
                <Link
                  to="/scan"
                  className="inline-flex h-12 shrink-0 items-center gap-2 whitespace-nowrap rounded-xl bg-white px-7 text-sm font-bold text-[#9E4229] shadow-lg transition-transform hover:-translate-y-0.5 hover:bg-[#FAF6F0] active:scale-[0.97]"
                >
                  <span>{t('landing.demoBannerCta', 'Scan a product')}</span>
                  <ArrowRight className="h-4 w-4" strokeWidth={2.2} aria-hidden="true" />
                </Link>
              </div>
            </div>
          </div>
        </FadeUp>

        {/* Quiet Trust & Privacy Note */}
        <div className="mt-8 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-center text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1.5">
            <Lock className="h-3.5 w-3.5 text-[#1F6E68] dark:text-[#7CD0C8]" strokeWidth={2} aria-hidden="true" />
            <span>{t('elevation.trustPrivacyNote')}</span>
          </span>
          <span aria-hidden="true" className="hidden sm:inline">
            ·
          </span>
          <span>{t('elevation.trustDisclaimerShort')}</span>
        </div>
      </section>
    </div>
  );
}

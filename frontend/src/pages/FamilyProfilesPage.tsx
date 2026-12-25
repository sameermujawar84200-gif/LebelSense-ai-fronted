import {
  AlertTriangle,
  CheckCircle2,
  Pencil,
  ShieldAlert,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import { FormEvent, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { SavedScanPicker } from '../components/SavedScanPicker';
import { Badge, Button, Card, Input, Select } from '../components/ui';
import {
  AllergenKey,
  CosmeticAllergyKey,
  DietPreferenceKey,
  FamilyMemberProfile,
  FamilyMemberRole,
  ProductAnalysis,
  SkinTypeKey,
} from '../types/ingredient';
import { evaluateProductForFamilyMembers } from '../utils/claimVerification';

const ALLERGEN_OPTIONS: AllergenKey[] = [
  'nuts',
  'peanuts',
  'lactose',
  'gluten',
  'soy',
  'sesame',
  'sulfites',
  'mustard',
];

const DIET_OPTIONS: DietPreferenceKey[] = [
  'vegetarian',
  'vegan',
  'jain',
  'glutenFree',
  'lactoseFree',
  'nutFree',
  'lowSugar',
  'lowSodium',
];

const SKIN_TYPE_OPTIONS: SkinTypeKey[] = [
  'normal',
  'oily',
  'dry',
  'sensitive',
  'combination',
  'acneProne',
];

const COSMETIC_ALLERGY_OPTIONS: CosmeticAllergyKey[] = [
  'fragrance',
  'parabens',
  'sulfates',
  'essentialOils',
  'formaldehydeReleasers',
  'dryingAlcohol',
  'silicones',
  'lanolin',
  'dyes',
];

interface FamilyProfilesPageProps {
  familyMembers: FamilyMemberProfile[];
  activeMemberId: string;
  history: ProductAnalysis[];
  onSelectFamilyMember: (memberId: string) => void;
  onAddFamilyMember: (name: string, role: FamilyMemberRole) => void;
  onUpdateFamilyMember: (
    memberId: string,
    patch: Partial<
      Pick<
        FamilyMemberProfile,
        'name' | 'role' | 'allergies' | 'diets' | 'healthGoal' | 'skinType' | 'cosmeticAllergies'
      >
    >
  ) => void;
  onDeleteFamilyMember: (memberId: string) => void;
}

export function FamilyProfilesPage({
  familyMembers,
  activeMemberId,
  history,
  onSelectFamilyMember,
  onAddFamilyMember,
  onUpdateFamilyMember,
  onDeleteFamilyMember,
}: FamilyProfilesPageProps) {
  const { t } = useTranslation();
  const [newName, setNewName] = useState('');
  const [newRole, setNewRole] = useState<FamilyMemberRole>('custom');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [selectedScanId, setSelectedScanId] = useState(history[0]?.id || '');

  const selectedScan = useMemo(
    () => history.find((item) => item.id === selectedScanId) || history[0] || null,
    [history, selectedScanId]
  );

  const impacts = useMemo(
    () => (selectedScan ? evaluateProductForFamilyMembers(selectedScan, familyMembers) : []),
    [selectedScan, familyMembers]
  );

  const handleAdd = (e: FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    onAddFamilyMember(newName.trim(), newRole);
    setNewName('');
    setNewRole('custom');
  };

  const toggleMemberArray = <T extends string>(
    member: FamilyMemberProfile,
    field: 'allergies' | 'diets' | 'cosmeticAllergies',
    value: T
  ) => {
    const current = (member[field] as T[] | undefined) || [];
    const next = current.includes(value)
      ? current.filter((item) => item !== value)
      : [...current, value];
    onUpdateFamilyMember(member.id, { [field]: next });
  };

  const roleLabel = (role: FamilyMemberRole) => {
    if (role === 'adult') return t('suite.family.roleAdult');
    if (role === 'child') return t('suite.family.roleChild');
    if (role === 'elderly') return t('suite.family.roleElderly');
    if (role === 'diabetic') return t('suite.family.roleDiabetic');
    return t('suite.family.roleCustom');
  };

  return (
    <main className="mx-auto w-full max-w-6xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
      <header className="space-y-2">
        <div className="inline-flex items-center gap-2 text-sm font-semibold text-primary">
          <Users className="h-5 w-5" />
          <span>{t('suite.menu.familyProfiles')}</span>
        </div>
        <h1 className="font-display text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
          {t('suite.family.title')}
        </h1>
        <p className="max-w-3xl text-base leading-relaxed text-muted-foreground sm:text-lg">
          {t('suite.family.subtitle')}
        </p>
      </header>

      <Card className="p-5">
        <form onSubmit={handleAdd} className="space-y-3">
          <h2 className="font-display text-lg font-bold text-foreground">
            {t('suite.family.addMemberTitle')}
          </h2>
          <div className="grid gap-3 sm:grid-cols-[1fr_180px_auto]">
            <Input
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder={t('suite.family.namePlaceholder')}
              aria-label={t('suite.family.namePlaceholder')}
              className="min-h-[48px] text-base"
            />
            <Select
              value={newRole}
              onChange={(e) => setNewRole(e.target.value as FamilyMemberRole)}
              className="min-h-[48px] text-base"
            >
              <option value="adult">{t('suite.family.roleAdult')}</option>
              <option value="child">{t('suite.family.roleChild')}</option>
              <option value="elderly">{t('suite.family.roleElderly')}</option>
              <option value="diabetic">{t('suite.family.roleDiabetic')}</option>
              <option value="custom">{t('suite.family.roleCustom')}</option>
            </Select>
            <Button type="submit" size="lg" className="min-h-[48px] px-6 text-base">
              <UserPlus className="h-5 w-5" />
              {t('suite.family.addBtn')}
            </Button>
          </div>
        </form>
      </Card>

      <div className="grid gap-4 md:grid-cols-2">
        {familyMembers.map((member) => {
          const isActive = member.id === activeMemberId;
          const isEditing = editingId === member.id;
          const cosList = member.cosmeticAllergies || [];

          return (
            <Card
              key={member.id}
              className={`space-y-4 p-5 ${
                isActive ? 'border-primary/60 ring-1 ring-primary/20' : ''
              }`}
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-display text-xl font-bold text-foreground">
                      {member.name}
                    </h3>
                    <Badge tone="neutral" className="text-xs">
                      {roleLabel(member.role)}
                    </Badge>
                    {isActive && (
                      <Badge tone="safe" className="text-xs">
                        {t('suite.family.activeBadge')}
                      </Badge>
                    )}
                  </div>
                  <p className="text-sm text-muted-foreground">
                    {member.allergies.length} allergen(s) · {member.diets.length} diet rule(s) ·{' '}
                    Skin: {member.skinType || 'normal'}
                  </p>
                </div>

                <div className="flex flex-wrap gap-2">
                  {!isActive && (
                    <Button
                      variant="secondary"
                      className="min-h-[42px] px-3 text-sm"
                      onClick={() => onSelectFamilyMember(member.id)}
                    >
                      {t('suite.family.useActive')}
                    </Button>
                  )}
                  <Button
                    variant="outline"
                    className="min-h-[42px] px-3 text-sm"
                    onClick={() => setEditingId(isEditing ? null : member.id)}
                  >
                    <Pencil className="h-4 w-4" />
                    {isEditing ? t('suite.family.doneEditing') : t('suite.family.editBtn')}
                  </Button>
                  {familyMembers.length > 1 && (
                    <Button
                      variant="outline"
                      size="icon"
                      aria-label={t('suite.family.deleteBtn')}
                      className="h-[42px] w-[42px] text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                      onClick={() => onDeleteFamilyMember(member.id)}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  )}
                </div>
              </div>

              {!isEditing && (
                <div className="flex flex-wrap gap-1.5">
                  {member.allergies.map((a) => (
                    <Badge key={a} tone="harmful" className="text-xs capitalize">
                      {a}
                    </Badge>
                  ))}
                  {member.diets.map((d) => (
                    <Badge key={d} tone="neutral" className="text-xs">
                      {d}
                    </Badge>
                  ))}
                  {cosList.map((c) => (
                    <Badge key={c} tone="caution" className="text-xs">
                      {c}
                    </Badge>
                  ))}
                </div>
              )}

              {isEditing && (
                <div className="space-y-4 border-t border-border pt-4">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Input
                      value={member.name}
                      onChange={(e) => onUpdateFamilyMember(member.id, { name: e.target.value })}
                      className="min-h-[44px] text-base"
                      aria-label="Member name"
                    />
                    <Select
                      value={member.role}
                      onChange={(e) =>
                        onUpdateFamilyMember(member.id, {
                          role: e.target.value as FamilyMemberRole,
                        })
                      }
                      className="min-h-[44px] text-base"
                    >
                      <option value="adult">{t('suite.family.roleAdult')}</option>
                      <option value="child">{t('suite.family.roleChild')}</option>
                      <option value="elderly">{t('suite.family.roleElderly')}</option>
                      <option value="diabetic">{t('suite.family.roleDiabetic')}</option>
                      <option value="custom">{t('suite.family.roleCustom')}</option>
                    </Select>
                  </div>

                  <div className="space-y-2">
                    <p className="text-sm font-semibold text-foreground">
                      {t('suite.family.allergiesLabel')}
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {ALLERGEN_OPTIONS.map((key) => {
                        const selected = member.allergies.includes(key);
                        return (
                          <button
                            key={key}
                            type="button"
                            onClick={() => toggleMemberArray(member, 'allergies', key)}
                            className={`min-h-[38px] rounded-lg border px-3 text-sm font-medium capitalize transition-colors cursor-pointer ${
                              selected
                                ? 'border-rose-500 bg-rose-500/15 text-rose-700 dark:text-rose-300'
                                : 'border-border bg-background text-muted-foreground hover:bg-secondary'
                            }`}
                          >
                            {key}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <p className="text-sm font-semibold text-foreground">
                      {t('suite.family.dietsLabel')}
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {DIET_OPTIONS.map((key) => {
                        const selected = member.diets.includes(key);
                        return (
                          <button
                            key={key}
                            type="button"
                            onClick={() => toggleMemberArray(member, 'diets', key)}
                            className={`min-h-[38px] rounded-lg border px-3 text-sm font-medium transition-colors cursor-pointer ${
                              selected
                                ? 'border-primary bg-primary/15 text-primary'
                                : 'border-border bg-background text-muted-foreground hover:bg-secondary'
                            }`}
                          >
                            {key}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <p className="text-sm font-semibold text-foreground">
                      {t('suite.family.skinTypeLabel')}
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {SKIN_TYPE_OPTIONS.map((skin) => {
                        const selected = (member.skinType || 'normal') === skin;
                        return (
                          <button
                            key={skin}
                            type="button"
                            onClick={() => onUpdateFamilyMember(member.id, { skinType: skin })}
                            className={`min-h-[38px] rounded-lg border px-3 text-sm font-medium capitalize transition-colors cursor-pointer ${
                              selected
                                ? 'border-foreground bg-foreground text-background'
                                : 'border-border bg-background text-muted-foreground hover:bg-secondary'
                            }`}
                          >
                            {skin}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <p className="text-sm font-semibold text-foreground">
                      {t('suite.family.cosmeticAllergiesLabel')}
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {COSMETIC_ALLERGY_OPTIONS.map((key) => {
                        const selected = cosList.includes(key);
                        return (
                          <button
                            key={key}
                            type="button"
                            onClick={() => toggleMemberArray(member, 'cosmeticAllergies', key)}
                            className={`min-h-[38px] rounded-lg border px-3 text-sm font-medium transition-colors cursor-pointer ${
                              selected
                                ? 'border-amber-500 bg-amber-500/15 text-amber-800 dark:text-amber-300'
                                : 'border-border bg-background text-muted-foreground hover:bg-secondary'
                            }`}
                          >
                            {key}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}
            </Card>
          );
        })}
      </div>

      {history.length > 0 && (
        <section className="space-y-4 pt-2">
          <h2 className="font-display text-2xl font-bold text-foreground">
            {t('suite.family.impactPreviewTitle')}
          </h2>
          <SavedScanPicker
            history={history}
            selectedId={selectedScan?.id || ''}
            onSelect={setSelectedScanId}
          />
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {impacts.map((imp) => (
              <Card
                key={imp.memberId}
                className={`space-y-2 p-4 ${
                  imp.status === 'affected'
                    ? 'border-rose-500/40 bg-rose-50/70 dark:bg-rose-950/20'
                    : imp.status === 'caution'
                      ? 'border-amber-500/40 bg-amber-50/70 dark:bg-amber-950/20'
                      : 'border-emerald-500/30 bg-emerald-50/50 dark:bg-emerald-950/15'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-display text-lg font-bold text-foreground">
                    {imp.memberName}
                  </span>
                  <Badge
                    tone={
                      imp.status === 'affected'
                        ? 'harmful'
                        : imp.status === 'caution'
                          ? 'caution'
                          : 'safe'
                    }
                    className="gap-1 text-xs"
                  >
                    {imp.status === 'affected' ? (
                      <ShieldAlert className="h-3.5 w-3.5" />
                    ) : imp.status === 'caution' ? (
                      <AlertTriangle className="h-3.5 w-3.5" />
                    ) : (
                      <CheckCircle2 className="h-3.5 w-3.5" />
                    )}
                    {imp.status === 'affected'
                      ? t('suite.family.statusAffected')
                      : imp.status === 'caution'
                        ? t('suite.family.statusCaution')
                        : t('suite.family.statusClear')}
                  </Badge>
                </div>
                {imp.reasons.length > 0 ? (
                  <ul className="list-disc space-y-1 pl-5 text-sm text-foreground">
                    {imp.reasons.map((r, idx) => (
                      <li key={idx}>{r}</li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-sm text-muted-foreground">{t('suite.family.noReasons')}</p>
                )}
              </Card>
            ))}
          </div>
        </section>
      )}
    </main>
  );
}

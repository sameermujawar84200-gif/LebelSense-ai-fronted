import { useCallback, useEffect, useState } from 'react';
import {
  AllergenKey,
  CosmeticAllergyKey,
  DietPreferenceKey,
  FamilyMemberProfile,
  FamilyMemberRole,
  HealthGoalMode,
  SkinTypeKey,
  UserProfilePreferences,
} from '../types/ingredient';
import { apiLoadProfile, apiSaveProfile } from '../services/backendApi';
import {
  applyMemberToProfile,
  ensureFamilyMembers,
  getActiveFamilyMember,
} from '../utils/extraFeatures';
import { DEFAULT_PROFILE, saveProfile } from '../utils/storage';

function cloneCleanProfile(): UserProfilePreferences {
  return {
    allergies: [],
    diets: [],
    healthGoal: 'balanced',
    skinType: 'normal',
    cosmeticAllergies: [],
    activeMemberId: 'adult',
    familyMembers: [
      {
        id: 'adult',
        name: 'Primary',
        role: 'adult',
        allergies: [],
        diets: [],
        healthGoal: 'balanced',
        skinType: 'normal',
        cosmeticAllergies: [],
      },
    ],
    updatedAt: new Date().toISOString(),
  };
}

export function useProfile(authUserId: string | null) {
  const [profile, setProfile] = useState<UserProfilePreferences>(() => cloneCleanProfile());

  useEffect(() => {
    let active = true;
    const clean = cloneCleanProfile();
    setProfile(clean);

    if (!authUserId) {
      return () => {
        active = false;
      };
    }

    (async () => {
      const remote = await apiLoadProfile();
      if (!active) return;
      if (remote) {
        setProfile(remote);
        saveProfile(remote);
      } else {
        setProfile(clean);
      }
    })();

    return () => {
      active = false;
    };
  }, [authUserId]);

  const persist = useCallback(
    (next: UserProfilePreferences) => {
      setProfile(next);
      if (authUserId) {
        saveProfile(next);
        void apiSaveProfile(next);
      }
    },
    [authUserId]
  );

  const familyMembers = ensureFamilyMembers(profile);
  const activeMember = getActiveFamilyMember(profile);

  const selectFamilyMember = useCallback(
    (memberId: string) => {
      const members = ensureFamilyMembers(profile);
      const target = members.find((m) => m.id === memberId);
      if (!target) return;
      persist(applyMemberToProfile(profile, target));
    },
    [profile, persist]
  );

  const addFamilyMember = useCallback(
    (name: string, role: FamilyMemberRole = 'custom') => {
      const cleanName = name.trim();
      if (!cleanName) return;
      const goalByRole: Record<FamilyMemberRole, HealthGoalMode> = {
        adult: 'balanced',
        child: 'kids',
        elderly: 'balanced',
        diabetic: 'diabetic',
        custom: 'balanced',
      };
      const dietsByRole: Record<FamilyMemberRole, DietPreferenceKey[]> = {
        adult: ['vegetarian'],
        child: ['vegetarian'],
        elderly: ['vegetarian', 'lowSodium'],
        diabetic: ['vegetarian', 'lowSugar'],
        custom: ['vegetarian'],
      };
      const newMember: FamilyMemberProfile = {
        id: `member-${Date.now()}`,
        name: cleanName,
        role,
        allergies: [],
        diets: dietsByRole[role],
        healthGoal: goalByRole[role],
        skinType: 'normal',
        cosmeticAllergies: [],
      };
      const members = [...ensureFamilyMembers(profile), newMember];
      persist(
        applyMemberToProfile({ ...profile, familyMembers: members }, newMember)
      );
    },
    [profile, persist]
  );

  const updateFamilyMember = useCallback(
    (
      memberId: string,
      patch: Partial<
        Pick<
          FamilyMemberProfile,
          'name' | 'role' | 'allergies' | 'diets' | 'healthGoal' | 'skinType' | 'cosmeticAllergies'
        >
      >
    ) => {
      const members = ensureFamilyMembers(profile);
      const target = members.find((m) => m.id === memberId);
      if (!target) return;
      const updatedMember: FamilyMemberProfile = {
        ...target,
        ...patch,
        name: patch.name !== undefined ? patch.name.trim() || target.name : target.name,
      };
      const nextMembers = members.map((m) => (m.id === memberId ? updatedMember : m));
      if (profile.activeMemberId === memberId || (!profile.activeMemberId && nextMembers[0]?.id === memberId)) {
        persist(applyMemberToProfile({ ...profile, familyMembers: nextMembers }, updatedMember));
      } else {
        persist({
          ...profile,
          familyMembers: nextMembers,
          updatedAt: new Date().toISOString(),
        });
      }
    },
    [profile, persist]
  );

  const deleteFamilyMember = useCallback(
    (memberId: string) => {
      const members = ensureFamilyMembers(profile);
      if (members.length <= 1) return;
      const remaining = members.filter((m) => m.id !== memberId);
      if (remaining.length === members.length) return;
      const nextActive =
        profile.activeMemberId === memberId
          ? remaining[0]
          : remaining.find((m) => m.id === profile.activeMemberId) || remaining[0];
      persist(applyMemberToProfile({ ...profile, familyMembers: remaining }, nextActive));
    },
    [profile, persist]
  );

  const toggleAllergy = useCallback(
    (key: AllergenKey) => {
      const current = getActiveFamilyMember(profile);
      const exists = current.allergies.includes(key);
      const nextAllergies = exists
        ? current.allergies.filter((item) => item !== key)
        : [...current.allergies, key];
      persist(applyMemberToProfile(profile, { ...current, allergies: nextAllergies }));
    },
    [profile, persist]
  );

  const toggleDiet = useCallback(
    (key: DietPreferenceKey) => {
      const current = getActiveFamilyMember(profile);
      const exists = current.diets.includes(key);
      const nextDiets = exists
        ? current.diets.filter((item) => item !== key)
        : [...current.diets, key];
      persist(applyMemberToProfile(profile, { ...current, diets: nextDiets }));
    },
    [profile, persist]
  );

  const setHealthGoal = useCallback(
    (healthGoal: HealthGoalMode) => {
      const current = getActiveFamilyMember(profile);
      persist(applyMemberToProfile(profile, { ...current, healthGoal }));
    },
    [profile, persist]
  );

  const setSkinType = useCallback(
    (skinType: SkinTypeKey) => {
      const current = getActiveFamilyMember(profile);
      persist(applyMemberToProfile(profile, { ...current, skinType }));
    },
    [profile, persist]
  );

  const toggleCosmeticAllergy = useCallback(
    (key: CosmeticAllergyKey) => {
      const current = getActiveFamilyMember(profile);
      const list = current.cosmeticAllergies ?? profile.cosmeticAllergies ?? [];
      const next = list.includes(key)
        ? list.filter((item) => item !== key)
        : [...list, key];
      persist(applyMemberToProfile(profile, { ...current, cosmeticAllergies: next }));
    },
    [profile, persist]
  );

  const resetProfile = useCallback(() => {
    persist(
      authUserId
        ? cloneCleanProfile()
        : { ...DEFAULT_PROFILE, updatedAt: new Date().toISOString() }
    );
  }, [authUserId, persist]);

  const refreshProfile = useCallback(() => {
    if (!authUserId) {
      setProfile(cloneCleanProfile());
      return;
    }
    void apiLoadProfile().then((remote) => {
      if (remote) {
        setProfile(remote);
        saveProfile(remote);
      }
    });
  }, [authUserId]);

  return {
    profile,
    familyMembers,
    activeMember,
    selectFamilyMember,
    addFamilyMember,
    updateFamilyMember,
    deleteFamilyMember,
    toggleAllergy,
    toggleDiet,
    setHealthGoal,
    setSkinType,
    toggleCosmeticAllergy,
    resetProfile,
    refreshProfile,
    saveAll: persist,
  };
}

export const selectDeveloperSettingsQuery = `
  SELECT
    is_instant_building_construction_enabled AS isInstantBuildingConstructionEnabled,
    is_instant_unit_training_enabled AS isInstantUnitTrainingEnabled,
    is_instant_unit_improvement_enabled AS isInstantUnitImprovementEnabled,
    is_instant_unit_research_enabled AS isInstantUnitResearchEnabled,
    is_instant_unit_travel_enabled AS isInstantUnitTravelEnabled,
    is_free_building_construction_enabled AS isFreeBuildingConstructionEnabled,
    is_free_unit_training_enabled AS isFreeUnitTrainingEnabled,
    is_free_unit_improvement_enabled AS isFreeUnitImprovementEnabled,
    is_free_unit_research_enabled AS isFreeUnitResearchEnabled,
    is_free_hunting_parties_enabled AS isFreeHuntingPartiesEnabled,
    is_instant_hero_revive_enabled AS isInstantHeroReviveEnabled,
    is_free_celebrations_enabled AS isFreeCelebrationsEnabled,
    is_instant_celebrations_enabled AS isInstantCelebrationsEnabled,
    is_free_hero_revive_enabled AS isFreeHeroReviveEnabled
  FROM
    developer_settings;
`;
